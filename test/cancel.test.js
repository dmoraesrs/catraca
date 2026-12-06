const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startApp, Client, ORG_A, query, sleep, createEvent, createPublishedEvent,
} = require('./helpers');
const { toLocalInput } = require('../src/views');

// GATEWAY_DELAY_SCALE=0.02 nos testes: rápido = 40 a 90 ms; lento (0003/0004) = 600 a 800 ms.
const KEY = 'catraca-parceiro-0001';
let app;
let orgA;
let api;
test.before(async () => {
  app = await startApp();
  orgA = new Client(app.base);
  await orgA.login(ORG_A);
  api = new Client(app.base);
});
test.after(async () => { await app.stop(); });

const withKey = { headers: { 'x-api-key': KEY } };
const buyApi = async (eventId, cardNumber, email = 't@example.com') => {
  const res = await api.request('POST', `/api/partner/events/${eventId}/purchases`, { ...withKey, json: { buyerEmail: email, cardNumber } });
  return { status: res.status, body: JSON.parse(res.text) };
};
const ticket = async (id) => JSON.parse((await api.get(`/api/partner/tickets/${id}`, withKey)).text);
const cancel = (id) => orgA.post(`/org/events/${id}/cancel`, {});
const metricsOf = (html) => Object.fromEntries([...html.matchAll(/data-metric="([a-z]+)">([^<]*)</g)].map((m) => [m[1], m[2]]));
const editForm = async (id, overrides = {}) => {
  const e = (await query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
  return { name: e.name, venue: e.venue, startsAt: toLocalInput(e.starts_at), capacity: String(e.capacity), price: '100,00', ...overrides };
};

test('so_publicado_pode_ser_cancelado', async () => {
  const id = await createEvent(orgA);
  const res = await cancel(id);
  assert.equal(res.status, 409);
  assert.match(res.text, /Só evento publicado pode ser cancelado/);
  assert.equal((await query('SELECT status FROM events WHERE id = $1', [id])).rows[0].status, 'draft');
});

test('cancelamento_e_irreversivel', async () => {
  const id = await createPublishedEvent(orgA);
  assert.equal((await cancel(id)).status, 302);
  const again = await cancel(id);
  assert.equal(again.status, 409);
  const republish = await orgA.post(`/org/events/${id}/publish`, {});
  assert.equal(republish.status, 409);
  assert.equal((await query('SELECT status FROM events WHERE id = $1', [id])).rows[0].status, 'cancelled');
});

test('confirmados_estornados_e_pendentes_cancelados', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '5' });
  const slow = await buyApi(id, '4000000000000003');
  const fast = await buyApi(id, '4000000000000001');
  await sleep(600);
  assert.equal((await ticket(fast.body.ticketId)).status, 'confirmed');
  assert.equal((await ticket(slow.body.ticketId)).status, 'pending');
  await cancel(id);
  assert.equal((await ticket(fast.body.ticketId)).status, 'refunded');
  assert.equal((await ticket(slow.body.ticketId)).status, 'cancelled');
});

test('resposta_tardia_do_gateway_nao_muda_cancelado', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '5' });
  const slow = await buyApi(id, '4000000000000003');
  await cancel(id);
  await sleep(1200);
  assert.equal((await ticket(slow.body.ticketId)).status, 'cancelled');
});

test('evento_cancelado_nao_edita_nem_republica', async () => {
  const id = await createPublishedEvent(orgA, { name: 'Antes' });
  await cancel(id);
  const html = (await orgA.get(`/org/events/${id}`)).text;
  assert.match(html, /Evento cancelado/);
  assert.doesNotMatch(html, /Editar evento/);
  assert.doesNotMatch(html, />Publicar</);
  assert.doesNotMatch(html, />Cancelar evento</);
  const edit = await orgA.post(`/org/events/${id}`, await editForm(id, { name: 'Depois' }));
  assert.equal(edit.status, 409);
  assert.match(edit.text, /Evento cancelado não pode ser alterado/);
  assert.equal((await query('SELECT name FROM events WHERE id = $1', [id])).rows[0].name, 'Antes');
});

test('cancelado_some_da_api_e_compra_da_404', async () => {
  const id = await createPublishedEvent(orgA, { name: 'Show Cancelado' });
  await cancel(id);
  const listed = JSON.parse((await api.get('/api/partner/events', withKey)).text);
  assert.ok(!listed.some((e) => e.id === id));
  assert.doesNotMatch((await new Client(app.base).get('/')).text, /Show Cancelado/);
  const res = await buyApi(id, '4000000000000001');
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: 'event_not_available' });
});

test('painel_e_checkin_depois_do_cancelamento', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '5' });
  const a = await buyApi(id, '4000000000000001', 'a@example.com');
  const b = await buyApi(id, '4000000000000001', 'b@example.com');
  await sleep(600);
  const checked = await orgA.post(`/org/events/${id}/checkin`, { code: a.body.code });
  assert.match(checked.text, /Entrada liberada/);
  const before = metricsOf((await orgA.get(`/org/events/${id}`)).text);
  assert.equal(before.confirmed, '2');
  assert.equal(before.checkins, '1');
  await cancel(id);
  const html = (await orgA.get(`/org/events/${id}`)).text;
  assert.deepEqual(metricsOf(html), {
    confirmed: '0', pending: '0', checkins: '0', available: '0', revenue: 'R$ 0,00', refunded: '2',
  });
  assert.doesNotMatch(html, /name="code"/);
  const res = await orgA.post(`/org/events/${id}/checkin`, { code: b.body.code });
  assert.match(res.text, /Evento cancelado/);
  assert.equal((await ticket(a.body.ticketId)).status, 'refunded');
  assert.equal((await ticket(b.body.ticketId)).status, 'refunded');
});
