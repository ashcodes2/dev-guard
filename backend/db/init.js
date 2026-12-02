import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool, closeDatabasePool } from '../src/config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function initDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await readFile(schemaPath, 'utf8');
  await pool.query(sql);
  console.log('[db] Schema applied successfully.');
}

initDatabase()
  .catch((error) => {
    console.error('[db] Failed to apply schema:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool();
  });
