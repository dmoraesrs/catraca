const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startApp, Client, ORG_A, PARTICIPANT, query, sleep, createEvent, createPublishedEvent, insertTicket,
} = require('./helpers');
const { purchaseTicket } = require('../src/purchase');
const { decide } = require('../src/gateway');

// Nos testes, GATEWAY_DELAY_SCALE=0.02: rápido = 40 a 90 ms; lento = 600 a 800 ms.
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

const buy = (client, eventId, cardNumber) => client.post(`/events/${eventId}/purchase`, { cardNumber });
const statuses = async (eventId) => (await query('SELECT status FROM tickets WHERE event_id = $1 ORDER BY created_at', [eventId])).rows.map((r) => r.status);
const seatsOnShowcase = (html, eventId) => {
  const card = html.split('<article').find((c) => c.includes(`data-event-id="${eventId}"`)) || '';
  return { card, seats: Number((card.match(/data-available>(\d+)</) || [])[1]) };
};

test('gateway_decide_pelo_final_do_cartao', () => {
  assert.equal(decide('4000000000000001').outcome, 'approve');
  assert.equal(decide('4000000000000002').outcome, 'decline');
  assert.equal(decide('4000000000000003').outcome, 'approve');
  assert.equal(decide('4000000000000004').outcome, 'decline');
  assert.equal(decide('4000000000000009').outcome, 'decline');
});

test('compra_nasce_pendente', async () => {
  const id = await createPublishedEvent(orgA);
  const res = await buy(participant, id, '4000000000000004');
  assert.equal(res.status, 302);
  assert.equal(res.location, '/me/tickets');
  assert.deepEqual(await statuses(id), ['pending']);
  assert.match((await participant.get('/me/tickets')).text, /pendente/);
});

test('cartao_0001_confirma', async () => {
  const id = await createPublishedEvent(orgA);
  await buy(participant, id, '4000000000000001');
  await sleep(600);
  assert.deepEqual(await statuses(id), ['confirmed']);
  assert.match((await participant.get('/me/tickets')).text, /confirmado/);
});

test('cartao_0002_recusa_e_libera_vaga', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '1' });
  await buy(participant, id, '4000000000000002');
  await sleep(600);
  assert.deepEqual(await statuses(id), ['declined']);
  assert.equal(seatsOnShowcase((await participant.get('/')).text, id).seats, 1);
});

test('pendente_ocupa_vaga_ate_a_resposta', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '1' });
  await buy(participant, id, '4000000000000004');
  const during = seatsOnShowcase((await participant.get('/')).text, id);
  assert.equal(during.seats, 0);
  assert.match(during.card, /Ingressos esgotados/);
  await sleep(1200);
  assert.deepEqual(await statuses(id), ['declined']);
  assert.equal(seatsOnShowcase((await participant.get('/')).text, id).seats, 1);
});

test('vitrine_mostra_esgotado_sem_vaga', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '1' });
  await insertTicket(id, 'confirmed');
  const { card } = seatsOnShowcase((await participant.get('/')).text, id);
  assert.match(card, /Ingressos esgotados/);
  assert.doesNotMatch(card, />Comprar</);
  const res = await buy(participant, id, '4000000000000001');
  assert.equal(res.status, 409);
  assert.match(res.text, /Ingressos esgotados/);
});

test('trinta_compras_simultaneas_criam_exatamente_cinco', async () => {
  for (let round = 1; round <= 3; round += 1) {
    const id = await createPublishedEvent(orgA, { capacity: '5', name: `Rajada ${round}` });
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => purchaseTicket({
      eventId: id, channel: 'api', buyerEmail: `carga${i}@example.com`, cardNumber: '4000000000000001',
    })));
    assert.equal(results.filter((r) => r.ok).length, 5, `rodada ${round}`);
    assert.equal(results.filter((r) => r.error === 'sold_out').length, 25, `rodada ${round}`);
    const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [id]);
    assert.equal(rows[0].n, 5);
  }
});

