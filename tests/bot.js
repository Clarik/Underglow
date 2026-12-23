/* A greedy player used to set star targets and spot weak or overpaid creatures.
 * node tests/bot.js [games per cavern]   (one worker per cavern) */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const UG = require('../js/engine.js');
const Cards = require('../js/cards.js');

// How close a followed creature is to its next home: 0..1
function promise(s, id) {
  let best = 0;
  for (const k of Object.keys(s.hexes)) {
    if (s.hexes[k].light) continue;
    const [q, r] = UG.unkey(k);
    for (const cells of UG.orientations(id)) {
      let sum = 0;
      for (const c of cells) {
        const h = s.hexes[UG.key(q + c.q, r + c.r)];
        if (!h) { sum = -9; break; }
        const n = h.stack.length, t = UG.top(h), want = c.h || 1;
        if (t === c.m && (!c.h || n === c.h)) sum += 1;
        else if (h.light) { sum = -9; break; }
        else if (!n) sum += 0.12;
        else if (c.m === 'cap' && t === 'stem' && n < want) sum += 0.3 + 0.5 * n / want;
        else if (c.m === 'basalt' && t === 'basalt' && n < want) sum += 0.3 + 0.5 * n / want;
        else if (c.m === 'amber' && want === 2 && t === 'basalt' && n === 1) sum += 0.6;
        else { sum = -9; break; }
      }
      best = Math.max(best, sum / cells.length);
    }
  }
  return best;
}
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
  return v - (UG.openCount(s) < 5 ? 0 : 0);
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
    const cards = {};
    for (const c of Cards.CAVERNS) {
      const runs = all.filter(x => x.cavern === c.id).flatMap(x => x.runs);
      const t = runs.map(r => r.total).sort((a, b) => a - b), at = p => t[Math.floor(p * (t.length - 1))];
      const mean = k => (runs.reduce((a, r) => a + r.by[k], 0) / runs.length).toFixed(1);
      console.log(`${c.id.padEnd(9)} hexes ${c.hexes.length}  turns ${(runs.reduce((a, r) => a + r.turn, 0) / runs.length).toFixed(1)}  ` +
        `p10 ${at(.1)} p25 ${at(.25)} p50 ${at(.5)} p75 ${at(.75)} p90 ${at(.9)} max ${at(1)}  | ` +
        ['spring', 'moss', 'basalt', 'cap', 'amber', 'creatures', 'web', 'dust'].map(k => k + ' ' + mean(k)).join('  '));
      for (const r of runs) for (const x of r.cards) { const e = cards[x.id] = cards[x.id] || { n: 0, pts: 0, full: 0 }; e.n++; e.pts += x.pts; e.full += x.full; }
    }
    console.log(Object.entries(cards).sort((a, b) => b[1].pts / b[1].n - a[1].pts / a[1].n)
      .map(([id, e]) => `${id} ${(e.pts / e.n).toFixed(1)} (${Math.round(100 * e.full / e.n)}% full, ${e.n}x)`).join('\n'));
  });
} else {
  const runs = [];
  for (let g = Math.round(workerData.from); g < Math.round(workerData.to); g++) {
    const s = play(workerData.cavern, 'bot' + g), sc = UG.score(s);
    runs.push({ total: sc.total, by: sc.by, turn: s.turn,
      cards: s.done.concat(s.held).map(c => ({ id: c.id, pts: UG.cardPoints(c), full: c.n === Cards.byId[c.id].pts.length ? 1 : 0 })) });
  }
  parentPort.postMessage({ cavern: workerData.cavern, runs });
}
