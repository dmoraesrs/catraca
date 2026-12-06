// Contadores no formato de exposição do Prometheus, sem dependência externa.
const counters = new Map();

function inc(name, labels = {}) {
  const key = `${name}{${Object.entries(labels).map(([k, v]) => `${k}="${String(v).replace(/"/g, '')}"`).join(',')}}`;
  counters.set(key, (counters.get(key) || 0) + 1);
}

function render() {
  const lines = [];
  const seen = new Set();
  for (const [key, value] of counters) {
    const name = key.slice(0, key.indexOf('{'));
    if (!seen.has(name)) {
      lines.push(`# TYPE ${name} counter`);
      seen.add(name);
    }
    lines.push(`${key} ${value}`);
  }
  return `${lines.join('\n')}\n`;
}

module.exports = { inc, render };
