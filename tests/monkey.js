/* A monkey at the page: fast random clicks, double clicks, drags, held keys, dialogs, resizes and reloads, with hardly a pause between them.
 * Whatever it does there must be no error, and once things are at rest the scene, the cards and the save must match the rules.
 * node tests/monkey.js [seed] [WxH] [seconds] [scenario id or -] [calm] */
const { open, run } = require('./page.js'), UG = require('../js/engine.js'), Cards = require('../js/cards.js');
const [seed = '1', size = '1280x800', secs = '30', plot = '-', calm] = process.argv.slice(2);

/** Runs in the page: everything that is out of step with the rules, once nothing moves any more. */
const audit = () => {
  const s = UGApp.state, all = q => [...document.querySelectorAll(q)], out = UGScene.differs(s).slice(0, 4), want = (ok, m) => { if (!ok) out.push(m); };
  want(!UGApp.busy || s.over, 'stuck busy');
  want(all('#held .card').map(e => e.dataset.id + e.dataset.n).join() === s.held.map(c => c.id + c.n).join(), 'the cards you follow');
  want(all('#market .list > *').map(e => e.dataset.id || '').join() === s.market.map(x => x || '').join(), 'the cards calling');
  want(all('#held .card, #market .card').every(e => e.style.visibility !== 'hidden'), 'a card stayed hidden');
  want(!all('body > .card').length, 'a flying card stayed');
  const facts = document.getElementById('facts').textContent;
  want(facts.includes('Turn ' + s.turn) && facts.includes(UG.openCount(s) + ' open'), 'the facts say ' + facts);
  want(s.over || localStorage.getItem('underglow.save') === JSON.stringify(s), 'the save is behind');
  want(document.getElementById('undoBtn').disabled || !s.over, 'undo after the end');
  if (!s.over) want(document.getElementById('endBtn').disabled !== (s.drafted && !s.hand.length), 'the end button');
  return out;
};
/** Runs in the page: a point on something that matters. */
const point = ([kind, r]) => {
  const s = UGApp.state, one = l => l[Math.floor(r * l.length)], keys = Object.keys(s.hexes); let at = null;
  if (kind === 'ledge') at = UGScene.ledgeScreen(Math.floor(r * s.ledges.length), .3);
  else if (kind === 'hand') at = UGScene.handScreen(Math.floor(r * 3));
  else if (kind === 'good' && s.hand.length) at = UGScene.screen(one(UG.spotsFor(s, s.hand[0]).concat(keys[0])), .1);
  else at = UGScene.screen(one(keys), .1);
  return at && at.x > 0 && at.y > 0 && at.x < innerWidth && at.y < innerHeight ? at : { x: r * innerWidth, y: innerHeight / 2 };
};

