/* Underglow: everything that has a shape. Pieces, stone, materials and the textures drawn on canvas.
 * Shapes are built once, before play starts, and shared. */
(function (root) {
  'use strict';
  const T = root.THREE, UG = root.UG, TAU = Math.PI * 2;
  const H = { spring: 0.2, moss: 0.26, basalt: 0.56, stem: 0.56, cap: 0.62, amber: 0.9 };
  const DUST = { spring: '#5fe3e6', moss: '#b9e26a', basalt: '#8a93b8', stem: '#cdbdf0', cap: '#ff7aa8', amber: '#ffb347' };
  const rand = UG.rng('shapes');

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
    rock: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    far: new T.MeshBasicMaterial({ vertexColors: true }),
    water: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: '#0b6f7d', emissiveIntensity: 0.5 }),
    plan: new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.34, roughness: 0.7, emissive: '#8d86c0', emissiveIntensity: 0.4, depthWrite: false }),
    ghost: new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5, roughness: 0.6, emissive: '#6b6590', emissiveIntensity: 0.35, depthWrite: false })
  };
  // Plants lean and breathe, more the higher they reach, in one slow breeze across the floor
  const breeze = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 sw = modelMatrix * vec4(transformed, 1.); float hh = clamp(sw.y, 0., 3.); hh = hh * sqrt(hh) * .013;
        vec3 off = vec3(sin(uTime * 1.15 + sw.x * .5 + sw.z * .35), 0., cos(uTime * .85 + sw.z * .55 - sw.x * .3)) * hh;
        transformed += inverse(mat3(modelMatrix)) * off; }`);
  };
  M.soft.onBeforeCompile = breeze; M.glow.onBeforeCompile = breeze;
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
  const shapes = buildPieces();
  function piece(m, ghost) {
    const g = new T.Group(); g.userData = { m, s: 0, sv: 0, grow: 1, gv: 0 };
    for (const [geo, mt] of shapes[m]) {
      const mesh = new T.Mesh(geo, ghost ? (ghost === 'plan' ? M.plan : M.ghost) : mt);
      if (!ghost) { mesh.castShadow = mt !== M.glow; mesh.receiveShadow = true; }
      g.add(mesh);
    }
    return g;
  }

  /* ---------- stone: made once each and kept, so nothing is built in the middle of play ---------- */
  const kept = {}, keep = (id, make) => kept[id] || (kept[id] = make());
  function tileMesh(k) {
    const [stone, dots] = keep('tile' + k, () => {
      const R = UG.rng('tile' + k), c = mix('#403a55', '#524b69', R()), parts = [
        [hexPrism(.97, .97, .2), mat4(0, -.12, 0), mix(c, '#2a2444', .35)], [hexPrism(.9, .97, .05), mat4(0, .005, 0), mix(c, '#9a90b8', .3)], [hexPrism(.8, .82, .012), mat4(0, .031, 0), c]];
      for (let i = 0; i < 4; i++) { const h = .7 + R() * 1.5; parts.push([new T.ConeGeometry(.34 + R() * .2, h, 5), mat4((R() - .5) * .8, -.2 - h / 2, (R() - .5) * .8, 1, Math.PI, R() * 3), mix('#2d2748', '#41386a', R())]); }
      for (let i = 0; i < 5; i++) { const a = R() * TAU, d = .5 + R() * .22, s = .035 + R() * .05; parts.push([new T.DodecahedronGeometry(s), mat4(Math.sin(a) * d, .04, Math.cos(a) * d, [1.3, .6, 1], R() * 3, R() * 3), mix('#5a5276', '#7b7298', R())]); }
      let lit = null;
      if (R() < .45) { const list = [], a = R() * TAU; for (let i = 0; i < 4; i++) list.push([new T.SphereGeometry(.016 + R() * .014, 6, 5), mat4(Math.sin(a + i * .17) * (.6 + R() * .12), .045, Math.cos(a + i * .17) * (.6 + R() * .12)), R() < .5 ? '#5fd8cf' : '#c98bff', 1.1]); lit = merge(list); }
      return [merge(parts), lit];
    });
    const m = new T.Mesh(stone, M.stone); m.receiveShadow = m.castShadow = true; if (dots) m.add(new T.Mesh(dots, M.glow)); return m;
  }
  const spikes = (R, parts) => { for (let j = 0; j < 5; j++) { const h = .6 + R() * 1.2; parts.push([new T.ConeGeometry(.4, h, 5), mat4((R() - .5) * 1.2, -.3 - h / 2, (R() - .5) * 1.1, 1, Math.PI, R() * 3), mix('#2d2748', '#41386a', R())]); } return parts; };
  /** A ledge: the slab, and the cracks that glow before it falls. */
  function ledgeMeshes(i) {
    const [slab, cracks] = keep('ledge' + i, () => {
      const R = UG.rng('ledge' + i), lines = [];
      const s = merge(spikes(R, [[new T.CylinderGeometry(1.32, 1.12, .3, 9), mat4(0, -.17, 0), '#38324c'], [new T.CylinderGeometry(1.2, 1.32, .06, 9), mat4(0, 0, 0), '#4d4663'], [new T.CylinderGeometry(1.08, 1.1, .02, 9), mat4(0, .025, 0), '#443e59']]));
      for (let j = 0; j < 6; j++) {
        let an = j / 6 * TAU + R() * .6, r = .18 + R() * .15;
        for (let n = 0; n < 4; n++) { const an2 = an + (R() - .5) * .75, r2 = Math.min(1.16, r + .2 + R() * .12), x1 = Math.sin(an) * r, z1 = Math.cos(an) * r, x2 = Math.sin(an2) * r2, z2 = Math.cos(an2) * r2, l = Math.hypot(x2 - x1, z2 - z1); lines.push([new T.BoxGeometry(.045 - n * .007, .02, l + .03), mat4((x1 + x2) / 2, .038, (z1 + z2) / 2, 1, 0, Math.atan2(x2 - x1, z2 - z1)), '#ff5a36', 1.6]); an = an2; r = r2; }
      }
      return [s, merge(lines)];
    });
    const a = new T.Mesh(slab, M.stone); a.receiveShadow = true; return [a, new T.Mesh(cracks, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 }))];
  }
  /** The chunks a ledge breaks into: wedges of the slab with a spike of rock beneath. */
  const shardGeos = () => keep('shards', () => [0, 1, 2, 3, 4, 5, 6].map(i => {
    const R = UG.rng('shard' + i), a = i / 7 * TAU, w = TAU / 7, r = .62, x = Math.sin(a + w / 2) * r, z = Math.cos(a + w / 2) * r, h = .5 + R() * .8;
    const wedge = merge([[new T.CylinderGeometry(1.28, 1.1, .32, 3, 1, false, a, w), mat4(-x, -.14, -z), mix('#38324c', '#4d4663', R())], [new T.ConeGeometry(.3, h, 5), mat4(0, -.3 - h / 2, 0, 1, Math.PI, R() * 3), '#373059'], [new T.DodecahedronGeometry(.2 + R() * .12), mat4(R() * .2, -.22, R() * .2, [1.3, .7, 1]), '#453d62']]);
    return { geo: wedge, x, z };
  }));
  const hitGeo = { hex: hexPrism(.97, .97, 1), ledge: new T.CylinderGeometry(1.45, 1.45, 1.7, 9), hand: new T.SphereGeometry(.85, 8, 6) };
  function hitMesh(kind) { const m = new T.Mesh(hitGeo[kind], M.far); m.visible = false; return m; }
  /** A flat six-sided ring (or a filled hex when inner is 0) that adds light to the floor. */
  function ringMesh(colour, inner = .885, outer = .96) {
    const geo = keep(`ring${inner}|${outer}`, () => new T.RingGeometry(inner, outer, 6, 1, Math.PI / 6));
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = .05; m.visible = false; return m;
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
  const soft = {}; // light with soft edges: a ring, a column and a round bloom
  const ringTex = () => soft.ring || (soft.ring = canvasTexture(256, (x, s) => { const g = x.createRadialGradient(s / 2, s / 2, s * .3, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.62, 'rgba(255,255,255,.95)'); g.addColorStop(.72, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }));
  const beamTex = () => soft.beam || (soft.beam = canvasTexture(128, (x, s) => { const d = x.createImageData(s, s); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const u = (i / (s - 1) - .5) * 2, v = 1 - j / (s - 1), a = Math.exp(-u * u * 9) * (1 - v) ** 1.6 * Math.min(1, v * 14) * (1 - u * u); d.data.set([255, 255, 255, Math.round(255 * a)], (j * s + i) * 4); } x.putImageData(d, 0, 0); }));

  root.UGPieces = { H, DUST, M, time, piece, tileMesh, ledgeMeshes, shardGeos, hitMesh, ringMesh, merge, mat4, mix, canvasTexture, halo, creature, ringTex, beamTex };
})(window);
