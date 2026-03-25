import type { Browser, BrowserContext, Page } from 'playwright';
import { redis } from '../../utils/redis.js';
import { config } from '../../config.js';
import { AgentBrowserSession, isAgentBrowserAvailable } from './agent-browser.js';

export type BrowserEngine = 'playwright' | 'agent-browser' | 'apify';

/**
 * Determines the best available browser engine.
 * Priority: Playwright → agent-browser → Apify
 */
export async function detectBrowserEngine(): Promise<BrowserEngine> {
  // Try Playwright first
  try {
    const pw = await import('playwright');
    const browser = await pw.chromium.launch({ headless: true });
    await browser.close();
    return 'playwright';
  } catch {
    // Playwright not available or can't launch
  }

  // Try agent-browser
  if (await isAgentBrowserAvailable()) {
    return 'agent-browser';
  }

  // Apify is always available if API key is set
  if (process.env.APIFY_TOKEN) {
    return 'apify';
  }

  throw new Error('No browser engine available. Install Playwright, agent-browser, or set APIFY_TOKEN.');
}

let cachedEngine: BrowserEngine | null = null;

export async function getBrowserEngine(): Promise<BrowserEngine> {
  if (!cachedEngine) {
    cachedEngine = await detectBrowserEngine();
    console.log(`[browser] Using engine: ${cachedEngine}`);
  }
  return cachedEngine;
}

/**
 * Base class for Playwright-based browser connectors.
 * Falls back to agent-browser or Apify when Playwright is unavailable.
 */
export abstract class BrowserConnectorBase {
  protected browser: Browser | null = null;
  protected context: BrowserContext | null = null;

  protected async getBrowser(): Promise<Browser> {
    if (!this.browser || !this.browser.isConnected()) {
      const { chromium } = await import('playwright');
      this.browser = await chromium.launch({
        headless: config.browser.headless,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-blink-features=AutomationControlled',
        ],
      });
    }
    return this.browser;
  }

  protected async getContext(connectionId: string): Promise<BrowserContext> {
    const browser = await this.getBrowser();

    const cookieKey = `ats:browser:cookies:${connectionId}`;
    const cachedCookies = await redis.get(cookieKey);

    this.context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      viewport: { width: 1920, height: 1080 },
      locale: 'en-US',
      timezoneId: 'America/New_York',
    });

    if (cachedCookies) {
      try {
        await this.context.addCookies(JSON.parse(cachedCookies));
      } catch {
        // Stale cookies
      }
    }

    return this.context;
  }

  protected async getPage(connectionId: string): Promise<Page> {
    const context = await this.getContext(connectionId);
    const page = await context.newPage();

    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      (window as any).chrome = { runtime: {} };
    });

    return page;
  }

  protected async saveCookies(connectionId: string): Promise<void> {
    if (!this.context) return;
    const cookies = await this.context.cookies();
    const cookieKey = `ats:browser:cookies:${connectionId}`;
    await redis.set(cookieKey, JSON.stringify(cookies), 'EX', config.browser.sessionTtl);
  }

  protected async humanLikeType(page: Page, selector: string, text: string): Promise<void> {
    await page.click(selector);
    for (const char of text) {
      await page.keyboard.type(char, { delay: 30 + Math.random() * 70 });
    }
  }

  protected async randomDelay(min = 500, max = 2000): Promise<void> {
    const delay = min + Math.random() * (max - min);
    await new Promise((r) => setTimeout(r, delay));
  }

  protected async screenshotOnError(page: Page, connectionId: string, error: string): Promise<string | null> {
    try {
      const buffer = await page.screenshot({ fullPage: true });
      const key = `ats:browser:screenshot:${connectionId}:${Date.now()}`;
      await redis.set(key, buffer.toString('base64'), 'EX', 3600);
      return key;
    } catch {
      return null;
    }
  }

  /**
   * Get an AgentBrowserSession as fallback when Playwright fails.
   */
  protected getAgentBrowserSession(connectionId: string): AgentBrowserSession {
    return new AgentBrowserSession(connectionId);
  }

  async cleanup(): Promise<void> {
    if (this.context) await this.context.close().catch(() => {});
    if (this.browser) await this.browser.close().catch(() => {});
    this.context = null;
    this.browser = null;
  }
}
