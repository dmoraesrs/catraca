// Ponto único de composição das rotas: cada feature registra aqui o seu router.
module.exports = () => [
  ['/', require('./routes/home')],
  ['/org', require('./routes/org').router],
];
