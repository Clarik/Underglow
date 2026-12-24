/* Awkward moments, one by one. Each case was once a bug, or could easily become one.
 * node tests/edges.js [case,case or all] [shots folder or -] */
const { open, run } = require('./page.js'), UG = require('../js/engine.js'), Plots = require('../js/scenarios.js');
const [which = 'all', shotsArg = '-'] = process.argv.slice(2), shots = shotsArg === '-' ? '' : shotsArg;

/** A page with a game of our choosing already on it. */
async function table(name, s, more = {}) {
  const t = await open(Object.assign({ size: '1280x800', name, shots, storage: Object.assign({ opts: Object.assign({ tips: false }, more.opts) }, s ? { save: s } : {}, more.storage) }, more.page)), { p, go, bad } = t;
  t.resume = async () => { await p.click('#continueBtn'); await go(3); }; if (s) await t.resume(); await go(.2);
  t.ledge = async i => { const a = await p.evaluate(n => UGScene.ledgeScreen(n, .3), i); await p.mouse.click(a.x, a.y); };
  t.hex = k => p.evaluate(x => UGScene.screen(x, .1), k); t.put = async k => { const a = await t.hex(k); await p.mouse.move(a.x, a.y); await p.mouse.click(a.x, a.y); };
  t.rest = async m => { await go(3); const d = await p.evaluate(() => UGScene.differs(UGApp.state)); if (d.length) bad.push(`${m}: ${d.slice(0, 4).join('; ')}`); };
  t.text = q => p.evaluate(x => document.querySelector(x).textContent, q); return t;
}

const CASES = {
  /** Undo, or the menu, while a ledge is still falling: no slab may stay behind in the air. */
  async falling() {
    const { p, go, ledge, rest, check, finish } = await table('falling', UG.newGame('cradle', 'edge'));
    for (const wait of [0, .3, .7]) { await ledge(1); await go(wait); await p.click('#undoBtn'); await rest(`undo ${wait} s after taking`); }
    await ledge(1); await go(1); for (let i = 0; i < 3; i++) { await p.click('#dumpBtn'); await go(.3); } await p.click('#endBtn'); await go(.2); await p.click('#toMenu'); await go(.5); await p.click('#continueBtn'); await rest('left while a ledge crumbled');
    check((await p.evaluate(() => UGApp.state.turn)) === 2, 'the turn had ended'); await finish('nothing is left behind when a movement is cut short');
  }
};

const list = which === 'all' ? Object.keys(CASES) : which.split(',');
if (list.length === 1) run(CASES[list[0]]);
else { // each case in a page of its own, two at a time
  const { spawn } = require('node:child_process'); let failed = 0, next = 0;
  const work = async () => { while (next < list.length) { const c = list[next++]; failed += await new Promise(res => spawn(process.execPath, [__filename, c, shotsArg], { stdio: 'inherit' }).on('close', code => res(code ? 1 : 0))); } };
  Promise.all([work(), work()]).then(() => { console.log(failed ? `${failed} of ${list.length} cases FAILED` : `all ${list.length} cases ok`); process.exit(failed ? 1 : 0); });
}
