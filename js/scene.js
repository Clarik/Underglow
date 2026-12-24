/* Underglow: the 3D cavern. Knows how things look and move, never what is allowed.
 * Every method that animates returns a promise that resolves when it lands. */
(function (root) {
  'use strict';
  const T = root.THREE, UG = root.UG, SQ = Math.sqrt(3), TAU = Math.PI * 2;
  const H = { spring: 0.2, moss: 0.26, basalt: 0.56, stem: 0.56, cap: 0.62, amber: 0.9 };
  const DUST = { spring: '#5fe3e6', moss: '#b9e26a', basalt: '#8a93b8', stem: '#cdbdf0', cap: '#ff7aa8', amber: '#ffb347' };
  const rand = UG.rng('shapes'), rr = (a, b) => a + (b - a) * Math.random();
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const E = {
    out: t => 1 - (1 - t) ** 3, in: t => t * t * t, io: t => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2, lin: t => t
  };

  /* ---------- small geometry kit: many shapes merged into one coloured mesh ---------- */
  const mat4 = (x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, rz = 0) => {
    const sc = Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s);
    return new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), sc);
  };
  function merge(parts) {
    const P = [], N = [], C = [];
    for (const [geo, m, colour, boost = 1] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (m) g.applyMatrix4(m);
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = new T.Color(colour);
      for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); }
      for (let i = 0; i < p.length / 3; i++) C.push(c.r * boost, c.g * boost, c.b * boost);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    return out;
  }
  const hexPrism = (top, bottom, h) => new T.CylinderGeometry(top, bottom, h, 6);
  const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();

  /* ---------- materials ---------- */
  const time = { value: 0 };
  const M = {
    stone: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, flatShading: true }),
    soft: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    glow: new T.MeshBasicMaterial({ vertexColors: true }),
    crystal: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, flatShading: true, emissive: '#ff7a14', emissiveIntensity: 0.42 }),
    water: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: '#0b6f7d', emissiveIntensity: 0.5 }),
    plan: new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.34, roughness: 0.7, emissive: '#8d86c0', emissiveIntensity: 0.4, depthWrite: false }),
    ghost: new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5, roughness: 0.6, emissive: '#6b6590', emissiveIntensity: 0.35, depthWrite: false })
  };
  M.water.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vUp=normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp; uniform float uTime;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec2 p=vW.xz*2.6; float a=uTime*.8;
        for(int i=0;i<3;i++){ p+=vec2(sin(p.y*1.3+a),cos(p.x*1.2-a*.8))*.55; }
        float c=pow(1.-abs(sin(p.x)*cos(p.y)),6.);
        totalEmissiveRadiance+=vec3(.25,.95,.95)*c*.75*smoothstep(.5,1.,vUp);`);
  };

  /* ---------- the six pieces ---------- */
  function buildPieces() {
    const out = {};
    const R = (a, b) => a + (b - a) * rand();
    { // spring: a stone lip holding water
      const lip = [];
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU + R(-.08, .08), r = 0.74 + R(-.03, .03);
        lip.push([new T.DodecahedronGeometry(R(.12, .17)), mat4(Math.sin(a) * r, 0.08, Math.cos(a) * r, [1.2, .8, 1.2], R(0, 3), R(0, 3)), mix('#4d5f7d', '#7288a5', rand())]);
      }
      out.spring = [[merge(lip), M.stone], [merge([[new T.CylinderGeometry(.74, .7, .14, 24), mat4(0, .09, 0), '#2fc0cc']]), M.water]];
    }
    { // moss: a mound of tufts with a few lit buds
      const body = [[new T.SphereGeometry(.84, 20, 8, 0, TAU, 0, Math.PI / 2), mat4(0, 0, 0, [1, .24, 1]), '#4e7a34']], buds = [];
      for (let i = 0; i < 46; i++) {
        const a = R(0, TAU), r = Math.sqrt(rand()) * .74, y = .2 * Math.sqrt(1 - (r / .84) ** 2), h = R(.12, .26);
        body.push([new T.ConeGeometry(R(.05, .09), h, 5), mat4(Math.sin(a) * r, y + h * .35, Math.cos(a) * r, 1, R(-.4, .4), R(0, 3), R(-.4, .4)), mix('#6d9f3e', '#c3dd62', rand())]);
        if (i % 6 === 0) buds.push([new T.SphereGeometry(.035, 8, 6), mat4(Math.sin(a) * r, y + h * .95 + .05, Math.cos(a) * r), '#f1ff8c', 1.7]);
      }
      out.moss = [[merge(body), M.soft], [merge(buds), M.glow]];
    }
    { // basalt: a bundle of six-sided columns, as the real rock grows
      const col = [], add = (x, z, r) => {
        const h = H.basalt - R(0, .07), c = mix('#46507a', '#6d78a6', rand());
        col.push([hexPrism(r * .94, r, h), mat4(x, h / 2, z), c], [hexPrism(r * .78, r * .94, .03), mat4(x, h + .012, z), mix(c, '#aab6e0', .45)]);
      };
      add(0, 0, .29);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; add(Math.sin(a) * .5, Math.cos(a) * .5, .285); }
      out.basalt = [[merge(col), M.stone]];
    }
    { // stem: a pale stalk with a collar and small shelves
      const p = [[new T.CylinderGeometry(.27, .33, H.stem, 14), mat4(0, H.stem / 2, 0), '#c9bbe8'], [new T.TorusGeometry(.3, .055, 8, 18), mat4(0, H.stem - .07, 0, 1, Math.PI / 2), '#efe6ff'], [new T.TorusGeometry(.34, .06, 8, 18), mat4(0, .05, 0, 1, Math.PI / 2), '#8d7bb8']];
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4; p.push([new T.SphereGeometry(.15, 10, 6, 0, TAU, 0, Math.PI / 2), mat4(Math.sin(a) * .32, .14 + i * .085, Math.cos(a) * .32, [1, .5, 1]), '#a78fd6']); }
      out.stem = [[merge(p), M.soft]];
    }
    { // cap: a glowing mushroom head
      const prof = [[0, .56], [.2, .55], [.42, .48], [.62, .35], [.76, .18], [.8, .06], [.74, 0], [.6, .03]].map(p => new T.Vector2(...p)).reverse();
      const dome = [[new T.LatheGeometry(prof, 28), null, '#d63d78'], [new T.CylinderGeometry(.2, .24, .2, 12), mat4(0, .06, 0), '#efe6ff']];
      const lit = [[new T.CylinderGeometry(.62, .3, .05, 24, 1, true), mat4(0, .03, 0), '#ff8fc0', 1.3]];
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4, r = .12 + .6 * Math.sqrt(i / 13), y = .56 - .62 * r ** 2.1, s = R(.05, .095);
        lit.push([new T.SphereGeometry(s, 10, 8), mat4(Math.sin(a) * r, y - .005, Math.cos(a) * r, [1, .55, 1], r * Math.cos(a), 0, -r * Math.sin(a)), '#ffe3cf', 1.35]);
      }
      out.cap = [[merge(dome), M.soft], [merge(lit), M.glow]];
    }
    { // amber: a burst of crystals on a rock foot
      const cr = [], foot = [];
      const shard = (x, z, h, r, rx, rz) => {
        const m = mat4(x, 0, z, 1, rx, rand() * 3, rz), c = mix('#ff9526', '#ffd27a', rand());
        cr.push([hexPrism(r, r * .8, h * .72), m.clone().multiply(mat4(0, h * .36, 0)), c], [new T.ConeGeometry(r, h * .28, 6), m.clone().multiply(mat4(0, h * .86, 0)), mix(c, '#fff0c0', .4)]);
      };
      shard(0, 0, .92, .19, 0, 0);
      [[.3, .1, .62, .13], [-.28, .16, .56, .14], [.05, -.32, .66, .13], [-.12, .36, .42, .11], [.22, -.2, .4, .1], [-.32, -.18, .46, .11]].forEach(s => shard(...s, s[1] * 1.3, -s[0] * 1.3));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; foot.push([new T.DodecahedronGeometry(R(.14, .2)), mat4(Math.sin(a) * .46, .05, Math.cos(a) * .46, [1.2, .7, 1.2], R(0, 3), R(0, 3)), mix('#5b4a63', '#7c6478', rand())]); }
      out.amber = [[merge(cr), M.crystal], [merge(foot), M.stone]];
    }
    return out;
  }
  let shapes;
  function piece(m, ghost) {
    const g = new T.Group(); g.userData.m = m;
    for (const [geo, mt] of shapes[m]) {
      const mesh = new T.Mesh(geo, ghost ? (ghost === 'plan' ? M.plan : M.ghost) : mt);
      if (!ghost) { mesh.castShadow = mt !== M.glow; mesh.receiveShadow = true; }
      g.add(mesh);
    }
    return g;
  }

  /* ---------- textures drawn on canvas ---------- */
  function canvasTexture(size, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  let haloTex; const creatureTex = {};
  const halo = () => haloTex || (haloTex = canvasTexture(128, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.3, 'rgba(255,255,255,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  }));
  const creature = id => creatureTex[id] || (creatureTex[id] = canvasTexture(256, (x, s) => {
    x.fillStyle = 'rgba(20,15,38,.86)'; x.beginPath(); x.arc(s / 2, s / 2, 116, 0, 7); x.fill();
    x.lineWidth = 7; x.strokeStyle = root.UGArt.glow(id); x.stroke();
    root.UGArt.paint(x, id, 50, 50, 156);
  }));

  /* ---------- sparks ---------- */
  function makeSparks(cap) {
    const g = new T.BufferGeometry(), pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3), info = new Float32Array(cap * 2);
    const vel = new Float32Array(cap * 3), life = new Float32Array(cap), max = new Float32Array(cap), grav = new Float32Array(cap);
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('info', new T.BufferAttribute(info, 2));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { px: { value: 600 } },
      vertexShader: 'attribute vec2 info; attribute vec3 color; varying vec3 c; varying float a; uniform float px; void main(){ c=color; a=info.y; vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=info.x*px/-v.z*step(.001,a); gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c*1.4,a*smoothstep(.5,.05,d)); }' });
    const points = new T.Points(g, m); points.frustumCulled = false;
    let next = 0; const tint = new T.Color();
    return { points, m,
      emit(at, o) {
        for (let n = 0; n < o.n; n++) {
          const i = next; next = (next + 1) % cap;
          const a = Math.random() * TAU, out = (o.speed || 1) * rr(.35, 1), r = (o.radius || 0) * Math.sqrt(Math.random());
          pos[i * 3] = at.x + Math.cos(a) * r; pos[i * 3 + 1] = at.y + rr(0, o.tall || 0); pos[i * 3 + 2] = at.z + Math.sin(a) * r;
          vel[i * 3] = Math.cos(a) * out; vel[i * 3 + 1] = (o.up || 0) * rr(.4, 1); vel[i * 3 + 2] = Math.sin(a) * out;
          tint.set(o.colour); col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b;
          life[i] = max[i] = (o.life || .8) * rr(.6, 1); grav[i] = o.gravity === undefined ? 4 : o.gravity; info[i * 2] = (o.size || .09) * rr(.6, 1.3);
        }
      },
      step(dt) {
        for (let i = 0; i < cap; i++) {
          if (life[i] <= 0) { info[i * 2 + 1] = 0; continue; }
          life[i] -= dt; vel[i * 3 + 1] -= grav[i] * dt;
          const drag = 1 - 1.4 * dt;
          for (let j = 0; j < 3; j++) { vel[i * 3 + j] *= drag; pos[i * 3 + j] += vel[i * 3 + j] * dt; }
          info[i * 2 + 1] = Math.max(0, life[i] / max[i]);
        }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.info.needsUpdate = true;
      } };
  }

  /* ---------- module state ---------- */
  let keyLight, renderer, scene, camera, composer, bloom, sparks, motes, board, row, handGroup, webGroup, ghost, hooks = {}, box;
  let tiles = {}, ledges = [], hand = [], selected = -1, centre = new T.Vector3(), glowRing;
  const view = { d: 24, dGoal: 24, ox: 0, oy: 0, oxGoal: 0, oyGoal: 0, rot: 0, rotGoal: 0, zGoal: 7, shake: 0, mx: 0, my: 0, sink: 0, sinkGoal: 0 };
  let insets = { l: 0, r: 0, t: 0, b: 0 }, calm = false, speed = 1, held = false, gap = 0, drag = null, planItems = [], tweens = [], gen = 0, running = false, last = 0, quality = 2, slow = 0, lockQuality = false;

  function tween(dur, fn, o = {}) {
    const k = calm ? .45 : speed; dur *= k;
    return new Promise(res => tweens.push({ t: -(o.delay || 0) * k, dur, fn, ease: o.ease || E.io, res }));
  }
  const wait = s => tween(s, () => {}, { ease: E.lin });
  const hexPos = k => { const [q, r] = UG.unkey(k); return new T.Vector3(SQ * (q + r / 2), 0, 1.5 * r).sub(centre); };
  const height = list => list.reduce((y, g) => y + H[g.userData.m] - (g.userData.m === 'cap' ? .06 : 0), 0);
  const world = (k, up = 0) => { const t = tiles[k]; return t.g.localToWorld(new T.Vector3(0, up, 0)); };

  /* ---------- world building ---------- */
  function tileMesh(k) {
    const R = UG.rng('tile' + k), c = mix('#403a55', '#524b69', R()), parts = [
      [hexPrism(.97, .97, .2), mat4(0, -.12, 0), mix(c, '#2a2444', .35)], [hexPrism(.9, .97, .05), mat4(0, .005, 0), mix(c, '#9a90b8', .3)], [hexPrism(.8, .82, .012), mat4(0, .031, 0), c]];
    for (let i = 0; i < 4; i++) { const h = .7 + R() * 1.5; parts.push([new T.ConeGeometry(.34 + R() * .2, h, 5), mat4((R() - .5) * .8, -.2 - h / 2, (R() - .5) * .8, 1, Math.PI, R() * 3), mix('#2d2748', '#41386a', R())]); }
    for (let i = 0; i < 5; i++) { const a = R() * TAU, d = .5 + R() * .22, s = .035 + R() * .05; parts.push([new T.DodecahedronGeometry(s), mat4(Math.sin(a) * d, .04, Math.cos(a) * d, [1.3, .6, 1], R() * 3, R() * 3), mix('#5a5276', '#7b7298', R())]); }
    const m = new T.Mesh(merge(parts), M.stone); m.receiveShadow = true; m.castShadow = true;
    if (R() < .45) { const dots = [], a = R() * TAU; for (let i = 0; i < 4; i++) dots.push([new T.SphereGeometry(.016 + R() * .014, 6, 5), mat4(Math.sin(a + i * .17) * (.6 + R() * .12), .045, Math.cos(a + i * .17) * (.6 + R() * .12)), R() < .5 ? '#5fd8cf' : '#c98bff', 1.1]); m.add(new T.Mesh(merge(dots), M.glow)); }
    return m;
  }
  function ringMesh(colour, inner = .885, outer = .96) {
    const m = new T.Mesh(new T.RingGeometry(inner, outer, 6, 1, Math.PI / 6), new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = .05; m.visible = false; return m;
  }
  function backdrop() {
    const g = new T.Group(), R = UG.rng('cavern walls'), parts = [], lights = [];
    const spire = (h, w, down) => {
      const prof = []; let x = w;
      for (let i = 0; i <= 9; i++) { prof.push(new T.Vector2(Math.max(.02, x * (1 - (i / 9) ** 1.35) + (i < 9 ? (R() - .5) * w * .16 : 0)), h * i / 9)); }
      const geo = new T.LatheGeometry(prof, 11), p = geo.attributes.position, turn = R() * TAU;
      for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .13 * Math.sin(an * 3 + turn) + .08 * Math.sin(an * 5 + p.getY(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      geo.computeVertexNormals(); if (down) geo.rotateX(Math.PI); return geo;
    };
    for (let i = 0; i < 120; i++) {
      const down = i % 5 < 2, an = down ? Math.PI + (R() - .5) * 2.4 : R() * TAU, r = down ? 20 + R() * 22 : 16 + R() * 26, x = Math.sin(an) * r * 1.25, z = Math.cos(an) * r - 3;
      const h = down ? 7 + R() * 12 : 9 + R() * 13, w = down ? .8 + R() * 1.5 : 1.3 + R() * 2.4, y = down ? 15 + R() * 5 : -21 - R() * 4;
      parts.push([spire(h, w, down), mat4(x, y, z), mix('#2f2a5e', '#1b4560', R())]);
      if (!down && R() < .6) for (let j = 0; j < 4; j++) { const s = .05 + R() * .08, yy = y + h * (.3 + R() * .5); lights.push([new T.SphereGeometry(s, 8, 6), mat4(x + (R() - .5) * w * 1.3, yy, z + w * .7), ['#ff7fb0', '#6fe8e0', '#ffc06a'][i % 3], 1.2]); }
    }
    g.add(new T.Mesh(merge(parts), M.soft), new T.Mesh(merge(lights), M.glow));
    [[-13, -20, 4, '#17a0a8', 26], [12, -21, -6, '#7a3fb0', 24], [2, -22, 10, '#12808f', 30], [-22, -18, -14, '#a83a78', 20], [20, -20, 10, '#1b7f96', 22]].forEach(([x, y, z, c, s]) => { const m = new T.Sprite(new T.SpriteMaterial({ map: halo(), color: c, transparent: true, opacity: .3, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(x, y, z); m.scale.setScalar(s); g.add(m); });
    const sky = new T.Mesh(new T.SphereGeometry(70, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying float y; void main(){ y=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float y; void main(){ vec3 a=vec3(.006,.026,.05),b=vec3(.016,.012,.05),c=vec3(.03,.018,.075); gl_FragColor=vec4(y<0.?mix(b,a,smoothstep(.45,1.,-y)):mix(b,c,y),1.); }' }));
    g.add(sky);
    const beam = canvasTexture(128, (x, s) => { const l = x.createLinearGradient(0, 0, 0, s); l.addColorStop(0, 'rgba(255,255,255,.55)'); l.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = l; x.fillRect(0, 0, s, s); const w = x.createLinearGradient(0, 0, s, 0); w.addColorStop(0, '#000'); w.addColorStop(.5, 'rgba(0,0,0,0)'); w.addColorStop(1, '#000'); x.globalCompositeOperation = 'source-over'; x.fillStyle = w; x.fillRect(0, 0, s, s); });
    g.userData.beams = [[-7, -9, 5, .3], [3, -12, 7, -.12], [9, -8, 4, -.34]].map(([x, z, w, tilt], i) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, 26), new T.MeshBasicMaterial({ map: beam, color: '#8fa8ff', transparent: true, opacity: .16, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      m.position.set(x, 5, z); m.rotation.z = tilt; m.userData.i = i; g.add(m); return m;
    });
    return g;
  }
  function makeMotes() {
    const n = 260, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = rr(-17, 17); p[i * 3 + 1] = rr(-5, 9); p[i * 3 + 2] = rr(-14, 12); s[i] = Math.random(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('seed', new T.BufferAttribute(s, 1));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: time, px: { value: 600 } },
      vertexShader: 'attribute float seed; uniform float uTime,px; varying float a; varying float s; void main(){ s=seed; vec3 p=position; float t=uTime*(.12+seed*.2)+seed*60.; p.x+=sin(t)*1.5; p.z+=cos(t*.8)*1.5; p.y=mod(p.y+5.+uTime*(.1+seed*.16),14.)-5.; a=(.35+.65*sin(uTime*(.6+seed)+seed*40.)*.5+.3)*smoothstep(-5.,-2.,p.y)*smoothstep(9.,6.,p.y); vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=(.05+seed*.07)*px/-v.z; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying float a; varying float s; void main(){ float d=length(gl_PointCoord-.5); vec3 c=mix(vec3(.45,.95,.9),vec3(1.,.72,.85),step(.55,s)); gl_FragColor=vec4(c,a*.55*smoothstep(.5,.0,d)); }' });
    const o = new T.Points(g, m); o.frustumCulled = false; return o;
  }

  function init(container, callbacks, opts = {}) {
    box = container; hooks = callbacks; calm = !!opts.calm; lockQuality = !!opts.lockQuality;
    renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    container.appendChild(renderer.domElement);
    scene = new T.Scene(); scene.fog = new T.Fog('#171232', 26, 62);
    camera = new T.PerspectiveCamera(30, 1, .5, 160);
    shapes = buildPieces();
    scene.add(new T.HemisphereLight('#9a96e8', '#143f4c', 1.05));
    const key = new T.DirectionalLight('#dfe4ff', 2.5); key.position.set(-6, 15, 6); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 2, far: 40 });
    const rim = new T.DirectionalLight('#ff7fb5', 1.1); rim.position.set(9, 5, -10);
    const under = new T.PointLight('#27c4cf', 60, 30, 1.6); under.position.set(0, -6, 2);
    keyLight = key; scene.add(key, rim, under);
    scene.userData.back = backdrop(); scene.add(scene.userData.back);
    board = new T.Group(); row = new T.Group(); handGroup = new T.Group(); webGroup = new T.Group(); board.add(webGroup);
    sparks = makeSparks(1600); motes = makeMotes(); glowRing = ringMesh('#fff3c9', .74, .86);
    scene.add(board, row, handGroup, sparks.points, motes);
    composer = new T.EffectComposer(renderer); composer.renderTarget1.samples = composer.renderTarget2.samples = 4;
    composer.addPass(new T.RenderPass(scene, camera));
    bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), .5, .65, .82); composer.addPass(bloom); composer.addPass(new T.OutputPass());
    bindInput(); resize(); root.addEventListener('resize', resize);
    running = true; last = performance.now(); requestAnimationFrame(loop);
  }
  function resize() {
    const w = box.clientWidth || 1, h = box.clientHeight || 1;
    const dpr = Math.min(root.devicePixelRatio || 1, quality === 2 ? 2 : quality === 1 ? 1.25 : 1);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h); composer.setPixelRatio(dpr); composer.setSize(w, h);
    camera.aspect = w / h; sparks.m.uniforms.px.value = motes.material.uniforms.px.value = h * dpr / (2 * Math.tan(camera.fov * Math.PI / 360));
    fit();
  }
  function setInsets(i) { insets = i; fit(); }

  /* Work out how far back the camera must sit for the floor and ledges to fill the free area. */
  function fit(snap) {
    if (!camera || !Object.keys(tiles).length) return;
    const w = box.clientWidth, h = box.clientHeight, pts = [], c = Math.cos(view.rotGoal), s = Math.sin(view.rotGoal);
    let front = -99;
    for (const k of Object.keys(tiles)) {
      const p = tiles[k].home, x = p.x * c + p.z * s, z = -p.x * s + p.z * c;
      front = Math.max(front, z); pts.push([x - .9, 0, z], [x + .9, 0, z], [x, 1.7, z - .5], [x, 0, z + 1]);
    }
    view.zGoal = front + 3.05;
    if (row.visible) for (const x of [-6, 6]) pts.push([x, -.3, view.zGoal + 1.35], [x, .9, view.zGoal]);
    const safeW = Math.max(120, w - insets.l - insets.r) / w * 2, safeH = Math.max(120, h - insets.t - insets.b) / h * 2;
    const cam = camera.clone(); cam.clearViewOffset(); cam.updateProjectionMatrix();
    let lo = 6, hi = 90, bb;
    const measure = d => {
      aim(cam, d); cam.updateMatrixWorld(); bb = [9, 9, -9, -9];
      for (const p of pts) { const v = new T.Vector3(...p).project(cam); bb = [Math.min(bb[0], v.x), Math.min(bb[1], v.y), Math.max(bb[2], v.x), Math.max(bb[3], v.y)]; }
      return bb[2] - bb[0] <= safeW * .97 && bb[3] - bb[1] <= safeH * .97;
    };
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (measure(mid)) hi = mid; else lo = mid; }
    measure(hi); view.dGoal = hi;
    const cx = -1 + insets.l / w * 2 + safeW / 2, cy = 1 - insets.t / h * 2 - safeH / 2;
    view.oxGoal = ((bb[0] + bb[2]) / 2 - cx) * w / 2; view.oyGoal = -((bb[1] + bb[3]) / 2 - cy) * h / 2;
    if (snap) { view.d = view.dGoal; view.ox = view.oxGoal; view.oy = view.oyGoal; row.position.z = view.zGoal; }
  }
  function aim(cam, d, mx = 0, my = 0) {
    const el = .9 + my * .03, az = mx * .05;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, 1.6 + Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(0, 0, 1.6);
  }

  /* ---------- loading a state ---------- */
  function clear() {
    for (const k in tiles) board.remove(tiles[k].g);
    for (const l of ledges) if (l) row.remove(l.g);
    for (const p of hand) handGroup.remove(p);
    setPlan(null); tiles = {}; ledges = []; hand = []; selected = -1; drag = null; webGroup.clear(); setGhost(null);
  }
  function load(s, intro) {
    gen++; tweens.splice(0).forEach(t => t.res()); clear();
    const raw = Object.keys(s.hexes).map(k => { const [q, r] = UG.unkey(k); return [SQ * (q + r / 2), 1.5 * r]; });
    const mid = i => (Math.min(...raw.map(p => p[i])) + Math.max(...raw.map(p => p[i]))) / 2;
    centre = new T.Vector3(mid(0), 0, mid(1));
    for (const k of Object.keys(s.hexes)) {
      const g = new T.Group(), home = hexPos(k), ring = ringMesh('#ffffff'), lit = ringMesh('#ffffff', .88, .97);
      g.position.copy(home); g.add(tileMesh(k), ring, lit);
      const hit = new T.Mesh(hexPrism(.97, .97, 1)); hit.visible = false; hit.userData.hex = k; g.add(hit);
      board.add(g); tiles[k] = { g, home, ring, lit, hit, stack: [], y: 0, v: 0, orb: null, want: 0, rise: 0 };
      s.hexes[k].stack.forEach(m => addToTile(k, piece(m)));
      if (s.hexes[k].light) addOrb(k, s.hexes[k].light);
    }
    s.ledges.forEach((l, i) => { ledges[i] = l ? makeLedge(i, l.p) : null; });
    hand = s.hand.map(m => { const p = piece(m); addHit(p); handGroup.add(p); return p; });
    held = !!s.propped; gap = Math.max(0, s.ledges.findIndex(l => !l)); if (intro) view.rotGoal = view.rot = 0;
    layoutHand(true); drawWeb(s); view.sinkGoal = view.sink = s.drafted ? 1 : 0; fit(true);
    if (!intro) return Promise.resolve();
    view.d = view.dGoal * 1.5; view.rot = view.rotGoal - .7;
    const jobs = Object.values(tiles).map(t => { t.rise = -16; const d = t.home.length(); return tween(1.0, e => { t.rise = -16 * (1 - e); }, { delay: .15 + d * .09, ease: E.back }).then(() => { t.v -= 1.2; }); });
    ledges.forEach((l, i) => { if (l) jobs.push(dropIn(l, .7 + i * .12)); });
    return Promise.all(jobs);
  }
  function addToTile(k, p) {
    const t = tiles[k];
    p.position.set(0, .03 + height(t.stack) - (p.userData.m === 'cap' && t.stack.length ? .1 : 0), 0);
    p.rotation.set(0, Math.floor(UG.rng(k + t.stack.length)() * 6) * Math.PI / 3, 0); p.scale.setScalar(1);
    t.stack.push(p); t.g.add(p); sizeHit(t);
  }
  function sizeHit(t) { const h = Math.max(.3, height(t.stack) * .8); t.hit.scale.y = h; t.hit.position.y = h / 2 - .1; }
  function addHit(p) { const h = new T.Mesh(new T.SphereGeometry(.85, 8, 6)); h.visible = false; h.position.y = .35; h.userData.piece = p; p.add(h); }
  function makeLedge(i, list) {
    const g = new T.Group(), R = UG.rng('ledge' + i), parts = [[new T.CylinderGeometry(1.32, 1.12, .3, 9), mat4(0, -.17, 0), '#38324c'], [new T.CylinderGeometry(1.2, 1.32, .06, 9), mat4(0, .0, 0), '#4d4663'], [new T.CylinderGeometry(1.08, 1.1, .02, 9), mat4(0, .025, 0), '#443e59']];
    for (let j = 0; j < 5; j++) { const h = .6 + R() * 1.2; parts.push([new T.ConeGeometry(.4, h, 5), mat4((R() - .5) * 1.2, -.3 - h / 2, (R() - .5) * 1.1, 1, Math.PI, R() * 3), mix('#2d2748', '#41386a', R())]); }
    const slab = new T.Mesh(merge(parts), M.stone); slab.receiveShadow = true;
    const cracks = [];
    for (let j = 0; j < 6; j++) {
      let an = j / 6 * TAU + R() * .6, r = .18 + R() * .15;
      for (let n = 0; n < 4; n++) { const an2 = an + (R() - .5) * .75, r2 = Math.min(1.16, r + .2 + R() * .12), x1 = Math.sin(an) * r, z1 = Math.cos(an) * r, x2 = Math.sin(an2) * r2, z2 = Math.cos(an2) * r2, l = Math.hypot(x2 - x1, z2 - z1); cracks.push([new T.BoxGeometry(.045 - n * .007, .02, l + .03), mat4((x1 + x2) / 2, .038, (z1 + z2) / 2, 1, 0, Math.atan2(x2 - x1, z2 - z1)), '#ff5a36', 1.6]); an = an2; r = r2; }
    }
    const crack = new T.Mesh(merge(cracks), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 }));
    const hit = new T.Mesh(new T.CylinderGeometry(1.45, 1.45, 1.7, 9)); hit.visible = false; hit.position.y = .5; hit.userData.ledge = i;
    g.add(slab, crack, hit);
    const pieces = list.map((m, j) => { const p = piece(m); p.scale.setScalar(.7); p.position.set([-.6, .6, 0][j], .03, [.34, .34, -.62][j]); p.rotation.y = R() * 3; g.add(p); return p; });
    g.position.x = (i - 1.5) * 3; row.add(g);
    return { g, pieces, crack, i, rise: 0, hover: 0, danger: 0 };
  }
  function dropIn(l, delay = 0) {
    const g = gen;
    l.rise = -14; l.pieces.forEach(p => { p.userData.y = p.position.y; p.position.y = 9; p.visible = false; });
    return tween(.5, e => { l.rise = -14 * (1 - e); }, { delay, ease: E.out }).then(() => g === gen && Promise.all(l.pieces.map((p, j) => {
      p.visible = true;
      return tween(.34, e => { p.position.y = lerp(9, p.userData.y, e); }, { delay: j * .06, ease: t => t * t }).then(() => {
        if (g !== gen) return;
        sparks.emit(p.getWorldPosition(new T.Vector3()), { n: 7, colour: DUST[p.userData.m], speed: 1.3, up: 1.4, life: .5, size: .07 });
        hooks.sound && hooks.sound('drop', p.userData.m);
        bounce(p, .7);
      });
    })));
  }
  const bounce = (p, s = 1, power = .28) => tween(.42, (e, t) => { const w = Math.sin(t * Math.PI * 3) * (1 - t) * power; p.scale.set(s * (1 + w * .6), s * (1 - w), s * (1 + w * .6)); }, { ease: E.lin }).then(() => p.scale.setScalar(s));

  /* ---------- actions ---------- */
  function layoutHand(now) {
    hand.forEach((p, i) => { p.userData.slot = new T.Vector3(clamp((gap - 1.5) * 3, -4.1, 4.1) + (i - (hand.length - 1) / 2) * 1.75, 1.15, .1); if (now) { p.position.copy(p.userData.slot); p.userData.free = true; } });
  }
  function draft(i) {
    const l = ledges[i]; ledges[i] = null; view.sinkGoal = 1; gap = i;
    row.updateMatrixWorld(true); handGroup.position.z = row.position.z;
    const jobs = l.pieces.map((p, j) => {
      const from = p.getWorldPosition(new T.Vector3()).sub(handGroup.position); l.g.remove(p); handGroup.add(p); addHit(p); p.position.copy(from); p.userData.free = false; hand.push(p);
      sparks.emit(p.getWorldPosition(new T.Vector3()), { n: 8, colour: DUST[p.userData.m], speed: .8, up: 2, life: .7, gravity: 1, size: .07 });
      return { p, j, from };
    });
    layoutHand();
    tween(.7, e => { l.rise = -16 * e; }, { delay: .1, ease: E.in }).then(() => row.remove(l.g));
    return Promise.all(jobs.map(({ p, j, from }) => tween(.5, e => {
      p.position.lerpVectors(from, p.userData.slot, e); p.position.y += Math.sin(e * Math.PI) * 1.1; p.rotation.y += .06 * (1 - e); p.scale.setScalar(lerp(.7, .92, e));
    }, { delay: j * .07, ease: E.out }).then(() => { p.userData.free = true; })));
  }
  function select(i) { selected = i; }
  function impulse(k, v) { if (tiles[k]) tiles[k].v += v; }
  function ripple(k, v) {
    const from = tiles[k].home;
    for (const n in tiles) { const d = tiles[n].home.distanceTo(from); if (n !== k && d < 5.4) wait(d * .055).then(() => impulse(n, v * Math.max(0, 1 - d / 5.4))); }
  }
  function place(i, k) {
    const p = hand.splice(i, 1)[0], t = tiles[k], m = p.userData.m, g = gen; layoutHand(); setGhost(null);
    scene.updateMatrixWorld(true); p.userData.free = false; p.remove(p.children[p.children.length - 1]);
    const from = t.g.worldToLocal(p.getWorldPosition(new T.Vector3())); handGroup.remove(p);
    addToTile(k, p); const to = p.position.clone(), ry = p.rotation.y; p.position.copy(from);
    if (!hand.length) view.sinkGoal = .35;
    const far = from.distanceTo(to), lift = Math.min(2.2, .3 + far * .45) + far * .09, spin = Math.min(1, far / 5) * TAU;
    return tween(.46, (e, u) => {
      p.position.lerpVectors(from, to, e); p.position.y += Math.sin(u * Math.PI) * lift * (1 - u * .25);
      p.rotation.y = lerp(ry - spin, ry, e); p.rotation.x = Math.sin(u * Math.PI) * -.35; p.scale.setScalar(lerp(.92, 1, e));
    }, { ease: t => t * t * (3 - 2 * t) }).then(() => {
      if (g !== gen) return;
      p.position.copy(to); p.rotation.set(0, ry, 0); land(k, m); return bounce(p, 1, m === 'basalt' ? .12 : .3);
    });
  }
  function land(k, m) {
    const at = world(k, tiles[k].stack.length ? height(tiles[k].stack) * .6 : 0), heavy = m === 'basalt' ? 1.6 : m === 'moss' ? .6 : 1;
    impulse(k, -2.6 * heavy); ripple(k, -.9 * heavy); if (m === 'basalt' && !calm) view.shake = .1;
    hooks.sound && hooks.sound('land', m, tiles[k].stack.length);
    if (m === 'spring') sparks.emit(at, { n: 26, colour: DUST.spring, speed: 1.6, up: 4.2, life: .8, size: .08, gravity: 9, radius: .4 });
    else if (m === 'moss') sparks.emit(at, { n: 22, colour: DUST.moss, speed: .8, up: 1.5, life: 1.6, size: .06, gravity: -.2, radius: .7 });
    else if (m === 'cap') sparks.emit(at, { n: 30, colour: DUST.cap, speed: 1.2, up: 1.6, life: 1.5, size: .06, gravity: .1, radius: .7 });
    else if (m === 'amber') sparks.emit(at, { n: 26, colour: DUST.amber, speed: 2.4, up: 3.4, life: .7, size: .07, gravity: 5 });
    else sparks.emit(at, { n: 20, colour: DUST[m], speed: 2.2, up: .9, life: .6, size: .08, gravity: 2, radius: .5 });
  }
  function dump(i) {
    const p = hand.splice(i, 1)[0]; layoutHand(); setGhost(null); p.userData.free = false; if (!hand.length) view.sinkGoal = .35;
    const from = p.position.clone();
    return tween(.9, (e, u) => { p.position.set(from.x, from.y + Math.sin(u * 2.2) * .8 - e * 16, from.z + u * 2); p.rotation.x += .09; p.rotation.z += .07; }, { ease: E.in }).then(() => handGroup.remove(p));
  }

  function addOrb(k, id) {
    const t = tiles[k], g = new T.Group(), glow = root.UGArt.glow(id);
    const h = new T.Sprite(new T.SpriteMaterial({ map: halo(), color: glow, transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false })); h.scale.setScalar(2.3);
    const c = new T.Sprite(new T.SpriteMaterial({ map: creature(id), transparent: true, depthWrite: false })); c.scale.setScalar(1.12); c.renderOrder = 2;
    g.add(h, c); g.position.y = height(t.stack) + .78; g.userData = { base: g.position.y, phase: Math.random() * 6, h }; t.g.add(g); t.orb = g;
    t.lit.material.color.set(glow); t.lit.visible = true; t.lit.material.opacity = .75;
  }
  function settle(k, cells, id, s) {
    const glow = root.UGArt.glow(id), g = gen; hooks.sound && hooks.sound('settle');
    cells.slice().reverse().forEach((c, i) => {
      const r = ringMesh(glow, .2, .95); r.visible = true; tiles[c].g.add(r);
      tween(.75, (e, u) => { r.material.opacity = Math.sin(u * Math.PI) * .8; r.scale.setScalar(.75 + .3 * e); }, { delay: i * .1, ease: E.out }).then(() => tiles[c] && tiles[c].g.remove(r));
      if (c === k) return;
      const a = world(c, .8), b = world(k, 1); let n = 0;
      tween(.5, (e, u) => { while (n < u * 14) { n++; const p = a.clone().lerp(b, u); p.y += Math.sin(u * Math.PI) * 1.2; sparks.emit(p, { n: 2, colour: glow, speed: .25, up: .3, life: .5, size: .1, gravity: 0 }); } }, { delay: i * .1, ease: E.lin });
    });
    return wait(.5).then(() => {
      if (g !== gen || tiles[k].orb) return;
      addOrb(k, id); const o = tiles[k].orb, top = o.userData.base, at = world(k, top);
      const beam = new T.Mesh(new T.CylinderGeometry(.5, .75, 11, 18, 1, true), new T.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }));
      beam.position.y = 5.5; tiles[k].g.add(beam);
      tween(.9, (e, u) => { beam.material.opacity = .34 * (1 - u) * Math.min(1, u * 8); beam.scale.set(1 - e * .7, 1, 1 - e * .7); }).then(() => tiles[k] && tiles[k].g.remove(beam));
      impulse(k, -2); ripple(k, -1); drawWeb(s);
      sparks.emit(at, { n: 46, colour: glow, speed: 2.6, up: 2.8, life: 1.1, size: .1, gravity: 1.5 });
      hooks.sound && hooks.sound('orb');
      return tween(.7, e => { o.scale.setScalar(Math.max(.001, e)); o.userData.base = top + (1 - e) * -.7; }, { ease: E.back });
    });
  }
  /* Threads of light between neighbouring creatures */
  function drawWeb(s) {
    webGroup.clear();
    for (const k in s.hexes) if (s.hexes[k].light) for (const n of UG.neighbours(s, k)) if (n > k && s.hexes[n].light) {
      const a = tiles[k].home.clone(), b = tiles[n].home.clone(); a.y = height(tiles[k].stack) + .78; b.y = height(tiles[n].stack) + .78;
      const mid = a.clone().lerp(b, .5); mid.y = Math.min(a.y, b.y) - .1;
      const c = new T.Color(root.UGArt.glow(s.hexes[k].light)).lerp(new T.Color(root.UGArt.glow(s.hexes[n].light)), .5);
      webGroup.add(new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, b), 12, .028, 6), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false })));
    }
  }

  async function endTurn(ev, s) {
    const g = gen; view.sinkGoal = 0;
    const l = ledges[ev.crumbled]; ledges[ev.crumbled] = null;
    if (l) {
      const x = l.g.position.x; hooks.sound && hooks.sound('crumble');
      await tween(.34, (e, u) => { if (g !== gen) return; l.g.position.x = x + Math.sin(u * 60) * .06; l.crack.material.opacity = Math.max(l.crack.material.opacity, u); if (Math.random() < .5) sparks.emit(l.g.getWorldPosition(new T.Vector3()), { n: 1, colour: '#ff7a52', speed: 1, up: 1, life: .6, size: .08, radius: 1.1 }); }, { ease: E.lin });
      if (g !== gen) return;
      sparks.emit(l.g.getWorldPosition(new T.Vector3()), { n: 34, colour: '#9d8fc4', speed: 2.4, up: 1.2, life: .9, size: .13, radius: 1 });
      const spin = l.pieces.map(() => [rr(-.1, .1), rr(-.1, .1), rr(-1, 1)]);
      tween(1.0, e => { l.rise = -20 * e; l.g.rotation.z = e * .8; l.pieces.forEach((p, i) => { p.rotation.x += spin[i][0]; p.rotation.z += spin[i][1]; p.position.y += .035; p.position.x += spin[i][2] * .02; }); }, { ease: E.in }).then(() => row.remove(l.g));
      await wait(.12);
    }
    held = false;
    if (ev.over || g !== gen) return;
    await Promise.all(ev.refilled.map((i, n) => { ledges[i] = makeLedge(i, s.ledges[i].p); return dropIn(ledges[i], n * .1); }));
  }

  /* ---------- hints on the board ---------- */
  function highlight(list, colour = '#ffe9a8') {
    for (const k in tiles) { tiles[k].want = 0; }
    for (const k of list || []) if (tiles[k]) { tiles[k].want = 1; tiles[k].ring.material.color.set(colour); }
  }
  function setGhost(m, k) {
    if (ghost && ghost.userData.k === k && ghost.userData.m === m) return;
    if (ghost) { ghost.parent && ghost.parent.remove(ghost); ghost = null; }
    if (glowRing && glowRing.parent) glowRing.parent.remove(glowRing);
    if (!m || !tiles[k]) return hidePlanUnder();
    const t = tiles[k]; ghost = piece(m, true); ghost.userData.k = k; ghost.position.y = .05 + height(t.stack) - (m === 'cap' && t.stack.length ? .1 : 0); t.g.add(ghost);
    glowRing.visible = true; glowRing.material.opacity = .8; t.g.add(glowRing); hidePlanUnder();
  }
  function showLedges(v) { row.visible = handGroup.visible = v; }
  /** Show where a habitat could go: ghosts of the missing pieces, rings, and the creature over its home. */
  function setPlan(plan, colour, id) {
    for (const [parent, o] of planItems) parent.remove(o);
    planItems = []; if (!plan) return;
    for (const c of plan.cells) {
      const t = tiles[c.k]; if (!t) continue; const home = c.k === plan.home, put = o => { t.g.add(o); planItems.push([t.g, o]); return o; };
      const ring = put(ringMesh(colour, home ? .8 : .86, .96)); ring.visible = true; ring.position.y = .06; ring.material.opacity = home ? .95 : .55;
      let y = .03 + height(t.stack), n = t.stack.length;
      for (const m of c.need) { const g = piece(m, 'plan'); g.position.y = y - (m === 'cap' && n ? .1 : 0); g.userData.planAt = c.k; put(g); y += H[m]; n++; }
      if (home && !t.orb) { const s = put(new T.Sprite(new T.SpriteMaterial({ map: creature(id), transparent: true, opacity: .8, depthWrite: false }))); s.scale.setScalar(.92); s.position.y = y + .72; s.renderOrder = 2; }
    }
    hidePlanUnder();
  }
  // The placement ghost replaces the plan's own ghost on the same hex
  function hidePlanUnder() { for (const [, o] of planItems) if (o.userData.planAt) o.visible = !(ghost && ghost.userData.k === o.userData.planAt); }
  function hold() {
    held = true;
    ledges.forEach((l, i) => { if (l) wait(i * .08).then(() => sparks.emit(l.g.getWorldPosition(new T.Vector3()), { n: 26, colour: '#ffc66e', speed: .9, up: 2.6, life: 1.2, size: .09, radius: 1.1, gravity: .6 })); });
  }
  function setQuality(mode) { lockQuality = mode !== 'auto'; quality = mode === 'low' ? 0 : 2; slow = 0; keyLight.castShadow = quality > 0; resize(); }
  function danger(i, j = -1) { ledges.forEach((l, n) => { if (l) l.danger = n === i ? 1 : n === j ? 2 : 0; }); }
  function pulse(keys, colour) {
    keys.forEach((k, i) => wait(i * .03).then(() => { if (!tiles[k]) return; impulse(k, 1.7); sparks.emit(world(k, height(tiles[k].stack)), { n: 8, colour, speed: .9, up: 2.4, life: .9, size: .09, gravity: 1 }); }));
  }
  function finale() {
    for (let i = 0; i < 9; i++) wait(i * .22).then(() => { const ks = Object.keys(tiles); const k = ks[Math.floor(Math.random() * ks.length)]; if (k) sparks.emit(world(k, 2.4 + Math.random() * 2), { n: 46, colour: ['#ffd98a', '#6fe8e0', '#ff8fb8', '#c5b0ff'][i % 4], speed: 3.4, up: 2.6, life: 1.6, size: .11, gravity: 2 }); });
  }
  function screen(k, up) {
    const t = tiles[k]; if (!t) return null;
    board.updateMatrixWorld(true); const v = world(k, up === undefined ? height(t.stack) + .4 : up).project(camera);
    return { x: (v.x + 1) / 2 * box.clientWidth, y: (1 - v.y) / 2 * box.clientHeight };
  }
  function ledgeScreen(i, up = 1.5, dz = 0) {
    const v = new T.Vector3((i - 1.5) * 3, up - view.sink * .9, row.position.z + dz).project(camera);
    return { x: (v.x + 1) / 2 * box.clientWidth, y: (1 - v.y) / 2 * box.clientHeight };
  }
  function handScreen(i) { const p = hand[i]; if (!p) return null; const v = p.getWorldPosition(new T.Vector3()).project(camera); return { x: (v.x + 1) / 2 * box.clientWidth, y: (1 - v.y) / 2 * box.clientHeight }; }

  /* ---------- input ---------- */
  const ray = new T.Raycaster(), mouse = new T.Vector2();
  const aimAt = (ev, up = 0) => { const r = box.getBoundingClientRect(); mouse.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - up - r.top) / r.height * 2); ray.setFromCamera(mouse, camera); };
  const lifted = ev => (ev.pointerType === 'touch' ? 56 : 0); // keep the piece clear of the finger
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -1.3), spot = new T.Vector3();
  function pick(ev) {
    aimAt(ev, drag ? lifted(ev) : 0); const all = [];
    if (!drag) for (const p of hand) if (p.userData.free) all.push(p.children[p.children.length - 1]);
    for (const l of ledges) if (l) all.push(l.g.children[2]);
    for (const k in tiles) all.push(tiles[k].hit);
    const order = ray.intersectObjects(all, false);
    const h = order.find(x => x.object.userData.piece) || order[0]; if (!h) return null;
    const u = h.object.userData;
    return u.piece ? { type: 'hand', i: hand.indexOf(u.piece) } : u.hex !== undefined ? { type: 'hex', k: u.hex } : { type: 'ledge', i: u.ledge };
  }
  function bindInput() {
    const el = renderer.domElement; let down = null;
    el.addEventListener('pointerdown', ev => { if (ev.button > 0) return; down = { x: ev.clientX, y: ev.clientY, hit: pick(ev), rot: view.rotGoal, moved: false }; el.setPointerCapture(ev.pointerId); if (down.hit && down.hit.type === 'hand') hooks.press(down.hit); });
    el.addEventListener('pointermove', ev => {
      view.mx = ev.clientX / innerWidth * 2 - 1; view.my = ev.clientY / innerHeight * 2 - 1;
      if (down) {
        const dx = ev.clientX - down.x; if (Math.hypot(dx, ev.clientY - down.y) > 8) down.moved = true;
        if (down.moved && down.hit && down.hit.type === 'hand' && hand[down.hit.i]) {
          if (!drag) drag = { p: hand[down.hit.i], at: null };
          aimAt(ev, lifted(ev)); if (ray.ray.intersectPlane(plane, spot)) drag.at = spot.clone().sub(handGroup.position);
          hover(pick(ev)); el.style.cursor = 'grabbing'; return;
        }
        if (down.moved && !(down.hit && down.hit.type === 'hand')) { view.rotGoal = down.rot + dx * .006; fit(); hover(null); el.style.cursor = 'grabbing'; return; }
      }
      hover(pick(ev));
    });
    el.addEventListener('pointerup', ev => {
      const d = down; down = null; if (!d) return; const at = pick(ev), carried = !!drag; drag = null;
      if (d.hit && d.hit.type === 'hand') { if (carried && at && at.type === 'hex') hooks.tap(at); } else if (!d.moved && at) hooks.tap(at);
      if (ev.pointerType === 'touch') hover(null);
    });
    el.addEventListener('pointercancel', () => { down = null; drag = null; hover(null); });
    el.addEventListener('pointerleave', () => { if (!down) hover(null); });
  }
  function hover(at) {
    ledges.forEach((l, i) => { if (l) l.want = !!at && at.type === 'ledge' && at.i === i; });
    renderer.domElement.style.cursor = hooks.hover(at) ? 'pointer' : 'default';
  }
  function rotate(dir) { view.rotGoal = Math.round(view.rotGoal / (Math.PI / 3) + dir) * Math.PI / 3; fit(); }

  /* ---------- the clock ---------- */
  function update(dt) {
    time.value += dt; const now = time.value, soft = k => 1 - Math.exp(-k * dt);
    for (const t of tweens.slice()) {
      t.t += dt; if (t.t < 0) continue;
      const u = Math.min(1, t.t / t.dur); t.fn(t.ease(u), u);
      if (u === 1) { const i = tweens.indexOf(t); if (i >= 0) tweens.splice(i, 1); t.res(); }
    }
    for (const k in tiles) {
      const t = tiles[k]; t.v += (-t.y * 130 - t.v * 9) * dt; t.y += t.v * dt; t.g.position.y = t.rise + t.y * .55;
      const o = t.ring.material; o.opacity += ((t.want ? (t.stack.length ? .95 : .34) + Math.sin(now * 3.4 + t.home.x) * .1 : 0) - o.opacity) * soft(12); t.ring.visible = o.opacity > .01;
      if (t.orb) { const u = t.orb.userData; // Now and then a settled creature gives a small hop
        if (!u.hop && !calm && Math.random() < dt * .09) { u.hop = .001; sparks.emit(t.orb.getWorldPosition(new T.Vector3()), { n: 5, colour: t.lit.material.color, speed: .4, up: .9, life: .9, size: .06, gravity: .5 }); }
        if (u.hop) { u.hop += dt / .55; if (u.hop >= 1) u.hop = 0; }
        t.orb.position.y = u.base + Math.sin(now * 1.5 + u.phase) * .07 + (u.hop ? Math.sin(u.hop * Math.PI) * .32 : 0); u.h.material.opacity = .42 + Math.sin(now * 2 + u.phase) * .1; }
    }
    webGroup.children.forEach((m, i) => { m.material.opacity = .6 + Math.sin(now * 2.2 + i) * .3; });
    ledges.forEach(l => {
      if (!l) return; const can = l.want && view.sinkGoal === 0;
      l.hover += ((can ? 1 : 0) - l.hover) * soft(12); l.g.position.x += ((l.i - 1.5) * 3 + (view.sinkGoal === 1 ? Math.sign(l.i - gap) * .85 : 0) - l.g.position.x) * soft(7); l.g.position.y = l.rise + l.hover * .38 + Math.sin(now * .9 + l.i) * .04;
      l.crack.material.opacity += ((held ? 0 : l.danger === 1 ? .6 + Math.sin(now * 3) * .25 : l.danger ? .16 : 0) - l.crack.material.opacity) * soft(6);
      if (held && Math.random() < dt * 3) sparks.emit(l.g.getWorldPosition(new T.Vector3()), { n: 1, colour: '#ffc66e', speed: .15, up: .9, life: 1.3, size: .07, radius: 1.2, gravity: -.2 });
      if (l.danger === 1 && !held && l.rise > -.1 && !calm) { l.g.rotation.z = Math.sin(now * 23) * .006; if (Math.random() < dt * 5) sparks.emit(l.g.getWorldPosition(new T.Vector3()), { n: 1, colour: '#ff8a5c', speed: .3, up: .2, life: .9, size: .07, radius: 1.2, gravity: 3 }); }
    });
    hand.forEach((p, i) => {
      if (!p.userData.free) return; const on = i === selected, pull = drag && drag.p === p && drag.at, s = pull || p.userData.slot, k = pull ? 24 : 10;
      p.position.x += (s.x - p.position.x) * soft(k); p.position.z += (s.z - p.position.z) * soft(k);
      p.position.y += (s.y + (on ? .4 : 0) + Math.sin(now * 2 + i) * .07 - p.position.y) * soft(10);
      p.scale.setScalar(p.scale.x + ((on ? 1.05 : .78) - p.scale.x) * soft(12)); p.rotation.y += dt * (on ? 1.1 : .3);
    });
    view.sink += (view.sinkGoal - view.sink) * soft(6); row.position.z += (view.zGoal - row.position.z) * soft(7); row.position.y = -view.sink * .9; handGroup.position.z = row.position.z;
    view.rot += (view.rotGoal - view.rot) * soft(8); board.rotation.y = view.rot;
    view.d += (view.dGoal - view.d) * soft(4); view.ox += (view.oxGoal - view.ox) * soft(6); view.oy += (view.oyGoal - view.oy) * soft(6); view.shake *= 1 - 7 * dt;
    const w = box.clientWidth, h = box.clientHeight;
    aim(camera, view.d, calm ? 0 : (view.pmx = lerp(view.pmx || 0, view.mx, soft(3))), calm ? 0 : (view.pmy = lerp(view.pmy || 0, view.my, soft(3))));
    if (view.shake > .004) { camera.position.x += rr(-1, 1) * view.shake; camera.position.y += rr(-1, 1) * view.shake; }
    scene.fog.near = view.d + 5; scene.fog.far = view.d + 40; // the haze starts behind the floor, however far back we sit
    camera.setViewOffset(w, h, view.ox, view.oy, w, h); camera.updateMatrixWorld();
    scene.userData.back.userData.beams.forEach((b, i) => { b.material.opacity = .15 + Math.sin(now * .4 + i * 2) * .06; });
    sparks.step(dt); hooks.frame && hooks.frame();
  }
  const render = () => (quality > 0 ? composer.render() : renderer.render(scene, camera));
  function loop(t) {
    if (!running) return; requestAnimationFrame(loop);
    const real = (t - last) / 1000; last = t; if (real <= 0) return;
    // Short steps keep the motion true to the clock even when frames are slow
    for (let left = Math.min(real, .3); left > 0; left -= .04) update(Math.min(left, .04));
    render();
    // Step down if the machine cannot keep up: first the resolution, then the glow and shadows
    if (lockQuality || quality === 0 || document.hidden || real > 4) return;
    slow = real > .034 ? slow + (real > .1 ? 8 : 1) : Math.max(0, slow - 1);
    if (slow > 50) { quality--; slow = 0; if (!quality) keyLight.castShadow = false; resize(); }
  }
  /** Tests: stop the clock and move it by hand. */
  const pause = () => { running = false; };
  async function advance(sec, draw = true, step = 1 / 30) { for (let t = 0; t < sec; t += step) { update(step); await null; await null; await null; await null; } if (draw) render(); else scene.updateMatrixWorld(true); }

  root.UGScene = { init, load, draft, select, place, dump, settle, endTurn, highlight, setGhost, setPlan, hold, setQuality, danger, showLedges, pulse, finale, screen, ledgeScreen, handScreen, rotate, setInsets, resize, pause, advance, wait, DUST,
    setCalm: v => { calm = v; }, setSpeed: v => { speed = v; }, isIdle: () => !tweens.length, get quality() { return quality; } };
})(window);
