// Tarefas em segundo plano do processo.
const { startGatewayLoop } = require('./gateway');

const tasks = [startGatewayLoop];

function start() {
  const stops = tasks.map((task) => task());
  return () => stops.forEach((stop) => stop && stop());
}

module.exports = { start, tasks };
