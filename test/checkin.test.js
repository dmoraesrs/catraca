const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startApp, Client, ORG_A, ORG_B, query, createPublishedEvent, insertTicket,
} = require('./helpers');
const { checkinMessage } = require('../src/checkin');

let app;
let orgA;
let orgB;
test.before(async () => {
  app = await startApp();
  orgA = new Client(app.base);
  await orgA.login(ORG_A);
  orgB = new Client(app.base);
  await orgB.login(ORG_B);
});
test.after(async () => { await app.stop(); });

const INVALID = 'Ingresso inválido para este evento';
const checkin = (client, eventId, code) => client.post(`/org/events/${eventId}/checkin`, { code });
const flash = (html) => (html.match(/<p class="msg[^"]*" role="status">([^<]*)<\/p>/) || [])[1];

test('mensagens_de_r10_na_ordem', async () => {
  const published = { id: 'evt_a', status: 'published' };
  const cancelled = { id: 'evt_a', status: 'cancelled' };
  const ticket = (status, checkedIn = null) => ({ event_id: 'evt_a', status, checked_in_at: checkedIn });
  assert.equal(checkinMessage(cancelled, null).text, INVALID);
  assert.equal(checkinMessage(cancelled, { ...ticket('confirmed'), event_id: 'evt_b' }).text, INVALID);
  assert.equal(checkinMessage(cancelled, ticket('pending')).text, 'Evento cancelado');
  assert.equal(checkinMessage(cancelled, ticket('refunded', new Date())).text, 'Evento cancelado');
  assert.equal(checkinMessage(published, ticket('pending')).text, 'Ingresso não confirmado');
  assert.equal(checkinMessage(published, ticket('declined')).text, 'Ingresso não confirmado');
  assert.equal(checkinMessage(published, ticket('confirmed', new Date())).text, 'Ingresso já utilizado');
  assert.equal(checkinMessage(published, ticket('confirmed')).text, 'Entrada liberada');

  const id = await createPublishedEvent(orgA);
  const c1 = await insertTicket(id, 'confirmed');
  const c2 = await insertTicket(id, 'pending');
  const responses = [];
  for (const code of [c1.code, c2.code, 'ZZZZZZZZ']) responses.push(await checkin(orgA, id, code));
  assert.deepEqual(responses.map((r) => r.status), [200, 200, 200]);
  assert.deepEqual(responses.map((r) => flash(r.text)), ['Entrada liberada', 'Ingresso não confirmado', INVALID]);
  assert.match(responses[0].text, /name="code"/);

  const other = await createPublishedEvent(orgA, { name: 'Evento Cancelado' });
  const c3 = await insertTicket(other, 'confirmed');
  await query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [other]);
  assert.equal(flash((await checkin(orgA, other, c3.code)).text), 'Evento cancelado');
  const { rows } = await query('SELECT checked_in_at FROM tickets WHERE id = $1', [c3.id]);
  assert.equal(rows[0].checked_in_at, null);
});

test('segundo_checkin_e_ja_utilizado', async () => {
  const id = await createPublishedEvent(orgA);
  const c1 = await insertTicket(id, 'confirmed');
  assert.equal(flash((await checkin(orgA, id, `  ${c1.code.toLowerCase()} `)).text), 'Entrada liberada');
  const first = (await query('SELECT checked_in_at FROM tickets WHERE id = $1', [c1.id])).rows[0].checked_in_at;
  assert.ok(first instanceof Date);
  assert.equal(flash((await checkin(orgA, id, c1.code)).text), 'Ingresso já utilizado');
  assert.equal(flash((await checkin(orgA, id, c1.code.toLowerCase())).text), 'Ingresso já utilizado');
  const after = (await query('SELECT checked_in_at FROM tickets WHERE id = $1', [c1.id])).rows[0].checked_in_at;
  assert.equal(after.getTime(), first.getTime());
});

test('checkins_simultaneos_liberam_uma_vez', async () => {
  const id = await createPublishedEvent(orgA);
  const c1 = await insertTicket(id, 'confirmed');
  const results = await Promise.all(Array.from({ length: 5 }, () => checkin(orgA, id, c1.code)));
  const texts = results.map((r) => flash(r.text));
  assert.equal(texts.filter((t) => t === 'Entrada liberada').length, 1);
  assert.equal(texts.filter((t) => t === 'Ingresso já utilizado').length, 4);
});

test('codigo_de_outro_evento_e_invalido', async () => {
  const eventA = await createPublishedEvent(orgA);
  const eventB = await createPublishedEvent(orgB, { name: 'Evento de B' });
  const c3 = await insertTicket(eventB, 'confirmed');
  assert.equal(flash((await checkin(orgA, eventA, c3.code)).text), INVALID);
  const { rows } = await query('SELECT checked_in_at FROM tickets WHERE id = $1', [c3.id]);
  assert.equal(rows[0].checked_in_at, null);
});

test('organizador_b_nao_ve_painel_nem_faz_checkin_de_a', async () => {
  const id = await createPublishedEvent(orgA, { name: 'Segredo de A' });
  const c1 = await insertTicket(id, 'confirmed');
  const panel = async () => (await orgA.get(`/org/events/${id}`)).text.match(/data-metric="[a-z]+">[^<]*/g);
  const before = await panel();
  assert.equal(before.length, 6);
  const page = await orgB.get(`/org/events/${id}`);
  const post = await checkin(orgB, id, c1.code);
  for (const res of [page, post]) {
    assert.equal(res.status, 404);
    assert.doesNotMatch(res.text, /Segredo de A/);
    assert.ok(!res.text.includes(c1.code));
    assert.doesNotMatch(res.text, /data-metric/);
  }
  const { rows } = await query('SELECT checked_in_at FROM tickets WHERE id = $1', [c1.id]);
  assert.equal(rows[0].checked_in_at, null);
  assert.deepEqual(await panel(), before);
});
