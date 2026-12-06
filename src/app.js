const express = require('express');
const { loadSession, router: authRouter } = require('./auth');
const metrics = require('./metrics');
const { page } = require('./views');

function requestLog(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    metrics.inc('http_requests_total', { method: req.method, route, status: res.statusCode });
    if (process.env.NODE_ENV !== 'test-quiet') {
      console.log(JSON.stringify({
        ts: new Date().toISOString(), level: 'info', service: 'catraca', msg: 'http_request',
        method: req.method, route, status: res.statusCode, ms: Math.round(ms),
      }));
    }
  });
  next();
}

function createApp({ routers = [] } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(requestLog);
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/metrics', (req, res) => res.type('text/plain; version=0.0.4').send(metrics.render()));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(loadSession);
  app.use(authRouter);
  for (const [prefix, router] of routers) app.use(prefix, router);
  app.use((req, res) => res.status(404).send(page(req, 'Página não encontrada', '<p>Página não encontrada.</p>')));
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', service: 'catraca', msg: 'unhandled', error: error.message }));
    res.status(500).send(page(req, 'Erro', '<p>Algo deu errado. Tente de novo.</p>'));
  });
  return app;
}

module.exports = { createApp };
