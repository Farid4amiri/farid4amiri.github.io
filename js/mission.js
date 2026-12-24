// A tiny top-down stealth game, as a tribute to the ones I grew up with.
// Guards are a pure function of time, so the level can be checked by a solver (see tests/).

export const MAP = [
  '##########################',
  '#S....#..........#.......#',
  '#.....#..........#.......#',
  '#..oo.#..oo..oo..#..oo...#',
  '#..oo....oo..oo.....oo...#',
  '#........................#',
  '####.#####..##########.###',
  '#........#..#........#...#',
  '#..oo....#..#..oo....#...#',
  '#..oo.......#..oo........#',
  '#........#..#........#...#',
  '#........#..#........#...#',
  '####.#####..#####.####...#',
  '#........................#',
  '#..oo..oo....oo..oo......#',
  '#..oo..oo....oo..oo....T.#',
  '##########################',
];
export const COLS = 26, ROWS = 17, SPEED = 3.7, RANGE = 4.6, HALF = 0.46, NOTICE = 0.4;
const cell = (x, y) => MAP[Math.floor(y)]?.[Math.floor(x)] ?? '#';
export const solid = (x, y) => { const c = cell(x, y); return c === '#' || c === 'o'; };
const find = (ch) => { const y = MAP.findIndex((r) => r.includes(ch)); return { x: MAP[y].indexOf(ch) + 0.5, y: y + 0.5 }; };
export const START = find('S'), GOAL = find('T');

// Each guard walks between its points, pausing to turn at each one.
const GUARDS = [
  { speed: 1.5, wait: 1.3, path: [[8.5, 5.5], [20.5, 5.5]] },
  { speed: 1.4, wait: 1.2, path: [[11, 7.5], [11, 12.5]] },
  { speed: 1.6, wait: 1.4, path: [[2.5, 13.5], [19.5, 13.5]] },
  { speed: 1.2, wait: 1.0, path: [[14, 7.5], [19.5, 7.5], [19.5, 10.8], [14, 10.8]], loop: true },
  { speed: 1.2, wait: 1.5, path: [[23.5, 7.5], [23.5, 11.5]] },
].map((g) => {
  const pts = g.loop ? [...g.path, g.path[0]] : [...g.path, ...g.path.slice(0, -1).reverse()];
  const legs = pts.slice(1).map((b, i) => { const a = pts[i]; return { a, b, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), t: Math.hypot(b[0] - a[0], b[1] - a[1]) / g.speed }; });
  return { ...g, legs, total: legs.reduce((s, l) => s + l.t + g.wait, 0) };
});
const turn = (a, b, k) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; };

export function guardsAt(t) {
  return GUARDS.map((g) => {
    let u = t % g.total;
    for (let i = 0; i < g.legs.length; i++) {
      const l = g.legs[i], next = g.legs[(i + 1) % g.legs.length];
      if (u < l.t) { const k = u / l.t; return { x: l.a[0] + (l.b[0] - l.a[0]) * k, y: l.a[1] + (l.b[1] - l.a[1]) * k, ang: l.ang }; }
      u -= l.t;
      if (u < g.wait) return { x: l.b[0], y: l.b[1], ang: turn(l.ang, next.ang, Math.min(1, u / g.wait)) };
      u -= g.wait;
    }
    return { x: g.path[0][0], y: g.path[0][1], ang: g.legs[0].ang };
  });
}

export function sees(g, x, y) {
  const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy);
  if (d < 0.75) return true;
  if (d > RANGE) return false;
  const off = Math.atan2(dy, dx) - g.ang;
  if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > HALF) return false;
  for (let s = 0.15; s < d; s += 0.15) if (solid(g.x + (dx / d) * s, g.y + (dy / d) * s)) return false;
  return true;
}

