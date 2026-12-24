/* A greedy player used to set star targets and spot weak or overpaid creatures.
 * node tests/bot.js [games per cavern]   (one worker per cavern) */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const UG = require('../js/engine.js');
const Cards = require('../js/cards.js');

const { play } = require('./player.js');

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
    const { s } = play(UG.newGame(workerData.cavern, 'bot' + g)), sc = UG.score(s);
    runs.push({ wishes: s.wishes.map(id => UG.wish(s, id)).map(w => ({ id: w.id, met: w.met })), total: sc.total, by: sc.by, turn: s.turn,
      cards: s.done.concat(s.held).map(c => ({ id: c.id, pts: UG.cardPoints(c), full: c.n === Cards.byId[c.id].pts.length ? 1 : 0 })) });
  }
  parentPort.postMessage({ cavern: workerData.cavern, runs });
}
