/* Underglow: the 3D cavern. Knows how things look and move, never what is allowed.
 * Things that rest or follow (pieces in hand, hexes, ledges, the camera) move on springs, so a new
 * goal never causes a jump. Journeys with a fixed end (a piece flying to its hex) are timed.
 * Every method that animates returns a promise that resolves when it lands. */
(function (root) {
  'use strict';
  const T = root.THREE, UG = root.UG, P = root.UGPieces, SQ = Math.sqrt(3), TAU = Math.PI * 2;
  const { H, DUST, M, time, piece, tileMesh, ledgeMeshes, shardGeos, hitMesh, ringMesh, halo, creature } = P, glowOf = id => root.UGArt.glow(id);
  const rr = (a, b) => a + (b - a) * Math.random(), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = u => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
  const E = { out: t => 1 - (1 - t) ** 3, in: t => t * t * t, io: smooth, back: t => 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2, lin: t => t };

  let keyLight, renderer, scene, camera, composer, sparks, motes, fx, board, row, handGroup, webGroup, ghost = null, glowRing, box, hooks = {};
  let tiles = {}, ledges = [], hand = [], webs = {}, selected = -1, centre = V(), insets = { l: 0, r: 0, t: 0, b: 0 };
  const view = { d: 24, dGoal: 24, dV: 0, ox: 0, oxGoal: 0, oxV: 0, oy: 0, oyGoal: 0, oyV: 0, rot: 0, rotGoal: 0, rotV: 0, z: 7, zGoal: 7, zV: 0, sink: 0, sinkGoal: 0, sinkV: 0, mx: 0, my: 0, pmx: 0, pmy: 0, lift: 0, push: 0, shake: 0, sway: 0, swayGoal: 0 };
  let calm = false, speed = 1, held = false, gap = 0, shelf = 4, marks = [], omen = null, drag = null, planItems = [], planSig = '', tweens = [], gen = 0, running = false, last = 0, moved = null, stir = 0;
  let quality = 3, slow = 0, settleIn = 0, lockQuality = false;

  /* ---------- time ---------- */
  function tween(dur, fn, o = {}) {
    const k = calm ? .45 : speed; dur *= k;
    return new Promise(res => tweens.push({ t: -(o.delay || 0) * k, dur, fn, ease: o.ease || E.io, res }));
  }
  const wait = s => tween(s, () => {}, { ease: E.lin });
  /** A spring from o[k] to its goal. w: speed. z: 1 settles without overshoot, less is bouncier. */
  function spring(o, k, goal, w, z, dt) { const v = k + 'V', was = o[v] || 0; o[v] = was + ((goal - o[k]) * w - was * 2 * z) * w * dt; o[k] += o[v] * dt; }

  const hexPos = k => { const [q, r] = UG.unkey(k); return V(SQ * (q + r / 2), 0, 1.5 * r).sub(centre); };
  const lap = (m, i) => (m === 'cap' && i ? .1 : 0); // a cap sits a little way down its stem
  const height = list => list.reduce((y, g) => y + H[g.userData.m] - (g.userData.m === 'cap' ? .06 : 0), 0);
  const world = (k, up = 0) => tiles[k].g.localToWorld(V(0, up, 0));
  const at = o => o.getWorldPosition(V());

  /* ---------- setting up ---------- */
  function init(container, callbacks, opts = {}) {
    box = container; hooks = callbacks; calm = !!opts.calm;
    renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    container.appendChild(renderer.domElement);
    scene = new T.Scene(); scene.fog = new T.Fog('#171232', 26, 62); camera = new T.PerspectiveCamera(30, 1, .5, 160);
    scene.add(new T.HemisphereLight('#9a96e8', '#143f4c', 1.05));
    keyLight = new T.DirectionalLight('#dfe4ff', 2.5); keyLight.position.set(-6, 15, 6); keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048); keyLight.shadow.radius = 4; keyLight.shadow.bias = -.0006; keyLight.shadow.normalBias = .03;
    Object.assign(keyLight.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 2, far: 40 });
    const rim = new T.DirectionalLight('#ff7fb5', 1.1); rim.position.set(9, 5, -10);
    const under = new T.PointLight('#27c4cf', 60, 30, 1.6); under.position.set(0, -6, 2);
    scene.add(keyLight, rim, under); scene.userData.back = root.UGBackdrop.backdrop(); scene.add(scene.userData.back);
    board = new T.Group(); row = new T.Group(); handGroup = new T.Group(); webGroup = new T.Group(); board.add(webGroup); motes = root.UGBackdrop.makeMotes(); glowRing = ringMesh('#fff3c9', .74, .86);
    scene.add(board, row, handGroup, motes); fx = root.UGEffects(scene, board); sparks = fx.sparks;
    composer = new T.EffectComposer(renderer); composer.addPass(new T.RenderPass(scene, camera));
    composer.addPass(new T.UnrealBloomPass(new T.Vector2(256, 256), .5, .65, .82)); composer.addPass(new T.OutputPass());
    bindInput(); resize(); root.addEventListener('resize', resize); warm();
    running = true; last = performance.now(); requestAnimationFrame(loop);
  }
  /* Draw one tiny copy of everything that will ever appear, so shaders and pictures are ready before they are needed. */
  function warm() {
    const g = new T.Group(); g.position.set(0, 0, 0); g.scale.setScalar(.002);
    for (const m of Object.keys(H)) g.add(piece(m), piece(m, 'plan'), piece(m, true));
    for (const c of root.UGCards.CREATURES) g.add(orbParts(c.id)); for (let i = 0; i < 4; i++) g.add(...ledgeMeshes(i)); for (const s of shardGeos()) g.add(new T.Mesh(s.geo, M.stone));
    const r = ringMesh('#ffffff'), r2 = ringMesh('#ffffff', 0, .86); r.visible = r2.visible = true; g.add(r, r2, webMesh(V(), V(1, 0, 0), '#ffffff')); g.traverse(o => { o.frustumCulled = false; });
    aim(camera, 24); scene.add(g); fx.ring(V(), '#000000'); fx.glint(V(), '#000000'); fx.beam(V(), '#000000'); fx.ribbon(V(), V(1), '#000000'); fx.step(.01);
    renderer.shadowMap.needsUpdate = true; render(); scene.remove(g); fx.clear();
  }
  // Level 3 to 0: how many pixels to draw, how smooth the edges are, and whether there is bloom
  const LEVELS = [{ px: 1.0e6 }, { px: 1.3e6, aa: 2 }, { px: 2.1e6, aa: 4 }, { px: 3.7e6, aa: 4 }];
  function resize() {
    const w = box.clientWidth || 1, h = box.clientHeight || 1, L = LEVELS[quality], dpr = Math.min(root.devicePixelRatio || 1, 2, Math.max(.6, Math.sqrt(L.px / (w * h))));
    for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== (L.aa || 0)) { t.samples = L.aa || 0; t.dispose(); }
    renderer.setPixelRatio(dpr); renderer.setSize(w, h); composer.setPixelRatio(dpr); composer.setSize(w, h);
    camera.aspect = w / h; sparks.m.uniforms.px.value = motes.material.uniforms.px.value = h * dpr / (2 * Math.tan(camera.fov * Math.PI / 360)); fit(); stir = 1;
  }
  function setInsets(i) { insets = i; fit(); }
  function setQuality(mode) { lockQuality = mode !== 'auto'; quality = mode === 'low' ? 0 : 3; slow = 0; keyLight.castShadow = quality > 0; resize(); }

  /* Work out how far back the camera must sit for the floor and ledges to fill the free area. */
  function fit(snap) {
    if (!camera || !Object.keys(tiles).length) return;
    const w = box.clientWidth, h = box.clientHeight, pts = [], c = Math.cos(view.rotGoal), s = Math.sin(view.rotGoal); let front = -99;
    for (const k in tiles) { const p = tiles[k].home, x = p.x * c + p.z * s, z = -p.x * s + p.z * c; front = Math.max(front, z); pts.push(V(x - .9, 0, z), V(x + .9, 0, z), V(x, 1.7, z - .5), V(x, 0, z + 1)); }
    view.zGoal = front + 3.05; if (row.visible) for (const x of [-6, 6]) pts.push(V(x, -.3, view.zGoal + 1.35), V(x, .9, view.zGoal));
    const safeW = Math.max(120, w - insets.l - insets.r) / w * 2, safeH = Math.max(120, h - insets.t - insets.b) / h * 2, cam = camera.clone(), v = V(); cam.clearViewOffset(); cam.updateProjectionMatrix();
    let lo = 6, hi = 90, bb;
    const measure = d => {
      aim(cam, d); cam.updateMatrixWorld(); bb = [9, 9, -9, -9]; for (const p of pts) { v.copy(p).project(cam); bb[0] = Math.min(bb[0], v.x); bb[1] = Math.min(bb[1], v.y); bb[2] = Math.max(bb[2], v.x); bb[3] = Math.max(bb[3], v.y); }
      return bb[2] - bb[0] <= safeW * .97 && bb[3] - bb[1] <= safeH * .97;
    };
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (measure(mid)) hi = mid; else lo = mid; } measure(hi); view.dGoal = hi;
    view.oxGoal = ((bb[0] + bb[2]) / 2 - (-1 + insets.l / w * 2 + safeW / 2)) * w / 2; view.oyGoal = -((bb[1] + bb[3]) / 2 - (1 - insets.t / h * 2 - safeH / 2)) * h / 2;
    if (snap) { for (const k of ['d', 'ox', 'oy', 'z']) { view[k] = view[k + 'Goal']; view[k + 'V'] = 0; } }
  }
  function aim(cam, d, az = 0, up = 0) { const el = .9 + up; cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, 1.6 + Math.cos(az) * Math.cos(el) * d); cam.lookAt(0, 0, 1.6); }

  /* ---------- loading a state ---------- */
  function clear() {
    for (const k in tiles) board.remove(tiles[k].g); row.clear(); handGroup.clear(); // all of them, also a ledge that is still falling
    setPlan(null); setGhost(null); setMarks([]); webGroup.clear(); webs = {}; tiles = {}; ledges = []; hand = []; selected = -1; drag = null;
  }
  function load(s, intro) {
    gen++; tweens.splice(0).forEach(t => t.res()); fx.clear(); clear(); settleIn = 1.2; stir = 1;
    const raw = Object.keys(s.hexes).map(k => { const [q, r] = UG.unkey(k); return [SQ * (q + r / 2), 1.5 * r]; }), mid = i => (Math.min(...raw.map(p => p[i])) + Math.max(...raw.map(p => p[i]))) / 2; centre = V(mid(0), 0, mid(1));
    for (const k of Object.keys(s.hexes)) {
      const g = new T.Group(), home = hexPos(k), ring = ringMesh('#ffffff'), lit = ringMesh('#ffffff', .88, .97), wash = ringMesh('#ffffff', 0, .86), hit = hitMesh('hex'); hit.userData.hex = k;
      g.position.copy(home); g.add(tileMesh(k), ring, lit, wash, hit); board.add(g);
      tiles[k] = { g, home, ring, lit, wash, hit, stack: [], y: 0, yV: 0, rx: 0, rxV: 0, rz: 0, rzV: 0, rise: 0, want: 0, wantAt: 0, light: 0, orb: null, live: 0 };
      s.hexes[k].stack.forEach(m => addToTile(k, piece(m))); if (s.hexes[k].light) addOrb(k, s.hexes[k].light);
    }
    shelf = s.ledges.length; s.ledges.forEach((l, i) => { ledges[i] = l ? makeLedge(i, l.p) : null; });
    hand = s.hand.map(m => { const p = piece(m); toHand(p); return p; }); held = !!s.propped; gap = Math.max(0, s.ledges.findIndex(l => !l)); if (intro) view.rotGoal = view.rot = view.rotV = 0;
    layoutHand(true); drawWeb(s); view.sinkGoal = view.sink = s.drafted ? 1 : 0; fit(true);
    for (const l of ledges) if (l) l.x = ledgeX(l);
    if (!intro) return Promise.resolve();
    view.d = view.dGoal * 1.32; view.dV = 0; view.rot = -.55; tween(2.2, e => { view.lift = .3 * (1 - e); }, { ease: E.out });
    // The floor assembles in a spiral, each hex tipping as it arrives
    const jobs = Object.values(tiles).map(t => { const d = t.home.length(), a = (Math.atan2(t.home.x, t.home.z) / TAU + 1) % 1; t.rise = -18; t.rx = rr(-.7, .7); t.rz = rr(-.7, .7); let lit = false; return tween(1.05, e => { t.rise = -18 * (1 - e); if (!lit && t.rise > -9) { lit = true; t.light = .8; t.wash.material.color.set('#8d7bff'); } }, { delay: .05 + d * .075 + a * .22, ease: E.back }).then(() => { t.yV -= 1.1; }); });
    ledges.forEach((l, i) => { if (l) jobs.push(arrive(l, .55 + i * .1)); }); return Promise.all(jobs);
  }
  /** Take a turn back: load the earlier state, then let every piece that moved travel home. */
  function rewind(s) {
    const snap = () => { const out = {}; for (const k in tiles) tiles[k].stack.forEach((p, i) => { out[`${k}:${i}`] = p; }); ledges.forEach((l, i) => { if (l) l.pieces.forEach((p, j) => { out[`ledge${i}:${j}`] = p; }); }); hand.forEach((p, i) => { out[`hand${i}:${p.userData.m}`] = p; }); return out; };
    scene.updateMatrixWorld(true); const old = snap(), was = {}, orbs = Object.keys(tiles).filter(k => tiles[k].orb).map(k => [k, at(tiles[k].orb), tiles[k].lit.material.color.getHex()]), sink = view.sink, gaps = ledges.map(l => !l);
    for (const k in old) was[k] = { m: old[k].userData.m, at: at(old[k]), scale: old[k].scale.x };
    load(s); view.sink = sink; settleIn = 0; scene.updateMatrixWorld(true); const now = snap(), free = Object.keys(was).filter(k => !now[k]);
    for (const [k, where, colour] of orbs) if (!tiles[k].orb) { fx.glint(where, colour, 1.8, .45); fx.emit(where, { n: 22, colour, speed: 1.4, up: 1, life: .8, size: .08, gravity: .4, drift: 2 }); }
    for (const k in now) if (!was[k]) {
      const p = now[k], m = p.userData.m, i = free.findIndex(x => was[x].m === m), from = i >= 0 ? was[free.splice(i, 1)[0]] : null, start = from ? from.at : at(p).add(V(0, -7, 1));
      if (k.startsWith('hand')) { p.position.copy(start).sub(handGroup.position); p.userData.vy = from ? 5 : 9; if (from) p.scale.setScalar(from.scale); fx.emit(start, { n: 6, colour: DUST[m], speed: .6, up: 1, life: .6, size: .07, gravity: 0, drift: 1 }); }
      else { const to = p.position.clone(), a = p.parent.worldToLocal(start.clone()), g = gen; p.userData.away = true; p.position.copy(a); tween(.4, (e, u) => { if (g !== gen) return; p.position.lerpVectors(a, to, e); p.position.y += Math.sin(u * Math.PI) * .9; }).then(() => { if (g === gen) { p.userData.away = false; nudge(p, -2.5); wake(p); } }); }
    }
    ledges.forEach((l, i) => { if (l && gaps[i]) { const g = gen; l.rise = -6; tween(.4, e => { if (g === gen) l.rise = -6 * (1 - e); }, { ease: E.out }); } });
  }

  /* ---------- piles on the floor ---------- */
  function addToTile(k, p) {
    const t = tiles[k], i = t.stack.length; p.position.set(0, .03 + height(t.stack) - lap(p.userData.m, i), 0); p.rotation.set(0, Math.floor(UG.rng(k + i)() * 6) * Math.PI / 3, 0); p.scale.setScalar(1); p.userData.tile = k;
    t.stack.push(p); t.g.add(p); const h = Math.max(.3, height(t.stack) * .8); t.hit.scale.y = h; t.hit.position.y = h / 2 - .1;
  }
  const nudge = (p, v) => { p.userData.sV = (p.userData.sV || 0) + v; }, wake = p => { const t = tiles[p.userData.tile]; if (t) t.live = 1.6; const l = p.userData.ledge; if (l) l.live = 1.6; };
  /** Squash and stretch: each piece is a spring, and whatever it carries rides on top. */
  function wobble(list, dt, base, stacked) {
    let y = .03;
    list.forEach((p, i) => {
      const u = p.userData, m = u.m; spring(u, 's', 0, 17, .34, dt); spring(u, 'grow', 1, 13, .42, dt); u.s = clamp(u.s, -.5, .5);
      if (!u.away) { const g = Math.max(.05, u.grow) * base, sy = g * (1 + u.s), sx = g * (1 - u.s * .42); p.scale.set(sx, sy, sx); if (stacked) p.position.y = y - lap(m, i); }
      y += (H[m] - (m === 'cap' ? .06 : 0)) * (1 + u.s);
    });
  }
  function rest(list, base) { for (const p of list) { const u = p.userData; u.s = u.sV = u.growV = 0; u.grow = 1; if (!u.away) p.scale.setScalar(base); } }

  /* ---------- ledges ---------- */
  const ledgeAt = i => (i - (shelf - 1) / 2) * 3, ledgeX = l => ledgeAt(l.i) + (view.sinkGoal === 1 ? Math.sign(l.i - gap) * .85 : 0);
  function makeLedge(i, list) {
    const g = new T.Group(), [slab, crack] = ledgeMeshes(i), hit = hitMesh('ledge'), l = { g, slab, crack, hit, i, rise: 0, hover: 0, x: ledgeAt(i), y: 0, danger: 0, live: 0, turn: 0 }; hit.position.y = .5; hit.userData.ledge = i; g.add(slab, crack, hit);
    l.pieces = list.map((m, j) => { const p = piece(m); p.scale.setScalar(.7); p.position.set([-.6, .6, 0][j], .03, [.34, .34, -.62][j]); p.rotation.y = UG.rng('turn' + i + j)() * 3; p.userData.ledge = l; g.add(p); return p; }); g.position.x = l.x; row.add(g); return l;
  }
  /** A new ledge climbs out of the haze and its pieces drop onto it. */
  function arrive(l, delay = 0) {
    const g = gen; l.rise = -13; l.pieces.forEach(p => { p.visible = false; p.userData.away = true; });
    tween(.8, e => { l.rise = -13 * (1 - e); l.turn = (1 - e) * .9; }, { delay, ease: E.back });
    return Promise.all(l.pieces.map((p, j) => {
      const y = p.position.y; p.position.y = 8;
      return tween(.4, (e, u) => { if (g !== gen) return; p.visible = true; p.position.y = lerp(8, y, u * u); p.scale.set(.66, .7 + .16 * u, .66); }, { delay: delay + .38 + j * .075, ease: E.lin }).then(() => {
        if (g !== gen) return; p.position.y = y; p.userData.away = false; nudge(p, -4.5); wake(p); l.yV = (l.yV || 0) - 1.3;
        fx.emit(at(p), { n: 9, colour: DUST[p.userData.m], speed: 1.2, up: 1.2, life: .6, size: .07, gravity: 3 }); hooks.sound && hooks.sound('drop', p.userData.m);
      });
    }));
  }
  /** The oldest ledge shakes, splits into wedges and falls, pieces and all. */
  async function crumble(l) {
    const g = gen; hooks.sound && hooks.sound('crumble');
    await tween(.42, (e, u) => { if (g !== gen) return; l.shake = u * u; l.crack.material.opacity = Math.max(l.crack.material.opacity, u); if (Math.random() < .3 + u) fx.emit(at(l.g), { n: 1, colour: '#ff7a52', speed: 1.1, up: 1.6, life: .7, size: .08, radius: 1.1 }); }, { ease: E.lin });
    if (g !== gen) return; const base = l.g.position.clone(); base.z = view.z; base.y += row.position.y; scene.updateMatrixWorld(true); fx.flash(at(l.g), '#ff6a3c', 10);
    for (const s of shardGeos()) { const o = new T.Mesh(s.geo, M.stone); o.position.set(base.x + s.x, base.y, base.z + s.z); scene.add(o); fx.fall(o, V(s.x * rr(1.2, 2.6), rr(.4, 2.2), s.z * rr(1.2, 2.6)), V(rr(-3, 3), rr(-1.5, 1.5), rr(-3, 3)), rr(0, .12)); }
    for (const p of l.pieces) { scene.attach(p); fx.fall(p, V(rr(-1.2, 1.2), rr(1.5, 3), rr(-.4, 1.2)), V(rr(-3, 3), rr(-2, 2), rr(-3, 3)), .05); }
    fx.emit(base, { n: 46, colour: '#9d8fc4', speed: 2.6, up: 1.4, life: 1.2, size: .16, radius: 1.1, gravity: 1.2 }); fx.emit(base, { n: 24, colour: '#ff8a5c', speed: 1.8, up: 2.6, life: .9, size: .07, radius: .9 }); row.remove(l.g); if (!calm) view.shake = .07; await wait(.1);
  }
  async function endTurn(ev, s) {
    const g = gen, l = ledges[ev.crumbled]; view.sinkGoal = 0; ledges[ev.crumbled] = null; if (l) await crumble(l); if (g !== gen) return; held = false; if (ev.event) await strike(ev.event); if (g !== gen || ev.over) return;
    await Promise.all(ev.refilled.map((i, n) => { ledges[i] = makeLedge(i, s.ledges[i].p); return arrive(ledges[i], n * .09); }));
  }

  /* ---------- the hand ---------- */
  function toHand(p) { const h = hitMesh('hand'); h.position.y = .35; h.userData.piece = p; p.add(h); p.userData.hit = h; p.userData.ledge = null; p.userData.away = false; handGroup.add(p); }
  function layoutHand(now) { hand.forEach((p, i) => { const s = p.userData.slot = V(clamp(ledgeAt(gap), -4.1, 4.1) + (i - (hand.length - 1) / 2) * 1.75, 1.15, .1); if (now) p.position.copy(s); }); }
  function draft(i) {
    const l = ledges[i], g = gen; ledges[i] = null; l.crack.visible = false; view.sinkGoal = 1; gap = i; scene.updateMatrixWorld(true); handGroup.position.z = view.z;
    l.pieces.forEach((p, j) => { const from = at(p); l.g.remove(p); toHand(p); p.position.copy(from).sub(handGroup.position); p.userData.vy = 4.5 + j * .9; hand.push(p); fx.emit(from, { n: 10, colour: DUST[p.userData.m], speed: .7, up: 2.2, life: .9, gravity: .6, size: .07, drift: 1.5 }); });
    layoutHand(); fx.glint(at(l.g), '#ffe6b0', 3, .5); tween(.95, e => { l.rise = -16 * e; l.turn = e * .8; ledgePose(l, 0); }, { ease: E.in }).then(() => { if (g === gen) row.remove(l.g); }); return wait(.35);
  }
  function select(i) { selected = i; }

  /* ---------- placing ---------- */
  const impulse = (k, v) => { if (tiles[k]) tiles[k].yV += v; };
  /** The floor gives way at k and the shock runs outward, tipping each hex toward the blow. */
  function shock(k, power, colour, light = 0) {
    const from = tiles[k].home, g = gen; tiles[k].yV -= power * 2.9; if (light) { tiles[k].light = light; tiles[k].wash.material.color.set(colour); }
    for (const n in tiles) if (n !== k) { const t = tiles[n], dx = t.home.x - from.x, dz = t.home.z - from.z, d = Math.hypot(dx, dz); if (d > 6.5) continue; const f = (1 - d / 6.5) ** 1.6 * power;
      wait(d * .058).then(() => { if (g !== gen) return; t.yV -= 1.5 * f; if (!calm) { t.rxV -= dz / d * 1.5 * f; t.rzV += dx / d * 1.5 * f; } if (light) { t.wash.material.color.set(colour); t.light = Math.max(t.light, light * .75 * f / power); } }); }
  }
  function place(i, k) {
    const p = hand.splice(i, 1)[0], t = tiles[k], m = p.userData.m, g = gen; layoutHand(); setGhost(null); scene.updateMatrixWorld(true);
    const from = t.g.worldToLocal(at(p)), scale = p.scale.x; p.remove(p.userData.hit); handGroup.remove(p); addToTile(k, p); const to = p.position.clone(), ry = p.rotation.y, far = from.distanceTo(to); p.userData.away = true; p.position.copy(from); if (!hand.length) view.sinkGoal = .35;
    const top = Math.max(from.y, to.y) + .75 + far * .15, spin = Math.min(1, far / 5) * TAU, side = V(to.x - from.x, 0, to.z - from.z).normalize(), up = .4, colour = DUST[m]; let n = 0;
    return tween(.4 + Math.min(.2, far * .016), (e, u) => {
      if (g !== gen) return; const h = smooth(u / .92), fallU = u < up ? 0 : (u - up) / (1 - up); // rises, hangs, then drops under its own weight
      p.position.set(lerp(from.x, to.x, h), u < up ? top - (top - from.y) * (1 - u / up) ** 2 : top - (top - to.y) * fallU ** 2, lerp(from.z, to.z, h)); const lean = Math.sin(Math.min(1, u / .92) * Math.PI) * .38;
      p.rotation.set(side.z * lean, ry - spin * (1 - E.out(u)), -side.x * lean); const s = lerp(scale, 1, smooth(u * 1.6)); p.scale.set(s * (1 - .1 * fallU), s * (1 + .17 * fallU), s * (1 - .1 * fallU));
      if (!calm) while (n < u * 24) { n++; fx.emit(at(p), { n: 1, colour, speed: .12, up: .1, life: .55, size: .11, gravity: .2, drift: .8 }); }
    }, { ease: E.lin }).then(() => { if (g !== gen) return; p.position.copy(to); p.rotation.set(0, ry, 0); p.userData.away = false; t.live = 1.6; land(k, m, p); });
  }
  /** Each material arrives in its own way. */
  function land(k, m, p) {
    const t = tiles[k], base = V(t.home.x, .02 + height(t.stack.slice(0, -1)), t.home.z), where = world(k, height(t.stack) * .7), colour = DUST[m], heavy = { basalt: 1.5, amber: 1.05, stem: .9, spring: .85, cap: .75, moss: .6 }[m];
    t.stack.forEach((q, i) => nudge(q, i === t.stack.length - 1 ? -5.5 * Math.sqrt(heavy) : -2.6)); shock(k, heavy, colour, m === 'basalt' ? .22 : .42); hooks.sound && hooks.sound('land', m, t.stack.length); if (t.orb) t.orb.userData.v = -2;
    fx.flash(where, colour, { amber: 22, basalt: 5, spring: 6 }[m] || 12); fx.ring(base, colour, 1.9, .65);
    if (m === 'spring') { p.userData.grow = .8; for (let i = 1; i < 4; i++) fx.ring(base, '#a8fbff', .75 + i * .3, .9, { y: .2, delay: i * .13, alpha: .7 }); fx.emit(where, { n: 34, colour, speed: 1.5, up: 4.6, life: .85, size: .075, gravity: 10, radius: .35 }); fx.emit(where, { n: 14, colour: '#d6ffff', speed: .5, up: 1, life: 1.5, size: .05, gravity: -.3, radius: .6, drift: 1 }); }
    else if (m === 'moss') { p.userData.grow = .45; fx.emit(where, { n: 34, colour, speed: .7, up: 1.7, life: 2.2, size: .06, gravity: -.12, radius: .75, drift: 1.6 }); }
    else if (m === 'cap') { p.userData.grow = .5; fx.emit(where, { n: 42, colour, speed: 1, up: 1.5, life: 2.4, size: .055, gravity: -.05, radius: .75, drift: 2 }); fx.glint(where, colour, 3, .6); }
    else if (m === 'amber') { p.userData.grow = .6; fx.glint(where, '#ffd98f', 4.4, .55); fx.emit(where, { n: 40, colour, speed: 2.8, up: 3.8, life: .9, size: .065, gravity: 6 }); fx.emit(where, { n: 10, colour: '#fff3cf', speed: .4, up: .7, life: 1.8, size: .06, gravity: -.1, radius: .5, drift: 1 }); }
    else if (m === 'stem') { p.userData.grow = .6; fx.emit(where, { n: 22, colour, speed: 1.4, up: 1.6, life: 1.1, size: .065, gravity: 1, radius: .35, drift: 1.2 }); }
    else { fx.emit(world(k, base.y + .08), { n: 40, colour, speed: 3.2, up: .7, life: .8, size: .13, gravity: 1.6, radius: .5 }); if (!calm) view.shake = .1; }
  }
  function dump(i) {
    const p = hand.splice(i, 1)[0]; layoutHand(); setGhost(null); if (!hand.length) view.sinkGoal = .35; p.remove(p.userData.hit); scene.updateMatrixWorld(true); scene.attach(p);
    fx.fall(p, V(rr(-.5, .5), 5.5, 1.6), V(rr(-4, 4), rr(-3, 3), rr(-4, 4))); fx.emit(at(p), { n: 10, colour: DUST[p.userData.m], speed: .8, up: 1.4, life: .8, size: .07 }); return wait(.5);
  }

  /* ---------- creatures ---------- */
  function orbParts(id) {
    const g = new T.Group(), h = new T.Sprite(new T.SpriteMaterial({ map: halo(), color: glowOf(id), transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false })), c = new T.Sprite(new T.SpriteMaterial({ map: creature(id), transparent: true, depthWrite: false }));
    h.scale.setScalar(2.3); c.scale.setScalar(1.12); c.renderOrder = 2; g.add(h, c); g.userData = { h, c, phase: Math.random() * 6, y: 0, yV: 0, size: 1, sizeV: 0, hop: 0 }; return g;
  }
  function addOrb(k, id) { const t = tiles[k], g = orbParts(id); g.userData.base = height(t.stack) + .78; g.position.y = g.userData.base; t.g.add(g); t.orb = g; t.lit.material.color.set(glowOf(id)); t.lit.visible = true; t.lit.material.opacity = .75; return g; }
  function settle(k, cells, id, s) {
    const glow = glowOf(id), g = gen, t = tiles[k], home = V(t.home.x, height(t.stack) + .7, t.home.z), others = cells.filter(c => c !== k), wet = t.stack.length && t.stack[t.stack.length - 1].userData.m === 'spring'; hooks.sound && hooks.sound('settle');
    // The habitat wakes, its light runs along ribbons to the home, and motes spiral in
    others.forEach((c, i) => { const o = tiles[c]; o.light = wet ? .5 : 1; o.wash.material.color.set(glow); o.yV += 1.6; fx.ribbon(V(o.home.x, height(o.stack) + .2, o.home.z), home, glow, .72, i * .09); });
    t.light = wet ? .5 : 1; t.wash.material.color.set(glow); let n = 0; const dir = Math.random() < .5 ? -1 : 1;
    if (!calm) tween(.72, (e, u) => { if (g !== gen) return; while (n < u * 56) { const f = n / 56, a = n * .42 * dir, r = 1.5 * (1 - f) + .12; n++; fx.emit(world(k, height(t.stack) + .1 + f * .8).add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), { n: 1, colour: glow, speed: .05, up: .25, life: .5, size: .1, gravity: 0 }); } }, { ease: E.lin });
    tween(1.5, (e, u) => { view.push = Math.sin(u * Math.PI) * .045; }, { ease: E.lin });
    return wait(.68).then(() => {
      if (g !== gen || t.orb) return; const o = addOrb(k, id), u = o.userData, where = world(k, u.base); u.size = .02; u.sizeV = 7; u.y = -.6; u.yV = 5;
      fx.beam(V(t.home.x, height(t.stack) + .1, t.home.z), glow); fx.glint(where, glow, wet ? 3 : 4.4, .6); fx.flash(where, glow, wet ? 5 : 24); shock(k, 1.1, glow, wet ? .5 : .85); for (let i = 0; i < 2; i++) fx.ring(V(t.home.x, .02, t.home.z), glow, 3 + i * 1.6, .95, { delay: i * .12, alpha: .75 });
      fx.emit(where, { n: 56, colour: glow, speed: 2.4, up: 2.8, life: 1.3, size: .09, gravity: 1.2, drift: 1.5 }); fx.emit(where, { n: 20, colour: '#fff8e4', speed: .7, up: 1, life: 2.2, size: .05, gravity: -.1, drift: 1.8 }); drawWeb(s, true); hooks.sound && hooks.sound('orb'); return wait(.12);
    });
  }
  function webMesh(a, b, colour) { const mid = a.clone().lerp(b, .5); mid.y = Math.min(a.y, b.y) - .1; return new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, b), 14, .028, 6), new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false })); }
  /** Threads of light between neighbouring creatures. New ones are drawn from end to end. */
  function drawWeb(s, grow) {
    for (const k in s.hexes) if (s.hexes[k].light) for (const n of UG.neighbours(s, k)) if (n > k && s.hexes[n].light && !webs[k + '|' + n]) {
      const a = tiles[k].home.clone(), b = tiles[n].home.clone(); a.y = height(tiles[k].stack) + .78; b.y = height(tiles[n].stack) + .78;
      const m = webs[k + '|' + n] = webMesh(a, b, new T.Color(glowOf(s.hexes[k].light)).lerp(new T.Color(glowOf(s.hexes[n].light)), .5)), full = m.geometry.index.count; webGroup.add(m); if (grow) { m.geometry.setDrawRange(0, 0); tween(.6, e => m.geometry.setDrawRange(0, Math.ceil(e * 14) * 36), { delay: .15 }).then(() => m.geometry.setDrawRange(0, full)); }
    }
  }

  /* ---------- scenarios: marked hexes, and what the cave does by itself ---------- */
  const WARN = { spring: '#5fe3ea', moss: '#b4dc5c', basalt: '#7f8fe6', cave: '#ff6a4a' };
  let markSig = '';
  /** targets: [{ k, done }] hexes that a goal names. next: { k, kind, m, soon } the hex the cave will strike. */
  function setMarks(targets, next) {
    const sig = JSON.stringify([targets, next]); if (sig === markSig) return; markSig = sig; for (const x of marks) x.o.removeFromParent(); marks = []; omen = null;
    const put = (k, o, y, opacity, beat) => { if (!tiles[k]) return; o.visible = true; o.position.y = y; o.material.opacity = 0; tiles[k].g.add(o); marks.push({ o, opacity, beat }); };
    for (const { k, done } of targets) { put(k, ringMesh(done ? '#ffe9b0' : '#ffbf4d', .9, 1), .07, done ? 1 : .85, done ? 0 : .25); put(k, ringMesh('#ffbf4d', 0, .86), .045, done ? .1 : .2, .08); }
    if (!next || !tiles[next.k]) return; const type = next.kind === 'cave' ? 'cave' : next.m, colour = WARN[type]; omen = { k: next.k, type, soon: next.soon, colour, covered: next.covered }; if (next.covered) return;
    put(next.k, ringMesh(colour, .74, .84), .06, next.soon ? .95 : .55, .25); put(next.k, ringMesh(colour, 0, .86), .045, next.soon ? .3 : .16, .1);
    if (type === 'cave') { const c = ledgeMeshes(1)[1]; c.scale.setScalar(.62); put(next.k, c, .05, next.soon ? 1 : .6, .2); }
  }
  /** Each frame: marks breathe, and the threatened hex shows what is coming. */
  function omens(dt, now, soft) {
    for (const x of marks) x.o.material.opacity += (x.opacity + Math.sin(now * (omen && omen.soon ? 5 : 2.6)) * x.beat - x.o.material.opacity) * soft(7);
    if (!omen || omen.covered || calm || !tiles[omen.k] || Math.random() > dt * (omen.soon ? 16 : 6)) return; const { type, colour } = omen, h = height(tiles[omen.k].stack);
    if (type === 'basalt') fx.emit(world(omen.k, 4.5), { n: 1, colour, speed: .1, up: -.4, life: 1.5, size: .07, radius: .6, gravity: 5 });
    else if (type === 'cave') { fx.emit(world(omen.k, -.1), { n: 1, colour, speed: .4, up: .2, life: .8, size: .07, radius: .9, gravity: 5 }); if (omen.soon) tiles[omen.k].rxV += rr(-.35, .35); }
    else fx.emit(world(omen.k, h + .05), { n: 1, colour, speed: .1, up: 1.1, life: 1.5, size: .07, radius: .6, gravity: -.2, drift: 1 });
  }
  /** The cave strikes its marked hex. A hex that was built on in time is safe. */
  async function strike({ k, kind, m, hit }) {
    const t = tiles[k], g = gen, colour = WARN[kind === 'cave' ? 'cave' : m]; if (!hit || kind !== 'cave') setMarks([], null); if (!t) return;
    if (!hit) { const w = world(k, height(t.stack) + .3); fx.ring(V(t.home.x, height(t.stack), t.home.z), '#ffe9b0', 1.4, .6); fx.glint(w, '#ffe9b0', 2.4, .5); t.yV -= 1.4; return wait(.3); }
    if (kind === 'cave') {
      hooks.sound && hooks.sound('crumble'); await tween(.5, (e, u) => { if (g !== gen) return; t.g.position.x = t.home.x + Math.sin(u * 70) * .05 * u; t.g.position.z = t.home.z + Math.cos(u * 61) * .05 * u; }, { ease: E.lin }); if (g !== gen) return;
      const w = world(k); fx.flash(w, colour, 9); fx.emit(w, { n: 40, colour: '#9d8fc4', speed: 2, up: 1.2, life: 1.1, size: .15, radius: .8, gravity: 1.4 }); fx.emit(w, { n: 16, colour, speed: 1.3, up: 2, life: .8, size: .07, radius: .7 });
      for (const n in tiles) if (n !== k) { const o = tiles[n], dx = o.home.x - t.home.x, dz = o.home.z - t.home.z, d = Math.hypot(dx, dz); if (d < 2) { o.yV -= 1.2; o.rxV += dz * .9; o.rzV -= dx * .9; } }
      for (const x of marks) if (x.o.parent !== t.g) x.o.removeFromParent(); marks = []; markSig = ''; omen = null; // the cracks fall with the hex
      delete tiles[k]; scene.updateMatrixWorld(true); scene.attach(t.g); fx.fall(t.g, V(rr(-.4, .4), .6, rr(-.4, .4)), V(rr(-1.4, 1.4), rr(-.6, .6), rr(-1.4, 1.4))); if (!calm) view.shake = .06; return wait(.55);
    }
    const p = piece(m); addToTile(k, p); const y = p.position.y; p.userData.away = true;
    if (m === 'basalt') { const ry = p.rotation.y; await tween(.55, (e, u) => { if (g !== gen) return; p.position.y = lerp(11, y, u * u); p.rotation.set((1 - u) * 2.2, ry, (1 - u) * 1.4); fx.emit(at(p), { n: 1, colour, speed: .3, up: .2, life: .7, size: .1, gravity: .5 }); }, { ease: E.lin }); if (g === gen) p.rotation.set(0, ry, 0); }
    else { t.light = .7; t.wash.material.color.set(colour); await tween(.55, e => { if (g !== gen) return; p.position.y = y - .5 * (1 - e); p.scale.setScalar(.05 + .75 * e); fx.emit(world(k, .1), { n: 1, colour, speed: .5, up: 1.8, life: .8, size: .07, radius: .5, gravity: 1.5 }); }, { ease: E.out }); }
    if (g !== gen) return; p.position.y = y; p.scale.setScalar(1); p.userData.away = false; t.live = 1.6; land(k, m, p); return wait(.45);
  }

  /* ---------- hints on the floor ---------- */
  function highlight(list, colour = '#ffe9a8') {
    const on = new Set(list || []);
    for (const k in tiles) { const t = tiles[k]; if (!on.has(k)) { t.want = 0; continue; } if (!t.want) t.wantAt = time.value + t.home.length() * .018; t.want = 1; t.ring.material.color.set(colour); }
  }
  function setGhost(m, k) {
    if (ghost && ghost.userData.k === k && ghost.userData.m === m) return;
    if (ghost) { ghost.removeFromParent(); if (ghost.userData.m !== m) ghost = null; } glowRing.removeFromParent(); if (!m || !tiles[k]) { ghost = null; return hidePlanUnder(); }
    const t = tiles[k]; if (!ghost) ghost = piece(m, true); ghost.userData.k = k; ghost.userData.y0 = .05 + height(t.stack) - lap(m, t.stack.length); ghost.userData.size = .82; ghost.userData.sizeV = 0; ghost.position.y = ghost.userData.y0; t.g.add(ghost, glowRing); glowRing.visible = true; glowRing.material.opacity = .8; hidePlanUnder();
  }
  /** Show where a habitat could go: ghosts of the missing pieces, rings, and the creature over its home. */
  function setPlan(plan, colour, id) {
    const sig = plan ? id + JSON.stringify(plan.cells) : ''; if (sig === planSig && (!plan || planItems.length)) return; planSig = sig;
    for (const x of planItems) x.o.removeFromParent(); planItems = []; if (!plan) return; let n = 0;
    for (const c of plan.cells) {
      const t = tiles[c.k]; if (!t) continue; const home = c.k === plan.home, put = (o, size) => { t.g.add(o); planItems.push({ o, size, now: .5, v: 0, wait: n++ * .045 }); o.scale.setScalar(size * .5); return o; };
      const ring = put(ringMesh(colour, home ? .8 : .86, .96), 1); ring.visible = true; ring.position.y = .06; ring.material.opacity = home ? .95 : .55; let y = .03 + height(t.stack), i = t.stack.length;
      for (const m of c.need) { const g = piece(m, 'plan'); g.position.y = y - lap(m, i); g.userData.planAt = c.k; put(g, 1); y += H[m]; i++; }
      if (home && !t.orb) { const s = put(new T.Sprite(new T.SpriteMaterial({ map: creature(id), transparent: true, opacity: .8, depthWrite: false })), .92); s.position.y = y + .72; s.renderOrder = 2; }
    }
    hidePlanUnder();
  }
  // The placement ghost replaces the plan's own ghost on the same hex
  function hidePlanUnder() { for (const { o } of planItems) if (o.userData.planAt) o.visible = !(ghost && ghost.userData.k === o.userData.planAt); }
  function hold() { held = true; ledges.forEach((l, i) => { if (l) wait(i * .09).then(() => { l.yV = (l.yV || 0) + 2; const w = at(l.g); fx.glint(w, '#ffc66e', 4, .7); fx.flash(w, '#ffb04a', 12); fx.emit(w, { n: 34, colour: '#ffc66e', speed: .8, up: 2.8, life: 1.5, size: .08, radius: 1.1, gravity: .4, drift: 1.4 }); }); }); }
  function danger(i, j = -1) { ledges.forEach((l, n) => { if (l) l.danger = n === i ? 1 : n === j ? 2 : 0; }); }
  function showLedges(v) { row.visible = handGroup.visible = v; }
  function pulse(keys, colour) { const g = gen; keys.forEach((k, i) => wait(i * .035).then(() => { if (g !== gen || !tiles[k]) return; const t = tiles[k]; t.yV += 1.9; t.light = .9; t.wash.material.color.set(colour); t.stack.forEach(p => nudge(p, 2.2)); t.live = 1.6; if (t.orb) t.orb.userData.yV += 2.4; fx.emit(world(k, height(t.stack)), { n: 9, colour, speed: .8, up: 2.4, life: 1.1, size: .08, gravity: .8, drift: 1 }); })); }
  function finale() {
    const g = gen, ks = Object.keys(tiles), colours = ['#ffd98a', '#6fe8e0', '#ff8fb8', '#c5b0ff'];
    for (let i = 0; i < 12; i++) wait(i * .2).then(() => { if (g !== gen) return; const w = world(ks[Math.floor(Math.random() * ks.length)], 2.6 + Math.random() * 2.2), colour = colours[i % 4]; fx.glint(w, colour, 4.4, .7); fx.flash(w, colour, 12); fx.emit(w, { n: 54, colour, speed: 3.3, up: 2.4, life: 1.8, size: .1, gravity: 1.7, drift: 1 }); });
  }

  /* ---------- from the scene to the page ---------- */
  const toPage = v => { v.project(camera); return { x: (v.x + 1) / 2 * box.clientWidth, y: (1 - v.y) / 2 * box.clientHeight }; };
  function screen(k, up) { const t = tiles[k]; if (!t) return null; board.updateMatrixWorld(true); return toPage(world(k, up === undefined ? height(t.stack) + .4 : up)); }
  const ledgeScreen = (i, up = 1.5, dz = 0) => toPage(V(ledgeAt(i), up - view.sink * .9, view.z + dz)), handScreen = i => (hand[i] ? toPage(at(hand[i])) : null);

  /* ---------- input ---------- */
  const ray = new T.Raycaster(), mouse = new T.Vector2(), plane = new T.Plane(V(0, 1, 0), -1.3), spot = V(); let down = null;
  const aimAt = (ev, up = 0) => { mouse.set(ev.clientX / box.clientWidth * 2 - 1, 1 - (ev.clientY - up) / box.clientHeight * 2); ray.setFromCamera(mouse, camera); };
  const lifted = ev => (ev.pointerType === 'touch' ? 56 : 0); // keep the piece clear of the finger
  function pick(ev) {
    aimAt(ev, drag ? lifted(ev) : 0); const all = []; if (!drag) for (const p of hand) all.push(p.userData.hit); for (const l of ledges) if (l) all.push(l.hit); for (const k in tiles) all.push(tiles[k].hit);
    const order = ray.intersectObjects(all, false), h = order.find(x => x.object.userData.piece) || order[0]; if (!h) return null; const u = h.object.userData;
    return u.piece ? { type: 'hand', i: hand.indexOf(u.piece) } : u.hex !== undefined ? { type: 'hex', k: u.hex } : { type: 'ledge', i: u.ledge };
  }
  /* A mouse can report many moves between two frames. Only the latest is worth answering, once, as the frame begins. */
  function follow() {
    const ev = moved; if (!ev) return; moved = null; view.mx = ev.clientX / innerWidth * 2 - 1; view.my = ev.clientY / innerHeight * 2 - 1; const el = renderer.domElement;
    if (down) {
      const dx = ev.clientX - down.x, carry = !!down.p; if (Math.hypot(dx, ev.clientY - down.y) > 8) down.moved = true;
      if (down.moved && carry && hand.includes(down.p)) { if (!drag) drag = { p: down.p, at: null }; aimAt(ev, lifted(ev)); if (ray.ray.intersectPlane(plane, spot)) drag.at = spot.clone().sub(handGroup.position); hover(pick(ev)); el.style.cursor = 'grabbing'; return; }
      if (down.moved && !carry) { view.rotGoal = down.rot + dx * .006; fit(); hover(null); el.style.cursor = 'grabbing'; return; }
    }
    hover(pick(ev));
  }
  function bindInput() {
    const el = renderer.domElement;
    // Only the first finger counts. It holds on to the piece itself, not its place in the hand, which a key press can change meanwhile
    el.addEventListener('pointerdown', ev => {
      if (ev.button > 0 || !ev.isPrimary) return; moved = drag = null; scene.updateMatrixWorld(); const hit = pick(ev), held = hit && hit.type === 'hand'; down = { x: ev.clientX, y: ev.clientY, hit, p: held ? hand[hit.i] : null, rot: view.rotGoal, moved: false };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* the pointer is already gone */ } if (held) hooks.press(hit);
    });
    el.addEventListener('pointermove', ev => { if (ev.isPrimary) moved = ev; });
    el.addEventListener('pointerup', ev => {
      if (!ev.isPrimary) return; moved = ev; follow(); const d = down; down = null; if (!d) return; const to = pick(ev), i = drag ? hand.indexOf(drag.p) : -1; drag = null;
      if (d.p) { if (i >= 0 && to && to.type === 'hex') { if (i !== selected) hooks.press({ type: 'hand', i }); hooks.tap(to); } } else if (!d.moved && to) hooks.tap(to);
      if (ev.pointerType === 'touch') hover(null);
    });
    el.addEventListener('pointercancel', ev => { if (!ev.isPrimary) return; down = drag = moved = null; hover(null); }); el.addEventListener('pointerleave', () => { if (!down) { moved = null; hover(null); } });
  }
  function hover(to) { for (const l of ledges) if (l) l.want = !!to && to.type === 'ledge' && to.i === l.i; renderer.domElement.style.cursor = hooks.hover(to) ? 'pointer' : 'default'; }
  function rotate(dir) { view.rotGoal = Math.round(view.rotGoal / (Math.PI / 3) + dir) * Math.PI / 3; fit(); }

  /* ---------- every frame ---------- */
  function ledgePose(l, now) { const s = l.shake || 0; l.g.position.set(l.x + Math.sin(now * 71) * .07 * s, l.rise + l.y + l.hover * .38 + Math.sin(now * .9 + l.i) * .04, Math.cos(now * 57) * .05 * s); l.g.rotation.y = l.turn; }
  function update(dt) {
    time.value += dt; const now = time.value, soft = k => 1 - Math.exp(-k * dt); let active = tweens.length > 0 || fx.busy(); follow();
    for (const t of tweens.slice()) { t.t += dt; if (t.t < 0) continue; const u = Math.min(1, t.t / t.dur); t.fn(t.ease(u), u); if (u === 1) { const i = tweens.indexOf(t); if (i >= 0) tweens.splice(i, 1); t.res(); } }
    for (const k in tiles) {
      const t = tiles[k]; spring(t, 'y', 0, 11.5, .38, dt); spring(t, 'rx', 0, 9.5, .34, dt); spring(t, 'rz', 0, 9.5, .34, dt); if (Math.abs(t.yV) + Math.abs(t.rxV) + Math.abs(t.rzV) > .02) active = true;
      t.g.position.y = t.rise + t.y * .55; t.g.rotation.x = t.rx * .4; t.g.rotation.z = t.rz * .4;
      if (t.live > 0) { t.live -= dt; active = true; if (t.live > 0) wobble(t.stack, dt, 1, true); else rest(t.stack, 1); }
      const o = t.ring.material, on = t.want && now >= t.wantAt; o.opacity += ((on ? (t.stack.length ? .95 : .34) + Math.sin(now * 2.6 - t.home.length() * .7) * .09 : 0) - o.opacity) * soft(on ? 9 : 14); t.ring.visible = o.opacity > .01;
      t.light *= Math.exp(-3.4 * dt); t.wash.visible = t.light > .012; t.wash.material.opacity = t.light * .55;
      if (t.orb) {
        const u = t.orb.userData; spring(u, 'y', 0, 8, .42, dt); spring(u, 'size', 1, 11, .4, dt); // now and then a settled creature gives a small hop
        if (!calm && u.size > .98 && Math.random() < dt * .08) { u.yV += 2.6; u.sizeV += .9; fx.emit(at(t.orb), { n: 6, colour: t.lit.material.color, speed: .4, up: .8, life: 1.1, size: .06, gravity: .1, drift: 1.5 }); }
        t.orb.position.y = u.base + u.y + Math.sin(now * 1.5 + u.phase) * .07; t.orb.scale.setScalar(Math.max(.01, u.size)); u.c.material.rotation = Math.sin(now * .9 + u.phase) * .05; u.h.material.opacity = .42 + Math.sin(now * 2 + u.phase) * .1; t.lit.material.opacity = .68 + Math.sin(now * 1.6 + u.phase) * .14;
      }
    }
    omens(dt, now, soft); let i = 0; for (const k in webs) webs[k].material.opacity = .6 + Math.sin(now * 2.2 + i++) * .3;
    for (const l of ledges) {
      if (!l) continue; const s = l.shake || (l.danger === 1 && !held && l.rise > -.1 && !calm ? .1 : 0); spring(l, 'hover', l.want && view.sinkGoal === 0 ? 1 : 0, 13, .55, dt); spring(l, 'x', ledgeX(l), 9, .8, dt); spring(l, 'y', 0, 12, .35, dt); const own = l.shake; l.shake = s; ledgePose(l, now); l.shake = own;
      if (l.live > 0) { l.live -= dt; active = true; if (l.live > 0) wobble(l.pieces, dt, .7, false); else rest(l.pieces, .7); }
      l.crack.material.opacity += ((held ? 0 : l.danger === 1 ? .6 + Math.sin(now * 3) * .25 : l.danger ? .16 : 0) - l.crack.material.opacity) * soft(5);
      if (held && Math.random() < dt * 4) fx.emit(at(l.g), { n: 1, colour: '#ffc66e', speed: .1, up: .8, life: 1.8, size: .07, radius: 1.2, gravity: -.15, drift: 1 }); else if (s && !own && Math.random() < dt * 5) fx.emit(at(l.g), { n: 1, colour: '#ff8a5c', speed: .3, up: .2, life: .9, size: .07, radius: 1.2, gravity: 3 });
    }
    hand.forEach((p, n) => { // pieces in hand lag, lean into the move, and settle
      const u = p.userData, on = n === selected, pull = drag && drag.p === p && drag.at, s = pull || u.slot, w = pull ? 21 : 10.5, z = pull ? .85 : .62, o = p.position; u.px = o.x; u.py = o.y; u.pz = o.z; u.pxV = u.vx || 0; u.pyV = u.vy || 0; u.pzV = u.vz || 0;
      spring(u, 'px', s.x, w, z, dt); spring(u, 'py', s.y + (on ? .4 : 0) + Math.sin(now * 1.9 + n * 1.3) * .06, w, z, dt); spring(u, 'pz', s.z, w, z, dt); o.set(u.px, u.py, u.pz); u.vx = u.pxV; u.vy = u.pyV; u.vz = u.pzV;
      p.rotation.y += dt * (on ? .9 : .25); p.rotation.z += (clamp(-u.vx * .05, -.5, .5) - p.rotation.z) * soft(12); p.rotation.x += (clamp(u.vz * .05, -.5, .5) - p.rotation.x) * soft(12); u.zoom = p.scale.x; spring(u, 'zoom', on ? 1.05 : .78, 14, .5, dt); p.scale.setScalar(Math.max(.05, u.zoom)); active = true;
    });
    if (ghost) { const u = ghost.userData; spring(u, 'size', 1, 16, .5, dt); ghost.scale.setScalar(u.size); ghost.position.y = u.y0 + .05 + Math.sin(now * 3) * .035; }
    for (const x of planItems) { if ((x.wait -= dt) > 0) continue; x.v += ((1 - x.now) * 190 - x.v * 15) * dt; x.now += x.v * dt; x.o.scale.setScalar(Math.max(.05, x.now) * x.size); } M.plan.opacity = .34 + Math.sin(now * 2.4) * .06;
    // The camera
    spring(view, 'sink', view.sinkGoal, 8, .8, dt); spring(view, 'z', view.zGoal, 8, 1, dt); spring(view, 'rot', view.rotGoal, down && down.moved ? 16 : 7.5, down ? 1 : .8, dt); spring(view, 'd', view.dGoal, 4.6, 1, dt); spring(view, 'ox', view.oxGoal, 6, 1, dt); spring(view, 'oy', view.oyGoal, 6, 1, dt);
    row.position.z = view.z; row.position.y = -view.sink * .9; handGroup.position.z = view.z; view.sway += (view.swayGoal - view.sway) * soft(.8); board.rotation.y = view.rot + Math.sin(now * .32) * view.sway; view.shake *= Math.exp(-8 * dt); view.pmx += (view.mx - view.pmx) * soft(3); view.pmy += (view.my - view.pmy) * soft(3);
    if (Math.abs(view.rotV) + Math.abs(view.sinkV) + Math.abs(view.zV) > .01 || view.sway > .01) active = true; const w = box.clientWidth, h = box.clientHeight, q = calm ? 0 : 1;
    aim(camera, view.d * (1 - view.push * q), (view.pmx * .05 + Math.sin(now * .17) * .012) * q, view.lift + (view.pmy * .03 + Math.sin(now * .23) * .006) * q); if (view.shake > .003) { camera.position.x += Math.sin(now * 61) * view.shake; camera.position.y += Math.cos(now * 53) * view.shake; }
    scene.fog.near = view.d + 5; scene.fog.far = view.d + 40; camera.setViewOffset(w, h, view.ox, view.oy, w, h); camera.updateMatrixWorld(); // the haze starts behind the floor, however far back we sit
    scene.userData.back.userData.beams.forEach((b, n) => { b.material.opacity = .15 + Math.sin(now * .4 + n * 2) * .06; }); fx.step(dt); stir = active ? 1 : Math.max(0, stir - dt * 2);
  }
  let frames = 0;
  function render() { if (stir > 0 || frames++ % 40 === 0) renderer.shadowMap.needsUpdate = true; if (quality > 0) composer.render(); else renderer.render(scene, camera); }
  function loop(t) {
    if (!running) return; requestAnimationFrame(loop); const real = (t - last) / 1000; last = t; if (real <= 0) return;
    for (let left = Math.min(real, .3); left > 0; left -= .034) update(Math.min(left, .034)); // short steps keep the motion true to the clock when frames are slow
    render(); if (hooks.frame) hooks.frame();
    // Step down if the machine cannot keep up: first the resolution, then the glow and shadows. Loading does not count
    if ((settleIn -= real) > 0 || lockQuality || quality === 0 || document.hidden || real > 4) return; slow = real > .1 ? slow + 8 : real > .022 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45) { quality--; slow = 0; settleIn = .6; if (!quality) keyLight.castShadow = false; resize(); }
  }
  /** Tests: list every way in which the scene, once at rest, differs from the state. */
  function differs(s) {
    const bad = Object.keys(tiles).filter(k => !s.hexes[k]).map(k => 'hex should be gone: ' + k), want = (ok, m) => { if (!ok) bad.push(m); }, kinds = list => list.map(p => p.userData.m).join(), still = (p, v) => want(Number.isFinite(v) && Math.abs(v) < .06, p + ' is off by ' + v);
    for (const k in s.hexes) {
      const h = s.hexes[k], t = tiles[k]; if (!t) { bad.push('no hex ' + k); continue; } want(kinds(t.stack) === h.stack.join(), `${k} shows ${kinds(t.stack)}, not ${h.stack}`); want(!!t.orb === !!h.light, `${k} creature`); still(k, t.g.position.y);
      let y = .03; t.stack.forEach((p, i) => { still(k + ' piece ' + i, p.position.y - y + lap(p.userData.m, i)); still(k + ' size ' + i, p.scale.y - 1); y += H[p.userData.m] - (p.userData.m === 'cap' ? .06 : 0); }); if (t.orb) still(k + ' creature', (t.orb.position.y - t.orb.userData.base) / 6);
    }
    s.ledges.forEach((l, i) => { const g = ledges[i]; want(!!l === !!g && (!l || kinds(g.pieces) === l.p.join()), 'ledge ' + i); if (l && g) { still('ledge height ' + i, g.g.position.y / 6); g.pieces.forEach(p => still('ledge piece ' + i, p.position.y - .03)); } });
    want(kinds(hand) === s.hand.join(), `hand shows ${kinds(hand)}, not ${s.hand}`); hand.forEach(p => still('hand', p.position.distanceTo(p.userData.slot) / 12)); want(handGroup.children.length === hand.length && row.children.length === s.ledges.filter(Boolean).length, 'left-over pieces'); return bad;
  }
  /** Tests: stop the clock and move it by hand. */
  const pause = () => { running = false; };
  async function advance(sec, draw = true, step = 1 / 30) { for (let t = 0; t < sec; t += step) { update(step); if (hooks.frame) hooks.frame(); for (let i = 0; i < 5; i++) await null; } if (draw) render(); else scene.updateMatrixWorld(true); }

  root.UGScene = { init, load, rewind, draft, select, place, dump, settle, endTurn, highlight, setGhost, setPlan, setMarks, hold, setQuality, danger, showLedges, pulse, finale, screen, ledgeScreen, handScreen, rotate, setInsets, resize, pause, advance, differs, wait, DUST,
    sway: v => { view.swayGoal = calm ? 0 : v; }, setCalm: v => { calm = v; }, setSpeed: v => { speed = v; }, isIdle: () => !tweens.length, get quality() { return quality; }, get info() { return renderer.info; } };
})(window);
