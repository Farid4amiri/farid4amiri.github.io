import * as THREE from 'three';

// Every surface in the room is drawn here on a canvas; there are no image files apart from the posters.

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// Speckled mosaic floor tiles.
export const terrazzo = () => canvasTexture(512, 512, (g, w, h) => {
  const r = rng(8);
  g.fillStyle = '#e6dcc9'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = ['#cfc0a6', '#b3a189', '#f6f0e3', '#c99a7e', '#a3aca6'][Math.floor(r() * 5)];
    g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 6, 2 + r() * 4, r() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = '#c7baa3'; g.lineWidth = 5; g.strokeRect(0, 0, w, h);
}, [6, 5]);

export const wood = (base, dark, repeat) => canvasTexture(512, 512, (g, w, h) => {
  const r = rng(3);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = dark;
  for (let i = 0; i < 70; i++) {
    const y = r() * h, a = r() * 9;
    g.globalAlpha = 0.08 + r() * 0.22; g.lineWidth = 0.6 + r() * 3;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + a, w * 0.6, y - a, w, y); g.stroke();
  }
}, repeat);

export const stripes = (a, b, n, repeat) => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b;
  for (let i = 0; i < n; i++) g.fillRect((i * w) / n, 0, w / n / 2, h);
}, repeat);

// A Persian carpet: nested borders, a field of flowers, corner pieces and a medallion.
export const carpet = () => canvasTexture(1400, 960, (g, w, h) => {
  const RED = '#8f1d24', NAVY = '#1c2b52', CREAM = '#eedfbd', GOLD = '#c9973f', TEAL = '#3f7f80', r = rng(31);
  const flower = (x, y, s, petal, heart, n = 6) => {
    g.fillStyle = petal;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.5, s * 0.3, a, 0, 7); g.fill(); }
    g.fillStyle = heart; g.beginPath(); g.arc(x, y, s * 0.32, 0, 7); g.fill();
  };
  const band = (inset, size, fill, edge) => {
    g.fillStyle = fill; g.fillRect(inset, inset, w - inset * 2, h - inset * 2);
    g.strokeStyle = edge; g.lineWidth = 5; g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  const along = (inset, step, fn) => {
    const W = w - inset * 2, H = h - inset * 2, nx = Math.round(W / step), ny = Math.round(H / step);
    for (let i = 0; i <= nx; i++) { fn(inset + (W * i) / nx, inset, i); fn(inset + (W * i) / nx, h - inset, i); }
    for (let i = 1; i < ny; i++) { fn(inset, inset + (H * i) / ny, i); fn(w - inset, inset + (H * i) / ny, i); }
  };
  band(0, 0, RED, RED); band(16, 0, CREAM, NAVY);
  along(31, 26, (x, y, i) => { g.fillStyle = i % 2 ? RED : TEAL; g.save(); g.translate(x, y); g.rotate(0.785); g.fillRect(-6, -6, 12, 12); g.restore(); });
  band(46, 0, NAVY, GOLD);
  along(92, 74, (x, y, i) => (i % 2 ? flower(x, y, 24, GOLD, RED, 5) : flower(x, y, 32, i % 4 ? CREAM : '#c4504a', GOLD, 8)));
  band(138, 0, CREAM, GOLD);
  along(152, 24, (x, y, i) => { g.fillStyle = i % 2 ? NAVY : RED; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); });
  band(168, 0, RED, NAVY);
  g.save(); g.beginPath(); g.rect(170, 170, w - 340, h - 340); g.clip();
  // Mirrored in both directions, as a woven field is.
  const spots = Array.from({ length: 46 }, () => [r() * (w / 2 - 170), r() * (h / 2 - 170), 9 + r() * 13, r()]);
  for (const sx of [1, -1]) for (const sy of [1, -1]) {
    g.save(); g.translate(w / 2, h / 2); g.scale(sx, sy);
    g.strokeStyle = GOLD; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(60 + i * 90, 0); g.bezierCurveTo(130 + i * 90, 120, 10 + i * 90, 190, 110 + i * 90, 330); g.stroke(); }
    for (const [x, y, s, k] of spots) flower(x, y, s, k < 0.4 ? CREAM : k < 0.7 ? GOLD : TEAL, k < 0.5 ? NAVY : CREAM, k < 0.5 ? 6 : 5);
    const X = w / 2 - 168, Y = h / 2 - 168; // corner piece
    for (const [k, c] of [[1, GOLD], [0.95, NAVY], [0.62, CREAM], [0.56, TEAL]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - 235 * k, Y);
      g.quadraticCurveTo(X - 170 * k, Y - 40 * k, X - 150 * k, Y - 92 * k); g.quadraticCurveTo(X - 70 * k, Y - 100 * k, X - 50 * k, Y - 165 * k); g.quadraticCurveTo(X - 14 * k, Y - 180 * k, X, Y - 215 * k); g.fill();
    }
    flower(X - 105, Y - 45, 20, CREAM, RED, 8);
    g.restore();
  }
  const medallion = (rx, ry, lobes, depth, c) => {
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i <= 240; i++) { const a = (i / 240) * 6.2832, k = 1 - depth * Math.abs(Math.sin((a * lobes) / 2)); g.lineTo(w / 2 + Math.cos(a) * rx * k, h / 2 + Math.sin(a) * ry * k); }
    g.fill();
  };
  medallion(330, 232, 16, 0.13, GOLD); medallion(318, 221, 16, 0.13, NAVY);
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * 6.283; flower(w / 2 + Math.cos(a) * 218, h / 2 + Math.sin(a) * 152, 19, i % 2 ? CREAM : '#c4504a', GOLD, 6); }
  medallion(168, 118, 12, 0.14, CREAM); medallion(155, 107, 12, 0.14, RED);
  flower(w / 2, h / 2, 66, GOLD, NAVY, 12); flower(w / 2, h / 2, 38, CREAM, RED, 8);
  g.restore();
  // weave
  g.globalAlpha = 0.09; g.fillStyle = '#000';
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.6);
  g.globalAlpha = 1;
});

