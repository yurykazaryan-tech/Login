/**
 * Ramp Login — поле пароля, которое реагирует на ответ сервера.
 * Без зависимостей. Цвета и размеры — только в ramp-login.css (переменные --ramp-*).
 * Модуль рисует. Запросы, тексты, очистка поля и фокус — на стороне приложения.
 */
const NS = 'http://www.w3.org/2000/svg';
const FAIL_SEC = 1.4;
const OK_SEC = 1.35;
const STEP = 1 / 240;
const MAX_SAG = 14;
const COMMON = /passw|парол|qwert|йцук|admin|1234/;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Подсказка для человека, НЕ проверка безопасности: правила пароля проверяет сервер. */
export function estimateStrength(password) {
  if (!password) return { score: 0, level: 'empty', pattern: false };
  const low = password.toLowerCase();
  let score = Math.min(low.length / 15, 1) * 0.75 + Math.min(new Set(low).size / 10, 1) * 0.25;
  let near = 0;
  for (let i = 1; i < low.length; i++) {
    if (Math.abs(low.charCodeAt(i) - low.charCodeAt(i - 1)) <= 1) near++;
  }
  const pattern = COMMON.test(low) || (low.length > 3 && near > low.length * 0.5);
  if (pattern) score *= 0.4;
  const level = score >= 0.8 ? 'strong' : score >= 0.55 ? 'medium' : 'weak';
  return { score: level === 'strong' ? 1 : score, level, pattern };
}

/**
 * @param {HTMLElement} host   элемент с классом ramp-field, внутри него input
 * @param {{ landing?: HTMLElement | null, strength?: boolean }} [options]
 *   landing — кнопка, на которую падают точки; strength — линия показывает силу пароля
 */
