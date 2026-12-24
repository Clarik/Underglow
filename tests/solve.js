/* Plays the scenarios many times to see how hard they are, and keeps the best winning line of each.
 * node tests/solve.js [runs per deal] [deals: a,b,c or -] [scenario ids, or all] [file for the best lines] */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads'), fs = require('node:fs');
const UG = require('../js/engine.js'), X = require('../js/scenarios.js'), { play } = require('./player.js');

if (!isMainThread) {
  parentPort.on('message', job => {
    if (!job) return process.exit(0);
    const rand = UG.rng(job.id + job.deal + job.run + (workerData.salt || '')), wild = job.run % 3 ? rand() * 3.5 : 0;
    const { s, line } = play(UG.begin(X.byId[job.id], job.deal), { goal: 15 + 45 * rand(), card: .5 + rand() * .7, wild }, rand);
    parentPort.postMessage({ ...job, line, score: UG.score(s).total, turns: s.turn, won: UG.goals(s).every(g => g.met), missed: UG.goals(s).map((g, i) => (g.met ? -1 : i)).filter(i => i >= 0) });
  });
} else {
  const [runs = '12', deals = '-', which = 'all', file] = process.argv.slice(2), list = which === 'all' ? X.LIST : which.split(',').map(id => X.byId[id]);
  const jobs = list.flatMap(x => (deals === '-' ? [x.deal] : deals.split(',')).flatMap(deal => Array.from({ length: +runs }, (_, run) => ({ id: x.id, deal, run })))), got = {};
  const total = jobs.length, crew = Math.min(14, total); let back = 0;
  const report = () => {
    const best = {}, at = (l, p) => l[Math.floor(p * (l.length - 1))];
    for (const x of list) for (const [deal, all] of Object.entries(got[x.id])) {
      const w = all.filter(r => r.won).sort((a, b) => a.score - b.score), sc = w.map(r => r.score), miss = x.goals.map((_, i) => all.filter(r => r.missed.includes(i)).length);
      console.log(`${String(x.no).padStart(2)} ${x.id.padEnd(12)} ${deal}  won ${String(Math.round(100 * w.length / all.length)).padStart(3)}%  turns ${(all.reduce((a, r) => a + r.turns, 0) / all.length).toFixed(1)}  ` + (w.length ? `wins p25 ${at(sc, .25)} p50 ${at(sc, .5)} p75 ${at(sc, .75)} best ${sc.at(-1)}` : 'no win') + `  missed ${miss.join('/')}`);
      if (w.length) (best[x.id] = best[x.id] || {})[deal] = { score: w.at(-1).score, line: w.at(-1).line.join(' ') };
    }
    if (file) fs.writeFileSync(file, JSON.stringify(best));
  };
  for (let i = 0; i < crew; i++) {
    const w = new Worker(__filename, { workerData: { salt: process.env.SALT } }), next = () => w.postMessage(jobs.shift() || null);
    w.on('error', e => { console.log(e); process.exit(1); });
    w.on('message', r => { ((got[r.id] = got[r.id] || {})[r.deal] = got[r.id][r.deal] || []).push(r); if (++back === total) report(); next(); }); next();
  }
}