export function mountMission({ canvas, says, button }) {
  const g = canvas.getContext('2d'), S = canvas.width / COLS, keys = new Set();
  const intro = says.textContent;
  let state = 'ready', p, t, seen, files, aim = null, raf = 0, last = 0;
  const reset = () => { p = { ...START }; t = 0; seen = 0; files = false; };
  reset();

  function step(dt) {
    let dx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0), dy = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    if (!dx && !dy && aim) { dx = aim.x - p.x; dy = aim.y - p.y; if (Math.hypot(dx, dy) < 0.15) dx = dy = 0; }
    const n = Math.hypot(dx, dy), R = 0.3;
    if (n) {
      const free = (x, y) => ![[-R, -R], [R, -R], [-R, R], [R, R]].some(([a, b]) => solid(x + a, y + b));
      const nx = p.x + (dx / n) * SPEED * dt, ny = p.y + (dy / n) * SPEED * dt;
      if (free(nx, p.y)) p.x = nx; if (free(p.x, ny)) p.y = ny;
    }
    t += dt;
    const spotted = guardsAt(t).some((q) => sees(q, p.x, p.y));
    seen = Math.max(0, seen + (spotted ? dt : -dt * 0.6));
    if (seen >= NOTICE) end('lost', 'You were spotted. No saves in this one either: back to the start.');
    else if (!files && Math.hypot(p.x - GOAL.x, p.y - GOAL.y) < 0.8) { files = true; says.textContent = 'You have the files. Now get back to where you started.'; }
    else if (files && Math.hypot(p.x - START.x, p.y - START.y) < 0.8) end('won', `Mission complete in ${t.toFixed(1)} seconds.`);
  }
  function end(s, text) { state = s; says.textContent = text; button.textContent = 'Try again'; keys.clear(); aim = null; }

  function draw() {
    g.setTransform(S, 0, 0, S, 0, 0);
    g.fillStyle = '#2b4a34'; g.fillRect(0, 0, COLS, ROWS);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if ((x * 7 + y * 13) % 5 === 0) { g.fillStyle = '#335640'; g.fillRect(x + 0.2, y + 0.3, 0.3, 0.12); }
    }
    const mark = (q, c, on) => { g.strokeStyle = c; g.lineWidth = 0.1; g.setLineDash([0.25, 0.18]); g.strokeRect(q.x - 0.6, q.y - 0.6, 1.2, 1.2); g.setLineDash([]); if (on) { g.globalAlpha = 0.25; g.fillStyle = c; g.fillRect(q.x - 0.6, q.y - 0.6, 1.2, 1.2); g.globalAlpha = 1; } };
    mark(START, '#dff7e2', files); mark(GOAL, '#ffb52e', !files);
    const guards = guardsAt(t);
    for (const q of guards) { // torchlight, cut off by walls
      const k = g.createRadialGradient(q.x, q.y, 0.2, q.x, q.y, RANGE); k.addColorStop(0, 'rgba(255,236,150,.75)'); k.addColorStop(1, 'rgba(255,236,150,.22)');
      g.fillStyle = k; g.beginPath(); g.moveTo(q.x, q.y);
      for (let i = 0; i <= 36; i++) { const a = q.ang - HALF + (i / 36) * HALF * 2; let d = 0; while (d < RANGE && !solid(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d)) d += 0.1; g.lineTo(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d); }
      g.fill();
    }
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const c = MAP[y][x];
      if (c === '#') { g.fillStyle = '#16241c'; g.fillRect(x, y, 1.02, 1.02); if (MAP[y + 1]?.[x] !== '#') { g.fillStyle = '#6f8578'; g.fillRect(x, y + 0.62, 1.02, 0.4); } }
      if (c === 'o') { g.fillStyle = '#5d4326'; g.fillRect(x, y, 1.02, 1.02); g.fillStyle = '#9a7040'; g.fillRect(x + 0.08, y + 0.08, 0.86, 0.86); g.strokeStyle = '#5d4326'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(x + 0.1, y + 0.1); g.lineTo(x + 0.9, y + 0.9); g.stroke(); }
    }
    g.fillStyle = '#10161c'; g.fillRect(GOAL.x - 0.42, GOAL.y - 0.36, 0.84, 0.62); g.fillStyle = files ? '#3f5a48' : '#7fe6ff'; g.fillRect(GOAL.x - 0.33, GOAL.y - 0.28, 0.66, 0.44);
    for (const q of guards) { g.save(); g.translate(q.x, q.y); g.rotate(q.ang); g.fillStyle = '#1a1410'; g.fillRect(0.1, 0.1, 0.6, 0.12); g.fillStyle = '#a63a2a'; g.beginPath(); g.ellipse(0, 0, 0.26, 0.4, 0, 0, 7); g.fill(); g.fillStyle = '#e2b48c'; g.beginPath(); g.arc(0.03, 0, 0.2, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#0c1210'; g.beginPath(); g.arc(p.x, p.y, 0.38, 0, 7); g.fill(); g.fillStyle = '#eafff0'; g.beginPath(); g.arc(p.x, p.y, 0.27, 0, 7); g.fill(); if (files) { g.fillStyle = '#ffb52e'; g.fillRect(p.x - 0.12, p.y - 0.12, 0.24, 0.24); }
    if (seen > 0 && state === 'on') { g.fillStyle = '#0c1210'; g.fillRect(p.x - 0.6, p.y - 0.85, 1.2, 0.22); g.fillStyle = '#ff5a3c'; g.fillRect(p.x - 0.56, p.y - 0.81, 1.12 * Math.min(1, seen / NOTICE), 0.14); }
    if (state !== 'on') {
      g.fillStyle = 'rgba(8,18,12,.62)'; g.fillRect(0, 0, COLS, ROWS); g.fillStyle = state === 'lost' ? '#ff8a70' : '#eafff0'; g.textAlign = 'center'; g.font = '700 1.7px Verdana, sans-serif';
      g.fillText({ ready: 'I’m going in', lost: 'Mission failed', won: 'Mission complete' }[state], COLS / 2, ROWS / 2 + 0.5);
    }
  }

  function loop(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (state === 'on') step(dt); draw(); if (state === 'on') raf = requestAnimationFrame(loop); }
  function begin() { reset(); state = 'on'; says.textContent = intro; button.textContent = 'Restart'; canvas.focus({ preventScroll: true }); cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

  const NAMES = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  canvas.addEventListener('keydown', (e) => { if (NAMES[e.code]) { keys.add(NAMES[e.code]); e.preventDefault(); } else if ((e.code === 'Enter' || e.code === 'Space') && state !== 'on') { begin(); e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(NAMES[e.code]));
  addEventListener('blur', () => { keys.clear(); aim = null; });
  const point = (e) => { const r = canvas.getBoundingClientRect(), k = Math.min(r.width / canvas.width, r.height / canvas.height); aim = { x: (e.clientX - r.left - (r.width - canvas.width * k) / 2) / k / S, y: (e.clientY - r.top - (r.height - canvas.height * k) / 2) / k / S }; };
  canvas.addEventListener('pointerdown', (e) => { if (state !== 'on') return begin(); canvas.setPointerCapture(e.pointerId); point(e); });
  canvas.addEventListener('pointermove', (e) => { if (aim) point(e); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { aim = null; });
  button.addEventListener('click', begin);
  draw();
  return { stop() { if (state === 'on') { cancelAnimationFrame(raf); state = 'ready'; button.textContent = 'Start'; says.textContent = intro; keys.clear(); aim = null; reset(); draw(); } } };
}
