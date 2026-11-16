'use strict';
// Process host: speaks the JSON-lines protocol in _shared/CONTRACT.md over stdin/stdout.
// One line in (an event), one line out ({"effects": [...]}). Do not put engine logic here.
const readline = require('readline');
const { Engine } = require('./engine/engine');

const engine = new Engine();
const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  if (!line.trim()) return;
  const effects = engine.handle(JSON.parse(line));
  process.stdout.write(JSON.stringify({ effects }) + '\n');
});
