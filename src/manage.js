// Seções da página de gestão de um evento. Cada feature registra a sua aqui, na ordem de exibição.
// Assinatura: async (event, req, ctx) => html, onde ctx.flash traz a mensagem da última ação.
module.exports = [
  require('./dashboard').dashboardSection,
  require('./checkin').checkinSection,
  require('./cancel').cancelSection,
];
