import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import * as tex from './textures.js';

// Units are metres. The room is a corner: a back wall, a left wall and a floor.
export const W = 4.6, D = 4, H = 2.75;
const X0 = -W / 2, Z0 = -D / 2;

export const POSTERS = ['igi', 'igi2', 'spiderman', 'toystory'];

export function buildRoom(posterImages, flagImage) {
  const room = new THREE.Group(), pick = [], mat = {}, refs = { posters: {}, glow: [] };
  const M = (color, o = {}) => (mat[color + JSON.stringify(o)] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }));
  const T = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...o });
  const put = (g, m, x, y, z, parent = room, shadow = true) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o;
  };
  const box = (w, h, d, m, x, y, z, parent, r = 0.012) => put(r ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
  const cyl = (a, b, h, m, x, y, z, parent, n = 48) => put(new THREE.CylinderGeometry(a, b, h, n), m, x, y, z, parent);
  const ball = (r, m, x, y, z, parent) => put(new THREE.SphereGeometry(r, 32, 20), m, x, y, z, parent);
  const group = (x, y, z, ry = 0, parent = room) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
  const blobMat = new THREE.MeshBasicMaterial({ map: tex.blob(), transparent: true, depthWrite: false, toneMapped: false });
  const contact = (w, d, x, z, y = 0.004, parent = room) => { const o = put(new THREE.PlaneGeometry(w, d), blobMat, x, y, z, parent, false); o.rotation.x = -Math.PI / 2; o.receiveShadow = false; o.renderOrder = 1; return o; };
  const click = (obj, action, tip) => { obj.userData = { action, tip }; pick.push(obj); return obj; };

  const pine = T(tex.wood('#c98f52', '#7d4a1e', [1, 1])), oak = T(tex.wood('#a9693a', '#5d3215', [1, 1]));
  const beige = M('#d8cfb8'), beigeDark = M('#b9ae94'), black = M('#1d1f26', { roughness: 0.45 }), white = M('#f4efe2'), red = M('#cf2f2b'), blue = M('#2b62ad'), yellow = M('#f2b61f'), green = M('#3c9d57');

  // --- Shell ---------------------------------------------------------------
  const paint = M('#4f96a0', { roughness: 0.95 }), paintSide = M('#458993', { roughness: 0.95 }), cap = M('#f6ead0');
  const t = 0.12;
  // Back wall, built around the window opening.
  const win = { x: 1.55, y: 1.72, w: 1.0, h: 1.05 };
  const wl = win.x - win.w / 2 - X0;
  box(wl + t, H, t, paint, X0 - t + (wl + t) / 2, H / 2, Z0 - t / 2, room, 0);
  const wr = W / 2 - (win.x + win.w / 2);
  box(wr, H, t, paint, W / 2 - wr / 2, H / 2, Z0 - t / 2, room, 0);
  const below = win.y - win.h / 2, above = H - (win.y + win.h / 2);
  box(win.w, below, t, paint, win.x, below / 2, Z0 - t / 2, room, 0);
  box(win.w, above, t, paint, win.x, H - above / 2, Z0 - t / 2, room, 0);
  box(t, H, D, paintSide, X0 - t / 2, H / 2, 0, room, 0);
  box(W + t, 0.05, t, cap, -t / 2, H + 0.025, Z0 - t / 2, room, 0);
  box(t, 0.05, D + t, cap, X0 - t / 2, H + 0.025, -t / 2, room, 0);
  const floor = box(W + t, 0.16, D + t, [M('#e8d3ab'), M('#e8d3ab'), T(tex.terrazzo(), { roughness: 0.42 }), M('#e8d3ab'), M('#e8d3ab'), M('#e8d3ab')], -t / 2, -0.08, -t / 2, room, 0);
  floor.castShadow = false;
  box(W, 0.1, 0.025, cap, 0, 0.05, Z0 + 0.012, room, 0); box(0.025, 0.1, D, cap, X0 + 0.012, 0.05, 0, room, 0);

  // Window, with the sky behind it
  refs.sky = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, map: tex.canvasTexture(256, 256, (g) => {
    const k = g.createLinearGradient(0, 0, 0, 256); k.addColorStop(0, '#2b3f86'); k.addColorStop(0.55, '#c9668a'); k.addColorStop(1, '#ffb367'); g.fillStyle = k; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#2a2450'; const r = tex.rng(9); for (let x = 0; x < 256;) { const w = 14 + r() * 26, h = 24 + r() * 46; g.fillRect(x, 256 - h, w + 1, h); g.fillStyle = '#ffd98a'; for (let i = 0; i < 4; i++) if (r() < 0.6) g.fillRect(x + 4 + r() * (w - 10), 256 - h + 6 + r() * (h - 14), 3, 4); g.fillStyle = '#2a2450'; x += w; }
  }) });
  put(new THREE.PlaneGeometry(win.w, win.h), refs.sky, win.x, win.y, Z0 - t + 0.01, room, false);
  for (const s of [-1, 1]) { box(0.06, win.h + 0.12, 0.06, white, win.x + s * (win.w / 2), win.y, Z0 + 0.01); box(win.w + 0.06, 0.06, 0.06, white, win.x, win.y + s * (win.h / 2), Z0 + 0.01); }
  box(0.035, win.h, 0.03, white, win.x, win.y, Z0 - 0.03); box(win.w, 0.035, 0.03, white, win.x, win.y + 0.1, Z0 - 0.03);
  box(win.w + 0.22, 0.04, 0.17, white, win.x, win.y - win.h / 2 - 0.02, Z0 + 0.07);
  // Curtains
  const cloth = T(tex.stripes('#f0a83a', '#e4902a', 6), { side: THREE.DoubleSide, roughness: 0.95 });
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.36, 1.36, 36, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 78) * 0.022);
    g.computeVertexNormals(); put(g, cloth, win.x + s * 0.5, win.y - 0.04, Z0 + 0.1);
  }
  const rod = cyl(0.014, 0.014, 1.5, M('#6b4a2a'), win.x, win.y + 0.66, Z0 + 0.1, room, 10); rod.rotation.z = Math.PI / 2;

  // --- Carpet --------------------------------------------------------------
  const rug = put(new THREE.BoxGeometry(2.55, 0.016, 1.75), [M('#8f1d24'), M('#8f1d24'), T(tex.carpet(), { roughness: 1 }), M('#8f1d24'), M('#8f1d24'), M('#8f1d24')], -0.05, 0.009, 0.72, room, false);
  rug.rotation.y = -0.05;
  const fringe = M('#efe3c6');
  for (const s of [-1, 1]) for (let i = 0; i < 44; i++) { const f = put(new THREE.BoxGeometry(0.05, 0.006, 0.012), fringe, s * 1.298, -0.003, -0.855 + i * 0.0398, rug, false); f.rotation.y = (i % 3 - 1) * 0.16; }

  // --- Desk ----------------------------------------------------------------
  const desk = group(-0.62, 0, -1.6), top = 0.74;
  box(1.9, 0.045, 0.72, pine, 0, top - 0.022, 0, desk);
  box(0.04, top - 0.045, 0.66, pine, -0.92, (top - 0.045) / 2, 0, desk); box(0.04, top - 0.045, 0.66, pine, 0.42, (top - 0.045) / 2, 0, desk);
  box(1.3, 0.3, 0.02, pine, -0.25, 0.5, -0.3, desk);
  box(0.48, top - 0.045, 0.66, pine, 0.68, (top - 0.045) / 2, 0, desk);
  for (let i = 0; i < 3; i++) { box(0.42, 0.19, 0.02, M('#dba566'), 0.68, 0.14 + i * 0.215, 0.335, desk); ball(0.018, M('#6b4a2a'), 0.68, 0.14 + i * 0.215, 0.36, desk); }
  contact(2.3, 1.1, -0.62, -1.55);

  // The computer: CRT, tower, keyboard, mouse, speakers, headphones.
  const pc = click(group(0, 0, 0, 0, desk), '#computer', 'Use my computer');
  const crt = group(-0.2, top, -0.03, 0, pc);
  cyl(0.13, 0.16, 0.03, beigeDark, 0, 0.016, 0, crt); cyl(0.06, 0.09, 0.04, beigeDark, 0, 0.045, 0, crt);
  box(0.52, 0.45, 0.1, beige, 0, 0.29, 0.14, crt, 0.03);
  const tube = put(new THREE.CylinderGeometry(0.17, 0.335, 0.32, 4, 1), beige, 0, 0.3, -0.06, crt); tube.geometry.rotateY(Math.PI / 4); tube.geometry.scale(1.06, 1, 0.9); tube.rotation.x = -Math.PI / 2;
  box(0.44, 0.345, 0.012, M('#2a2a2c'), 0, 0.315, 0.187, crt, 0.005);
  refs.screenMat = new THREE.MeshBasicMaterial({ map: tex.desktopPicture(), toneMapped: false });
  const glass = new THREE.PlaneGeometry(0.42, 0.315, 16, 12), gp = glass.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setZ(i, 0.008 * (1 - (gp.getX(i) / 0.21) ** 2) * (1 - (gp.getY(i) / 0.1575) ** 2));
  refs.screen = put(glass, refs.screenMat, 0, 0.315, 0.194, crt, false); refs.screen.receiveShadow = false;
  for (let i = 0; i < 4; i++) cyl(0.008, 0.008, 0.012, beigeDark, 0.06 + i * 0.03, 0.098, 0.192, crt, 10).rotation.x = Math.PI / 2;
  const led = ball(0.006, new THREE.MeshBasicMaterial({ color: '#7dff7a' }), 0.2, 0.098, 0.192, crt);
  led.castShadow = false;
  // Sticky notes hang off the frame and must stay clear of the glass (|x| < 0.21): the real page covers it.
  for (const [lines, paper, x, y, tilt] of [[['save', 'your', 'game!'], '#ffe45e', -0.254, 0.4, 0.07], [['<b>', 'hi :)', '</b>'], '#ff9ec0', 0.254, 0.22, -0.08]])
    put(new THREE.PlaneGeometry(0.062, 0.062), T(tex.stickyNote(lines, paper), { side: THREE.DoubleSide }), x, y, 0.1945, crt).rotation.z = tilt;

  // The tower: a plain beige box with a CD drive, a floppy drive and two small lights.
  const tower = group(0.62, top, -0.02, -0.14, pc), neon = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  const old = M('#cfc4a8'), seam = M('#8f866f'), slot = M('#2b2822');
  const FZ = 0.236; // front of the face plate
  box(0.2, 0.445, 0.43, old, 0, 0.2325, -0.008, tower, 0.006); box(0.205, 0.45, 0.032, beige, 0, 0.235, 0.22, tower, 0.01);
  for (const x of [-0.075, 0.075]) for (const z of [-0.17, 0.16]) box(0.03, 0.012, 0.04, slot, x, 0.006, z, tower, 0.003);
  const plate = (w, h, y, m = beige) => { box(w + 0.004, h + 0.004, 0.002, seam, 0, y, FZ, tower, 0).castShadow = false; return box(w, h, 0.006, m, 0, y, FZ + 0.001, tower, 0.002); };
  // CD drive: tray, headphone socket, volume wheel, button
  plate(0.172, 0.046, 0.415); box(0.15, 0.0165, 0.003, M('#e3dbc6'), 0, 0.424, FZ + 0.0045, tower, 0.001); box(0.15, 0.0012, 0.0035, slot, 0, 0.4145, FZ + 0.0045, tower, 0);
  const round = (r, d, m, x, y, z = FZ + 0.005) => { const c = cyl(r, r, d, m, x, y, z, tower, 32); c.rotation.x = Math.PI / 2; return c; };
  round(0.0032, 0.002, slot, -0.07, 0.402); box(0.016, 0.005, 0.004, seam, -0.052, 0.402, FZ + 0.004, tower, 0.001); box(0.013, 0.006, 0.005, M('#e3dbc6'), 0.066, 0.402, FZ + 0.005, tower, 0.001);
  const label = (text, w, h, x, y, font, colour, bg) => { const c = put(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex.printed(text, w / h, font, colour, bg), transparent: !bg, roughness: 0.6 }), x, y, FZ + 0.0046, tower, false); return c; };
  label('52X MAX', 0.036, 0.007, 0.028, 0.402, '700', '#6d6552'); label('CD-ROM', 0.036, 0.007, -0.018, 0.402, '700', '#6d6552');
  plate(0.172, 0.046, 0.363); // an empty bay
  // Floppy drive
  plate(0.118, 0.03, 0.316); box(0.1, 0.0042, 0.003, slot, 0, 0.32, FZ + 0.004, tower, 0); box(0.03, 0.009, 0.003, seam, 0, 0.32, FZ + 0.0036, tower, 0.001); box(0.013, 0.007, 0.006, M('#e3dbc6'), 0.044, 0.309, FZ + 0.005, tower, 0.001); box(0.007, 0.003, 0.002, M('#4b7a3c'), -0.046, 0.309, FZ + 0.0045, tower, 0);
  // Power, reset and the lights
  round(0.021, 0.004, seam, 0, 0.243, FZ); round(0.018, 0.01, M('#e3dbc6'), 0, 0.243, FZ + 0.002);
  round(0.0065, 0.006, M('#e3dbc6'), 0, 0.205, FZ + 0.001);
  refs.hdd = neon('#ffa21f'); const powerLed = neon('#6cff63');
  for (const [m, y] of [[powerLed, 0.25], [refs.hdd, 0.236]]) box(0.009, 0.004, 0.003, m, 0.052, y, FZ + 0.001, tower, 0.001).castShadow = false;
  label('POWER', 0.022, 0.006, 0.071, 0.25, '700', '#6d6552'); label('HDD', 0.022, 0.006, 0.071, 0.236, '700', '#6d6552');
  label('FARID 2000', 0.05, 0.016, -0.066, 0.243, 'italic 700', '#ffffff', '#23407f');
  for (let i = 0; i < 9; i++) box(0.13, 0.005, 0.003, seam, 0, 0.055 + i * 0.0135, FZ, tower, 0).castShadow = false; // air slots
  for (let i = 0; i < 7; i++) box(0.002, 0.075, 0.008, seam, 0.1, 0.13, -0.15 + i * 0.016, tower, 0).castShadow = false;
  // headphones resting on the tower
  const cans = group(0, 0.46, 0.02, 0.5, tower);
  put(new THREE.TorusGeometry(0.085, 0.011, 10, 30, Math.PI), red, 0, 0.05, 0, cans);
  for (const s of [-1, 1]) { const e = cyl(0.043, 0.043, 0.04, black, s * 0.085, 0.045, 0, cans); e.rotation.z = Math.PI / 2; }

  const kb = group(-0.2, top, 0.245, 0, pc);
  box(0.44, 0.022, 0.15, beige, 0, 0.012, 0, kb, 0.008);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.021, 0.012, 0.021, 1, 0.003), M('#f3ecd9'), 80), o = new THREE.Object3D();
  for (let i = 0; i < 80; i++) { o.position.set(-0.2 + (i % 16) * 0.0265, 0.027, -0.053 + Math.floor(i / 16) * 0.0265); o.updateMatrix(); keys.setMatrixAt(i, o.matrix); }
  keys.receiveShadow = true; kb.add(keys);
  box(0.21, 0.004, 0.18, blue, 0.2, top + 0.003, 0.24, pc, 0.001);
  const mouse = ball(0.033, beige, 0.2, top + 0.016, 0.25, pc); mouse.scale.set(0.85, 0.65, 1.35);
  for (const s of [-0.6, 0.2]) { box(0.095, 0.2, 0.1, beige, s, top + 0.1, 0.03, pc, 0.012); for (const [y, r] of [[0.13, 0.024], [0.07, 0.034]]) { const c = cyl(r, r, 0.006, black, s, top + y, 0.082, pc); c.rotation.x = Math.PI / 2; } }

  // Glass of tea, and a pile of discs
  const tea = click(group(-0.8, top, 0.2, 0, desk), 'tea', 'A glass of tea'); refs.tea = tea;
  const lathe = (pts, m, shadow = true, seg = 64) => put(new THREE.LatheGeometry(pts.map((p) => (p.isVector2 ? p : new THREE.Vector2(...p))), seg), m, 0, 0, 0, tea, shadow);
  const china = M('#fbf8f0', { roughness: 0.25, side: THREE.DoubleSide }), gold = M('#d9a441', { roughness: 0.25, metalness: 0.55 });
  lathe([[0, 0.003], [0.03, 0.003], [0.036, 0.005], [0.052, 0.011], [0.06, 0.015]], china);
  const ring = (r, y, w) => { const o = put(new THREE.TorusGeometry(r, w, 8, 64), gold, 0, y, 0, tea, false); o.rotation.x = Math.PI / 2; };
  ring(0.06, 0.0152, 0.0008); ring(0.043, 0.0082, 0.0005);
  // The waisted glass, and tea to just below the rim.
  const prof = new THREE.SplineCurve([[0.019, 0.006], [0.0235, 0.018], [0.0225, 0.034], [0.0185, 0.05], [0.022, 0.068], [0.0275, 0.086]].map((p) => new THREE.Vector2(...p))).getPoints(40);
  const inside = prof.filter((p) => p.y > 0.009 && p.y < 0.073).map((p) => new THREE.Vector2(p.x - 0.0014, p.y));
  lathe([new THREE.Vector2(0, 0.009), ...inside, new THREE.Vector2(0, 0.073)], M('#8a2606', { roughness: 0.12, emissive: '#7a1c02', emissiveIntensity: 0.55 }));
  lathe([new THREE.Vector2(0, 0.006), ...prof], M('#ffffff', { transparent: true, opacity: 0.13, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), false);
  ring(0.0275, 0.086, 0.0007); ring(0.0255, 0.079, 0.0004);
  for (const [x, z, a, y] of [[0.041, 0.014, 0.3, 0.0165], [0.036, 0.03, 0.9, 0.0165]]) box(0.0115, 0.0115, 0.0115, M('#fffdf6', { roughness: 1 }), x, y, z, tea, 0.0012).rotation.y = a;
  const spoon = group(-0.024, 0.0165, 0.034, 0.35, tea);
  const bowl = ball(0.008, M('#d5d8dc', { roughness: 0.2, metalness: 0.7 }), -0.028, 0, 0, spoon); bowl.scale.set(1.35, 0.3, 0.9);
  const stem = cyl(0.0011, 0.0016, 0.06, M('#d5d8dc', { roughness: 0.2, metalness: 0.7 }), 0.008, 0.0015, 0, spoon, 10); stem.rotation.z = Math.PI / 2 - 0.05;
  // Steam: two soft wisps that rise and fade
  refs.steam = { value: 0 };
  const steam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { time: refs.steam },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec2 vUv; void main() {
      float y = vUv.y, x = vUv.x - 0.5 + (sin(y * 7.0 - time * 1.3) * 0.13 + sin(y * 13.0 - time * 2.1) * 0.05) * y;
      float a = exp(-pow(x / (0.05 + y * 0.12), 2.0)) * smoothstep(0.0, 0.15, y) * pow(1.0 - y, 1.4) * (0.75 + 0.25 * sin(y * 9.0 - time * 1.8));
      gl_FragColor = vec4(1.0, 0.98, 0.95, a * 0.42); }`,
  });
  for (const a of [0.2, 1.4]) { const w = put(new THREE.PlaneGeometry(0.06, 0.11), steam, 0, 0.128, 0, tea, false); w.rotation.y = a; w.receiveShadow = false; w.raycast = () => {}; }
  const discs = group(0.36, top, 0.2, 0, desk);
  for (let i = 0; i < 5; i++) { const c = box(0.142, 0.011, 0.125, [M('#23415a'), M('#e07a2f'), M('#27543a'), red, blue][i], 0, 0.006 + i * 0.0115, 0, discs, 0.002); c.rotation.y = (i % 2 ? 1 : -1) * 0.08 * i; }

  // Lamp: click for lights out
  const lamp = click(group(-0.83, top, -0.18, 0.5, desk), 'light', 'Switch the light');
  cyl(0.075, 0.085, 0.025, red, 0, 0.013, 0, lamp);
  const arm = (x1, y1, x2, y2) => { const a = new THREE.Vector3(x1, y1, 0), b = new THREE.Vector3(x2, y2, 0), c = cyl(0.009, 0.009, a.distanceTo(b), M('#c9ccd1', { roughness: 0.3, metalness: 0.6 }), 0, 0, 0, lamp, 10); c.position.lerpVectors(a, b, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); };
  arm(0, 0.02, -0.09, 0.27); arm(-0.09, 0.27, 0.09, 0.47); ball(0.017, red, -0.09, 0.27, 0, lamp);
  const shade = group(0.12, 0.46, 0, 0, lamp); shade.rotation.z = 0.5;
  put(new THREE.CylinderGeometry(0.035, 0.095, 0.12, 28, 1, true), M('#cf2f2b', { side: THREE.DoubleSide }), 0, 0, 0, shade);
  cyl(0.035, 0.035, 0.012, red, 0, 0.062, 0, shade);
  refs.bulb = new THREE.MeshBasicMaterial({ color: '#fff0c4', toneMapped: false }); put(new THREE.SphereGeometry(0.035, 16, 12), refs.bulb, 0, -0.03, 0, shade, false);

  // Notebook page taped to the wall
  const page = click(group(0.55, 1.62, Z0 + 0.008), '#firstcode', 'My first JavaScript');
  page.rotation.z = -0.05; refs.page = page;
  put(new THREE.PlaneGeometry(0.33, 0.443), T(tex.notebook(), { roughness: 1 }), 0, 0, 0, page);
  for (const s of [-1, 1]) { const tape = put(new THREE.PlaneGeometry(0.09, 0.03), M('#f7e7a5', { transparent: true, opacity: 0.8 }), s * 0.15, 0.21, 0.003, page, false); tape.rotation.z = -s * 0.7; }

  // Chair, pushed back
  const chair = group(-1.32, 0, -0.62, 0.75);
  box(0.42, 0.05, 0.42, T(tex.stripes('#2b62ad', '#244f8d', 4)), 0, 0.45, 0, chair, 0.02); box(0.4, 0.2, 0.03, pine, 0, 0.82, -0.2, chair); box(0.4, 0.07, 0.03, pine, 0, 0.64, -0.2, chair);
  for (const x of [-0.18, 0.18]) { box(0.035, 0.93, 0.035, pine, x, 0.465, -0.2, chair); box(0.035, 0.43, 0.035, pine, x, 0.215, 0.18, chair); }
  contact(0.8, 0.8, -1.32, -0.62, 0.006);

  // --- Posters -------------------------------------------------------------
  const spots = { igi: [-1.62, 1.86, 0, 0.02], igi2: [-0.86, 1.88, 0, -0.012], spiderman: [-0.1, 1.86, 0, 0.012], toystory: [0, 1.78, -1.12, -0.014] };
  const pw = 0.62, ph = 0.868;
  for (const id of POSTERS) {
    const [x, y, z, tilt] = spots[id], side = id === 'toystory';
    const g = click(side ? group(X0 + 0.008, y, z, Math.PI / 2) : group(x, y, Z0 + 0.008), `#poster-${id}`, { igi: 'Project I.G.I.', igi2: 'IGI 2', spiderman: 'Spider-Man', toystory: 'Toy Story' }[id]);
    const map = new THREE.CanvasTexture(posterImages[id]); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const sheet = new THREE.PlaneGeometry(pw, ph, 10, 10), p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) { const cx = Math.abs(p.getX(i)) / (pw / 2), cy = -p.getY(i) / (ph / 2); p.setZ(i, 0.004 + (cx > 0.55 && cy > 0.55 ? (cx - 0.55) * (cy - 0.55) * 0.13 : 0)); }
    sheet.computeVertexNormals();
    const inner = group(0, 0, 0, 0, g); inner.rotation.z = tilt;
    put(sheet, T(map, { roughness: 0.5 }), 0, 0, 0, inner);
    for (const a of [-1, 1]) for (const b of [-1, 1]) if (b > 0) ball(0.011, [red, yellow, blue, green][POSTERS.indexOf(id)], a * (pw / 2 - 0.025), b * (ph / 2 - 0.025), 0.01, inner);
    refs.posters[id] = g;
  }

  // --- The lion and sun, hanging from a rod over the shelf -------------------
  const flag = click(group(X0 + 0.03, 2.17, 0.62, Math.PI / 2), 'flag', 'Lion and Sun');
  const fw = 0.94, fh = fw * 4 / 7, flagMap = new THREE.CanvasTexture(flagImage); flagMap.colorSpace = THREE.SRGBColorSpace; flagMap.anisotropy = 8;
  refs.flag = put(new THREE.PlaneGeometry(fw, fh, 40, 12), T(flagMap, { roughness: 0.95, side: THREE.DoubleSide }), 0, 0, 0, flag);
  refs.waveFlag = (t, strength) => { // still at the rod, loose at the bottom
    const g = refs.flag.geometry, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 + (0.5 - p.getY(i) / fh) * (0.008 + 0.03 * strength) * (1 + Math.sin(p.getX(i) * 15 - t * 7)));
    p.needsUpdate = true; g.computeVertexNormals();
  };
  refs.waveFlag(0, 0);
  const pole = cyl(0.011, 0.011, fw + 0.12, M('#6b4a2a'), 0, fh / 2, 0.012, flag, 12); pole.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) ball(0.02, M('#c9973f', { roughness: 0.35, metalness: 0.5 }), s * (fw / 2 + 0.06), fh / 2, 0.012, flag);

  // --- Shelves with toys -----------------------------------------------------
  const shelf = click(group(X0 + 0.19, 0, 0.62, Math.PI / 2), 'toys', 'My toys');
  const sw = 1.3, sh = 1.42, sd = 0.34;
  box(sw, 0.03, sd, oak, 0, sh, 0, shelf); for (const s of [-1, 1]) box(0.03, sh, sd, oak, s * (sw / 2 - 0.015), sh / 2, 0, shelf);
  for (const y of [0.06, 0.52, 0.97]) box(sw - 0.05, 0.026, sd - 0.01, oak, 0, y, 0, shelf);
  box(sw - 0.03, sh, 0.012, M('#7d4a26'), 0, sh / 2, -sd / 2 + 0.006, shelf, 0);
  contact(0.7, 1.7, X0 + 0.25, 0.62);
  const r = tex.rng(6);
  const books = (x0, x1, y, hMax) => { let x = x0; while (x < x1) { const w = 0.022 + r() * 0.03, h = hMax * (0.72 + r() * 0.28); const b = box(w, h, 0.2 + r() * 0.05, [red, blue, green, yellow, white, M('#7a3f7d'), M('#d9743a'), M('#2f3f56')][Math.floor(r() * 8)], x + w / 2, y + h / 2, 0.01, shelf, 0.004); if (r() < 0.6) { const band = box(w + 0.002, 0.012, 0.03, M('#f0d58a'), 0, h * 0.28, 0.105, b, 0); band.castShadow = false; } x += w + 0.002; } };
  books(-0.6, -0.08, 0.075, 0.36); books(0.12, 0.6, 0.535, 0.33);
  // toy box of bricks on the bottom shelf
  box(0.5, 0.24, 0.26, blue, 0.3, 0.195, 0.01, shelf, 0.02);
  for (let i = 0; i < 9; i++) { const b = box(0.09, 0.06, 0.06, [red, yellow, green, white][i % 4], 0.12 + (i % 5) * 0.09, 0.325 + (i > 4 ? 0.045 : 0), 0.02 + (r() - 0.5) * 0.12, shelf, 0.006); b.rotation.set(r(), r() * 3, r()); }
  // robot
  const bot = group(-0.42, 0.535, 0.02, 0.25, shelf); refs.robot = bot;
  box(0.15, 0.14, 0.1, M('#9fb0b8', { roughness: 0.35, metalness: 0.4 }), 0, 0.16, 0, bot, 0.015); box(0.11, 0.09, 0.09, M('#9fb0b8', { roughness: 0.35, metalness: 0.4 }), 0, 0.285, 0, bot, 0.015);
  for (const s of [-1, 1]) { box(0.045, 0.09, 0.07, red, s * 0.04, 0.045, 0, bot, 0.01); box(0.03, 0.13, 0.04, red, s * 0.095, 0.155, 0, bot, 0.01); ball(0.014, neon('#ffe45e'), s * 0.026, 0.295, 0.046, bot).castShadow = false; }
  cyl(0.004, 0.004, 0.06, black, 0, 0.36, 0, bot, 8); ball(0.012, red, 0, 0.392, 0, bot); box(0.08, 0.05, 0.006, yellow, 0, 0.17, 0.052, bot, 0.003);
  // racing car
  const car = group(-0.1, 0.535, 0.05, -0.5, shelf);
  box(0.2, 0.045, 0.09, red, 0, 0.045, 0, car, 0.018); box(0.1, 0.04, 0.078, M('#bfe3ee', { roughness: 0.2 }), -0.01, 0.083, 0, car, 0.015); box(0.2, 0.004, 0.018, white, 0, 0.068, 0, car, 0);
  for (const x of [-0.062, 0.062]) for (const z of [-0.045, 0.045]) cyl(0.024, 0.024, 0.018, black, x, 0.024, z, car, 18).rotation.x = Math.PI / 2;
  // rocket, on top
  const rocket = group(0.38, sh + 0.015, 0, 0, shelf); refs.rocket = rocket;
  const hull = [[0, 0.44], [0.03, 0.38], [0.058, 0.28], [0.064, 0.18], [0.05, 0.07], [0.036, 0.055]].map((p) => new THREE.Vector2(...p));
  put(new THREE.LatheGeometry(new THREE.SplineCurve(hull).getPoints(24).reverse(), 28), white, 0, 0, 0, rocket);
  const nose = [[0, 0.445], [0.031, 0.384], [0.0525, 0.312]].map((p) => new THREE.Vector2(...p)); put(new THREE.LatheGeometry(new THREE.SplineCurve(nose).getPoints(12).reverse(), 28), red, 0, 0, 0, rocket);
  put(new THREE.TorusGeometry(0.024, 0.006, 10, 24), yellow, 0, 0.23, 0.062, rocket); cyl(0.022, 0.022, 0.006, blue, 0, 0.23, 0.062, rocket).rotation.x = Math.PI / 2;
  const fin = new THREE.Shape(); fin.moveTo(0.03, 0.17); fin.quadraticCurveTo(0.12, 0.12, 0.125, 0); fin.quadraticCurveTo(0.09, 0.055, 0.04, 0.06);
  for (let i = 0; i < 3; i++) { const f = put(new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false }), red, 0, 0, 0, rocket); f.geometry.translate(0, 0, -0.006); f.rotation.y = i * 2.094 + 0.5; }
  // globe, top left
  const globe = group(-0.42, sh + 0.015, 0, 0, shelf); refs.globe = ball(0.1, T(tex.canvasTexture(256, 128, (g) => { g.fillStyle = '#3b8fc4'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#6cab54'; const q = tex.rng(2); for (let i = 0; i < 15; i++) { g.beginPath(); g.ellipse(20 + q() * 216, 25 + q() * 78, 7 + q() * 22, 6 + q() * 13, q() * 3, 0, 7); g.fill(); } }), { roughness: 0.4 }), 0, 0.17, 0, globe);
  cyl(0.05, 0.06, 0.015, oak, 0, 0.008, 0, globe); cyl(0.008, 0.008, 0.06, oak, 0, 0.04, 0, globe); put(new THREE.TorusGeometry(0.114, 0.005, 8, 40, Math.PI), yellow, 0, 0.17, 0, globe).rotation.z = -Math.PI / 2 - 0.3;
  // a straw cowboy hat between them
  const hat = group(0, sh + 0.02, 0.02, 0.3, shelf), straw = M('#b9793c', { side: THREE.DoubleSide });
  const brim = new THREE.CircleGeometry(0.16, 48, 0), bp = brim.attributes.position; for (let i = 1; i < bp.count; i++) { const a = Math.atan2(bp.getY(i), bp.getX(i)); bp.setZ(i, Math.cos(a) ** 2 * 0.055); bp.setY(i, bp.getY(i) * 0.8); } brim.computeVertexNormals();
  put(brim, straw, 0, 0.004, 0, hat).rotation.x = -Math.PI / 2;
  const crown = cyl(0.066, 0.086, 0.11, straw, 0, 0.06, 0, hat); crown.scale.z = 0.8; const hb = cyl(0.0865, 0.089, 0.018, red, 0, 0.02, 0, hat); hb.scale.z = 0.8;
  // middle shelf (top row): cassettes + blocks
  books(-0.6, -0.28, 0.985, 0.3); const bk = (l, c, x, y, z, ry, s = 0.13, parent = room) => { const m = T(tex.label(l, c, '#fff6df', '700 190px "Baloo 2"')); const p = M(c, { roughness: 0.6 }), b = box(s, s, s, [p, p, p, p, m, p], x, y, z, parent, 0.006); b.rotation.y = ry; return b; };
  bk('F', '#cf2f2b', -0.05, 1.045, 0.03, 0.2, 0.12, shelf); bk('A', '#2b62ad', 0.1, 1.045, 0.04, -0.15, 0.12, shelf); bk('R', '#3c9d57', 0.25, 1.045, 0.03, 0.1, 0.12, shelf); bk('I', '#e39a12', 0.4, 1.045, 0.04, -0.2, 0.12, shelf); bk('D', '#cf2f2b', 0.55, 1.045, 0.02, 0.05, 0.12, shelf);

  // --- Bed -------------------------------------------------------------------
  const bed = group(1.62, 0, -0.98);
  box(1.12, 0.2, 1.95, oak, 0, 0.24, 0, bed, 0.02); box(1.16, 0.62, 0.05, oak, 0, 0.42, -0.97, bed, 0.02); box(1.16, 0.32, 0.05, oak, 0, 0.27, 0.97, bed, 0.02);
  for (const x of [-0.52, 0.52]) for (const z of [-0.9, 0.9]) box(0.06, 0.16, 0.06, oak, x, 0.08, z, bed);
  box(1.04, 0.19, 1.86, white, 0, 0.42, 0, bed, 0.06);
  box(1.1, 0.13, 1.28, T(tex.comicBlanket(), { roughness: 1 }), 0, 0.485, 0.3, bed, 0.055);
  const pillow = ball(0.3, white, 0, 0.56, -0.66, bed); pillow.scale.set(1.15, 0.3, 0.62); pillow.rotation.x = 0.16;
  contact(1.7, 2.6, 1.55, -0.95);
  // gamepad on the bed
  const pad = click(group(-0.12, 0.555, 0.32, 0.5, bed), '#mission', 'Play a game');
  box(0.17, 0.034, 0.075, M('#5a5d68'), 0, 0.017, 0, pad, 0.015); for (const s of [-1, 1]) { const g = ball(0.036, M('#5a5d68'), s * 0.08, 0.017, 0.035, pad); g.scale.set(0.9, 0.62, 1.4); cyl(0.013, 0.014, 0.016, black, s * 0.034, 0.042, 0.022, pad, 14); }
  [red, yellow, green, blue].forEach((m, i) => cyl(0.0065, 0.0065, 0.008, m, 0.06 + [0.014, 0, -0.014, 0][i], 0.037, -0.012 + [0, 0.014, 0, -0.014][i], pad, 10)); box(0.034, 0.006, 0.011, black, -0.06, 0.036, -0.012, pad, 0.002); box(0.011, 0.006, 0.034, black, -0.06, 0.036, -0.012, pad, 0.002);

  // --- On the floor ------------------------------------------------------------
  // The striped plastic football every street had.
  const foot = click(ball(0.12, T(tex.canvasTexture(256, 128, (g) => { g.fillStyle = '#d5262b'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 0, 9, 128); }), { roughness: 0.3 }), 1.2, 0.12, 1.25), 'ball', 'Kick it');
  foot.rotation.set(0.5, 0, 0.6); refs.ball = foot; refs.ballShadow = contact(0.34, 0.34, 1.2, 1.25, 0.006);
  bk('J', '#e39a12', -1.0, 0.09, 1.2, 0.35, 0.15); bk('S', '#2b62ad', -0.8, 0.09, 1.28, -0.2, 0.15); contact(0.55, 0.36, -0.9, 1.24, 0.021);

  // Glow-in-the-dark stars, only visible with the light off
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 1.571, q = i % 2 ? 0.42 : 1; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  const sg = new THREE.ShapeGeometry(star); refs.stars = new THREE.MeshBasicMaterial({ color: '#c8ff9a', transparent: true, opacity: 0, toneMapped: false });
  for (let i = 0; i < 34; i++) {
    const back = r() < 0.6, s = 0.012 + r() * 0.02, y = 2.36 + r() * 0.33;
    const m = put(sg, refs.stars, back ? X0 + 0.15 + r() * (W - 0.3) : X0 + 0.006, y, back ? Z0 + 0.006 : Z0 + 0.15 + r() * (D - 0.3), room, false);
    m.receiveShadow = false; m.scale.setScalar(s); m.rotation.set(0, back ? 0 : Math.PI / 2, 0); m.rotateZ(r() * 3);
  }
  return { room, pick, refs };
}
