// Tarefas em segundo plano do processo. F03 registra aqui o laço do gateway simulado.
const tasks = [];

function start() {
  const stops = tasks.map((task) => task());
  return () => stops.forEach((stop) => stop && stop());
}

module.exports = { start, tasks };
