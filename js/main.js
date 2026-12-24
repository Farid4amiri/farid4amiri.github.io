import * as THREE from 'three';
import { buildRoom, POSTERS, W, D, H } from './room.js';
import { mountMission } from './mission.js';
import { mountFirstPage } from './firstpage.js';

const $ = (s) => document.querySelector(s), root = document.documentElement;
const desktop = $('#desktop'), tip = $('#tip'), lightBtn = $('#light');
const WINDOWS = ['about', 'projects', 'project', 'firstcode', 'mission', 'contact'];
const still = matchMedia('(prefers-reduced-motion: reduce)');

// --- The computer's own programs -------------------------------------------

const mission = mountMission({ canvas: $('#game'), says: $('#gamesays'), button: $('#play') });
mountFirstPage({ source: $('#source'), result: $('#result'), run: $('#run'), undo: $('#undo') });
const tick = () => { $('#clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
tick(); setInterval(tick, 10000);

// --- Loading ---------------------------------------------------------------

const picture = (id, w, h) => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); ok(c); };
  img.onerror = no; img.src = `posters/${id}.svg`;
});
const fonts = Promise.all(['700 74px "Baloo 2"', '50px "Patrick Hand"'].map((f) => document.fonts.load(f))).catch(() => {});

Promise.all([Promise.all(POSTERS.map((id) => picture(id, 1000, 1400))), picture('lionsun', 1400, 800), fonts])
  .then(([posters, flag]) => start(Object.fromEntries(POSTERS.map((id, i) => [id, posters[i]])), flag))
  .catch((e) => console.warn('No 3D here, showing the plain page.', e));

// --- Scene -----------------------------------------------------------------

