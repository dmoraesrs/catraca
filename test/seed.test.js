const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, query } = require('./helpers');
const { seed } = require('../src/seed');

let app;
test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); });

test('seed_roda_duas_vezes_sem_duplicar', async () => {
  await seed();
  await seed();
  const { rows } = await query('SELECT email, role FROM users ORDER BY email');
  assert.deepEqual(rows, [
    { email: 'org.a@catraca.test', role: 'organizer' },
    { email: 'org.b@catraca.test', role: 'organizer' },
    { email: 'participante@catraca.test', role: 'participant' },
  ]);
});
