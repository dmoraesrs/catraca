const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startApp, Client, ORG_A, PARTICIPANT, query, sleep, createEvent, createPublishedEvent, insertTicket,
} = require('./helpers');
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
const VALID = { buyerEmail: 't1@example.com', cardNumber: '4000000000000001' };
const purchase = (eventId, json = VALID) => api.request('POST', `/api/partner/events/${eventId}/purchases`, { ...withKey(), json });
const getTicket = async (ticketId) => {
  const res = await api.get(`/api/partner/tickets/${ticketId}`, withKey());
  return { status: res.status, body: JSON.parse(res.text) };
};
const ticketCount = async (eventId) => (await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [eventId])).rows[0].n;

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

test('compra_responde_202_pending', async () => {
  const id = await createPublishedEvent(orgA);
  const res = await purchase(id);
  assert.equal(res.status, 202);
  const body = JSON.parse(res.text);
  assert.deepEqual(Object.keys(body).sort(), ['code', 'status', 'ticketId']);
  assert.match(body.ticketId, /^tkt_/);
  assert.match(body.code, /^[A-Z0-9]{8}$/);
  assert.equal(body.status, 'pending');
  const { rows } = await query('SELECT channel, user_id, buyer_email, status, price_cents FROM tickets WHERE id = $1', [body.ticketId]);
  assert.deepEqual(rows[0], { channel: 'api', user_id: null, buyer_email: 't1@example.com', status: 'pending', price_cents: 10000 });
});

test('erros_da_compra_na_ordem_do_contrato', async () => {
  const id = await createPublishedEvent(orgA);
  const draft = await createEvent(orgA, { name: 'Rascunho Compra API' });
  const invalid = [
    { ...VALID, cardNumber: '123' },
    { ...VALID, buyerEmail: 'nao-e-email' },
    { cardNumber: VALID.cardNumber },
    { ...VALID, cardNumber: 4000000000000001 },
    [],
    '{"buyerEmail":"t1@example.com",',
  ];
  for (const json of invalid) {
    const res = await purchase(id, json);
    assert.equal(res.status, 422, JSON.stringify(json));
    assert.equal(res.text, '{"error":"invalid_request"}');
  }
  const noBody = await api.request('POST', `/api/partner/events/${id}/purchases`, withKey());
  assert.equal(noBody.status, 422);
  assert.equal(noBody.text, '{"error":"invalid_request"}');
  assert.equal(await ticketCount(id), 0);

  for (const eventId of [draft, 'evt_inexistente']) {
    const res = await purchase(eventId);
    assert.equal(res.status, 404);
    assert.equal(res.text, '{"error":"event_not_available"}');
  }
  const invalidAndMissing = await purchase('evt_inexistente', { ...VALID, cardNumber: '123' });
  assert.equal(invalidAndMissing.status, 422);
  assert.equal(invalidAndMissing.text, '{"error":"invalid_request"}');

  const full = await createPublishedEvent(orgA, { capacity: '1' });
  await insertTicket(full, 'confirmed');
  const soldOut = await purchase(full);
  assert.equal(soldOut.status, 409);
  assert.equal(soldOut.text, '{"error":"sold_out"}');
  assert.equal(await ticketCount(full), 1);
});

test('consulta_ingresso_e_404_quando_nao_existe', async () => {
  const id = await createPublishedEvent(orgA);
  const bought = JSON.parse((await purchase(id, { ...VALID, cardNumber: '4000000000000004' })).text);
  const found = await getTicket(bought.ticketId);
  assert.equal(found.status, 200);
  assert.deepEqual(found.body, { ticketId: bought.ticketId, code: bought.code, eventId: id, status: 'pending', checkedIn: false });

  const participant = new Client(app.base);
  await participant.login(PARTICIPANT);
  await participant.post(`/events/${id}/purchase`, { cardNumber: '4000000000000004' });
  const web = (await query("SELECT id, code FROM tickets WHERE event_id = $1 AND channel = 'web'", [id])).rows[0];
  await query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [web.id]);
  const webTicket = await getTicket(web.id);
  assert.equal(webTicket.status, 200);
  assert.deepEqual(webTicket.body, { ticketId: web.id, code: web.code, eventId: id, status: 'pending', checkedIn: true });

  const missing = await api.get('/api/partner/tickets/tkt_inexistente', withKey());
  assert.equal(missing.status, 404);
  assert.equal(missing.text, '{"error":"ticket_not_found"}');
});

// Nos testes, GATEWAY_DELAY_SCALE=0.02: final 0001 responde em 40 a 90 ms; final 0004 em 600 a 800 ms.
test('compra_api_0001_confirma', async () => {
  const id = await createPublishedEvent(orgA);
  const { ticketId } = JSON.parse((await purchase(id)).text);
  await sleep(600);
  const { body } = await getTicket(ticketId);
  assert.equal(body.status, 'confirmed');
});

test('compra_api_0004_recusa_e_libera', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '1' });
  const { ticketId } = JSON.parse((await purchase(id, { ...VALID, cardNumber: '4000000000000004' })).text);
  assert.equal((await findListed(id)).availableSeats, 0);
  assert.equal((await getTicket(ticketId)).body.status, 'pending');
  await sleep(1200);
  assert.equal((await getTicket(ticketId)).body.status, 'declined');
  assert.equal((await findListed(id)).availableSeats, 1);
});

test('trinta_compras_api_simultaneas_dao_5_202_e_25_409', async () => {
  for (let round = 1; round <= 2; round += 1) {
    const id = await createPublishedEvent(orgA, { capacity: '5', name: `Rajada API ${round}` });
    const responses = await Promise.all(Array.from({ length: 30 }, (_, i) => purchase(id, {
      buyerEmail: `carga${i}@example.com`, cardNumber: '4000000000000001',
    })));
    const codes = responses.map((r) => r.status);
    assert.equal(codes.filter((c) => c === 202).length, 5, `rodada ${round}: ${codes}`);
    assert.equal(codes.filter((c) => c === 409).length, 25, `rodada ${round}: ${codes}`);
    assert.equal(await ticketCount(id), 5);
  }
});

test('api_esgota_e_vitrine_mostra_esgotado', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '1', name: 'Esgota pela API' });
  assert.equal((await purchase(id)).status, 202);
  const participant = new Client(app.base);
  await participant.login(PARTICIPANT);
  const html = (await participant.get('/')).text;
  const card = html.split('<article').find((c) => c.includes(`data-event-id="${id}"`)) || '';
  assert.match(card, /Ingressos esgotados/);
  assert.match(card, /data-available>0</);
  assert.doesNotMatch(card, />Comprar</);
  assert.equal((await findListed(id)).availableSeats, 0);
});
