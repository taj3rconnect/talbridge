import type { Page } from 'playwright';
import { SELECTORS } from './selectors.js';
import type { UnifiedActivity } from '../../../core/types.js';

export async function scrapeActivities(page: Page): Promise<UnifiedActivity[]> {
  const sel = SELECTORS.activities;

  // Click notes tab if exists
  const notesTab = await page.$(sel.notesTab);
  if (notesTab) {
    await notesTab.click();
    await page.waitForTimeout(1000);
  }

  const noteItems = await page.$$(sel.noteItem);
  const activities: UnifiedActivity[] = [];

  for (const item of noteItems) {
    try {
      const body = await (await item.$(sel.noteBody))?.textContent() || '';
      const author = await (await item.$(sel.noteAuthor))?.textContent() || '';
      const date = await (await item.$(sel.noteDate))?.textContent() || '';

      activities.push({
        provider: 'jobdiva',
        type: 'NOTE',
        body: body.trim() || null,
        subject: null,
        user_id: author.trim() || null,
        created_at: date.trim() || new Date().toISOString(),
        remote_data: { scraped: true },
      });
    } catch {
      // Skip
    }
  }

  return activities;
}

export async function createNote(page: Page, candidateUrl: string, note: string): Promise<void> {
  await page.goto(candidateUrl, { waitUntil: 'networkidle' });

  const sel = SELECTORS.activities;

  // Click notes tab
  const notesTab = await page.$(sel.notesTab);
  if (notesTab) await notesTab.click();

  // Click add note button
  await page.click(sel.addNoteButton);
  await page.waitForTimeout(500);

  // Fill note
  const textarea = await page.$(sel.noteTextArea);
  if (textarea) await textarea.fill(note);

  // Save
  await page.click(sel.saveButton);
  await page.waitForTimeout(1000);
}
