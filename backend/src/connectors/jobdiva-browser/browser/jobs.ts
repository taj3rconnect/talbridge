import type { Page } from 'playwright';
import { SELECTORS } from './selectors.js';
import type { UnifiedJob } from '../../../core/types.js';

export async function scrapeJobList(page: Page, searchQuery?: string): Promise<UnifiedJob[]> {
  const navTab = await page.$(SELECTORS.jobList.navTab);
  if (navTab) await navTab.click();
  else await page.goto(page.url().replace(/\/[^/]*$/, '/jobs'), { waitUntil: 'networkidle' });

  await page.waitForSelector(SELECTORS.jobList.table, { timeout: 15000 }).catch(() => {});

  if (searchQuery) {
    const searchBox = await page.$(SELECTORS.jobList.searchBox);
    if (searchBox) {
      await searchBox.fill(searchQuery);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2000);
    }
  }

  const rows = await page.$$(SELECTORS.jobList.rows);
  const jobs: UnifiedJob[] = [];

  for (const row of rows) {
    try {
      const titleEl = await row.$(SELECTORS.jobList.fields.title);
      const jobIdEl = await row.$(SELECTORS.jobList.fields.jobId);
      const companyEl = await row.$(SELECTORS.jobList.fields.company);
      const statusEl = await row.$(SELECTORS.jobList.fields.status);
      const locationEl = await row.$(SELECTORS.jobList.fields.location);
      const linkEl = await row.$(SELECTORS.jobList.fields.link);

      const title = await titleEl?.textContent() || '';
      const jobId = await jobIdEl?.textContent() || '';
      const company = await companyEl?.textContent() || '';
      const status = await statusEl?.textContent() || '';
      const location = await locationEl?.textContent() || '';
      const href = await linkEl?.getAttribute('href') || '';

      const remoteId = href.match(/(\d+)/)?.[1] || jobId.trim() || String(jobs.length);
      const [city, state] = location.split(',').map((s) => s.trim());

      jobs.push({
        remote_id: remoteId,
        provider: 'jobdiva',
        title: title.trim(),
        code: jobId.trim() || undefined,
        status: status.trim().toUpperCase() || 'UNKNOWN',
        company_name: company.trim() || null,
        locations: city || state ? [{ city, state }] : [],
        skills: [],
        remote_data: { scraped: true, source_url: href },
      });
    } catch {
      // Skip malformed rows
    }
  }

  return jobs;
}

export async function scrapeJobDetail(page: Page, url: string): Promise<UnifiedJob | null> {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });

  const sel = SELECTORS.jobDetail;

  const getText = async (selector: string): Promise<string> => {
    const el = await page.$(selector);
    if (!el) return '';
    const input = await el.$('input, textarea');
    if (input) return (await input.inputValue()) || '';
    return (await el.textContent())?.trim() || '';
  };

  const title = await getText(sel.title);
  if (!title) return null;

  const remoteId = (await getText(sel.jobId)) || url.match(/(\d+)/)?.[1] || '0';

  return {
    remote_id: remoteId,
    provider: 'jobdiva',
    title,
    code: remoteId,
    description: await getText(sel.description) || null,
    status: (await getText(sel.status)).toUpperCase() || 'UNKNOWN',
    type: (await getText(sel.type)) || null,
    company_name: (await getText(sel.company)) || null,
    locations: [{
      city: (await getText(sel.city)) || undefined,
      state: (await getText(sel.state)) || undefined,
    }],
    skills: (await getText(sel.skills)).split(',').map((s) => s.trim()).filter(Boolean),
    remote_data: { scraped: true, source_url: url },
  };
}
