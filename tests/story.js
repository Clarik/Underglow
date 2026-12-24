/* Plays scenarios on the real page, from the menu to the results, following their saved winning lines.
 * After every turn the page must match the rules, and the 3D scene must match both. Same environment as browser.js.
 * node tests/story.js [ids, comma separated, or part/parts like 1/4] [shots folder or -] [WxH] */
const { open, run } = require('./page.js');
const UG = require('../js/engine.js'), X = require('../js/scenarios.js'), LINES = require('./lines.json'), { act } = require('./player.js');
const [which = '1/6', shotsArg = '-', size = '1280x720'] = process.argv.slice(2), shots = shotsArg === '-' ? '' : shotsArg;
const [part, parts] = which.split('/').map(Number), list = parts ? X.LIST.filter((x, i) => i % parts === part - 1) : which.split(',').map(id => X.byId[id]);
run(async () => {
  const { p, go, shot, state, check, finish, bad, width, tabs: upright } = await open({ size, shots, name: 'story', storage: { opts: { tips: false, mute: true } } }), J = JSON.stringify;
  await go(1); const said = [];
  const walk = async (spots, k) => { const at = spots.indexOf(k), n = spots.length; if (at < 0) return check(false, 'no such spot ' + k); await p.keyboard.press('ArrowRight'); await p.evaluate(([times, key]) => { for (let i = 0; i < times; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key })); }, [Math.min(at, n - at), at <= n - at ? 'ArrowRight' : 'ArrowLeft']); await p.keyboard.press('Enter'); };
  for (const x of list) {
    await p.click('#scenBtn'); await p.click(`[data-scene=${x.id}]`); const text = await p.textContent('#panelBody'); for (const g of x.goals) check(text.includes(X.describe(g)), `${x.id}: goal missing from the briefing`); await shot(x.id + '-brief');
    await p.click('#sceneGo'); await go(3.2); const s = UG.begin(x); check(J(await state()) === J(s), x.id + ': wrong deal'); await shot(x.id + '-start');
    const crowd = await p.evaluate(() => { const a = document.getElementById('scoreBtn').getBoundingClientRect(), out = []; for (const e of document.querySelectorAll('#facts > *, #bar nav button, .wordmark')) { const b = e.getBoundingClientRect(); if (b.width && b.left < a.right - 6 && b.right > a.left + 6 && b.top < a.bottom - 6 && b.bottom > a.top + 6) out.push(e.textContent); } for (const e of document.querySelectorAll('#wishes button')) { const b = e.getBoundingClientRect(); if (b.left < 0 || b.right > innerWidth) out.push(e.textContent); } return out; }); check(!crowd.length, `${x.id}: crowded: ${crowd.join()}`);
    const same = async when => { const now = await state(); if (J(now) !== J(s)) return check(false, `${x.id} turn ${s.turn} ${when}: the page and the rules differ`); const d = await p.evaluate(() => UGScene.differs(UGApp.state)); return check(!d.length, `${x.id} turn ${s.turn} ${when}: ${d.slice(0, 3).join('; ')}`); };
    const tabs = async t => { if (upright) await p.click(`[data-tab=${t}]`); }, line = LINES[x.id].line.split(' ');
    for (const m of line) {
      const n = Number(m[1]), k = m.split(':')[1], card = (box, what) => p.click(`#${box} .list > :nth-child(${n + 1}) ${what}`);
      if (m[0] === 'd') { await p.keyboard.press(String(n + 1)); await go(.5); }
      else if (m[0] === 'p') { await p.keyboard.press(String(n + 1)); await walk(UG.spotsFor(s, s.hand[n]), k); await go(.35); }
      else if (m[0] === 'x') { await p.keyboard.press(String(n + 1)); await p.click('#dumpBtn'); await go(.3); }
      else if (m[0] === 'c') { await tabs('market'); await card('market', '.body'); }
      else if (m[0] === 'l') { await tabs('held'); await card('held', '.letgo'); }
      else if (m[0] === 's') { await tabs('held'); const spots = UG.habitats(s, s.held[n].id).map(h => h.home); await card('held', '.body'); if (spots.length > 1) await walk(spots, k); await go(.9); }
      else if (m[0] === 'h') await p.click('#holdBtn');
      else if (m[0] === 'r') { await tabs('market'); await p.click('#recallBtn'); }
      else {
        await go(1.3); if (!(await same('before ending'))) break; if (s.turn === 4) await shot(x.id + '-mid'); const last = UG.finishing(s); check((await p.textContent('#endBtn')) === (last ? 'Finish' : 'End turn'), `${x.id} turn ${s.turn}: end button`); await p.click('#endBtn'); if (!UGover(await state(), s)) await p.click('#endBtn');
        const ev = act(s, m); if (ev.event && ev.event.hit && shots && s.turn < 6) { await go(1.05); await shot(x.id + '-strike'); } if (!s.over) { await go(3.4); check(!(await p.evaluate(() => UGApp.busy)), x.id + ': still busy'); if (!(await same('after ending'))) break; } continue;
      }
      act(s, m);
    }
    if (bad.length) break;
    await go(16); const end = await p.evaluate(() => ({ open: document.getElementById('end').open, text: document.getElementById('endBody').textContent, stars: document.querySelectorAll('#end .total .star.on').length, shown: +document.querySelector('#end .total b').textContent, missed: document.querySelectorAll('#end .missed').length, rec: JSON.parse(localStorage.getItem('underglow.scen')), best: localStorage.getItem('underglow.best'), save: localStorage.getItem('underglow.save') }));
    check(end.open && end.stars === 3 && end.shown === LINES[x.id].score && !end.missed && /finished/.test(end.text), `${x.id}: results ${J(end).slice(0, 300)}`); check(end.rec[x.id].stars === 3 && end.rec[x.id].score === end.shown && !end.best && !end.save, x.id + ': record'); await shot(x.id + '-end');
    said.push(`${x.id} ${end.shown}`); await p.click('#leave'); await go(.3); check(await p.isVisible(`[data-scene=${x.id}].won`), x.id + ': not marked as won'); await p.click('#panel [data-close]');
    if (bad.length) break;
  }
  await finish(said.join(', '));
});
function UGover(now, s) { return now.over || now.turn > s.turn; }
