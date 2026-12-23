/* Plays the real page with real clicks, opened straight from disk with the network off.
 * PLAYWRIGHT=/path/to/playwright-core CHROME=/path/to/chrome node tests/browser.js [cavern] [shots folder] [WxH] */
const path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const [cavern = 'cradle', shots, size = '1440x900'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const say = m => console.log(`[${cavern} ${size}] ${m}`);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width, height }, offline: true }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', e => bad.push(e.stack.slice(0, 400))); p.on('console', m => m.type() === 'error' && bad.push(m.text())); p.on('request', r => { if (/^https?:/.test(r.url())) bad.push('network: ' + r.url()); });
  await p.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '?hq'); await p.evaluate(() => UGScene.pause());
  const go = s => p.evaluate(x => UGScene.advance(x, false), s), shot = async n => { if (shots) await p.evaluate(() => UGScene.advance(0)); if (shots) await p.screenshot({ path: path.join(shots, `${cavern}-${width}-${n}.png`) }); };
  const fail = m => { bad.push(m); };
  if (cavern === 'live') { // no pausing: the real clock, stepping quality down on a slow machine
    await b.close(); const b2 = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), q = await b2.newPage({ viewport: { width, height } });
    q.on('pageerror', e => bad.push(e.stack.slice(0, 300))); await q.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href); await q.waitForTimeout(1500); await q.click('[data-cavern=fault]'); await q.click('#helpOk'); await q.waitForFunction(() => !UGApp.busy, null, { timeout: 40000 });
    const at = await q.evaluate(() => UGScene.ledgeScreen(0, .3)); await q.mouse.click(at.x, at.y); await q.waitForTimeout(1500); if (!(await q.evaluate(() => UGApp.state.drafted))) bad.push('live: draft did nothing');
    const lvl = await q.evaluate(() => UGScene.quality); say(`${bad.length ? 'FAILED' : 'ok'}: runs on the real clock, quality level ${lvl}`); bad.forEach(e => say('  ' + e)); await b2.close(); process.exit(bad.length ? 1 : 0);
  }
  await go(3); await shot('menu');
  await p.click(`[data-cavern=${cavern}]`); await go(.3); await shot('help'); await p.click('#helpOk'); await go(3.2);
  const st = () => p.evaluate(() => ({ s: UGApp.state, busy: UGApp.busy, open: UG.openCount(UGApp.state), score: UG.score(UGApp.state).total }));
  let { s } = await st(), settled = 0, undone = false; await shot('start');
  while (!s.over && s.turn < 40) {
    const plan = await p.evaluate(() => { const s = UGApp.state, i = s.turn % 4; return { i, at: UGScene.ledgeScreen(i, .3), take: s.held.length < 4 }; });
    if (plan.take) { await p.click(`#market .list > :nth-child(${1 + s.turn % 4})`); }
    await p.mouse.move(plan.at.x, plan.at.y); await p.mouse.click(plan.at.x, plan.at.y); await go(.8); ({ s } = await st());
    if (!s.drafted) { fail(`turn ${s.turn}: clicking ledge ${plan.i} did nothing`); break; }
    if (s.turn === 2) await shot('drafted');
    for (let guard = 0; s.hand.length && guard < 6; guard++) {
      const t = await p.evaluate(() => { // build toward a habitat when possible, else the best score
        const s = UGApp.state; let best = null; for (const k of UG.spotsFor(s, s.hand[0])) { const c = UG.clone(s); UG.place(c, 0, k); const v = UG.score(c).total + 6 * c.held.filter(h => UG.habitats(c, h.id).length).length + (c.hexes[k].stack.length > 1 ? 1.5 : 0); if (!best || v > best.v) best = { v, k }; }
        return best && { k: best.k, at: UGScene.screen(best.k, .1) }; });
      const n = s.hand.length; if (!t) await p.click('#dumpBtn');
      else { await p.mouse.move(t.at.x, t.at.y); await go(.15); if (s.turn === 3 && n === 2) await shot('ghost'); await p.mouse.click(t.at.x, t.at.y); }
      if (s.turn === 4 && n === 3) { await go(.24); await shot('flight'); } await go(.8); ({ s } = await st());
      if (s.hand.length !== n - 1) { // a tall neighbour can hide the hex: turn the cavern and try again
        await p.keyboard.press('e'); await go(1.2); if (guard > 4) fail(`turn ${s.turn}: could not place on ${t && t.k}`); }
    }
    if (!undone && s.turn === 2) { undone = true; const before = JSON.stringify(s.hexes); await p.click('#undoBtn'); await go(.2); ({ s } = await st()); if (s.hand.length !== 1 || JSON.stringify(s.hexes) === before) fail('undo did not take the last piece back'); const k = await p.evaluate(() => UG.spotsFor(UGApp.state, UGApp.state.hand[0])[0]); if (k) { await p.keyboard.press('ArrowRight'); await go(.1); await p.keyboard.press('Enter'); await go(.9); } ({ s } = await st()); if (s.hand.length) fail('placing by keyboard did nothing'); }
    for (let g = 0; g < 4; g++) {
      const i = await p.evaluate(() => UGApp.state.held.findIndex(c => UG.habitats(UGApp.state, c.id).length)); if (i < 0) break; const lit = Object.values(s.hexes).filter(h => h.light).length;
      if (width <= 900) await p.click('[data-tab=held]'); await p.click(`#held .list > :nth-child(${i + 1})`); await go(.1);
      const pickOne = await p.evaluate(j => { const s = UGApp.state, c = s.held[j]; const h = c && UG.habitats(s, c.id); return document.querySelector('.card.choosing') && h[0] ? UGScene.screen(h[0].home, .1) : null; }, i);
      if (pickOne) { await p.mouse.click(pickOne.x, pickOne.y); } if (settled === 0) { await go(.75); await shot('settle'); } await go(1.2); ({ s } = await st());
      if (Object.values(s.hexes).filter(h => h.light).length > lit) settled++; else { await p.keyboard.press('Escape'); break; }
    }
    if (s.turn === 8) await shot('mid');
    await p.click('#endBtn'); await go(s.turn === 3 ? .6 : .1); if (s.turn === 3) await shot('crumble'); await go(2.6); ({ s } = await st());
  }
  if (!s.over) { fail('the game never ended'); say('FAILED on turn ' + s.turn); bad.forEach(e => say('  ' + e)); await shot('stuck'); await b.close(); process.exit(1); }
  await go(1); await shot('scoring'); await go(12); await shot('end');
  const end = await p.evaluate(() => ({ open: document.getElementById('end').open, shown: Number(document.querySelector('#end .total b').textContent), real: UG.score(UGApp.state).total, best: localStorage.getItem('underglow.best'), save: localStorage.getItem('underglow.save') }));
  if (!end.open || end.shown !== end.real) fail('end screen: ' + JSON.stringify(end)); if (!end.best || end.save) fail('best score or save not handled: ' + JSON.stringify(end));
  await p.click('#again'); await go(3); if ((await st()).s.turn !== 1) fail('new deal did not start'); await p.click('#toMenu'); await go(1); if (!(await p.isVisible('#continueBtn'))) fail('no continue button'); await p.click('#continueBtn'); await go(3); if ((await st()).busy) fail('continue left the game busy');
  say(`${bad.length ? 'FAILED' : 'ok'}: ${s.turn} turns, ${end.real} points, ${settled} creatures settled`); bad.slice(0, 6).forEach(e => say('  ' + e)); await b.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { say('CRASH ' + e.stack.slice(0, 700)); process.exit(1); });
