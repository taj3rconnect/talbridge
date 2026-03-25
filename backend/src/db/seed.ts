import { db, schema } from './index.js';

async function seed() {
  console.log('Seeding database...');

  // Seed JobDiva provider
  await db.insert(schema.providers).values([
    {
      id: 'jobdiva',
      displayName: 'JobDiva',
      website: 'https://www.jobdiva.com',
      category: 'ats',
      tracks: {
        api: {
          credential_fields: [
            { key: 'client_id', label: 'Client ID', type: 'string', required: true },
            { key: 'username', label: 'API Username', type: 'string', required: true },
            { key: 'password', label: 'API Password', type: 'password', required: true },
          ],
        },
        browser: {
          credential_fields: [
            { key: 'login_url', label: 'Login URL', type: 'string', required: true, default: 'https://www.jobdiva.com/' },
            { key: 'username', label: 'Login Email', type: 'string', required: true },
            { key: 'password', label: 'Login Password', type: 'password', required: true },
          ],
        },
      },
      defaultTrack: 'api',
    },
  ]).onConflictDoNothing();

  // Create default organization
  const [org] = await db.insert(schema.organizations).values({
    name: 'TalBridge Demo',
    slug: 'demo',
  }).onConflictDoNothing().returning();

  if (org) {
    console.log(`Created organization: ${org.name} (${org.id})`);
  }

  console.log('Seeding complete.');
  process.exit(0);
}

seed().catch(console.error);
