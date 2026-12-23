import { openDB, sqlFile, explain } from '../server/db/postgres.mjs';
import { readState } from '../server/db/repository.mjs';
const db = openDB();
try {
  const results = await db.query(sqlFile('03_check.sql'));
  for (const r of results) console.table(r.rows);
  const state = await readState(db);
  console.log('VAS · филиалов в каталоге:', state.salons.filter((b) => !b.archived).length);
} catch (e) {
  console.error(explain(e));
  process.exitCode = 1;
} finally {
  await db.end();
}
