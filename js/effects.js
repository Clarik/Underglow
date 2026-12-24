/* Underglow: light and matter that comes and goes. Sparks, rings of light, flashes, ribbons, beams, falling rock.
 * Everything is pooled or tiny, so a burst never makes a frame late. */
(function (root) {
  'use strict';
  const T = root.THREE, P = root.UGPieces, TAU = Math.PI * 2, rr = (a, b) => a + (b - a) * Math.random();
  const add = o => Object.assign({ transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }, o);

  function makeSparks(cap) {
    const g = new T.BufferGeometry(), pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3), info = new Float32Array(cap * 2);
    const vel = new Float32Array(cap * 3), life = new Float32Array(cap), max = new Float32Array(cap), grav = new Float32Array(cap), drift = new Float32Array(cap);
    for (const [n, a, s] of [['position', pos, 3], ['color', col, 3], ['info', info, 2]]) { const b = new T.BufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); }
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { px: { value: 600 }, uTime: P.time },
      vertexShader: `attribute vec2 info; attribute vec3 color; varying vec3 c; varying float a; uniform float px, uTime;
        void main(){ c=color; float t=info.y; // t runs from 1 at birth to 0
          a=smoothstep(0.,.45,t)*(.8+.2*sin(uTime*17.+position.x*31.+position.z*23.)); float s=min(1.,(1.-t)*9.+.3)*pow(max(t,0.),.45);
          vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=info.x*1.7*s*px/-v.z*step(.001,t); gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float d=length(gl_PointCoord-.5); float g=exp(-d*d*70.)*1.5+exp(-d*d*18.)*.45; gl_FragColor=vec4(c*1.3,a*g*smoothstep(.5,.35,d)); }' });
    const points = new T.Points(g, m), tint = new T.Color(); points.frustumCulled = false; let next = 0, alive = 0;
    return { points, m, get alive() { return alive; },
      emit(at, o) {
        tint.set(o.colour);
        for (let n = 0; n < o.n; n++) {
          const i = next, j = i * 3; next = (next + 1) % cap;
          const a = Math.random() * TAU, out = (o.speed || 0) * rr(.35, 1), r = (o.radius || 0) * Math.sqrt(Math.random());
          pos[j] = at.x + Math.cos(a) * r; pos[j + 1] = at.y + rr(0, o.tall || 0); pos[j + 2] = at.z + Math.sin(a) * r;
          vel[j] = Math.cos(a) * out; vel[j + 1] = (o.up || 0) * rr(.4, 1); vel[j + 2] = Math.sin(a) * out; if (o.vel) { vel[j] += o.vel.x; vel[j + 1] += o.vel.y; vel[j + 2] += o.vel.z; }
          const k = rr(.8, 1.15); col[j] = tint.r * k; col[j + 1] = tint.g * k; col[j + 2] = tint.b * k;
          life[i] = max[i] = (o.life || .8) * rr(.6, 1); grav[i] = o.gravity === undefined ? 4 : o.gravity; drift[i] = o.drift || 0; info[i * 2] = (o.size || .09) * rr(.6, 1.3);
        }
        alive = Math.max(alive, 1);
      },
      step(dt) {
        if (!alive) return; const t = P.time.value, drag = Math.exp(-1.4 * dt); alive = 0;
        for (let i = 0, j = 0; i < cap; i++, j += 3) {
          if (life[i] <= 0) { info[i * 2 + 1] = 0; continue; } alive++;
          life[i] -= dt; vel[j + 1] -= grav[i] * dt; const d = drift[i] * dt;
          if (d) { vel[j] += Math.sin(pos[j + 1] * 1.9 + t * 1.3 + i) * d; vel[j + 1] += Math.sin(pos[j] * 1.3 + t + i * .7) * d * .4; vel[j + 2] += Math.cos(pos[j] * 1.7 - t * 1.1 + i) * d; }
          for (let n = j; n < j + 3; n++) { vel[n] *= drag; pos[n] += vel[n] * dt; }
          info[i * 2 + 1] = Math.max(0, life[i] / max[i]);
        }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.info.needsUpdate = true;
      } };
  }

  root.UGEffects = function (scene, floor) {
    const sparks = makeSparks(3000), light = new T.PointLight('#ffffff', 0, 8, 1.7), live = new Set(), rubble = []; let power = 0;
    light.position.set(0, 2, 0); scene.add(sparks.points, light);
    // A pool hands out the item that has rested longest
    const pool = (n, make, home) => { const list = Array.from({ length: n }, () => { const o = make(); o.visible = false; home.add(o); return o; }); let i = 0; return () => { const o = list[i = (i + 1) % n]; o.visible = true; return o; }; };
    const flat = new T.PlaneGeometry(2, 2); flat.rotateX(-Math.PI / 2);
    const rings = pool(18, () => new T.Mesh(flat, new T.MeshBasicMaterial(add({ map: P.ringTex(), side: T.DoubleSide }))), floor);
    const glints = pool(14, () => new T.Sprite(new T.SpriteMaterial(add({ map: P.halo() }))), scene);
    const beams = pool(4, () => { const s = new T.Sprite(new T.SpriteMaterial(add({ map: P.beamTex() }))); s.center.set(.5, 0); return s; }, floor);
    // Runs fn(u) from 0 to 1. A pooled object that is taken again drops its old run
    function run(o, dur, fn, delay = 0, end) { for (const x of live) if (x.o === o) live.delete(x); live.add({ o, t: -delay, dur, fn, end }); if (delay) o.visible = false; }
    const api = {
      sparks, emit: sparks.emit, busy: () => live.size > 0 || rubble.length > 0 || power > .05,
      /** A ring of light spreading over the floor (floor coordinates). */
      ring(at, colour, size = 1.6, dur = .7, o = {}) { const m = rings(); m.material.color.set(colour); m.position.set(at.x, at.y + (o.y || .09), at.z); run(m, dur, u => { const e = 1 - (1 - u) ** 3; m.scale.setScalar(.12 + size * e); m.material.opacity = (o.alpha || .8) * (1 - u) ** 1.7; }, o.delay); },
      /** A soft bloom of light in the air (world coordinates). */
      glint(at, colour, size = 2, dur = .5, delay = 0) { const s = glints(); s.material.color.set(colour); s.position.copy(at); run(s, dur, u => { s.scale.setScalar(size * (.35 + .65 * (1 - (1 - u) ** 4))); s.material.opacity = Math.min(1, u * 12) * (1 - u) ** 2; }, delay); },
      /** Real light on the stone around a point (world coordinates). */
      flash(at, colour, p = 14) { light.position.set(at.x, at.y + .9, at.z); light.color.set(colour); power = Math.max(power * .4, p); },
      beam(at, colour, tall = 10) { const s = beams(); s.material.color.set(colour); s.position.copy(at); run(s, 1.25, u => { const e = 1 - (1 - u) ** 3; s.scale.set(2.6 - 1.5 * e, tall * (.35 + .65 * e), 1); s.material.opacity = Math.min(1, u * 9) * (1 - u) ** 1.5 * .95; }); },
      /** Light that runs along an arc and leaves a fading tail (floor coordinates). */
      ribbon(a, b, colour, dur = .7, delay = 0) {
        const mid = a.clone().lerp(b, .5); mid.y = Math.max(a.y, b.y) + 1.1; const curve = new T.QuadraticBezierCurve3(a, mid, b), segs = 36, ring = 6 * 6, head = new T.Vector3(); let n = 0;
        const m = new T.Mesh(new T.TubeGeometry(curve, segs, .035, 6), new T.MeshBasicMaterial(add({ color: new T.Color(colour).multiplyScalar(1.5) }))); floor.add(m);
        run(m, dur, u => {
          const e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2, h = Math.min(1, e * 1.35), tail = Math.max(0, e * 1.35 - .35), i0 = Math.floor(tail * segs), i1 = Math.ceil(h * segs);
          m.geometry.setDrawRange(i0 * ring, Math.max(0, i1 - i0) * ring); m.material.opacity = Math.min(1, u * 8) * (1 - u * u);
          while (n < h * 16) { n++; curve.getPoint(h, head); floor.localToWorld(head); sparks.emit(head, { n: 2, colour, speed: .3, up: .3, life: .6, size: .08, gravity: 0, drift: 2 }); }
        }, delay, () => { floor.remove(m); m.geometry.dispose(); m.material.dispose(); });
      },
      /** Give an object to gravity. It is removed once it is far below. */
      fall(o, vel, spin, delay = 0) { rubble.push({ o, vel, spin, delay }); },
      step(dt) {
        sparks.step(dt); power *= Math.exp(-6.5 * dt); light.intensity = power < .02 ? 0 : power;
        for (const x of [...live]) { x.t += dt; if (x.t < 0) continue; x.o.visible = true; const u = Math.min(1, x.t / x.dur); x.fn(u); if (u === 1) { live.delete(x); x.o.visible = false; if (x.end) x.end(); } }
        for (let i = rubble.length - 1; i >= 0; i--) { const r = rubble[i]; if ((r.delay -= dt) > 0) continue; r.vel.y -= 15 * dt; r.o.position.addScaledVector(r.vel, dt); r.o.rotation.x += r.spin.x * dt; r.o.rotation.y += r.spin.y * dt; r.o.rotation.z += r.spin.z * dt; if (r.o.position.y < -20) { r.o.removeFromParent(); rubble.splice(i, 1); } }
      },
      clear() { for (const x of live) { x.o.visible = false; if (x.end) x.end(); } live.clear(); rubble.splice(0).forEach(r => r.o.removeFromParent()); power = 0; }
    };
    return api;
  };
})(window);
