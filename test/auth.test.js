const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, Client, ORG_A, PARTICIPANT, query } = require('./helpers');

let app;
test.before(async () => { app = await startApp(); });
test.after(async () => { await app.stop(); });

test('cadastra_participante_entra_e_sai', async () => {
  const c = new Client(app.base);
  const signup = await c.post('/signup', { name: 'Ana Teste', email: 'ana@example.com', password: 'segredo1' });
  assert.equal(signup.status, 302);
  assert.equal(signup.location, '/');
  const home = await c.get('/');
  assert.match(home.text, /Olá, Ana Teste/);
  assert.match(home.text, /Sair/);
  await c.post('/logout', {});
  assert.doesNotMatch((await c.get('/')).text, /Olá, Ana Teste/);
  const login = await c.post('/login', { email: 'ana@example.com', password: 'segredo1' });
  assert.equal(login.status, 302);
  assert.equal(login.location, '/');
  const { rows } = await query("SELECT role FROM users WHERE email = 'ana@example.com'");
  assert.deepEqual(rows, [{ role: 'participant' }]);
});

test('recusa_email_duplicado', async () => {
  const c = new Client(app.base);
  const res = await c.post('/signup', { name: 'Outro', email: PARTICIPANT, password: 'outrasenha' });
  assert.equal(res.status, 422);
  assert.match(res.text, /E-mail já cadastrado/);
  const login = await new Client(app.base).post('/login', { email: PARTICIPANT, password: 'outrasenha' });
  assert.equal(login.status, 401);
});

test('login_invalido_nao_revela_se_email_existe', async () => {
  const existente = await new Client(app.base).post('/login', { email: ORG_A, password: 'errada' });
  const inexistente = await new Client(app.base).post('/login', { email: 'ninguem@example.com', password: 'errada' });
  assert.equal(existente.status, 401);
  assert.equal(inexistente.status, 401);
  assert.match(existente.text, /E-mail ou senha inválidos/);
  assert.match(inexistente.text, /E-mail ou senha inválidos/);
});

test('area_de_organizador_fechada_para_visitante_e_participante', async () => {
  const visitante = await new Client(app.base).get('/org/events');
  assert.equal(visitante.status, 302);
  assert.match(visitante.location, /^\/login/);
  const participante = new Client(app.base);
  await participante.login(PARTICIPANT);
  const res = await participante.get('/org/events');
  assert.equal(res.status, 403);
  assert.match(res.text, /Acesso restrito a organizadores/);
  const organizador = new Client(app.base);
  await organizador.login(ORG_A);
  assert.equal((await organizador.get('/org/events')).status, 200);
});
