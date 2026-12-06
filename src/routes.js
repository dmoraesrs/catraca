// Ponto único de composição das rotas: cada feature registra aqui o seu router.
module.exports = () => [
  ['/', require('./routes/public')],
  ['/org', require('./routes/org').router],
  ['/org', require('./checkin').router],
  ['/api/partner', require('./routes/partner')],
  ['/org', require('./cancel').router],
];
