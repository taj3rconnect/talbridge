import { execFile as execFileCb } from 'child_process';
import { promisify } from 'util';
import { redis } from '../../utils/redis.js';
import { config } from '../../config.js';

const execFile = promisify(execFileCb);

/**
 * Agent-browser wrapper — fallback when Playwright fails.
 * Uses Vercel's agent-browser CLI (Rust-based headless Chrome).
 * https://github.com/vercel-labs/agent-browser
 *
 * Security: uses execFile with array args (no shell injection).
 */
export class AgentBrowserSession {
  private connectionId: string;
  private started = false;

  constructor(connectionId: string) {
    this.connectionId = connectionId;
  }

  private async run(command: string, args: string[] = [], timeout = 30000): Promise<string> {
    try {
      const { stdout } = await execFile('agent-browser', [command, ...args], {
        timeout,
        env: { ...process.env, NO_COLOR: '1' },
      });
      return stdout.trim();
    } catch (err: any) {
      const msg = err.stderr || err.message || 'agent-browser command failed';
      throw new Error(`agent-browser ${command}: ${msg}`);
    }
  }

  async open(url: string): Promise<void> {
    await this.run('open', [url]);
    this.started = true;
  }

  async snapshot(): Promise<string> {
    return this.run('snapshot');
  }

  async snapshotInteractive(): Promise<string> {
    return this.run('snapshot', ['-i']);
  }

  async click(selector: string): Promise<void> {
    await this.run('click', [selector]);
  }

  async fill(selector: string, value: string): Promise<void> {
    await this.run('fill', [selector, value]);
  }

  async type(text: string): Promise<void> {
    await this.run('type', [text]);
  }

  async press(key: string): Promise<void> {
    await this.run('press', [key]);
  }

  async getText(selector?: string): Promise<string> {
    const args = selector ? ['text', selector] : ['text'];
    return this.run('get', args);
  }

  async getUrl(): Promise<string> {
    return this.run('get', ['url']);
  }

  async evalJs(js: string): Promise<string> {
    return this.run('eval', [js]);
  }

  async screenshot(path: string): Promise<void> {
    await this.run('screenshot', [path]);
  }

  async wait(selector: string, timeout = 15000): Promise<void> {
    await this.run('wait', [selector], timeout + 5000);
  }

  async isVisible(selector: string): Promise<boolean> {
    try {
      const result = await this.run('is', ['visible', selector]);
      return result.includes('true');
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    if (this.started) {
      try {
        await this.run('close', [], 5000);
      } catch {
        // Already closed
      }
      this.started = false;
    }
  }

  /**
   * Login to a site by filling form fields and clicking submit.
   * Returns the snapshot after login for verification.
   */
  async login(
    url: string,
    fields: { selector: string; value: string }[],
    submitSelector: string,
  ): Promise<string> {
    await this.open(url);
    await new Promise(r => setTimeout(r, 2000));

    for (const field of fields) {
      await this.fill(field.selector, field.value);
      await new Promise(r => setTimeout(r, 300));
    }

    await this.click(submitSelector);
    await new Promise(r => setTimeout(r, 3000));

    return this.snapshot();
  }

  /**
   * Save cookies/session state to Redis for reuse.
   */
  async saveCookies(): Promise<void> {
    try {
      const cookies = await this.evalJs('JSON.stringify(document.cookie)');
      const key = `ats:agentbrowser:cookies:${this.connectionId}`;
      await redis.set(key, cookies, 'EX', config.browser.sessionTtl);
    } catch {
      // Non-critical
    }
  }

  /**
   * Extract structured data from the current page using JS evaluation.
   */
  async extractData<T>(extractorJs: string): Promise<T> {
    const raw = await this.evalJs(extractorJs);
    return JSON.parse(raw) as T;
  }
}

/**
 * Check if agent-browser CLI is available on the system.
 */
export async function isAgentBrowserAvailable(): Promise<boolean> {
  try {
    await execFile('agent-browser', ['--version'], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}
