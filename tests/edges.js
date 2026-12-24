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
  },
  /** Say the right reason when the game is about to end. */
  async reasons() {
    const bag = placed(deal()); bag.took = true; bag.bag.length = 3; const { p, text, check, finish, go, resume, reload } = await table('reasons', bag); check(/bag/i.test(await text('#prompt')), 'the bag is empty, but it says: ' + await text('#prompt'));
    const again = async (s, want, m) => { await p.evaluate(x => localStorage.setItem('underglow.save', JSON.stringify(x)), s); await reload(); await p.evaluate(() => UGScene.pause()); await go(.2); await resume(); check(want.test(await text('#prompt')), `${m}, but it says: ${await text('#prompt')}`); };
    const full = placed(deal()); full.took = true; Object.values(full.hexes).slice(2).forEach(h => { if (!h.stack.length) h.stack = ['moss']; }); await again(full, /floor is full/i, 'the floor is full');
    const plot = Plots.LIST.find(x => (x.rules || {}).event && x.rules.event.kind === 'cave'), cave = placed(UG.begin(plot)); cave.took = true; cave.held = []; cave.omen.turn = 1; Object.keys(cave.hexes).filter(k => !cave.hexes[k].stack.length && k !== cave.omen.k).slice(2).forEach(k => { cave.hexes[k].stack = ['moss']; }); await again(cave, /strike of the cave/i, 'the cave is about to end it');
    const last = deal(); last.bag.length = 3; await again(last, /last turn/i, 'a turn that starts with an empty bag is the last'); await again(deal(), /^Take a cluster\.$/, 'the first turn');
    await finish('it says why the game is about to end');
  },
  /** An empty place among the callers says what will happen next, also after that changes. */
  async callers() {
    const s = follow(deal(), 'owlet'); s.deck = []; s.market = [null, s.market[1], null, s.market[3]]; const { p, text, check, finish, go } = await table('callers', s); check(/No more/.test(await text('#market .list > *')), 'first: ' + await text('#market .list > *'));
    await p.click('#held .letgo'); await go(.3); check(/next turn/.test(await text('#market .list > *')), 'after letting one go: ' + await text('#market .list > *')); check(/No more/.test(await text('#market .list > :nth-child(3)')), 'only one can come, but the other place says: ' + await text('#market .list > :nth-child(3)')); await finish('empty places among the callers are up to date');
  },
  /** Letting go of the creature a goal needs is allowed, but the page must say so. */
  async needed() {
    const plot = Plots.LIST.find(x => (x.held || []).length && x.goals.some(g => g.t === 'lit' && g.of)), s = UG.begin(plot); const { p, text, check, finish, go } = await table('needed', s); const id = plot.goals.find(g => g.of).of, i = s.held.findIndex(c => c.id === id);
    await p.click(`#held .card:nth-child(${i + 1}) .letgo`); await go(.2); check(/goal/i.test(await text('#prompt')), `${plot.id} says: ${await text('#prompt')}`); await finish('warns when a goal needs the creature you let go');
  },
  /** Ending turns by itself: also after a dialog closes, and never right after an undo. */
  async auto() {
    const s = placed(deal()); s.took = true; const { p, state, check, finish, go } = await table('auto', s, { opts: { autoEnd: true } });
    await p.keyboard.press('h'); await p.waitForTimeout(1100); check((await state()).turn === 1, 'the turn ended behind the dialog'); await p.keyboard.press('Escape'); await p.waitForTimeout(1200); check((await state()).turn === 2, 'the turn never ended once the dialog closed');
    await go(4); await p.keyboard.press('1'); await go(1); await p.click('#market .card .body'); for (let n = 0; n < 2; n++) { await p.click('#dumpBtn'); await go(.2); }
    await p.evaluate(() => { document.getElementById('dumpBtn').click(); document.getElementById('holdBtn').click(); document.getElementById('undoBtn').click(); }); await p.waitForTimeout(1300); // back to a turn with nothing left to do
    check((await state()).turn === 2, 'the turn ended right after an undo'); await finish('ending turns by itself waits for dialogs and for undo');
  },
  /** The cave takes the last hexes and ends the game while the pointer rests on one of them. */
  async fallen() {
    const plot = Plots.LIST.find(x => (x.rules || {}).event && x.rules.event.kind === 'cave'), s = placed(UG.begin(plot)); s.omen.turn = s.turn; const open = Object.keys(s.hexes).filter(k => !s.hexes[k].stack.length && k !== s.omen.k); open.slice(2).forEach(k => { s.hexes[k].stack = ['moss']; });
    const { p, hex, state, check, finish, go } = await table('fallen', s), at = await hex(s.omen.k); check(UG.finishing(s), 'set up'); await p.mouse.move(at.x - 1, at.y); await p.click('#endBtn'); check((await state()).over, 'over'); check(!(await state()).hexes[s.omen.k], 'the hex fell');
    for (let i = 0; i < 25; i++) { await p.mouse.move(at.x + i % 3, at.y); await go(.05); } await go(14); check(await p.isVisible('#end'), 'the results are shown'); await finish('a hex may fall under the pointer at the very end');
  },
  /** Drag one piece, press a key meanwhile: only the piece under the pointer may land. */
  async drag() {
    const s = deal(); UG.draft(s, 0); s.hand = ['spring', 'moss', 'basalt']; const { p, state, check, finish, go, hex, rest } = await table('drag', s); const home = Object.keys(s.hexes).find(k => !s.hexes[k].stack.length), to = await hex(home), from = i => p.evaluate(n => UGScene.handScreen(n), i);
    let a = await from(0); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(to.x, to.y, { steps: 3 }); await go(.1); await p.keyboard.press('3'); await p.mouse.up(); await go(1); let t = await state();
    check(t.hexes[home].stack.join() === 'spring', 'dragged a spring, placed: ' + t.hexes[home].stack); await p.keyboard.press('z'); await go(1); await rest('after undo');
    await p.mouse.move(5, 400); await go(.5); const other = Object.keys(s.hexes).filter(k => !s.hexes[k].stack.length)[5], o = await hex(other); await p.keyboard.press('2'); await p.mouse.click(to.x, to.y); await go(1.5); a = await from(1); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(o.x, o.y, { steps: 3 }); await go(.1); await p.keyboard.press('z'); await p.mouse.up(); await go(1); t = await state();
    check(t.hand.length === 3 && !t.hexes[other].stack.length, `an undo during a drag, then a drop, placed ${t.hexes[other].stack} (${t.hand.length} in hand)`); await rest('at the end'); await finish('a drag places the piece that was dragged, or nothing');
  },
  /** A second finger must not disturb the first. */
  async fingers() {
    const s = deal(); UG.draft(s, 0); s.hand = ['spring', 'moss', 'basalt']; const { p, state, check, finish, go, hex, rest } = await table('fingers', s, { page: { size: '390x800' } }); const spots = Object.keys(s.hexes).filter(k => !s.hexes[k].stack.length), one = await hex(spots[2]), two = await hex(spots[8]), a = await p.evaluate(() => UGScene.handScreen(0));
    const touch = (type, id, at) => p.evaluate(([t, i, q]) => { document.querySelector('#stage canvas').dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', clientX: q.x, clientY: q.y, isPrimary: i === 1, button: 0, bubbles: true })); }, [type, id, at]), low = q => ({ x: q.x, y: q.y + 56 });
    await touch('pointerdown', 1, a); await touch('pointermove', 1, low(one)); await go(.1); await touch('pointerdown', 2, two); await go(.05); await touch('pointerup', 2, two); await go(.1); let t = await state(); check(t.hand.length === 3, 'the second finger placed a piece');
    await touch('pointermove', 1, low(one)); await go(.1); await touch('pointerup', 1, low(one)); await go(1); t = await state(); check(t.hexes[spots[2]].stack.join() === 'spring', 'the first finger did not finish its drag: ' + t.hexes[spots[2]].stack); await rest('after both'); await finish('a second finger is ignored');
  },
  /** Arrow keys choose a hex, then the mouse points at another: Enter must place where the piece is shown. */
  async mixed() {
    const s = deal(); UG.draft(s, 0); s.hand = ['moss', 'moss', 'moss']; const { p, state, check, finish, go, hex } = await table('mixed', s), open = Object.keys(s.hexes).filter(k => !s.hexes[k].stack.length); await p.keyboard.press('ArrowRight'); const at = await hex(open[6]); await p.mouse.move(at.x, at.y); await go(.2); await p.keyboard.press('Enter'); await go(1); const t = await state();
    check(!t.hexes[open[0]].stack.length || t.hexes[open[6]].stack.length, `the ghost was on ${open[6]}, but Enter used ${open[0]}`); await finish('Enter goes with what is shown');
  },
  /** The graphics driver may drop everything, for example after sleep. The picture must come back. */
  async graphics() {
    const { p, check, finish, go, rest, ledge, state } = await table('graphics', deal()); const look = async () => { await p.evaluate(() => UGScene.advance(0)); return p.evaluate(() => new Promise(r => { UGScene.advance(0).then(() => { const c = document.querySelector('#stage canvas'), d = document.createElement('canvas'); d.width = 64; d.height = 40; const x = d.getContext('2d'); x.drawImage(c, 0, 0, 64, 40); const v = x.getImageData(0, 0, 64, 40).data; let n = 0; for (let i = 0; i < v.length; i += 4) n += v[i] + v[i + 1] + v[i + 2]; r(Math.round(n / 7680)); }); })); };
    const before = await look(); await p.evaluate(() => { const g = document.querySelector('#stage canvas').getContext('webgl2'); window.lost = g.getExtension('WEBGL_lose_context'); window.lost.loseContext(); }); await p.waitForTimeout(300); await ledge(1); await go(1); check((await state()).drafted, 'still playable meanwhile'); await p.click('#undoBtn'); await go(2);
    await p.evaluate(() => window.lost.restoreContext()); await p.waitForTimeout(500); await go(1); const after = await look(); check(before > 5 && Math.abs(after - before) < before * .15, `brightness ${before} before, ${after} after`); await rest('after'); await finish(`the picture comes back after the graphics are lost (${before}, ${after})`);
  },
  /** Help opened during the final count must not hang over the next game. */
  async overlap() {
    const s = placed(deal()); s.took = true; s.bag.length = 3; const { p, check, finish, go, state } = await table('overlap', s); await p.click('#endBtn'); await go(1); await p.click('#helpBtn'); await go(12); check(await p.evaluate(() => document.getElementById('end').open), 'results open');
    await p.click('#same'); await go(3); check(await p.evaluate(() => !document.querySelector('dialog[open]')), 'a dialog is still open over the new game'); check((await state()).turn === 1 && !(await state()).over, 'a new game'); await finish('no dialog hangs over a new game');
  },
  /** Saved data can be damaged, or come from another version. The menu must always open, and good data must survive. */
  async damaged() {
    const { p, bad, check, finish, go, state, reload } = await table('damaged', null), done = placed(deal()); done.took = true; done.bag.length = 3; done.done = [{ id: 'olm', n: 2 }];
    const load = async (name, data, cont) => { const was = bad.length; await p.evaluate(d => { localStorage.clear(); for (const k in d) localStorage.setItem('underglow.' + k, typeof d[k] === 'string' ? d[k] : JSON.stringify(d[k])); }, data); await reload(); await p.evaluate(() => window.UGScene && UGScene.pause()); await p.waitForTimeout(50); const seen = await p.evaluate(() => ({ caverns: document.querySelectorAll('#caverns .cavern').length, more: !document.getElementById('continueBtn').hidden, odd: /undefined|NaN|null/.test(document.getElementById('menu').innerText) })); check(seen.caverns > 3 && !seen.odd && seen.more === !!cont && bad.length === was, `${name}: ${JSON.stringify(seen)}`); };
    await load('a damaged save', { save: Object.assign(UG.clone(deal()), { cavern: 'nowhere' }) });
    for (const x of ['7', '{"cradle":5,"olm":"x","crowns":{"stars":"x"}}']) {
      await load('records ' + x, { best: x, guide: x, scen: x, opts: x, save: done }, true); await p.click('#menuGuide'); await p.keyboard.press('Escape'); await p.click('#scenBtn'); await p.keyboard.press('Escape'); await p.click('#continueBtn'); await go(2.5); await p.click('#endBtn'); await go(14); check(await p.evaluate(() => document.getElementById('end').open), 'no results with records ' + x);
    }
    await load('odd settings', { opts: { sfx: 900, music: -4, graphics: 'x', seenTips: 'no' } }); check(await p.evaluate(() => UGPanels.opts.sfx <= 1 && UGPanels.opts.music >= 0), 'volumes stay in range'); await p.click('[data-cavern=cradle]'); await go(3); if (await p.isVisible('#tipOk')) await p.click('#tipOk');
    await p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); }); await reload(); await p.evaluate(() => UGScene.pause()); await p.click('[data-cavern=cradle]'); await go(3); await p.keyboard.press('1'); await go(1); check((await state()).drafted, 'playable when storage is blocked'); await finish('opens and plays with damaged, foreign or blocked storage');
  },
  /** No music from a tab that is not on show, and sound comes back by itself afterwards. */
  async quiet() {
    const { p, check, finish, go } = await table('quiet', null); await p.evaluate(() => { const Real = window.AudioContext; window.AudioContext = function () { return (window.ac = new Real()); }; }); await p.click('[data-cavern=cradle]'); await go(3); await p.waitForTimeout(300);
    const show = on => p.evaluate(x => { Object.defineProperty(document, 'hidden', { configurable: true, value: !x }); document.dispatchEvent(new Event('visibilitychange')); }, on), is = async (want, m) => { await p.waitForTimeout(400); const now = await p.evaluate(() => window.ac.state); check(now === want, `${m}: ${now}`); };
    await is('running', 'in a game'); await show(false); await is('suspended', 'hidden'); await show(true); await is('running', 'shown again'); await p.evaluate(() => window.ac.suspend()); await is('suspended', 'interrupted by the system'); await p.mouse.click(640, 300); await is('running', 'after the next click'); await finish('sound pauses with the tab and comes back');
  },
  /** A phone held sideways, a zoomed browser, a very small phone: the floor keeps its room and nothing lies on top of anything else. */
  async windows() {
    const s = follow(deal(), 'owlet', 'olm', 'swift'); UG.draft(s, 1); s.hand = ['moss', 'spring', 'moss']; const { p, state, check, finish, go, hex } = await table('windows', s);
    const size = async (width, height) => { await p.setViewportSize({ width, height }); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))); await go(2.5); }; // the browser tells the page about a new size only at its next frame
    for (const [width, height, room] of [[844, 390, 100], [667, 375, 85], [640, 480, 120], [932, 430, 120], [960, 500, 130], [320, 568, 75], [390, 844, 100], [2560, 1080, 380], [740, 1000, 200]]) {
      await size(width, height); const bad = await p.evaluate(room => {
        const out = [], at = q => document.querySelector(q).getBoundingClientRect(), seen = q => at(q).width > 0, apart = (a, b) => { if (!seen(a) || !seen(b)) return; const x = at(a), y = at(b); if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(a + ' over ' + b); };
        const floor = Object.keys(UGApp.state.hexes).map(k => UGScene.screen(k, 0).y), tall = Math.max(...floor) - Math.min(...floor); if (tall < room) out.push(`the floor is only ${Math.round(tall)} high`);
        for (const b of document.querySelectorAll('#bar *, #wishes *, #actions button, #holdBtn, #recallBtn')) { const r = b.getBoundingClientRect(); if (r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push((b.id || b.className || b.tagName) + ' is off the screen'); }
        for (const a of ['#undoBtn', '#endBtn', '#dumpBtn', '#market .card', '#held .card', '#tabs']) apart('#doom', a); apart('#wishes .wish', '#market'); apart('#wishes .wish', '#bar nav'); apart('#prompt', '#undoBtn'); for (const c of ['#market', '#held']) if (seen(c)) { apart('#actions div', c + ' .list'); apart('#prompt', c + ' .list'); }
        for (let i = 0; i < UGApp.state.hand.length; i++) { const h = UGScene.handScreen(i), e = document.elementFromPoint(h.x, h.y); if (!e || e.tagName !== 'CANVAS') out.push(`piece ${i} in hand is under ${e && (e.id || e.className)}`); } return out; }, room);
      check(!bad.length, `${width}x${height}: ${bad.slice(0, 5).join('; ')}`);
    }
    await size(844, 390); const k = Object.keys(s.hexes).filter(x => !s.hexes[x].stack.length)[9], a = await hex(k); await p.mouse.move(a.x, a.y); await p.mouse.click(a.x, a.y); await go(1); check((await state()).hexes[k].stack.length === 1, 'placing on a sideways phone'); await finish('nine window shapes, from 320 to 2560 wide');
  },
  /** A game below zero is still a game: the next one is not the first. */
  async zero() {
    const s = placed(deal()); s.took = true; s.bag.length = 3; s.dust = 3; Object.values(s.hexes).forEach(h => { h.stack = []; }); const { p, text, check, finish, go } = await table('zero', s), end = async () => { await p.click('#endBtn'); await go(14); return text('#record'); };
    check(/first score/.test(await end()), 'the first time: ' + await text('#record')); check(await text('#end .total b') === '-3', 'total: ' + await text('#end .total b')); await p.click('#leave'); await go(1);
    await p.evaluate(x => localStorage.setItem('underglow.save', JSON.stringify(x)), s); await p.evaluate(() => document.getElementById('continueBtn').click()); await go(3); const again = await end(); check(!/first/.test(again), 'the second time: ' + again); await finish('a score below zero is remembered as played');
  }
};

const list = which === 'all' ? Object.keys(CASES) : which.split(',');
if (list.length === 1) run(CASES[list[0]]);
else { // each case in a page of its own, two at a time
  const { spawn } = require('node:child_process'); let failed = 0, next = 0;
  const work = async () => { while (next < list.length) { const c = list[next++]; failed += await new Promise(res => spawn(process.execPath, [__filename, c, shotsArg], { stdio: 'inherit' }).on('close', code => res(code ? 1 : 0))); } };
  Promise.all([work(), work()]).then(() => { console.log(failed ? `${failed} of ${list.length} cases FAILED` : `all ${list.length} cases ok`); process.exit(failed ? 1 : 0); });
}
