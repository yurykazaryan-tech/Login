// node test/check.cjs — нужен playwright (путь можно задать в PLAYWRIGHT, браузер — в CHROME)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('node:path');
const url = 'file://' + path.resolve(__dirname, '../demo.html');
let failed = 0;
const ok = (name, pass, info = '') => { if (!pass) failed++; console.log(pass ? 'PASS' : 'FAIL', name, info); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const run = async (fn, o = {}) => {
    const c = await b.newContext({ viewport: { width: 1000, height: 760 }, ...o });
    const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url); await p.waitForTimeout(300); await fn(p); await c.close();
  };
  const st = (p) => p.evaluate(() => ({ v: document.getElementById('p').value, m: document.getElementById('m').textContent, f: document.activeElement.id, ro: document.getElementById('p').readOnly, dots: document.getElementById('host').dataset.dots, tone: document.getElementById('host').dataset.tone }));
  const go = async (p, r, ms) => { await p.selectOption('#r', r); await p.click('#go'); await p.waitForTimeout(ms); return st(p); };
  await Promise.all([
    run(async (p) => { const s = await go(p, '401', 3200); ok('401: поле очищено, текст, фокус', s.v === '' && /Неверный/.test(s.m) && s.f === 'p' && !s.ro, JSON.stringify(s));
      await p.keyboard.type('abc'); await p.waitForTimeout(500); ok('после отказа ввод работает', await p.locator('.ramp-dots circle').count() === 3); }),
    run(async (p) => { await p.selectOption('#r', '200'); await p.click('#go'); await p.waitForFunction(() => document.getElementById('go').textContent === 'Готово', null, { timeout: 5000 }); ok('200: галочка', await p.locator('.ramp-check').getAttribute('opacity') === '1'); }),
    run(async (p) => { const s = await go(p, '429', 1000); ok('429: пароль сохранён', s.v === 'demo-parol-26' && s.dots === '1', JSON.stringify(s)); }),
    run(async (p) => { const s = await go(p, '0', 1000); ok('сбой сети: пароль сохранён', s.v === 'demo-parol-26' && /связи/.test(s.m)); }),
    run(async (p) => { const s = await go(p, '401', 1000); ok('reduced motion: сразу результат', s.v === '' && /Неверный/.test(s.m) && s.dots === '0', JSON.stringify(s)); }, { reducedMotion: 'reduce' }),
    run(async (p) => { await p.evaluate(() => { window.requestAnimationFrame = () => 1; }); const s = await go(p, '401', 3600); ok('фоновая вкладка: вход не завис', s.v === '' && !s.ro, JSON.stringify(s)); }),
    run(async (p) => { await p.click('#eye'); const s = await st(p); ok('показать пароль: родной текст', s.dots === '0'); await p.click('#eye'); ok('скрыть пароль: точки', (await st(p)).dots === '1'); }),
    run(async (p) => { await p.selectOption('#s', 'new'); const r = []; for (const v of ['abcd', 'moroz lampa', 'moroz lampa tigr 47']) { await p.fill('#p', v); r.push((await st(p)).tone); } ok('сила пароля', r.join() === 'weak,medium,strong', r.join()); }),
    run(async (p) => { await p.fill('#p', 'x'.repeat(60)); await p.waitForTimeout(500); ok('60 символов, 375 px без прокрутки', await p.evaluate(() => document.documentElement.scrollWidth) === 375); }, { viewport: { width: 375, height: 760 } }),
  ]);
  ok('ошибок на странице нет', !errors.length, errors.join('; '));
  await b.close(); process.exit(failed ? 1 : 0);
})();