export function createRampField(host, options = {}) {
  const input = host.querySelector('input');
  if (!input) throw new Error('ramp-login: внутри .ramp-field нет input');
  const { landing = null, strength = false } = options;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  const node = (name, cls, parent) => {
    const e = document.createElementNS(NS, name);
    e.setAttribute('class', cls);
    parent.append(e);
    return e;
  };
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ramp-fx');
  svg.setAttribute('aria-hidden', 'true');
  const line = node('path', 'ramp-line', svg);
  const group = node('g', 'ramp-dots', svg);
  const ring = node('circle', 'ramp-ring', svg);
  const ball = node('circle', 'ramp-ball', svg);
  const check = node('path', 'ramp-check', svg);
  check.setAttribute('pathLength', '1');
  check.setAttribute('stroke-dasharray', '1');
  host.append(svg);

  let phase = 'idle'; // idle | fail | held | ok | done
  let t = 0, raf = 0, last = 0, acc = 0, timer = 0;
  let width = 300, height = 44, advance = 11, pad = 14, drop = 90;
  let dots = [];
  let finish = null;
  const sag = { x: 0, v: 0, to: 0 };
  const tilt = { x: 0, v: 0, to: 0 };

  const floorAt = (x) => {
    const u = clamp(x / width, 0, 1);
    return height + sag.x * 4 * u * (1 - u) + tilt.x * u;
  };
  const homeX = (i) => pad + advance * (i + 0.5) - input.scrollLeft;

  function measure() {
    const css = getComputedStyle(input);
    width = host.clientWidth || width;
    height = host.clientHeight || height;
    pad = parseFloat(css.paddingLeft) || 0;
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    advance = ctx.measureText('•').width + (parseFloat(css.letterSpacing) || 0);
  }

  function setTone(tone) { host.dataset.tone = tone; }

  function sync() {
    // held: точки уже упали; ждём, пока приложение очистит или изменит поле
    if (phase === 'held' && input.value === heldValue) return;
    if (phase === 'held') phase = 'idle';
    if (phase !== 'idle') return;
    const n = motion.matches || input.type !== 'password' ? 0 : input.value.length;
    dots.length = Math.min(dots.length, n);
    while (dots.length < n) {
      dots.push({ x: homeX(dots.length), y: height / 2, vx: 0, vy: 0, size: 0, alpha: 1, free: false, landed: false, green: false });
    }
    // 0 точек → CSS показывает родной текст поля (автозаполнение, «показать пароль», reduced motion)
    host.dataset.dots = n ? '1' : '0';
    if (strength) {
      const s = estimateStrength(input.value);
      sag.to = s.level === 'empty' ? 0 : (1 - s.score) * MAX_SAG;
      setTone(s.level === 'empty' ? 'idle' : s.level);
    } else {
      sag.to = 0;
      if (input.value) setTone('idle');
    }
    if (motion.matches) { sag.x = sag.to; sag.v = 0; }
    kick();
  }
  let heldValue = '';

  const spring = (s, k, c, dt) => { s.v += ((s.to - s.x) * k - s.v * c) * dt; s.x += s.v * dt; };

  function stepFail(d, i, dt) {
    const n = dots.length;
    const go = 0.12 + (n - 1 - i) * Math.min(0.03, 0.35 / n);
    if (t < go) { d.y = height / 2 + Math.sin(t * 70 + i * 2) * 1.4; return; }
    d.vy += 1500 * dt;
    if (!d.free && d.landed) d.vx += 2700 * dt * Math.max(0.35, tilt.x / 50);
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (!d.free) {
      const y = floorAt(d.x) - 5;
      if (d.y > y) { d.y = y; d.vy = Math.min(d.vy * -0.2, 0); d.landed = true; }
      if (d.x > width - 6) {
        d.x = width - 6;
        d.vx *= -0.28 - 0.2 * ((i * 7 % 5) / 5);
        d.vy = -120 - (i * 37 % 90);
        d.free = true;
      }
    } else if (d.y > drop - 4 && d.vy > 0) {
      d.y = drop - 4; d.vy *= -0.42; d.vx *= 0.8;
    }
    if (t > 1.1) d.alpha = Math.max(0, d.alpha - dt * 3.2);
  }

  function stepOk(d, i) {
    if (t < 0.42) {
      const q = t / 0.42 * (dots.length + 5) - i;
      d.x = homeX(i);
      d.y = height / 2 - (q > 0 && q < 5 ? Math.sin(q / 5 * Math.PI) * 8 : 0);
      return;
    }
    const q = Math.min(1, (t - 0.42) / 0.26);
    d.x = homeX(i) + (width / 2 - homeX(i)) * q * q * (3 - 2 * q);
    d.y = height / 2;
    d.green = true;
    d.alpha = q >= 1 ? 0 : 1;
  }

  function stepIdle(d, i, dt) {
    d.x += (homeX(i) - d.x) * Math.min(1, dt * 30);
    const y = height / 2 + (floorAt(d.x) - height) * 0.85;
    d.vy += ((y - d.y) * 400 - d.vy * 22) * dt;
    d.y += d.vy * dt;
  }

  function step(dt) {
    t += dt;
    if (phase === 'fail') tilt.to = t < 1.15 ? drop - height - 3 : 0;
    spring(sag, 420, 18, dt);
    spring(tilt, 380, 17, dt);
    dots.forEach((d, i) => {
      d.size += (1 - d.size) * Math.min(1, dt * 18);
      if (phase === 'fail') stepFail(d, i, dt);
      else if (phase === 'ok') stepOk(d, i);
      else if (phase === 'idle') stepIdle(d, i, dt);
    });
    if (phase === 'fail' && t >= FAIL_SEC) end('held');
    if (phase === 'ok' && t >= OK_SEC) end('done');
  }

  function draw() {
    const m = width / 2, cy = height / 2, y1 = height + tilt.x;
    line.setAttribute('d', `M1 ${height}Q${m} ${(height + y1) / 2 + sag.x * 2} ${width - 1} ${y1}`);
    while (group.childNodes.length < dots.length) group.append(document.createElementNS(NS, 'circle'));
    while (group.childNodes.length > dots.length) group.lastChild.remove();
    const right = width - (parseFloat(getComputedStyle(host).getPropertyValue('--ramp-end')) || 0);
    dots.forEach((d, i) => {
      const c = group.childNodes[i];
      const clipped = phase !== 'fail' && (d.x < 8 || d.x > right - 2);
      c.setAttribute('cx', d.x);
      c.setAttribute('cy', d.y);
      c.setAttribute('r', 4.2 * d.size);
      c.setAttribute('class', d.green ? 'is-ok' : phase === 'fail' ? 'is-bad' : '');
      c.setAttribute('opacity', clipped ? 0 : d.alpha);
    });
    const q = phase === 'done' ? 9 : phase === 'ok' ? Math.max(0, t - 0.62) : 0;
    const wave = Math.min(1, q / 0.45);
    ball.setAttribute('cx', m); ball.setAttribute('cy', cy);
    ball.setAttribute('r', q ? Math.max(0, 11 * (1 - Math.exp(-q * 14) * Math.cos(q * 22))) : 0);
    ring.setAttribute('cx', m); ring.setAttribute('cy', cy);
    ring.setAttribute('r', 11 + wave * 20);
    ring.setAttribute('opacity', q && wave < 1 ? 1 - wave : 0);
    check.setAttribute('d', `M${m - 5} ${cy + 0.5}l3.5 3.5 6.5-7`);
    check.setAttribute('stroke-dashoffset', 1 - clamp((q - 0.15) / 0.25, 0, 1));
    check.setAttribute('opacity', q > 0.15 ? 1 : 0);
  }

  const near = (s) => Math.abs(s.v) < 0.05 && Math.abs(s.to - s.x) < 0.05;
  function resting() {
    if (phase === 'done') return true;
    if (phase !== 'idle' && phase !== 'held') return false;
    return near(sag) && near(tilt) && (phase === 'held' || dots.every((d, i) =>
      d.size > 0.99 && Math.abs(d.vy) < 0.1 && Math.abs(d.x - homeX(i)) < 0.1));
  }
  function frame(now) {
    acc += Math.min(0.05, (now - last) / 1000);
    last = now;
    while (acc > STEP) { step(STEP); acc -= STEP; }
    draw();
    raf = resting() ? 0 : requestAnimationFrame(frame);
  }
  function kick() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function end(next) {
    clearTimeout(timer);
    phase = next;
    tilt.to = 0;
    if (next === 'held') { heldValue = input.value; dots.forEach((d) => { d.alpha = 0; }); }
    if (next === 'done') dots = [];
    const done = finish;
    finish = null;
    if (done) done();
  }

  function play(next, tone, seconds) {
    if (finish) end(phase === 'ok' ? 'done' : 'held');
    measure();
    setTone(tone);
    sag.to = 0;
    drop = landing
      ? landing.getBoundingClientRect().top - host.getBoundingClientRect().top
      : height + 46;
    return new Promise((resolve) => {
      finish = resolve;
      phase = next;
      t = 0;
      const last = next === 'ok' ? 'done' : 'held';
      if (motion.matches) {
        host.dataset.dots = next === 'ok' ? '1' : '0';
        end(last);
        draw();
        return;
      }
      // Во вкладке в фоне requestAnimationFrame стоит. Вход не должен зависнуть.
      timer = setTimeout(() => { end(last); draw(); }, (seconds + 0.6) * 1000);
      kick();
    });
  }

  function reset() {
    const done = finish;
    finish = null;
    clearTimeout(timer);
    phase = 'idle';
    dots = [];
    tilt.to = 0;
    setTone('idle');
    sync();
    draw();
    if (done) done();
  }

  const events = ['input', 'change', 'focus', 'blur'];
  events.forEach((e) => input.addEventListener(e, sync));
  input.addEventListener('scroll', kick);
  const typeWatch = new MutationObserver(sync);
  typeWatch.observe(input, { attributes: true, attributeFilter: ['type'] });
  const sizeWatch = new ResizeObserver(() => { measure(); sync(); draw(); });
  sizeWatch.observe(host);
  host.dataset.ready = '1';
  setTone('idle');
  measure();
  sync();
  draw();

  return {
    /** Вызвать, если значение поля поменял код, а не пользователь. */
    sync,
    /** Отказ. Promise завершается через ~1,4 с; затем приложение очищает поле. */
    fail: () => play('fail', 'bad', FAIL_SEC),
    /** Успех. Promise завершается через ~1,35 с; затем переход. */
    success: () => play('ok', 'ok', OK_SEC),
    reset,
    destroy() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      events.forEach((e) => input.removeEventListener(e, sync));
      input.removeEventListener('scroll', kick);
      typeWatch.disconnect();
      sizeWatch.disconnect();
      svg.remove();
      delete host.dataset.ready;
      delete host.dataset.dots;
      delete host.dataset.tone;
      if (finish) finish();
      finish = null;
    },
  };
}
