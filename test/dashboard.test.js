const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startApp, Client, ORG_A, PARTICIPANT, query, sleep, createPublishedEvent, insertTicket,
} = require('./helpers');
const { toLocalInput } = require('../src/views');

// Nos testes, GATEWAY_DELAY_SCALE=0.02: o cartão final 0001 confirma em menos de 100 ms.
let app;
let orgA;
let participant;
test.before(async () => {
  app = await startApp();
  orgA = new Client(app.base);
  await orgA.login(ORG_A);
  participant = new Client(app.base);
  await participant.login(PARTICIPANT);
});
test.after(async () => { await app.stop(); });

const buy = (eventId, cardNumber = '4000000000000001') => participant.post(`/events/${eventId}/purchase`, { cardNumber });

async function panel(eventId) {
  const html = (await orgA.get(`/org/events/${eventId}`)).text;
  return Object.fromEntries([...html.matchAll(/data-metric="([a-z]+)">([^<]*)/g)].map((m) => [m[1], m[2]]));
}

async function editEvent(eventId, changes) {
  const e = (await query('SELECT * FROM events WHERE id = $1', [eventId])).rows[0];
  const res = await orgA.post(`/org/events/${eventId}`, {
    name: e.name, venue: e.venue, startsAt: toLocalInput(e.starts_at), capacity: String(e.capacity), price: '100,00', ...changes,
  });
  assert.equal(res.status, 200);
}

test('painel_conta_cada_status_e_receita_pelo_preco_da_compra', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '2', price: '100,00' });
  assert.deepEqual(await panel(id), {
    confirmed: '0', pending: '0', checkins: '0', available: '2', revenue: 'R$ 0,00', refunded: '0',
  });
  assert.equal((await buy(id)).status, 302);
  assert.equal((await buy(id)).status, 302);
  await sleep(600);
  await editEvent(id, { price: '150,00', capacity: '3' });
  assert.equal((await buy(id)).status, 302);
  await sleep(600);
  assert.deepEqual(await panel(id), {
    confirmed: '3', pending: '0', checkins: '0', available: '0', revenue: 'R$ 350,00', refunded: '0',
  });

  const { code } = (await query('SELECT code FROM tickets WHERE event_id = $1 LIMIT 1', [id])).rows[0];
  await orgA.post(`/org/events/${id}/checkin`, { code });
  const after = await panel(id);
  assert.equal(after.confirmed, '3');
  assert.equal(after.checkins, '1');
  assert.equal(after.revenue, 'R$ 350,00');

  const other = await createPublishedEvent(orgA, { capacity: '5', name: 'Todos os status' });
  await insertTicket(other, 'pending', 12000);
  await insertTicket(other, 'confirmed', 9950);
  await insertTicket(other, 'declined', 10000);
  await insertTicket(other, 'refunded', 10000);
  await insertTicket(other, 'refunded', 10000);
  await insertTicket(other, 'cancelled', 10000);
  assert.deepEqual(await panel(other), {
    confirmed: '1', pending: '1', checkins: '0', available: '3', revenue: 'R$ 99,50', refunded: '2',
  });
  const pending = (await query("SELECT code FROM tickets WHERE event_id = $1 AND status = 'pending'", [other])).rows[0];
  const res = await orgA.post(`/org/events/${other}/checkin`, { code: pending.code });
  assert.match(res.text, /Ingresso não confirmado/);
});

test('painel_desconta_pendente_das_vagas', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '2' });
  assert.equal((await buy(id, '4000000000000004')).status, 302);
  const numbers = await panel(id);
  assert.equal(numbers.pending, '1');
  assert.equal(numbers.available, '1');
  assert.equal(numbers.confirmed, '0');
  assert.equal(numbers.revenue, 'R$ 0,00');
});
