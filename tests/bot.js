/* A greedy player used to set star targets and spot weak or overpaid creatures.
 * node tests/bot.js [games per cavern]   (one worker per cavern) */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const UG = require('../js/engine.js');
const Cards = require('../js/cards.js');

// How close a followed creature is to its next home: 0..1
const size = Object.fromEntries(Cards.CREATURES.map(c => [c.id, c.cells.reduce((n, x) => n + (x.h || 1), 0)]));
const promise = (s, id) => { const p = UG.plans(s, id)[0]; return p ? Math.max(.1, 1 - p.missing / size[id]) : 0; };
const potential = h => {
  if (h.light) return 0;
  const t = UG.top(h), n = h.stack.length;
  return t === 'stem' ? [0, 1.2, 2.6, 4][n] : t === 'basalt' ? [0, 1, 1.2, 0][n] : 0;
};
function value(s) {
  let v = UG.score(s).total;
  for (const h of Object.values(s.hexes)) v += potential(h);
  for (const c of s.held) {
    const pts = Cards.byId[c.id].pts;
    const next = pts[c.n] - (c.n ? pts[c.n - 1] : 0);
    v += next * 0.75 * promise(s, c.id) ** 2;
  }
  for (const id of s.wishes) { const w = UG.wish(s, id); if (!w.met) v += w.pts * .6 * (w.now / w.goal) ** 2; }
  return v;
}
function settleAll(s) {
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < s.held.length; i++) {
      const spots = UG.habitats(s, s.held[i].id);
      if (!spots.length) continue;
      const home = spots.map(x => { const c = UG.clone(s); UG.settle(c, i, x.home); return [UG.score(c).total, x.home]; })
        .sort((a, b) => b[0] - a[0])[0][1];
      UG.settle(s, i, home); again = true; break;
    }
  }
}
function placeGreedy(s) {
  while (s.hand.length) {
    let best = null;
    const tried = new Set();
    s.hand.forEach((m, i) => {
      if (tried.has(m)) return; tried.add(m);
      for (const k of UG.spotsFor(s, m)) {
        s.hexes[k].stack.push(m);
        const v = value(s);
        s.hexes[k].stack.pop();
        if (!best || v > best.v) best = { v, i, k };
      }
    });
    if (best) UG.place(s, best.i, best.k); else UG.dump(s, 0);
    settleAll(s);
  }
}
function play(cavern, seed) {
  let s = UG.newGame(cavern, seed);
  while (!s.over) {
    if (s.held.length === UG.HOLD) {
      const dead = s.held.map((c, i) => [promise(s, c.id) * (Cards.byId[c.id].pts[c.n] - (c.n ? Cards.byId[c.id].pts[c.n - 1] : 0)), i]).sort((a, b) => a[0] - b[0])[0];
      if (dead[0] < 1.2) UG.letGo(s, dead[1]);
    }
    if (UG.canRecall(s) && s.turn > 2 && s.held.length < UG.HOLD && s.market.every(id => !id || promise(s, id) < .5)) UG.recall(s);
    if (s.held.length < UG.HOLD) {
      const opts = s.market.map((id, i) => id ? [promise(s, id) * 4 + Cards.byId[id].pts[0] * 0.3, i] : [-1, i]);
      const pick = opts.sort((a, b) => b[0] - a[0])[0];
      if (pick[0] >= 0) UG.takeCard(s, pick[1]);
    }
    settleAll(s);
    let best = null;
    for (let i = 0; i < UG.LEDGES; i++) {
      const c = UG.clone(s);
      UG.draft(c, i); placeGreedy(c);
      const v = value(c);
      if (!best || v > best.v) best = { v, c };
    }
    s = best.c;
    UG.endTurn(s);
  }
  return s;
}

if (isMainThread) {
  const games = Number(process.argv[2]) || 60;
  const jobs = Cards.CAVERNS.flatMap(c => [0, 1, 2].map(part => new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: { cavern: c.id, from: part * games / 3, to: (part + 1) * games / 3 } });
    w.on('message', ok); w.on('error', no);
  })));
  Promise.all(jobs).then(all => {
    const cards = {}, wishes = {};
    for (const c of Cards.CAVERNS) {
      const runs = all.filter(x => x.cavern === c.id).flatMap(x => x.runs);
      const t = runs.map(r => r.total).sort((a, b) => a - b), at = p => t[Math.floor(p * (t.length - 1))];
      const mean = k => (runs.reduce((a, r) => a + r.by[k], 0) / runs.length).toFixed(1);
      console.log(`${c.id.padEnd(9)} hexes ${c.hexes.length}  turns ${(runs.reduce((a, r) => a + r.turn, 0) / runs.length).toFixed(1)}  ` +
        `p10 ${at(.1)} p25 ${at(.25)} p50 ${at(.5)} p75 ${at(.75)} p90 ${at(.9)} max ${at(1)}  | ` +
        ['spring', 'moss', 'basalt', 'cap', 'amber', 'creatures', 'web', 'wishes', 'dust'].map(k => k + ' ' + mean(k)).join('  '));
      for (const r of runs) for (const w of r.wishes) { const e = wishes[w.id] = wishes[w.id] || [0, 0]; e[0]++; e[1] += w.met ? 1 : 0; }
      for (const r of runs) for (const x of r.cards) { const e = cards[x.id] = cards[x.id] || { n: 0, pts: 0, full: 0 }; e.n++; e.pts += x.pts; e.full += x.full; }
    }
    console.log(Object.entries(cards).sort((a, b) => b[1].pts / b[1].n - a[1].pts / a[1].n)
      .map(([id, e]) => `${id} ${(e.pts / e.n).toFixed(1)} (${Math.round(100 * e.full / e.n)}% full)`).join('  '));
    console.log('wishes met: ' + Object.entries(wishes).map(([id, e]) => `${id} ${Math.round(100 * e[1] / e[0])}% of ${e[0]}`).join('  '));
  });
} else {
  const runs = [];
  for (let g = Math.round(workerData.from); g < Math.round(workerData.to); g++) {
    const s = play(workerData.cavern, 'bot' + g), sc = UG.score(s);
    runs.push({ wishes: s.wishes.map(id => UG.wish(s, id)).map(w => ({ id: w.id, met: w.met })), total: sc.total, by: sc.by, turn: s.turn,
      cards: s.done.concat(s.held).map(c => ({ id: c.id, pts: UG.cardPoints(c), full: c.n === Cards.byId[c.id].pts.length ? 1 : 0 })) });
  }
  parentPort.postMessage({ cavern: workerData.cavern, runs });
}
