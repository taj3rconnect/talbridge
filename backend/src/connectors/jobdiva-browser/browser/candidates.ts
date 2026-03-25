import type { Page } from 'playwright';
import { SELECTORS } from './selectors.js';
import type { UnifiedCandidate } from '../../../core/types.js';

export async function scrapeCandidateList(page: Page, searchQuery?: string): Promise<UnifiedCandidate[]> {
  // Navigate to candidates page
  const navTab = await page.$(SELECTORS.candidateList.navTab);
  if (navTab) await navTab.click();
  else await page.goto(page.url().replace(/\/[^/]*$/, '/candidates'), { waitUntil: 'networkidle' });

  await page.waitForSelector(SELECTORS.candidateList.table, { timeout: 15000 }).catch(() => {});

  // Search if query provided
  if (searchQuery) {
    const searchBox = await page.$(SELECTORS.candidateList.searchBox);
    if (searchBox) {
      await searchBox.fill(searchQuery);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2000);
    }
  }

  // Scrape rows
  const rows = await page.$$(SELECTORS.candidateList.rows);
  const candidates: UnifiedCandidate[] = [];

  for (const row of rows) {
    try {
      const nameEl = await row.$(SELECTORS.candidateList.fields.name);
      const emailEl = await row.$(SELECTORS.candidateList.fields.email);
      const phoneEl = await row.$(SELECTORS.candidateList.fields.phone);
      const titleEl = await row.$(SELECTORS.candidateList.fields.title);
      const linkEl = await row.$(SELECTORS.candidateList.fields.link);

      const name = await nameEl?.textContent() || '';
      const [firstName, ...lastParts] = name.trim().split(' ');
      const lastName = lastParts.join(' ');
      const email = await emailEl?.textContent() || '';
      const phone = await phoneEl?.textContent() || '';
      const title = await titleEl?.textContent() || '';
      const href = await linkEl?.getAttribute('href') || '';

      // Extract ID from URL
      const remoteId = href.match(/(\d+)/)?.[1] || String(candidates.length);

      candidates.push({
        remote_id: remoteId,
        provider: 'jobdiva',
        first_name: firstName || '',
        last_name: lastName || '',
        email_addresses: email.trim() ? [{ value: email.trim(), type: 'work' }] : [],
        phone_numbers: phone.trim() ? [{ value: phone.trim(), type: 'unknown' }] : [],
        current_title: title.trim() || null,
        skills: [],
        remote_data: { scraped: true, source_url: href },
      });
    } catch {
      // Skip malformed rows
    }
  }

  return candidates;
}

export async function scrapeCandidateDetail(page: Page, url: string): Promise<UnifiedCandidate | null> {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });

  const sel = SELECTORS.candidateDetail;

  const getText = async (selector: string): Promise<string> => {
    const el = await page.$(selector);
    if (!el) return '';
    const input = await el.$('input, textarea');
    if (input) return (await input.inputValue()) || '';
    return (await el.textContent())?.trim() || '';
  };

  const firstName = await getText(sel.firstName);
  const lastName = await getText(sel.lastName);
  if (!firstName && !lastName) return null;

  const remoteId = url.match(/(\d+)/)?.[1] || '0';

  return {
    remote_id: remoteId,
    provider: 'jobdiva',
    first_name: firstName,
    last_name: lastName,
    email_addresses: (await getText(sel.email)) ? [{ value: await getText(sel.email), type: 'work' }] : [],
    phone_numbers: [
      ...(await getText(sel.homePhone)) ? [{ value: await getText(sel.homePhone), type: 'home' as const }] : [],
      ...(await getText(sel.cellPhone)) ? [{ value: await getText(sel.cellPhone), type: 'mobile' as const }] : [],
      ...(await getText(sel.workPhone)) ? [{ value: await getText(sel.workPhone), type: 'work' as const }] : [],
    ],
    current_title: (await getText(sel.title)) || null,
    current_company: (await getText(sel.company)) || null,
    skills: (await getText(sel.skills)).split(',').map((s) => s.trim()).filter(Boolean),
    address: {
      city: (await getText(sel.city)) || undefined,
      state: (await getText(sel.state)) || undefined,
      country: (await getText(sel.country)) || undefined,
      postal_code: (await getText(sel.zip)) || undefined,
    },
    remote_data: { scraped: true, source_url: url },
  };
}