export const notebook = () => canvasTexture(700, 940, (g, w, h) => {
  g.fillStyle = '#fbf7ea'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#a9c6de'; g.lineWidth = 2;
  for (let y = 120; y < h; y += 52) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.strokeStyle = '#d9726b'; g.beginPath(); g.moveTo(90, 0); g.lineTo(90, h); g.stroke();
  g.fillStyle = '#243f8f'; g.font = '50px "Patrick Hand"';
  ['var name = "Farid";', '', 'function hello() {', '   alert("hello " + name);', '}', '', 'hello();'].forEach((l, i) => g.fillText(l, 112, 162 + i * 52));
  g.fillStyle = '#c0392b'; g.font = '64px "Patrick Hand"'; g.save(); g.translate(330, 640); g.rotate(-0.09); g.fillText('it works!!', 0, 0); g.restore();
  g.strokeStyle = '#c0392b'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(330, 668); g.quadraticCurveTo(450, 650, 580, 648); g.stroke();
  g.strokeStyle = '#243f8f'; g.lineWidth = 4; // a doodle of a browser window
  g.strokeRect(150, 720, 250, 160); g.beginPath(); g.moveTo(150, 754); g.lineTo(400, 754); g.stroke();
  for (const x of [168, 188, 208]) { g.beginPath(); g.arc(x, 737, 5, 0, 7); g.stroke(); }
  g.beginPath(); g.arc(255, 805, 8, 0, 7); g.arc(300, 805, 8, 0, 7); g.stroke(); g.beginPath(); g.arc(278, 822, 34, 0.3, 2.85); g.stroke();
});

export const label = (text, bg, fg, font = '700 74px "Baloo 2"') => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#e4c48f'; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.beginPath(); g.roundRect(22, 22, w - 44, h - 44, 18); g.fill();
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 12);
});