test('meus_ingressos_mostra_so_os_proprios', async () => {
  const id = await createPublishedEvent(orgA, { name: 'Show Próprio', capacity: '5' });
  const other = new Client(app.base);
  await other.post('/signup', { name: 'Bia', email: 'bia@example.com', password: 'segredo1' });
  await buy(participant, id, '4000000000000001');
  await buy(other, id, '4000000000000001');
  const codes = (await query("SELECT t.code, u.email FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.event_id = $1", [id])).rows;
  const mine = codes.find((c) => c.email === PARTICIPANT).code;
  const theirs = codes.find((c) => c.email === 'bia@example.com').code;
  assert.match(mine, /^[A-Z0-9]{8}$/);
  assert.notEqual(mine, theirs);
  const html = (await participant.get('/me/tickets')).text;
  assert.match(html, /Show Próprio/);
  assert.ok(html.includes(mine));
  assert.ok(!html.includes(theirs));
});

test('cartao_sem_16_digitos_nao_cria_ingresso', async () => {
  const id = await createPublishedEvent(orgA);
  for (const card of ['123', '40000000000000011', '400000000000000a']) {
    const res = await buy(participant, id, card);
    assert.equal(res.status, 422);
    assert.match(res.text, /Número do cartão deve ter 16 dígitos/);
  }
  assert.deepEqual(await statuses(id), []);
});

test('conta_nova_compra_e_ve_ingresso', async () => {
  const id = await createPublishedEvent(orgA, { name: 'Meetup Novo' });
  const fresh = new Client(app.base);
  await fresh.post('/signup', { name: 'Caio', email: 'caio@example.com', password: 'segredo1' });
  assert.equal((await buy(fresh, id, '4000000000000001')).status, 302);
  assert.match((await fresh.get('/me/tickets')).text, /Meetup Novo/);
  const visitor = await buy(new Client(app.base), id, '4000000000000001');
  assert.equal(visitor.status, 302);
  assert.match(visitor.location, /^\/login/);
});

test('rascunho_fora_da_vitrine', async () => {
  const id = await createEvent(orgA, { name: 'Rascunho Oculto' });
  assert.doesNotMatch((await participant.get('/')).text, /Rascunho Oculto/);
  const res = await buy(participant, id, '4000000000000001');
  assert.equal(res.status, 404);
  assert.match(res.text, /Evento indisponível/);
  await orgA.post(`/org/events/${id}/publish`, {});
  assert.equal(seatsOnShowcase((await participant.get('/')).text, id).seats, 2);
});

test('preco_novo_nao_muda_ingresso_antigo', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '3', price: '100,00' });
  await buy(participant, id, '4000000000000001');
  const form = (await query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
  const edit = await orgA.post(`/org/events/${id}`, {
    name: form.name, venue: form.venue, startsAt: require('../src/views').toLocalInput(form.starts_at), capacity: '3', price: '150,00',
  });
  assert.equal(edit.status, 200);
  await buy(participant, id, '4000000000000001');
  const { rows } = await query('SELECT price_cents FROM tickets WHERE event_id = $1 ORDER BY created_at', [id]);
  assert.deepEqual(rows.map((r) => r.price_cents), [10000, 15000]);
});

test('pendente_bloqueia_reducao_de_lotacao', async () => {
  const id = await createPublishedEvent(orgA, { capacity: '2' });
  await buy(participant, id, '4000000000000004');
  await buy(participant, id, '4000000000000004');
  const form = (await query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
  const res = await orgA.post(`/org/events/${id}`, {
    name: form.name, venue: form.venue, startsAt: require('../src/views').toLocalInput(form.starts_at), capacity: '1', price: '100,00',
  });
  assert.equal(res.status, 422);
  assert.match(res.text, /Lotação não pode ser menor que as vagas ocupadas \(2\)/);
});
