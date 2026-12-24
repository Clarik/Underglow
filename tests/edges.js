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

/* ---------- setting the scene ---------- */
const follow = (s, ...ids) => { for (const id of ids) { s.deck = s.deck.filter(x => x !== id); s.market = s.market.map(x => (x === id ? s.deck.pop() : x)); s.held.push({ id, n: 0 }); } return s; };
/** Build a habitat for this creature somewhere new. */
const build = (s, id) => { const p = UG.plans(s, id).find(x => x.missing); for (const c of p.cells) s.hexes[c.k].stack.push(...c.need); return p.home; };
/** The three pieces are down: only cards and the end of the turn are left. */
const placed = s => { UG.draft(s, 0); s.hand = []; return s; };
const deal = seed => UG.newGame('cradle', seed || 'edge'), twice = (p, q) => p.click(q, { clickCount: 2 });

const CASES = {
  /** Undo, or the menu, while a ledge is still falling: no slab may stay behind in the air. */
  async falling() {
    const { p, go, ledge, rest, check, finish } = await table('falling', UG.newGame('cradle', 'edge'));
    for (const wait of [0, .3, .7]) { await ledge(1); await go(wait); await p.click('#undoBtn'); await rest(`undo ${wait} s after taking`); }
    await ledge(1); await go(1); for (let i = 0; i < 3; i++) { await p.click('#dumpBtn'); await go(.3); } await p.click('#endBtn'); await go(.2); await p.click('#toMenu'); await go(.5); await p.click('#continueBtn'); await rest('left while a ledge crumbled');
    check((await p.evaluate(() => UGApp.state.turn)) === 2, 'the turn had ended'); await finish('nothing is left behind when a movement is cut short');
  },
  /** Enter places the last piece. Still being held down, it must not end the turn as well. */
  async heldkey() {
    const s = deal(); UG.draft(s, 0); s.hand = ['moss']; const { p, state, check, finish, go } = await table('heldkey', s);
    await p.keyboard.press('ArrowRight'); for (let i = 0; i < 8; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); let t = await state();
    check(!t.hand.length, 'the piece was placed'); check(t.turn === 1 && t.drafted, 'the turn ended by itself'); await go(1); await p.keyboard.press('Enter'); t = await state(); check(t.turn === 2, 'a new press ends the turn'); await finish('holding Enter does one thing');
  },
  /** A double click must not do a second, different thing. */
  async twice() {
    const s = follow(deal(), 'owlet', 'olm', 'swift'); s.embers = 2; const { p, state, check, finish, go } = await table('twice', s);
    await twice(p, '#held .card:nth-child(1) .letgo'); check((await state()).held.map(c => c.id).join() === 'olm,swift', 'two creatures were let go: ' + JSON.stringify((await state()).held)); await go(.5);
    await twice(p, '#recallBtn'); check((await state()).embers === 1, 'two embers were spent'); await finish('double clicks do one thing');
  },
  /** Finish asks once if a creature could still settle. A double click must not skip the question. */
  async finishing() {
    const s = placed(follow(deal(), 'owlet')); build(s, 'owlet'); s.bag.length = 3; const { p, state, check, finish, text } = await table('finishing', s);
    check(/bag|pieces/i.test(await text('#prompt')) || /settle/.test(await text('#prompt')), 'prompt: ' + await text('#prompt')); await twice(p, '#endBtn'); check(!(await state()).over, 'the question was skipped'); check(/can still settle/.test(await text('#prompt')), 'asks: ' + await text('#prompt'));
    await p.waitForTimeout(600); await p.click('#endBtn'); check((await state()).over, 'a second, separate click ends the game'); await finish('Finish asks before it leaves a creature behind');
  },
  /** With two homes to choose from, a double click must leave the choice open. */
  async choosing() {
    const s = follow(deal(), 'owlet'); build(s, 'owlet'); build(s, 'owlet'); const { p, check, finish } = await table('choosing', s); check(UG.habitats(s, 'owlet').length > 1, 'two homes');
    await twice(p, '#held .card .body'); check(await p.evaluate(() => !!document.querySelector('.card.choosing')), 'the choice was closed again'); await finish('a double click still lets you choose a home');
  }
};

const list = which === 'all' ? Object.keys(CASES) : which.split(',');
if (list.length === 1) run(CASES[list[0]]);
else { // each case in a page of its own, two at a time
  const { spawn } = require('node:child_process'); let failed = 0, next = 0;
  const work = async () => { while (next < list.length) { const c = list[next++]; failed += await new Promise(res => spawn(process.execPath, [__filename, c, shotsArg], { stdio: 'inherit' }).on('close', code => res(code ? 1 : 0))); } };
  Promise.all([work(), work()]).then(() => { console.log(failed ? `${failed} of ${list.length} cases FAILED` : `all ${list.length} cases ok`); process.exit(failed ? 1 : 0); });
}
