const test = require('node:test');
const assert = require('node:assert/strict');
const {
  startApp, Client, ORG_A, ORG_B, PARTICIPANT, query, futureLocal, createEvent, insertTicket,
} = require('./helpers');

let app;
let orgA;
test.before(async () => {
  app = await startApp();
  orgA = new Client(app.base);
  await orgA.login(ORG_A);
});
test.after(async () => { await app.stop(); });

const valid = () => ({ name: 'Workshop', venue: 'Sala 2', startsAt: futureLocal(), capacity: '2', price: '100,00' });
const yesterday = () => futureLocal(-1);
const countEvents = async () => (await query('SELECT count(*)::int AS n FROM events')).rows[0].n;

test('recusa_evento_com_campos_invalidos', async () => {
  const before = await countEvents();
  const cases = [
    [{ name: '' }, 'Nome é obrigatório'],
    [{ venue: '' }, 'Local é obrigatório'],
    [{ capacity: '0' }, 'Lotação deve ser um inteiro maior ou igual a 1'],
    [{ capacity: '1.5' }, 'Lotação deve ser um inteiro maior ou igual a 1'],
    [{ price: '0' }, 'Preço deve ser maior que zero'],
    [{ price: '-5' }, 'Preço deve ser maior que zero'],
  ];
  for (const [override, msg] of cases) {
    const res = await orgA.post('/org/events', { ...valid(), ...override });
    assert.equal(res.status, 422, JSON.stringify(override));
    assert.match(res.text, new RegExp(msg));
  }
  assert.equal(await countEvents(), before);
});

test('cria_evento_valido_como_rascunho', async () => {
  const res = await orgA.post('/org/events', valid());
  assert.equal(res.status, 302);
  assert.match(res.location, /^\/org\/events\/evt_/);
  const id = res.location.split('/').pop();
  const { rows } = await query('SELECT status, capacity, price_cents FROM events WHERE id = $1', [id]);
  assert.deepEqual(rows[0], { status: 'draft', capacity: 2, price_cents: 10000 });
  assert.match((await orgA.get(res.location)).text, /Rascunho/);
});

test('recusa_data_no_passado_ao_criar_e_editar', async () => {
  const create = await orgA.post('/org/events', { ...valid(), startsAt: yesterday() });
  assert.equal(create.status, 422);
  assert.match(create.text, /Data de início deve estar no futuro/);
  const id = await createEvent(orgA);
  const before = (await query('SELECT starts_at FROM events WHERE id = $1', [id])).rows[0].starts_at;
  const edit = await orgA.post(`/org/events/${id}`, { ...valid(), startsAt: yesterday() });
  assert.equal(edit.status, 422);
  assert.match(edit.text, /Data de início deve estar no futuro/);
  const after = (await query('SELECT starts_at FROM events WHERE id = $1', [id])).rows[0].starts_at;
  assert.equal(after.getTime(), before.getTime());
});

test('publica_rascunho', async () => {
  const id = await createEvent(orgA);
  const res = await orgA.post(`/org/events/${id}/publish`, {});
  assert.equal(res.status, 302);
  const pageHtml = (await orgA.get(`/org/events/${id}`)).text;
  assert.match(pageHtml, /Publicado/);
  assert.doesNotMatch(pageHtml, />Publicar</);
});

test('pagina_de_gestao_edita_e_publica', async () => {
  const id = await createEvent(orgA);
  const html = (await orgA.get(`/org/events/${id}`)).text;
  assert.match(html, /Editar evento/);
  assert.match(html, />Publicar</);
  const res = await orgA.post(`/org/events/${id}`, { ...valid(), name: 'Nome Novo' });
  assert.equal(res.status, 200);
  assert.match(res.text, /Nome Novo/);
});

test('reduzir_lotacao_abaixo_das_ocupadas_e_recusado', async () => {
  const id = await createEvent(orgA, { capacity: '2' });
  await insertTicket(id, 'pending');
  await insertTicket(id, 'confirmed');
  const res = await orgA.post(`/org/events/${id}`, { ...valid(), capacity: '1' });
  assert.equal(res.status, 422);
  assert.match(res.text, /Lotação não pode ser menor que as vagas ocupadas \(2\)/);
  assert.equal((await query('SELECT capacity FROM events WHERE id = $1', [id])).rows[0].capacity, 2);
});

test('aumentar_lotacao_e_aceito', async () => {
  const id = await createEvent(orgA, { capacity: '2' });
  await insertTicket(id, 'confirmed');
  await insertTicket(id, 'confirmed');
  const res = await orgA.post(`/org/events/${id}`, { ...valid(), capacity: '3' });
  assert.equal(res.status, 200);
  assert.equal((await query('SELECT capacity FROM events WHERE id = $1', [id])).rows[0].capacity, 3);
});

test('organizador_nao_ve_evento_de_outro', async () => {
  const id = await createEvent(orgA, { name: 'Segredo de A', venue: 'Porão Secreto' });
  const orgB = new Client(app.base);
  await orgB.login(ORG_B);
  assert.doesNotMatch((await orgB.get('/org/events')).text, /Segredo de A/);
  for (const res of [
    await orgB.get(`/org/events/${id}`),
    await orgB.post(`/org/events/${id}`, { ...valid(), name: 'Invadido' }),
    await orgB.post(`/org/events/${id}/publish`, {}),
  ]) {
    assert.equal(res.status, 404);
    assert.doesNotMatch(res.text, /Segredo de A|Porão Secreto/);
  }
  const { rows } = await query('SELECT name, status FROM events WHERE id = $1', [id]);
  assert.deepEqual(rows[0], { name: 'Segredo de A', status: 'draft' });
});

test('participante_recebe_403_na_gestao', async () => {
  const id = await createEvent(orgA, { name: 'Evento Restrito' });
  assert.match((await orgA.get(`/org/events/${id}`)).text, /Evento Restrito/);
  const participant = new Client(app.base);
  await participant.login(PARTICIPANT);
  const res = await participant.get(`/org/events/${id}`);
  assert.equal(res.status, 403);
  assert.doesNotMatch(res.text, /Evento Restrito/);
});
