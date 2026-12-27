// Собирает demo.html — один файл, который открывается двойным щелчком. Запуск: node build-demo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
writeFileSync(new URL('demo.html', import.meta.url), read('demo.src.html')
  .replace('/*CSS*/', () => read('ramp-login.css'))
  .replace('/*JS*/', () => read('ramp-login.js').replace(/^export /gm, '')));
