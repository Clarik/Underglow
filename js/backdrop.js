/* Underglow: the cave around the floor: rock spires, light shafts, haze and drifting motes. */
(function (root) {
  'use strict';
  const T = root.THREE, UG = root.UG, TAU = Math.PI * 2, { M, time, merge, mat4, mix, canvasTexture, halo } = root.UGPieces;
  const rr = (a, b) => a + (b - a) * Math.random();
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
    g.add(new T.Mesh(merge(parts), M.rock), new T.Mesh(merge(lights), M.far));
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
  root.UGBackdrop = { backdrop, makeMotes };
})(window);
