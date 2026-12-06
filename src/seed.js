const { query } = require('./db');
const { hashPassword } = require('./auth');

// Contas de teste locais, documentadas no README. Idempotente: rodar de novo não duplica nem altera.
const SEED_PASSWORD = 'catraca123';
const SEED_USERS = [
  { name: 'Organizadora A', email: 'org.a@catraca.test', role: 'organizer' },
  { name: 'Organizador B', email: 'org.b@catraca.test', role: 'organizer' },
  { name: 'Participante da Seed', email: 'participante@catraca.test', role: 'participant' },
];

async function seed() {
  for (const user of SEED_USERS) {
    await query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING`,
      [user.name, user.email, hashPassword(SEED_PASSWORD), user.role],
    );
  }
}

module.exports = { seed, SEED_USERS, SEED_PASSWORD };
