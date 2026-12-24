// Checks that the stealth level can be won, by searching over (tile, time).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, COLS, ROWS, SPEED, START, GOAL, solid, guardsAt, sees } from '../js/mission.js';

test('map is a closed rectangle and guards stay out of the walls', () => {
  assert.equal(MAP.length, ROWS);
  MAP.forEach((r) => assert.equal(r.length, COLS));
  for (let t = 0; t < 120; t += 0.1) for (const g of guardsAt(t)) assert.ok(!solid(g.x, g.y), `guard in a wall at ${t.toFixed(1)}s`);
});

const STEP = 1.25 / SPEED; // time to cross one tile, a little slower than the player can go
function route(from, to, t0) {
  const key = (x, y) => y * COLS + x; let layer = new Set([key(from.x - 0.5, from.y - 0.5)]);
  for (let n = 1; n < 400; n++) {
    const a = guardsAt(t0 + (n - 0.5) * STEP), b = guardsAt(t0 + n * STEP), next = new Set();
    for (const k of layer) { const x = k % COLS, y = Math.floor(k / COLS);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx + 0.5, Y = y + dy + 0.5, mx = x + dx / 2 + 0.5, my = y + dy / 2 + 0.5;
        if (solid(X, Y) || a.some((g) => sees(g, mx, my)) || b.some((g) => sees(g, X, Y))) continue;
        if (X === to.x && Y === to.y) return t0 + n * STEP;
        next.add(key(x + dx, y + dy));
      } }
    if (!next.size) return null; layer = next;
  }
  return null;
}
test('there is a way in and back out without ever being seen', () => {
  const there = route(START, GOAL, 0); assert.ok(there, 'no way to the computer');
  const back = route(GOAL, START, there); assert.ok(back, 'no way back');
  console.log(`in ${there.toFixed(0)}s, out by ${back.toFixed(0)}s`);
});
