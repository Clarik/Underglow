/* Plays whole games on the real page with real clicks.
 * PLAYWRIGHT=/path/to/playwright-core CHROME=/path/to/chrome node tests/browser.js [cavern|live] [shots folder or -] [WxH] [calm: with reduced motion] */
const { open, run } = require('./page.js');
const [cavern = 'cradle', shotsArg = '-', size = '1440x900', calm] = process.argv.slice(2), shots = shotsArg === '-' ? '' : shotsArg;
run(async () => {
  if (cavern === 'live') { // no pausing: the real clock, stepping quality down on a slow machine
    const { p, check, finish } = await open({ size, live: true, name: cavern }); await p.waitForTimeout(800); await p.click('[data-cavern=fault]'); await p.waitForFunction(() => !UGApp.busy, null, { timeout: 40000 });
    const at = await p.evaluate(() => UGScene.ledgeScreen(0, .3)); await p.mouse.click(at.x, at.y); await p.waitForTimeout(1500); check(await p.evaluate(() => UGApp.state.drafted), 'draft did nothing');
    return finish(`runs on the real clock, quality level ${await p.evaluate(() => UGScene.quality)}`);
  }
  const { p, bad, go, say, shot, state, check, finish, width } = await open({ size, shots, calm: !!calm, name: cavern, storage: { opts: { tips: false } } });
  await go(2); await shot('menu'); check(await p.evaluate(() => [...document.querySelectorAll('#menu button, #menu p, #menu h1')].filter(e => !e.hidden).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; })), 'something on the menu runs off the screen'); await p.click(`[data-cavern=${cavern}]`); await go(3);
  const same = async when => { await go(1.2); const d = await p.evaluate(() => UGScene.differs(UGApp.state)); check(!d.length, `turn ${s.turn}, ${when}: ${d.slice(0, 4).join('; ')}`); }; // the scene must show exactly what the rules say
  let s = await state(), settled = 0, undone = false; await shot('start');
  while (!s.over && s.turn < 40) {
    const plan = await p.evaluate(() => { const s = UGApp.state, i = s.turn % 4; return { i, at: UGScene.ledgeScreen(i, .3), take: s.held.length < 4 }; });
    if (plan.take) { if (width <= 900) await p.click('[data-tab=market]'); await p.click(`#market .list > :nth-child(${1 + s.turn % 4}) .body`); }
    await p.mouse.move(plan.at.x, plan.at.y); if (s.turn === 2) await shot('hover'); await p.mouse.click(plan.at.x, plan.at.y); await go(.7); s = await state();
    if (!check(s.drafted, `turn ${s.turn}: clicking ledge ${plan.i} did nothing`)) break; if (s.turn === 2) await shot('drafted');
    for (let guard = 0; s.hand.length && guard < 9; guard++) {
      const t = await p.evaluate(() => { // build toward a habitat when possible, else the best score
        const s = UGApp.state; let best = null; for (const k of UG.spotsFor(s, s.hand[0])) { const c = UG.clone(s); UG.place(c, 0, k); const v = UG.score(c).total + 6 * c.held.filter(h => UG.habitats(c, h.id).length).length + c.held.reduce((a, h) => a + 2 / (1 + ((UG.plans(c, h.id)[0] || {}).missing || 0)), 0) + (c.hexes[k].stack.length > 1 ? 1.5 : 0); if (!best || v > best.v) best = { v, k }; }
        return best && { k: best.k, at: UGScene.screen(best.k, .1) }; });
      const n = s.hand.length; if (!t) await p.click('#dumpBtn');
      else { await p.mouse.move(t.at.x, t.at.y); if (s.turn === 3 && n === 2) { await go(.2); await shot('ghost'); } await p.mouse.click(t.at.x, t.at.y); }
      if (s.turn === 4 && n === 3) { await go(.2); await shot('flight'); } await go(.6); s = await state();
      if (s.hand.length !== n - 1) { await p.keyboard.press('e'); await go(1); if (guard > 7) check(false, `turn ${s.turn}: could not place on ${t && t.k}`); } // a tall neighbour can hide the hex: turn the cavern
    }
    for (let g = 0; g < 4; g++) {
      const i = await p.evaluate(() => UGApp.state.held.findIndex(c => UG.habitats(UGApp.state, c.id).length)); if (i < 0) break; const lit = Object.values(s.hexes).filter(h => h.light).length;
      if (width <= 900) await p.click('[data-tab=held]'); await p.click(`#held .list > :nth-child(${i + 1}) .body`); await go(.05);
      if (await p.$('.card.choosing')) { await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); } if (!settled) { await go(.75); await shot('settle'); } await go(1.1); s = await state();
      if (check(Object.values(s.hexes).filter(h => h.light).length === lit + 1, `turn ${s.turn}: settling did nothing`)) settled++; else break;
    }
    await same('before ending');
    if (s.turn === 5 && !undone) { // take the whole turn back, in the middle of its last movement, and play it again
      undone = true; for (let i = 0; i < 12 && !(await p.isDisabled('#undoBtn')); i++) { await p.click('#undoBtn'); await go(i % 2 ? .1 : .5); } s = await state(); check(!s.drafted && s.turn === 5, 'undoing a whole turn'); await same('after undoing'); continue;
    }
    if (s.turn === 7) { await p.mouse.move(5, 300); await go(.5); if (width > 900) await p.hover('#held .card .body'); await go(.5); await shot('mid'); }
    await p.click('#endBtn'); if (s.turn === 3) { await go(.35); await shot('crumble'); } await go(1.7); s = await state(); if (!s.over) await same('new turn');
  }
  if (!s.over) { check(false, 'the game never ended, stopped on turn ' + s.turn); await shot('stuck'); return finish('stopped'); }
  await go(1.2); await shot('scoring'); await go(11); await shot('end');
  const end = await p.evaluate(() => ({ open: document.getElementById('end').open, shown: Number(document.querySelector('#end .total b').textContent), real: UG.score(UGApp.state).total, best: JSON.parse(localStorage.getItem('underglow.best')), save: localStorage.getItem('underglow.save') }));
  check(end.open && end.shown === end.real, 'end screen: ' + JSON.stringify(end)); check(end.best && end.best[cavern].score === end.real && !end.save, 'best score or save not handled'); check(end.real > 0, 'no score');
  await p.click('#again'); await go(2.5); check((await state()).turn === 1, 'new deal did not start');
  await finish(`${s.turn} turns, ${end.real} points, ${settled} creatures settled, ${s.done.length} cards done, wishes met: ${await p.evaluate(x => x.wishes.filter(id => UG.wish(x, id).met).length, s)}`);
});
