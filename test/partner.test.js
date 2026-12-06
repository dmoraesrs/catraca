const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, Client, ORG_A, query, createEvent, createPublishedEvent } = require('./helpers');
const { toLocalInput } = require('../src/views');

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

const withKey = (key = KEY) => ({ headers: { 'x-api-key': key } });
const listEvents = async () => JSON.parse((await api.get('/api/partner/events', withKey())).text);
const findListed = async (id) => (await listEvents()).find((e) => e.id === id);

test('tres_rotas_respondem_401_sem_chave_e_com_chave_errada', async () => {
  const id = await createPublishedEvent(orgA);
  const calls = [
    (opts) => api.request('GET', '/api/partner/events', opts),
    (opts) => api.request('POST', `/api/partner/events/${id}/purchases`, {
      ...opts, json: { buyerEmail: 't1@example.com', cardNumber: '4000000000000001' },
    }),
    (opts) => api.request('GET', '/api/partner/tickets/tkt_inexistente', opts),
  ];
  for (const call of calls) {
    for (const opts of [{}, withKey('errada'), withKey(`${KEY}x`), withKey('')]) {
      const res = await call(opts);
      assert.equal(res.status, 401);
      assert.equal(res.text, '{"error":"unauthorized"}');
    }
  }
  const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [id]);
  assert.equal(rows[0].n, 0);
});

test('lista_so_publicados_com_vagas_e_preco_atual', async () => {
  const published = await createPublishedEvent(orgA, { name: 'Publicado API', capacity: '2', price: '100,00', startsAt: '2030-01-15T21:00' });
  const draft = await createEvent(orgA, { name: 'Rascunho API' });
  const cancelled = await createPublishedEvent(orgA, { name: 'Cancelado API' });
  await query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [cancelled]);

  const res = await api.get('/api/partner/events', withKey());
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  const list = JSON.parse(res.text);
  assert.ok(Array.isArray(list));
  assert.deepEqual(list.find((e) => e.id === published), {
    id: published, name: 'Publicado API', startsAt: '2030-01-15T21:00:00-03:00', priceCents: 10000, availableSeats: 2,
  });
  assert.equal(list.find((e) => e.id === draft), undefined);
  assert.equal(list.find((e) => e.id === cancelled), undefined);

  const form = (await query('SELECT * FROM events WHERE id = $1', [published])).rows[0];
  const edit = await orgA.post(`/org/events/${published}`, {
    name: form.name, venue: form.venue, startsAt: toLocalInput(form.starts_at), capacity: '2', price: '150,00',
  });
  assert.equal(edit.status, 200);
  await query(
    `INSERT INTO tickets (id, event_id, code, channel, buyer_email, price_cents, status, gateway_outcome, gateway_due_at)
     VALUES ('tkt_listagem01', $1, 'LISTA001', 'api', 'fixture@example.com', 15000, 'pending', 'decline', now() + interval '1 day')`,
    [published],
  );
  const after = await findListed(published);
  assert.equal(after.priceCents, 15000);
  assert.equal(after.availableSeats, 1);
});
