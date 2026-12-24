/* Underglow: every sound is made here with Web Audio. No files, no samples. */
(function (root) {
  'use strict';
  const SCALE = [0, 3, 5, 7, 10], hz = (step, base = 196) => base * 2 ** ((Math.floor(step / 5) * 12 + SCALE[((step % 5) + 5) % 5]) / 12);
  let ac, out, wet, fx, music, opts = { sfx: .7, music: .5, mute: false }, timer = null, step = 4;

  function start() {
    if (ac) return wake();
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    ac = new AC(); out = ac.createGain(); out.gain.value = .7;
    const comp = ac.createDynamicsCompressor(); out.connect(comp).connect(ac.destination);
    // A cave: three seconds of fading noise used as an echo
    const len = ac.sampleRate * 3, buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    const conv = ac.createConvolver(); conv.buffer = buf; wet = ac.createGain(); wet.gain.value = .55; wet.connect(conv).connect(out);
    fx = ac.createGain(); fx.connect(out); fx.connect(wet);
    music = ac.createGain(); music.gain.value = 0; music.connect(out); music.connect(wet); pad(); apply();
  }
  /** Silent while the page is hidden. Phones also stop the sound for a call, so any touch brings it back. */
  function wake() { if (ac && ac.state !== (document.hidden ? 'suspended' : 'running')) (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); }
  document.addEventListener('visibilitychange', wake); root.addEventListener('pointerdown', wake, true); root.addEventListener('keydown', wake, true);
  const on = () => opts.music > 0 && !opts.mute;
  function apply() {
    if (!ac) return; music.gain.setTargetAtTime(opts.mute ? 0 : opts.music, ac.currentTime, .3);
    fx.gain.setTargetAtTime(opts.mute ? 0 : opts.sfx, ac.currentTime, .02);
    if (on() && !timer) melody(); if (!on()) { clearTimeout(timer); timer = null; }
  }
  function tone(f, o = {}) {
    const t = ac.currentTime + (o.at || 0), g = ac.createGain(), v = ac.createOscillator(), vol = o.vol || .2, len = o.len || .4;
    v.type = o.type || 'sine'; v.frequency.setValueAtTime(f, t); if (o.to) v.frequency.exponentialRampToValueAtTime(o.to, t + len * .8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack || .006)); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    v.connect(g); g.connect(o.bus || fx); v.start(t); v.stop(t + len + .05);
  }
  function noise(o = {}) {
    const t = ac.currentTime + (o.at || 0), len = o.len || .3, b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 600, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + len);
    g.gain.setValueAtTime(o.vol || .2, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(g); g.connect(fx); s.start(t);
  }
  function pad() {
    [98, 146.8, 196.4, 233.1].forEach((f, i) => {
      const v = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
      v.type = i % 2 ? 'sine' : 'triangle'; v.frequency.value = f; g.gain.value = .035; l.frequency.value = .04 + i * .017; lg.gain.value = .024; l.connect(lg).connect(g.gain); v.connect(g).connect(music); v.start(); l.start();
    });
  }
  function melody() {
    timer = setTimeout(() => {
      timer = null; if (!on()) return;
      if (ac.state === 'running' && !document.hidden) {
        step = Math.max(2, Math.min(12, step + Math.floor(Math.random() * 5) - 2));
        if (Math.random() < .72) tone(hz(step), { vol: .06, len: 2.6, attack: .02, bus: music, type: 'triangle' });
        if (Math.random() < .3) tone(hz(step + 2), { vol: .035, len: 2.2, at: .28, bus: music });
        if (Math.random() < .25) tone(1300 + Math.random() * 900, { to: 500, vol: .03, len: .12, at: Math.random(), bus: music });
      }
      melody();
    }, 900 + Math.random() * 1500);
  }
  const LAND = {
    spring: () => { tone(620, { to: 1240, vol: .16, len: .16 }); tone(900, { to: 1700, vol: .09, len: .13, at: .07 }); noise({ f: 2400, to: 700, vol: .06, len: .22 }); },
    moss: () => { noise({ f: 900, to: 260, vol: .16, len: .2 }); tone(hz(6), { vol: .07, len: .5 }); },
    basalt: n => { tone(118 + n * 16, { to: 58, vol: .42, len: .26 }); noise({ f: 420, to: 90, vol: .32, len: .22 }); },
    stem: n => { tone(hz(3 + n), { vol: .18, len: .22, type: 'triangle' }); noise({ f: 1300, to: 400, vol: .07, len: .09 }); },
    cap: n => { tone(hz(4 + n), { to: hz(5 + n), vol: .2, len: .5 }); tone(hz(6 + n), { vol: .1, len: .7, at: .06 }); },
    amber: () => { [10, 12, 14].forEach((s, i) => tone(hz(s), { vol: .1, len: .9, at: i * .045 })); }
  };
  const FX = {
    land: (m, n) => LAND[m](n || 1),
    drop: m => { tone(m === 'basalt' ? 130 : 210 + Math.random() * 60, { to: 90, vol: .08, len: .1 }); },
    pick: () => { [5, 7, 8].forEach((s, i) => tone(hz(s), { vol: .09, len: .3, at: i * .05, type: 'triangle' })); },
    click: () => tone(hz(9), { vol: .06, len: .09 }),
    call: () => { tone(hz(7), { vol: .12, len: .4 }); tone(hz(9), { vol: .12, len: .5, at: .09 }); },
    no: () => tone(160, { to: 120, vol: .12, len: .16, type: 'triangle' }),
    undo: () => tone(hz(8), { to: hz(5), vol: .1, len: .2 }),
    settle: () => { [5, 7, 9].forEach((s, i) => tone(hz(s), { vol: .08, len: .5, at: i * .11 })); },
    orb: () => { [5, 7, 10, 12, 14].forEach((s, i) => tone(hz(s), { vol: .12, len: 1.4, at: i * .035 })); },
    crumble: () => { noise({ f: 300, to: 60, vol: .5, len: .9 }); for (let i = 0; i < 5; i++) tone(90 + Math.random() * 60, { to: 45, vol: .16, len: .12, at: i * .09 }); },
    ember: () => { noise({ f: 1800, to: 500, vol: .12, len: .5 }); [3, 5, 8].forEach((s, i) => tone(hz(s), { vol: .13, len: .8, at: i * .07, type: 'triangle' })); },
    wish: () => { [5, 9, 12, 15].forEach((s, i) => tone(hz(s), { vol: .12, len: 1.2, at: i * .08 })); },
    count: n => tone(hz(5 + (n || 0)), { vol: .1, len: .35 }),
    star: n => { [0, 2, 4].forEach((s, i) => tone(hz(8 + n * 2 + s), { vol: .14, len: 1.1, at: i * .06 })); }
  };
  root.UGAudio = {
    start, set(o) { Object.assign(opts, o); if (ac) apply(); },
    play(name, ...a) { if (!ac || opts.mute || !opts.sfx || ac.state !== 'running') return; try { FX[name](...a); } catch (e) { /* a missed sound never stops the game */ } }
  };
})(window);
