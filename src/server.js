const { createApp } = require('./app');
const { migrate, pool } = require('./db');
const { seed } = require('./seed');
const routes = require('./routes');
const background = require('./background');

const PORT = Number(process.env.PORT || 3000);

async function waitForDatabase(attempts = 30) {
  for (let i = 1; i <= attempts; i += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (i === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

async function main() {
  await waitForDatabase();
  await migrate();
  await seed();
  const stopBackground = background.start();
  const server = createApp({ routers: routes() }).listen(PORT, () => {
    console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', service: 'catraca', msg: 'listening', port: PORT }));
  });
  const shutdown = () => {
    stopBackground();
    server.close(() => pool.end().finally(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  console.error(JSON.stringify({ level: 'error', service: 'catraca', msg: 'startup_failed', error: error.message }));
  process.exit(1);
});
