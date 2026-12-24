/* Random play, legal and illegal, in every cavern and scenario. Nothing may break, vanish or appear from nowhere.
 * One game of each by default. FUZZ=500 plays that many, FROM=abc deals others. */
const test = require('node:test'), assert = require('node:assert/strict');
const UG = require('../js/engine.js'), Cards = require('../js/cards.js'), Plots = require('../js/scenarios.js');

const LEGAL = /^(spring|moss|(basalt,){0,2}basalt|(basalt,)?amber|(stem,){0,2}stem|(stem,){0,3}cap)?$/;
const pieces = s => { const n = {}; for (const m of [...s.bag, ...s.hand, ...s.ledges.flatMap(l => (l ? l.p : [])), ...Object.values(s.hexes).flatMap(h => h.stack)]) n[m] = (n[m] || 0) + 1; return n; };
const callers = s => [...s.deck, ...s.market.filter(Boolean), ...s.held.map(c => c.id), ...s.done.map(c => c.id)].sort().join();

function sound(s, gone, start, who) {
  const now = pieces(s); for (const m of UG.MATERIALS) assert.equal((now[m] || 0) + (gone[m] || 0), start[m] || 0, `${m} pieces`);
  assert.equal(callers(s), who, 'creatures');
  for (const [k, h] of Object.entries(s.hexes)) { assert.match(h.stack.join(), LEGAL, k); if (h.light) assert.ok(h.stack.length && Cards.byId[h.light], k); }
  assert.ok(s.held.length <= UG.hold(s) && s.embers >= 0 && s.dust >= 0 && s.hand.length <= 3);
  if (!s.drafted && !s.over) assert.ok(s.ledges.every(l => l && l.p.length === 3), 'every ledge is full at the start of a turn');
  const sc = UG.score(s); assert.ok(Number.isInteger(sc.total)); assert.equal(sc.parts.reduce((a, p) => a + p.pts, 0), sc.total); assert.ok([0, 1, 2, 3].includes(UG.stars(s)));
  for (const g of UG.goals(s)) assert.ok(Number.isFinite(g.now) && g.keys.every(k => s.hexes[k]));
  assert.deepEqual(UG.restore(JSON.parse(JSON.stringify(s))), s, 'a saved game comes back the same');
}
function plansHold(s) {
  for (const c of s.held) {
    const plans = UG.plans(s, c.id), homes = UG.habitats(s, c.id).map(h => h.home).sort();
    assert.deepEqual(plans.filter(p => !p.missing).map(p => p.home).sort(), homes, c.id);
    const p = plans[0]; if (!p) continue; const t = UG.clone(s);
    for (const cell of p.cells) for (const m of cell.need) { assert.ok(UG.canPlace(t, m, cell.k), `${c.id}: ${m} on ${cell.k}`); t.hexes[cell.k].stack.push(m); }
    assert.ok(UG.habitats(t, c.id).some(h => h.home === p.home), `${c.id} plan works`);
  }
}
function game(s, rand, lazy) {
  const any = list => list[Math.floor(rand() * list.length)], start = pieces(s), who = callers(s), gone = {}, drop = (m, n = 1) => { gone[m] = (gone[m] || 0) + n; };
  const tries = {
    draft: () => UG.draft(s, any([0, 1, 2, 3, 4, -1])), place: () => UG.place(s, any([0, 1, 2]), any([...Object.keys(s.hexes), '9,9'])), take: () => UG.takeCard(s, any([0, 1, 2, 3, 4])),
    letGo: () => UG.letGo(s, any([0, 1, 2, 3])), prop: () => UG.prop(s), recall: () => UG.recall(s), settle: () => { const i = any([0, 1, 2, 3]), c = s.held[i], h = c && UG.habitats(s, c.id); UG.settle(s, i, h && h.length ? any(h).home : any(Object.keys(s.hexes))); }
  };
  let steps = 0;
  while (!s.over) {
    assert.ok(++steps < 4000, 'the game ends');
    const name = any(['draft', 'place', 'place', 'place', 'place', 'take', 'settle', 'settle', 'settle', 'dump', 'letGo', 'prop', 'recall', 'end']);
    if (rand() < lazy && ['letGo', 'recall', 'prop', 'dump'].includes(name)) continue;
    const was = JSON.stringify(s); let ok = true;
    try {
      if (name === 'dump') drop(UG.dump(s, any([0, 1, 2])));
      else if (name === 'end') {
        const said = s.drafted && !s.hand.length && UG.finishing(s), floor = Object.keys(s.hexes).length, ev = UG.endTurn(s);
        assert.equal(ev.over, said, 'the page is told in time that this is the last turn'); (ev.lost || []).forEach(m => drop(m));
        if (ev.event && ev.event.hit) { if (ev.event.kind === 'cave') assert.equal(Object.keys(s.hexes).length, floor - 1); else drop(ev.event.m, -1); }
      } else tries[name]();
    } catch (e) { if (e.code === 'ERR_ASSERTION' || e instanceof TypeError) throw e; ok = false; }
    if (!ok) assert.equal(JSON.stringify(s), was, name + ' was refused and changed nothing'); else { sound(s, gone, start, who); if (rand() < .1) plansHold(s); }
  }
  for (const f of [() => UG.draft(s, 0), () => UG.takeCard(s, 0), () => UG.prop(s), () => UG.recall(s), () => UG.endTurn(s), () => UG.letGo(s, 0)]) assert.throws(f, 'nothing can be done after the end');
}

const total = Number(process.env.FUZZ) || 34, from = process.env.FROM || 'fuzz', tables = [...Cards.CAVERNS.map(c => seed => UG.newGame(c.id, seed)), ...Plots.LIST.map(x => seed => UG.begin(x, seed))];
test(`random play in every cavern and scenario, ${total} games`, () => {
  for (let i = 0; i < total; i++) {
    const seed = `${from}${i}`, s = tables[i % tables.length](seed), name = s.scenario || s.cavern;
    try { game(s, UG.rng(seed), [0, .5, .95][i % 3]); } catch (e) { e.message = `${name}, seed ${seed}, turn ${s.turn}: ${e.message}`; throw e; }
  }
});