run(async () => {
  const rand = UG.rng('monkey' + seed), any = l => l[Math.floor(rand() * l.length)], log = [], opts = { tips: rand() < .5, autoEnd: rand() < .4, fast: rand() < .3 };
  const { p, bad, go, state, check, finish, width, height } = await open({ size, calm: !!calm, name: 'monkey ' + seed, storage: { opts } });
  const begin = async () => {
    if (plot === '-') await p.click(`[data-cavern=${any(Cards.CAVERNS).id}]`);
    else { await p.click('#scenBtn'); await p.click(`[data-scene=${plot}]`); await p.click('#sceneGo'); }
    await go(any([.05, .5, 2.5]));
  };
  const spot = kind => p.evaluate(point, [kind, rand()]);
  const click = (at, n = any([1, 1, 2])) => p.mouse.click(at.x, at.y, { clickCount: n });
  const press = async sel => {
    const list = await p.$$(sel); if (!list.length) return;
    const b = await any(list).boundingBox(); if (b && b.width) await click({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  };
  const key = () => p.keyboard.press(any(['1', '2', '3', '4', 'z', 'Control+z', 'q', 'e', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'Tab', 'm', ' ']));
  const DO = {
    ledge: async () => click(await spot('ledge')), hex: async () => click(await spot('hex'), 1),
    good: async () => { const a = await spot('good'); await p.mouse.move(a.x, a.y); await click(a); },
    hover: async () => { const a = await spot(any(['hex', 'ledge', 'hand'])); await p.mouse.move(a.x, a.y); },
    drag: async () => {
      const a = await spot('hand'), b = await spot(any(['good', 'hex', 'ledge'])); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b.x, b.y, { steps: 2 });
      if (rand() < .4) { await go(.05); await key(); } await p.mouse.up();
    },
    turn: async () => { await p.mouse.move(width / 2, height * .4); await p.mouse.down(); await p.mouse.move(rand() * width, height * .4); if (rand() < .3) await key(); await p.mouse.up(); },
    key, place: async () => { await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); },
    held: async () => { const k = any(['Enter', 'z', '1', 'ArrowRight', ' ']); for (let i = 0; i < 6; i++) await p.keyboard.down(k); await p.keyboard.up(k); },
    call: () => press('#market .card .body'), follow: () => press('#held .card .body'), letgo: () => press('#held .letgo'), end: () => press('#endBtn'), undo: () => press('#undoBtn'),
    dump: () => press('#dumpBtn'), hold: () => press('#holdBtn'), recall: () => press('#recallBtn'), tabs: () => press('#tabs button'), bits: () => press('#wishes button, #scoreBtn, #turnL, #turnR, #tipOk'),
    panel: async () => { await press('#helpBtn, #guideBtn, #setBtn, #plotBtn'); await go(rand()); if (rand() < .5) await key(); if (rand() < .8) await p.keyboard.press('Escape'); },
    size: async () => {
      const [w, h] = any([[width, height], [1024, 700], [700, 900], [390, 800], [1900, 800]]); await p.setViewportSize({ width: w, height: h });
      if (rand() < .7) { await go(.1); await p.setViewportSize({ width, height }); }
    },
    menu: async () => { await press('#toMenu'); await go(any([0, .3])); if (!await p.evaluate(() => UGApp.inMenu)) return; if (await p.isVisible('#continueBtn')) await p.click('#continueBtn', { clickCount: any([1, 2]) }); else await begin(); },
    reload: async () => {
      const was = await state(); await p.reload(); await p.evaluate(() => UGScene.pause()); await go(.2); if (was.over) return begin();
      if (!check(await p.isVisible('#continueBtn'), 'nothing to continue after a reload')) return; await p.click('#continueBtn'); check(JSON.stringify(await state()) === JSON.stringify(was), 'a reload lost something');
    }
  };
  const often = { ledge: 18, good: 28, hex: 8, hover: 8, drag: 16, turn: 4, key: 10, place: 12, held: 4, call: 16, follow: 14, letgo: 4, end: 18, undo: 6, dump: 2, hold: 2, recall: 2, tabs: 4, bits: 4, panel: 4, size: 2, menu: 1, reload: 1 };
  const bag = Object.entries(often).flatMap(([k, n]) => Array(n).fill(k)), until = Date.now() + secs * 1000; let games = 0, checks = 0, moves = 0;
  await go(1); await begin();
  while (Date.now() < until && !bad.length) {
    for (let i = 0; i < 12 && !bad.length; i++) { const a = any(bag); log.push(a); await DO[a](); moves++; await go(any([0, 0, .05, .1, .4])); }
    await p.mouse.move(3, height - 3); await p.setViewportSize({ width, height }); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.keyboard.press('Escape'); await go(4.5); await p.waitForTimeout(700); checks++; // cards fly on the browser's own clock
    bad.push(...await p.evaluate(audit));
    if (!(await state()).over) continue;
    games++; await go(12); if (await p.isVisible('#same')) await p.click(any(['#same', '#leave'])); await go(1);
    if (await p.isVisible('#panel')) await p.keyboard.press('Escape'); if (await p.evaluate(() => UGApp.inMenu)) await begin();
  }
  if (bad.length) bad.push('the last moves: ' + log.slice(-14).join(' ')); await finish(`${moves} moves, ${games} games finished, ${checks} checks at rest`);
});
