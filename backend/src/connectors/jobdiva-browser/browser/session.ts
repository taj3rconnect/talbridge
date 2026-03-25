import type { Page } from 'playwright';
import { BrowserConnectorBase } from '../../_browser/base.js';
import { SELECTORS } from './selectors.js';
import { redis } from '../../../utils/redis.js';

// Store pending pages waiting for CAPTCHA solution (keyed by connectionId)
const pendingCaptchaPages = new Map<string, Page>();

export class JobDivaBrowserSession extends BrowserConnectorBase {
  private connectionId: string;
  private loginUrl: string;

  constructor(connectionId: string, loginUrl: string = 'https://login.jobdiva.com/') {
    super();
    this.connectionId = connectionId;
    this.loginUrl = loginUrl;
  }

  async login(credentials: Record<string, string>): Promise<Page> {
    const page = await this.getPage(this.connectionId);

    try {
      await page.goto(credentials.login_url || this.loginUrl, { waitUntil: 'networkidle', timeout: 30000 });

      // Dismiss cookie consent overlay if present (HubSpot banner)
      const cookieBtn = await page.$('#hs-eu-confirmation-button, [id*="cookie"] button, .cookie-accept, [data-action="accept"]');
      if (cookieBtn) {
        await cookieBtn.click().catch(() => {});
        await this.randomDelay(300, 600);
      }

      // Step 1: Enter username/email (use locator with force for reliability)
      await page.waitForSelector('#login', { state: 'visible', timeout: 10000 });
      await this.randomDelay(500, 1000);
      await page.locator('#login').click({ force: true });
      await page.locator('#login').fill(credentials.username);
      await this.randomDelay(300, 800);

      // Step 2: Click "Next" to reveal password field
      const nextBtn = await page.$('#next_btn');
      if (nextBtn) {
        await nextBtn.click();
        await this.randomDelay(1000, 2000);
        // Wait for password specifically by ID (more reliable)
        await page.waitForSelector('#pass', { state: 'visible', timeout: 15000 });
      }

      // Step 3: Enter password (use fill instead of humanLikeType for reliability)
      await page.fill('#pass', credentials.password);
      await this.randomDelay(300, 600);

      // Step 4: Click sign-in
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {}),
        page.click(SELECTORS.login.submit),
      ]);

      await this.randomDelay(2000, 4000);

      // Check for CAPTCHA
      const currentUrl = page.url();
      if (currentUrl.includes('captcha')) {
        // Take screenshot of CAPTCHA and store the page for later
        const screenshotBuf = await page.screenshot({ fullPage: false });
        const screenshotKey = `ats:browser:captcha:${this.connectionId}`;
        await redis.set(screenshotKey, screenshotBuf.toString('base64'), 'EX', 300);
        pendingCaptchaPages.set(this.connectionId, page);
        const err: any = new Error('CAPTCHA_REQUIRED');
        err.captcha = true;
        err.screenshotKey = screenshotKey;
        throw err;
      }

      // Verify login succeeded
      if (currentUrl.includes('login.jobdiva.com')) {
        const errorEl = await page.$(SELECTORS.login.errorMessage);
        if (errorEl) {
          const errorText = await errorEl.textContent();
          throw new Error(`Login failed: ${errorText}`);
        }
        throw new Error('Login failed: still on login page');
      }

      await this.saveCookies(this.connectionId);
      return page;
    } catch (err: any) {
      if (!err.captcha) {
        await this.screenshotOnError(page, this.connectionId, 'login_failed');
      }
      throw err;
    }
  }

  /**
   * Submit CAPTCHA solution — types it into the pending page and continues login.
   */
  async submitCaptcha(solution: string): Promise<{ success: boolean; message: string }> {
    const page = pendingCaptchaPages.get(this.connectionId);
    if (!page) {
      return { success: false, message: 'No pending CAPTCHA session. Try logging in again.' };
    }

    try {
      // Find the CAPTCHA input field and submit button
      const captchaInput = await page.$('input[name="captcha"], input[type="text"]:not([name="login"]):not([name="pass"]), #captchaInput, .captcha-input');
      if (!captchaInput) {
        // Take a fresh screenshot so we can see what's on screen
        const buf = await page.screenshot({ fullPage: false });
        await redis.set(`ats:browser:captcha:${this.connectionId}`, buf.toString('base64'), 'EX', 300);
        return { success: false, message: 'Cannot find CAPTCHA input field. Check screenshot.' };
      }

      await captchaInput.fill(solution);
      await this.randomDelay(300, 600);

      // Click submit — try common button selectors
      const submitBtn = await page.$('button[type="submit"], input[type="submit"], .btn-submit, #submitCaptcha, .jddlg-btn');
      if (submitBtn) {
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {}),
          submitBtn.click(),
        ]);
      } else {
        await page.keyboard.press('Enter');
        await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      }

      await this.randomDelay(2000, 4000);

      const currentUrl = page.url();

      // Still on CAPTCHA? Wrong answer.
      if (currentUrl.includes('captcha')) {
        const buf = await page.screenshot({ fullPage: false });
        await redis.set(`ats:browser:captcha:${this.connectionId}`, buf.toString('base64'), 'EX', 300);
        return { success: false, message: 'CAPTCHA answer incorrect. Try again.' };
      }

      // Still on login? Error.
      if (currentUrl.includes('login.jobdiva.com')) {
        return { success: false, message: 'Login failed after CAPTCHA.' };
      }

      // Success — save cookies and clean up
      await this.saveCookies(this.connectionId);
      pendingCaptchaPages.delete(this.connectionId);
      await redis.del(`ats:browser:captcha:${this.connectionId}`);

      return { success: true, message: 'CAPTCHA solved. Browser session established.' };
    } catch (err: any) {
      return { success: false, message: `CAPTCHA submission failed: ${err.message}` };
    }
  }

  /**
   * Get current CAPTCHA screenshot as base64.
   */
  async getCaptchaScreenshot(): Promise<string | null> {
    // Check if there's a stored screenshot
    const stored = await redis.get(`ats:browser:captcha:${this.connectionId}`);
    if (stored) return stored;

    // Or take a fresh one from the pending page
    const page = pendingCaptchaPages.get(this.connectionId);
    if (!page) return null;

    const buf = await page.screenshot({ fullPage: false });
    const b64 = buf.toString('base64');
    await redis.set(`ats:browser:captcha:${this.connectionId}`, b64, 'EX', 300);
    return b64;
  }

  async ensureSession(credentials: Record<string, string>): Promise<Page> {
    // Always clean up any previous browser state before starting fresh
    await this.cleanup();

    const cookieKey = `ats:browser:cookies:${this.connectionId}`;
    const cached = await redis.get(cookieKey);

    if (cached) {
      const page = await this.getPage(this.connectionId);
      try {
        await page.goto(credentials.login_url || this.loginUrl, { waitUntil: 'networkidle', timeout: 15000 });
        const currentUrl = page.url();
        if (!currentUrl.includes('login.jobdiva.com') && !currentUrl.includes('captcha')) {
          return page;
        }
        await page.close();
      } catch {
        try { await page.close(); } catch {}
      }
      // Stale cookies — clean up browser and do fresh login
      await this.cleanup();
    }

    return this.login(credentials);
  }

  async testSession(credentials: Record<string, string>): Promise<{ success: boolean; message: string }> {
    try {
      const page = await this.ensureSession(credentials);
      await page.close();
      return { success: true, message: 'Browser session established' };
    } catch (err: any) {
      if (err.captcha) {
        return { success: false, message: 'CAPTCHA_REQUIRED' };
      }
      return { success: false, message: err.message };
    }
  }
}