// The blanket: a comic-book page of bursts, dots and stars.
export const comicBlanket = () => canvasTexture(1024, 1190, (g, w, h) => {
  const INK = '#1b1840', PANELS = [
    [0, 0, 0.58, 0.32, '#6a3fb0', '#8659cc', 'ZOOM!', '#5fe0d0'], [0.58, 0, 0.42, 0.32, '#19a39a', '#3fc2b6', '', ''],
    [0, 0.32, 0.4, 0.34, '#ff7fa8', '#ffa3c1', '', ''], [0.4, 0.32, 0.6, 0.34, '#2c2a6b', '#45429a', 'POW!', '#ff7fa8'],
    [0, 0.66, 0.62, 0.34, '#5fd3e8', '#8fe4f2', 'WHOOSH!', '#fff4fa'], [0.62, 0.66, 0.38, 0.34, '#6a3fb0', '#8659cc', '', ''],
  ];
  const burst = (x, y, rx, ry, n, fill, dip = 0.7) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.2832 - 1.571, k = i % 2 ? dip : n === 5 ? 1 : 1 - (i % 3) * 0.07; g.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); }
    g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  };
  g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [px, py, pw, ph, base, dots, word, fill] of PANELS) {
    const x = px * w, y = py * h, W = pw * w, H = ph * h, cx = x + W / 2, cy = y + H / 2;
    g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip();
    g.fillStyle = base; g.fillRect(x, y, W, H);
    g.fillStyle = dots;
    for (let j = 0; j * 24 < H + 24; j++) for (let i = 0; i * 24 < W + 24; i++) { g.beginPath(); g.arc(x + i * 24 + (j % 2) * 12, y + j * 24, 2 + 8 * ((j * 24) / H), 0, 7); g.fill(); }
    if (word) {
      burst(cx, cy, W * 0.47, H * 0.46, 13, fill);
      g.save(); g.translate(cx, cy + 6); g.rotate(-0.1); g.font = `800 ${Math.min(130, (W * 0.88) / word.length)}px "Baloo 2"`;
      g.lineWidth = 16; g.strokeStyle = INK; g.strokeText(word, 0, 0); g.fillStyle = '#ffffff'; g.fillText(word, 0, 0); g.restore();
    } else {
      burst(cx, cy, W * 0.34, W * 0.34, 5, '#fff4fa', 0.48); burst(x + W * 0.17, y + H * 0.2, 34, 34, 5, '#5fe0d0', 0.48); burst(x + W * 0.84, y + H * 0.82, 40, 40, 5, '#5fe0d0', 0.48);
    }
    g.restore(); g.lineWidth = 16; g.strokeStyle = '#fff4fa'; g.strokeRect(x, y, W, H);
  }
});

// Small print for the front of the computer.
export const printed = (text, ratio, style, colour, bg) => canvasTexture(Math.round(96 * ratio), 96, (g, w, h) => {
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9ced8'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); }
  g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${style} ${bg ? 52 : 78}px Verdana, 'DejaVu Sans', sans-serif`; g.fillText(text, w / 2, h / 2 + 4, w * 0.92);
});

export const stickyNote = (lines, paper) => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = paper; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, 0, w, 40);
  g.fillStyle = '#2b2b4a'; g.font = '66px "Patrick Hand"'; g.textAlign = 'center';
  lines.forEach((l, i) => g.fillText(l, w / 2, 92 + i * 62));
});

// Soft contact shadow.
export const blob = () => canvasTexture(128, 128, (g) => {
  const k = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  k.addColorStop(0, 'rgba(20,10,20,.62)'); k.addColorStop(0.6, 'rgba(20,10,20,.25)'); k.addColorStop(1, 'rgba(20,10,20,0)');
  g.fillStyle = k; g.fillRect(0, 0, 128, 128);
});

// What the monitor shows from across the room; close up, the real page takes over.
export const desktopPicture = () => canvasTexture(1024, 768, (g, w, h) => {
  g.fillStyle = '#17808a'; g.fillRect(0, 0, w, h);
  const icons = [['#fff7d6', 'About me'], ['#a9d4f2', 'Projects'], ['#ffb52e', 'Job Alert Bot'], ['#7fd1ff', 'My first page'], ['#8be08f', 'Mission'], ['#ff9d86', 'Contact']];
  g.textAlign = 'center'; g.font = '26px Verdana, sans-serif';
  icons.forEach(([c, t], i) => {
    const x = 120, y = 26 + i * 114;
    g.fillStyle = '#0c4a52'; g.fillRect(x - 32, y + 6, 72, 66); g.fillStyle = c; g.fillRect(x - 38, y, 72, 66); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 38, y, 72, 14);
    g.fillStyle = '#fff'; g.fillText(t, x, y + 100);
  });
  g.fillStyle = '#c3c7cb'; g.fillRect(300, 130, 620, 430); g.fillStyle = '#14307d'; g.fillRect(308, 138, 604, 46);
  g.fillStyle = '#fff'; g.font = 'bold 28px Verdana, sans-serif'; g.textAlign = 'left'; g.fillText('Welcome', 324, 171);
  g.fillRect(308, 192, 604, 360); g.fillStyle = '#14307d'; g.font = 'bold 68px Verdana, sans-serif'; g.fillText('Farid Amiry', 340, 310);
  g.fillStyle = '#222'; g.font = '32px Verdana, sans-serif'; g.fillText('Click to use my computer', 342, 380);
  g.fillStyle = '#c3c7cb'; g.fillRect(0, h - 58, w, 58); g.fillStyle = '#fff'; g.fillRect(0, h - 58, w, 3);
  g.fillStyle = '#222'; g.font = 'bold 26px Verdana, sans-serif'; g.fillText('Back to the room', 24, h - 20);
});