function start(posterImages, flagImage) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.05, 60);
  const { room, pick, refs } = buildRoom(posterImages, flagImage);
  scene.add(room);

  const sky = new THREE.HemisphereLight('#fff', '#a88474', 1), sun = new THREE.DirectionalLight('#fff0dc', 1);
  sun.position.set(3.4, 5.2, 4.2); sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.2, bottom: -3.2, near: 1, far: 14 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.018; sun.shadow.radius = 5;
  const lamp = new THREE.SpotLight('#ffc070', 1, 4, 1.05, 0.8, 1.6); lamp.position.set(-1.32, 1.2, -1.72); lamp.target.position.set(-1.0, 0.7, -1.4);
  const lampWall = new THREE.PointLight('#ffb866', 1, 2.6, 1.8); lampWall.position.set(-1.3, 1.32, -1.6);
  const screen = new THREE.PointLight('#5fd3e0', 1, 3.4, 1.7); screen.position.set(-0.82, 1.08, -1.0);
  const neon = new THREE.PointLight('#a35cff', 1, 2.2, 1.8); neon.position.set(0.02, 0.95, -1.18);
  const night = new THREE.DirectionalLight('#7a8cff', 1); night.position.set(1.5, 2.4, -3);
  scene.add(sky, sun, lamp, lamp.target, lampWall, screen, neon, night);

  // --- Where the camera can be ---
  const views = { room: { pos: new THREE.Vector3(), look: new THREE.Vector3() } };
  // The camera circles `centre` at `dist`. Zooming moves both; `home` and `far` are the whole-room view.
  const home = new THREE.Vector3(-0.05, 1.12, -0.15), NEAR = 0.38;
  const orbit = { yaw: 0.6, pitch: 0.4, dist: 10, centre: home.clone(), wantYaw: 0.6, wantPitch: 0.4, wantDist: 10, wantCentre: home.clone(), far: 10, clear: 10 };
  const v = new THREE.Vector3();
  const corners = []; for (const x of [-W / 2 - 0.12, W / 2]) for (const y of [-0.15, H]) for (const z of [-D / 2 - 0.12, D / 2]) if (!(y > 0 && x > 0 && z > 0)) corners.push(new THREE.Vector3(x, y, z));
  const tan = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const shape = { w: 1, h: 1, screenRect: null };

  function fitRoom() { // distance at which the whole room is just in view
    const probe = camera.clone(), portrait = camera.aspect < 0.9, limitX = portrait ? 1.13 : 0.94;
    let lo = 3, hi = 40;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2; orbitPoint(0.6, 0.4, d, probe.position, home); probe.lookAt(home); probe.updateMatrixWorld();
      const ok = corners.every((c) => { v.copy(c).project(probe); return Math.abs(v.x) < limitX && v.y < 0.84 && v.y > -0.94; });
      if (ok) hi = d; else lo = d;
    }
    const k = hi / orbit.far; orbit.far = hi; orbit.dist *= k; orbit.wantDist *= k; // keep the zoom when the window changes
  }
  const orbitPoint = (yaw, pitch, d, out, around) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(around);

  /** A view straight at an object. `fill` is how much of the window it takes up. */
  function facing(obj, w, h, fillW, fillH, shift = 0) {
    const at = obj.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
    const tall = Math.max(h / fillH, w / fillW / camera.aspect), pos = at.clone().addScaledVector(n, tall / 2 / tan());
    pos.y -= shift * tall; at.y -= shift * tall;
    return { pos, look: at };
  }

  function resize() {
    shape.w = innerWidth; shape.h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * quality); renderer.setSize(shape.w, shape.h, false);
    camera.aspect = shape.w / shape.h; camera.updateProjectionMatrix();
    room.updateMatrixWorld(true);
    fitRoom();
    views.pc = facing(refs.screen, 0.42, 0.315, 0.9, 0.86);
    for (const id of POSTERS) views[`poster-${id}`] = facing(refs.posters[id], 0.62, 0.868, 0.8, 0.6, 0.11);
    // The page that takes over the monitor sits exactly on its glass, or fills a small window.
    const k = shape.h / ((views.pc.pos.z - views.pc.look.z) * 2 * tan()), w = 0.421 * k, h = 0.316 * k, full = w < 760 || h < 520;
    root.classList.toggle('full', full);
    Object.assign(desktop.style, full ? { width: '100%', height: '100%', left: 0, top: 0 } : { width: `${w}px`, height: `${h}px`, left: `${(shape.w - w) / 2}px`, top: `${(shape.h - h) / 2}px` });
    if (place !== 'room') { from = null; Object.assign(cam, snapshot(views[place])); }
    dirty = true;
  }

  // --- Going places ---
  let place = 'room', from = null, travel = 1, quality = 1, dirty = true, returnTo = null;
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const snapshot = (a) => ({ pos: a.pos.clone(), look: a.look.clone() });

  function route(first) {
    const h = decodeURIComponent(location.hash.slice(1));
    const next = WINDOWS.includes(h) || h === 'computer' ? 'pc' : POSTERS.some((p) => h === `poster-${p}`) ? h : 'room';
    document.querySelectorAll('.win').forEach((w) => w.classList.toggle('open', w.id === h));
    document.querySelectorAll('#posters article').forEach((a) => a.classList.toggle('open', a.id === h));
    document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${h}` || (h.startsWith('poster-') && a.hash.startsWith('#poster')) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    if (h !== 'mission') mission.stop();
    const i = POSTERS.indexOf(h.slice(7));
    if (i >= 0) { $('#prev').hash = `poster-${POSTERS[(i + 3) % 4]}`; $('#next').hash = `poster-${POSTERS[(i + 1) % 4]}`; }
    root.classList.toggle('away', next !== 'room');
    root.classList.toggle('to-pc', next === 'pc');
    root.classList.toggle('at-poster', next.startsWith('poster'));
    desktop.inert = next !== 'pc'; $('#posters').inert = !next.startsWith('poster');
    if (next !== place) {
      if (next !== 'pc') root.classList.remove('at-pc');
      if (place === 'room') wholeRoom();
      from = snapshot(cam); travel = first || still.matches ? 1 : 0; place = next;
    }
    if (first) travel = 1;
    tip.classList.remove('on'); root.classList.remove('can-click');
    scrollTo(0, 0); document.body.scrollTop = 0; desktop.scrollTop = 0;
    if (!first) {
      const target = document.querySelector('.win.open h2') || (next === 'pc' ? $('.icons a') : document.querySelector('#posters article.open h2'));
      if (target) { if (target.matches('h2')) target.tabIndex = -1; setTimeout(() => target.focus({ preventScroll: true }), still.matches ? 0 : 60); }
      else if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    }
    dirty = true;
  }
  addEventListener('hashchange', () => route(false));
  // Links to "#" don't fire hashchange cleanly in every browser, so leave through one door.
  const leave = () => { history.pushState(null, '', location.pathname + location.search); route(false); };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="#"]'); if (a) { e.preventDefault(); leave(); }
    const n = e.target.closest('nav a'); if (n) returnTo = n;
  });
  addEventListener('popstate', () => route(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && place !== 'room') leave(); });

  // --- Zoom ---
  const zoomIn = $('#zoomin'), zoomOut = $('#zoomout'), whole = $('#whole');
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  const solidHit = () => ray.intersectObject(room, true).find((h) => !h.object.material.transparent);
  const aimRay = (x, y) => { at.set((x / shape.w) * 2 - 1, 1 - (y / shape.h) * 2); ray.far = Infinity; ray.setFromCamera(at, camera); };

  function zoomed() {
    const o = orbit; o.wantCentre.set(THREE.MathUtils.clamp(o.wantCentre.x, -W / 2, W / 2), THREE.MathUtils.clamp(o.wantCentre.y, 0, H), THREE.MathUtils.clamp(o.wantCentre.z, -D / 2, D / 2));
    zoomIn.disabled = o.wantDist <= NEAR * 1.01; zoomOut.disabled = whole.hidden = o.wantDist >= o.far * 0.995; root.classList.toggle('close', o.wantDist < o.far * 0.75); dirty = true;
  }
  /** Zoom by a factor (below 1 is closer), keeping whatever is at this spot of the window where it is. */
  function zoomAt(x, y, factor) {
    if (place !== 'room' || travel < 1) return;
    const o = orbit, d = THREE.MathUtils.clamp(o.wantDist * factor, NEAR, o.far), f = d / o.wantDist;
    if (f < 1) { aimRay(x, y); const p = solidHit()?.point || o.wantCentre; o.wantCentre.sub(p).multiplyScalar(f).add(p); }
    else if (f > 1) o.wantCentre.sub(home).multiplyScalar(Math.max(0, (o.far - d) / (o.far - o.wantDist))).add(home); // drift back to the middle
    o.wantDist = d; zoomed();
  }
  function wholeRoom() { orbit.wantDist = orbit.far; orbit.wantCentre.copy(home); zoomed(); }
  function lookClosely(obj, d, lift) { obj.getWorldPosition(orbit.wantCentre); orbit.wantCentre.y += lift; orbit.wantDist = d; orbit.wantYaw = 0.45; orbit.wantPitch = 0.32; zoomed(); }
  /** Turn around the thing in the middle of the window, not a point behind it. */
  function pivotOnView() {
    const o = orbit; if (o.wantDist > o.far * 0.6) return;
    aimRay(shape.w / 2, shape.h / 2); const h = solidHit(); if (!h || h.distance > o.far) return;
    o.centre.copy(h.point); o.dist = o.clear = h.distance; o.wantCentre.copy(h.point); o.wantDist = Math.max(NEAR, h.distance); o.wantYaw = o.yaw; o.wantPitch = o.pitch;
  }
  /** Up close, how far back the camera can sit before something gets between it and what it looks at. */
  function clearDistance() {
    const o = orbit; if (o.dist > 2.6) return o.dist;
    orbitPoint(o.yaw, o.pitch, 1, v, new THREE.Vector3()); ray.set(o.centre.clone().addScaledVector(v, 0.04), v); ray.far = o.dist;
    const h = solidHit(); return h ? Math.max(0.2, h.distance * 0.9) : o.dist;
  }
  const deskSpot = refs.screen.getWorldPosition(new THREE.Vector3());
  zoomIn.addEventListener('click', () => { // the first steps lead to the desk, after that straight ahead
    if (orbit.wantDist < orbit.far * 0.3) return zoomAt(shape.w / 2, shape.h / 2, 0.6);
    orbit.wantCentre.lerp(deskSpot, 0.6); orbit.wantDist *= 0.6; zoomed();
  });
  zoomOut.addEventListener('click', () => zoomAt(shape.w / 2, shape.h / 2, 1 / 0.6));
  whole.addEventListener('click', () => { wholeRoom(); zoomIn.focus({ preventScroll: true }); });
  addEventListener('keydown', (e) => {
    if (place !== 'room' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') zoomIn.click(); else if (e.key === '-') zoomOut.click(); else if (e.key === '0' || e.key === 'Escape') wholeRoom();
  });

  // --- Light switch ---
  let dark = 0, wantDark = 0;
  function toggleLight() {
    wantDark = wantDark ? 0 : 1; root.classList.toggle('dark', !!wantDark);
    lightBtn.textContent = wantDark ? 'Lights on' : 'Lights off'; lightBtn.setAttribute('aria-pressed', String(!!wantDark)); dirty = true;
  }
  lightBtn.addEventListener('click', toggleLight);
  function light(k) {
    const day = 1 - k;
    sky.intensity = 1.75 * day + 0.2 * k; sky.color.set('#fff8f0').lerp(new THREE.Color('#7686ff'), k); sun.intensity = 2.5 * day;
    lamp.intensity = 5 * day; lampWall.intensity = 0.7 * day; screen.intensity = 0.35 + 1.5 * k; neon.intensity = 0.35 + 1.1 * k; night.intensity = 0.4 * k;
    refs.bulb.color.set('#fff0c4').lerp(new THREE.Color('#5a4a3a'), k); refs.stars.opacity = k; refs.sky.color.set('#ffffff').lerp(new THREE.Color('#33407c'), k);
  }

  // --- Things to play with ---
  const ballState = { y: 0.12, vy: 0, vx: 0, vz: 0 }; let launch = 0, wind = 0;
  const act = {
    light: toggleLight,
    ball() { const a = Math.random() * 6.283; ballState.vy = 2.6; ballState.vx = Math.cos(a) * 0.8; ballState.vz = Math.sin(a) * 0.8; },
    toys() { if (!launch) launch = 0.001; },
    flag() { if (!still.matches) wind = 4; },
    tea() { lookClosely(refs.tea, 0.46, 0.055); },
  };
  function toys(dt, t) {
    const b = refs.ball, s = ballState;
    if (s.vy || s.y > 0.12 || Math.hypot(s.vx, s.vz) > 0.01) {
      s.vy -= 9.8 * dt; s.y += s.vy * dt;
      if (s.y < 0.12) { s.y = 0.12; s.vy = s.vy < -0.5 ? -s.vy * 0.72 : 0; s.vx *= 0.8; s.vz *= 0.8; }
      b.position.x += s.vx * dt; b.position.z += s.vz * dt;
      // keep to the free bit of floor in front of the bed
      if (b.position.x < 0.75 || b.position.x > 2.1) { s.vx *= -1; b.position.x = THREE.MathUtils.clamp(b.position.x, 0.75, 2.1); }
      if (b.position.z < 0.5 || b.position.z > 1.8) { s.vz *= -1; b.position.z = THREE.MathUtils.clamp(b.position.z, 0.5, 1.8); }
      b.position.y = s.y; b.rotation.z -= (s.vx * dt) / 0.12; b.rotation.x += (s.vz * dt) / 0.12;
      if (s.y === 0.12) { s.vx *= 1 - dt * 1.5; s.vz *= 1 - dt * 1.5; }
      refs.ballShadow.position.set(b.position.x, 0.02, b.position.z); refs.ballShadow.scale.setScalar(1 + (s.y - 0.12) * 0.6);
    }
    if (launch) {
      launch += dt; const k = Math.min(1, launch / 4.2), up = Math.sin(k * Math.PI);
      refs.rocket.position.y = 1.435 + up * 0.85 + (launch < 0.5 ? Math.sin(launch * 90) * 0.003 : 0); refs.rocket.rotation.y = k * 12.566;
      refs.robot.rotation.y = 0.25 + Math.sin(k * 31.4) * 0.3 * (1 - k); refs.globe.rotation.y += dt * 5 * up;
      if (k === 1) { launch = 0; refs.rocket.position.y = 1.435; }
    }
    if (wind) { wind = Math.max(0, wind - dt); refs.waveFlag(t, Math.min(1, wind, (4 - wind) * 3)); }
    refs.steam.value = t; refs.fans.forEach((f, i) => { f.rotation.z = t * (i ? -7 : 8); });
    screen.color.setHSL(0.51 + Math.sin(t * 0.7) * 0.015, 0.65, 0.62);
  }

  // --- Pointer: drag to look around, click to use ---
  const canvas = renderer.domElement, fingers = new Map(); let pinch = null, drag = null, over = null;
  function under(e) {
    if (place !== 'room') return null;
    aimRay(e.clientX, e.clientY);
    for (const hit of ray.intersectObject(room, true)) { if (hit.object.material === refs.stars) continue; for (let o = hit.object; o; o = o.parent) if (o.userData?.action) return o; return null; }
    return null;
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); const px = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1);
    zoomAt(e.clientX, e.clientY, Math.exp(THREE.MathUtils.clamp(px, -240, 240) * (e.ctrlKey ? 0.01 : 0.0018)));
  }, { passive: false });
  const grip = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  function pinching() { // two fingers: spread to zoom, slide to move sideways
    const g = grip(), o = orbit; zoomAt(g.x, g.y, pinch.d / g.d);
    if (o.wantDist < o.far * 0.98) {
      const m = (2 * tan() * o.wantDist) / shape.h;
      o.wantCentre.add(v.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar((pinch.x - g.x) * m)).add(v.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar((g.y - pinch.y) * m)); zoomed();
    }
    pinch = g;
  }
  const lift = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; };
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
    if (fingers.size === 2) { drag = null; pinch = grip(); return; }
    if (fingers.size > 2) return;
    if (place === 'room' && travel === 1) pivotOnView();
    drag = { x: e.clientX, y: e.clientY, yaw: orbit.wantYaw, pitch: orbit.wantPitch, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) { pinching(); return; }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 7) drag.moved = true;
      if (drag.moved && place === 'room') { orbit.wantYaw = THREE.MathUtils.clamp(drag.yaw - dx * 0.004, 0.05, 1.45); orbit.wantPitch = THREE.MathUtils.clamp(drag.pitch + dy * 0.003, 0.08, 0.95); dirty = true; }
      if (drag.moved) { tip.classList.remove('on'); return; }
    }
    if (e.pointerType !== 'mouse') return;
    over = under(e); root.classList.toggle('can-click', !!over); tip.classList.toggle('on', !!over);
    if (over) { tip.textContent = over.userData.tip; const half = tip.offsetWidth / 2 + 8; tip.style.transform = `translate(${THREE.MathUtils.clamp(e.clientX, half, shape.w - half)}px, ${e.clientY - 20}px) translate(-50%, -100%)`; }
  });
  canvas.addEventListener('pointerup', (e) => {
    lift(e); const click = drag && !drag.moved; drag = null; if (!click) return;
    if (place.startsWith('poster')) return leave();
    const o = under(e); if (!o) return;
    returnTo = null; const a = o.userData.action; if (a[0] === '#') location.hash = a; else act[a](); dirty = true;
  });
  canvas.addEventListener('pointercancel', (e) => { lift(e); drag = null; });
  canvas.addEventListener('pointerleave', () => { tip.classList.remove('on'); });

  // --- Every frame ---
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  let last = performance.now(), slow = 0, seen = 0, t = 0;
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    if (still.matches && !dirty && !launch && dark === wantDark && !ballState.vy && ballState.y <= 0.12) return;
    if (root.classList.contains('at-pc') && !dirty) return; // the page covers the monitor; let the graphics card rest
    dirty = false; if (!still.matches) t += dt;
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 7);
    orbit.yaw += (orbit.wantYaw - orbit.yaw) * k; orbit.pitch += (orbit.wantPitch - orbit.pitch) * k;
    orbit.centre.lerp(orbit.wantCentre, k); orbit.dist += (orbit.wantDist - orbit.dist) * k;
    orbit.clear = Math.min(orbit.dist, orbit.clear + (clearDistance() - orbit.clear) * (still.matches ? 1 : 1 - Math.exp(-dt * 12)));
    const sway = still.matches || drag ? 0 : Math.sin(t * 0.35) * 0.022 * (orbit.dist / orbit.far);
    orbitPoint(orbit.yaw + sway, orbit.pitch, orbit.clear, views.room.pos, orbit.centre); views.room.look.copy(orbit.centre);
    const to = views[place];
    if (travel < 1) {
      travel = Math.min(1, travel + dt / 1.25); const e = ease(travel);
      cam.pos.lerpVectors(from.pos, to.pos, e); cam.look.lerpVectors(from.look, to.look, e);
    } else { cam.pos.copy(to.pos); cam.look.copy(to.look); }
    if (travel === 1 && place === 'pc') root.classList.add('at-pc');
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    if (dark !== wantDark) { dark = still.matches ? wantDark : THREE.MathUtils.clamp(dark + Math.sign(wantDark - dark) * dt * 2.4, 0, 1); light(dark); }
    toys(dt, t);
    renderer.render(scene, camera);
    if (!still.matches && ++seen > 60 && raw < 0.5) { // trade sharpness for smoothness on slow devices
      slow = raw > 0.027 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 45 && quality > 0.5) { quality -= 0.2; slow = seen = 0; resize(); }
    }
  }

  resize(); light(0);
  orbit.dist = orbit.wantDist = orbit.clear = orbit.far; zoomed();
  orbitPoint(orbit.yaw, orbit.pitch, orbit.dist, views.room.pos, home); views.room.look.copy(home); Object.assign(cam, snapshot(views.room));
  route(true);
  addEventListener('resize', resize);
  frame(performance.now());
  renderer.setAnimationLoop(frame);
  root.classList.add('live');
}
