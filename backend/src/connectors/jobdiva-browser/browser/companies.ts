import type { Page } from 'playwright';
import { SELECTORS } from './selectors.js';
import type { UnifiedCompany } from '../../../core/types.js';

export async function scrapeCompanyList(page: Page, searchQuery?: string): Promise<UnifiedCompany[]> {
  await page.goto(page.url().replace(/\/[^/]*$/, '/companies'), { waitUntil: 'networkidle' });
  await page.waitForSelector(SELECTORS.companyList.table, { timeout: 15000 }).catch(() => {});

  if (searchQuery) {
    const searchBox = await page.$(SELECTORS.companyList.searchBox);
    if (searchBox) {
      await searchBox.fill(searchQuery);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2000);
    }
  }

  const rows = await page.$$(SELECTORS.companyList.rows);
  const companies: UnifiedCompany[] = [];

  for (const row of rows) {
    try {
      const nameEl = await row.$(SELECTORS.companyList.fields.name);
      const phoneEl = await row.$(SELECTORS.companyList.fields.phone);
      const cityEl = await row.$(SELECTORS.companyList.fields.city);
      const linkEl = await row.$(SELECTORS.companyList.fields.link);

      const name = await nameEl?.textContent() || '';
      const phone = await phoneEl?.textContent() || '';
      const city = await cityEl?.textContent() || '';
      const href = await linkEl?.getAttribute('href') || '';
      const remoteId = href.match(/(\d+)/)?.[1] || String(companies.length);

      companies.push({
        remote_id: remoteId,
        provider: 'jobdiva',
        name: name.trim(),
        phone: phone.trim() || null,
        address: city.trim() ? { city: city.trim() } : null,
        remote_data: { scraped: true, source_url: href },
      });
    } catch {
      // Skip
    }
  }

  return companies;
}
