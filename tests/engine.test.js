const test = require('node:test');
const assert = require('node:assert/strict');
const UG = require('../js/engine.js');
const Cards = require('../js/cards.js');

const blank = (cavern = 'cradle') => UG.newGame(cavern, 'test');
const put = (s, k, ...stack) => { assert.ok(s.hexes[k], 'hex ' + k); s.hexes[k].stack = stack; };

test('every cavern is one connected floor of a sensible size', () => {
  for (const c of Cards.CAVERNS) {
    const s = blank(c.id), keys = Object.keys(s.hexes);
    assert.equal(new Set(keys).size, c.hexes.length, c.id + ' has no duplicate hexes');
    assert.ok(keys.length >= 24 && keys.length <= 30, c.id + ' has ' + keys.length);
    const seen = new Set([keys[0]]), todo = [keys[0]];
    while (todo.length) for (const n of UG.neighbours(s, todo.pop())) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    assert.equal(seen.size, keys.length, c.id + ' is connected');
    for (const k of Object.keys(c.native)) assert.ok(s.hexes[k], c.id + ' native ' + k);
  }
});

test('the same seed deals the same game, another seed does not', () => {
  assert.deepEqual(UG.newGame('cradle', 7), UG.newGame('cradle', 7));
  assert.notDeepEqual(UG.newGame('cradle', 7).bag, UG.newGame('cradle', 8).bag);
});

test('stacking rules', () => {
  const s = blank();
  const ok = (m, ...stack) => { put(s, '0,0', ...stack); return UG.canPlace(s, m, '0,0'); };
  for (const m of UG.MATERIALS) assert.ok(ok(m), m + ' on bare floor');
  assert.ok(ok('basalt', 'basalt', 'basalt')); assert.ok(!ok('basalt', 'basalt', 'basalt', 'basalt'));
  assert.ok(ok('stem', 'stem', 'stem')); assert.ok(!ok('stem', 'stem', 'stem', 'stem'));
  for (const n of [1, 2, 3]) assert.ok(ok('cap', ...Array(n).fill('stem')));
  assert.ok(ok('amber', 'basalt')); assert.ok(!ok('amber', 'basalt', 'basalt')); assert.ok(!ok('amber', 'stem'));
  for (const under of ['spring', 'moss', 'cap', 'amber']) for (const m of UG.MATERIALS) assert.ok(!ok(m, under), m + ' on ' + under);
  put(s, '0,0', 'stem'); s.hexes['0,0'].light = 'olm';
  assert.ok(!UG.canPlace(s, 'cap', '0,0'), 'lit hexes are closed');
  assert.ok(!UG.canPlace(s, 'cap', '9,9'), 'off the floor');
});

test('scoring: pools, moss, pillars, caps, amber', () => {
  const s = blank(), by = () => UG.score(s).by;
  put(s, '0,0', 'spring'); assert.equal(by().spring, 0);
  put(s, '1,0', 'spring'); assert.equal(by().spring, 2);
  put(s, '2,0', 'spring'); assert.equal(by().spring, 5);
  put(s, '-1,0', 'spring'); assert.equal(by().spring, 9);
  put(s, '-2,0', 'spring'); assert.equal(by().spring, 9, 'a fifth spring adds nothing');
  put(s, '0,1', 'moss'); put(s, '-1,2', 'moss'); assert.equal(by().moss, 3);
  const b = blank();
  put(b, '0,0', 'basalt', 'basalt'); assert.equal(UG.score(b).by.basalt, 4);
  put(b, '1,0', 'basalt', 'basalt'); assert.equal(UG.score(b).by.basalt, 0, 'equal neighbours cancel');
  put(b, '1,0', 'basalt', 'basalt', 'basalt'); assert.equal(UG.score(b).by.basalt, 12);
  const c = blank();
  put(c, '0,0', 'stem', 'stem', 'stem', 'cap'); put(c, '2,0', 'cap'); put(c, '-2,0', 'stem');
  assert.equal(UG.score(c).total, 11, 'bare stems score nothing');
  const a = blank();
  put(a, '0,0', 'basalt', 'amber'); put(a, '1,0', 'moss'); put(a, '0,1', 'moss'); put(a, '-1,0', 'stem'); put(a, '0,-1', 'amber');
  assert.equal(UG.score(a).parts.find(p => p.keys[0] === '0,0').pts, 4, 'two kinds plus two for being raised');
});

test('habitats match in any rotation or mirror, need exact heights, and light a hex once', () => {
  for (const card of Cards.CREATURES) {
    for (const cells of UG.orientations(card.id)) {
      const s = blank('cradle');
      s.hexes = {};
      for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) s.hexes[q + ',' + r] = { stack: [], light: null };
      for (const c of cells) {
        const n = c.h || 1, base = c.m === 'cap' ? 'stem' : c.m === 'amber' ? 'basalt' : c.m;
        put(s, c.q + ',' + c.r, ...Array(n - 1).fill(base), c.m);
      }
      s.held = [{ id: card.id, n: 0 }];
      assert.ok(UG.habitats(s, card.id).some(h => h.home === '0,0'), card.id);
      UG.settle(s, 0, '0,0');
      assert.equal(s.hexes['0,0'].light, card.id);
      assert.ok(!UG.habitats(s, card.id).some(h => h.home === '0,0'), card.id + ' cannot settle twice on a hex');
    }
  }
  const s = blank();
  put(s, '0,0', 'stem', 'stem', 'cap'); put(s, '1,0', 'moss');
  assert.equal(UG.habitats(s, 'lampmoth').length, 0, 'a cap of height 3 is not height 2');
});

test('every habitat can be built, and points always rise', () => {
  const max = { spring: 1, moss: 1, basalt: 3, stem: 3, cap: 4, amber: 2 };
  assert.equal(new Set(Cards.CREATURES.map(c => c.id)).size, Cards.CREATURES.length);
  for (const c of Cards.CREATURES) {
    assert.deepEqual([c.cells[0].q, c.cells[0].r], [0, 0]);
    for (const x of c.cells) assert.ok(!x.h || x.h <= max[x.m], c.id);
    c.pts.forEach((p, i) => assert.ok(p > (c.pts[i - 1] || 0), c.id));
  }
});

test('a turn: draft, place, drop, call; then the oldest ledge crumbles and gaps refill', () => {
  const s = blank();
  assert.throws(() => UG.endTurn(s), /Take a cluster/);
  UG.draft(s, 0);
  assert.throws(() => UG.draft(s, 1), /already/);
  assert.throws(() => UG.endTurn(s), /Place your pieces/);
  assert.equal(UG.crumbling(s), 1, 'ledge 0 was oldest but was taken, so ledge 1 goes');
  UG.place(s, 0, '0,0'); UG.place(s, 0, '2,0'); UG.dump(s, 0);
  assert.equal(UG.score(s).by.dust, -1);
  UG.takeCard(s, 2);
  assert.throws(() => UG.takeCard(s, 0), /already/);
  const before = s.bag.length, ev = UG.endTurn(s);
  assert.equal(ev.crumbled, 1);
  assert.deepEqual(ev.refilled, [0, 1]);
  assert.equal(ev.arrived, 2);
  assert.equal(s.bag.length, before - 6);
  assert.equal(s.turn, 2);
  assert.ok(s.ledges.every(l => l.p.length === 3) && s.market.every(Boolean));
  assert.equal(new Set(s.ledges.map(l => l.age)).size, 4, 'ages never tie');
  assert.equal(UG.crumbling(s), 2);
});

test('you can follow at most four creatures; finished ones free the space', () => {
  const s = blank();
  s.held = ['olm', 'fox', 'crab', 'foldedbat'].map(id => ({ id, n: 0 }));
  assert.throws(() => UG.takeCard(s, 0), /four/);
  put(s, '0,0', 'basalt', 'basalt', 'basalt'); put(s, '1,0', 'spring');
  s.held[3].n = 1;
  assert.equal(UG.settle(s, 3, '0,0').full, true);
  assert.equal(s.held.length, 3); assert.equal(s.done.length, 1);
  assert.equal(UG.score(s).by.creatures, 14);
});

test('letting a creature go keeps its points and returns an unsettled one to the deck', () => {
  const s = blank();
  s.held = [{ id: 'olm', n: 2 }, { id: 'fox', n: 0 }]; s.deck = s.deck.filter(x => x !== 'fox' && x !== 'olm');
  const deck = s.deck.length, pts = UG.score(s).by.creatures;
  UG.letGo(s, 0); assert.equal(UG.score(s).by.creatures, pts); assert.equal(s.done[0].id, 'olm');
  UG.letGo(s, 0); assert.equal(s.deck.length, deck + 1); assert.equal(s.deck[0], 'fox'); assert.equal(s.done.length, 1);
  assert.throws(() => UG.letGo(s, 0), /No such/);
});

test('an ember holds the ledges for one turn only', () => {
  const s = blank(); assert.equal(s.embers, 1);
  UG.prop(s); assert.equal(s.embers, 0); assert.throws(() => UG.prop(s), /already/);
  UG.draft(s, 2); while (s.hand.length) UG.dump(s, 0);
  const keep = [0, 1, 3].map(i => s.ledges[i].p.join()), bag = s.bag.length, ev = UG.endTurn(s);
  assert.equal(ev.crumbled, -1); assert.deepEqual(ev.refilled, [2]); assert.equal(s.bag.length, bag - 3);
  assert.deepEqual([0, 1, 3].map(i => s.ledges[i].p.join()), keep);
  assert.equal(s.propped, false); assert.throws(() => UG.prop(s), /no ember/);
  assert.equal(new Set(s.ledges.map(l => l.age)).size, 4, 'ages never tie');
});

test('an ember brings four new callers and another call', () => {
  const s = blank(), all = () => [...s.deck, ...s.market.filter(Boolean), ...s.held.map(h => h.id)].sort();
  UG.takeCard(s, 1); const before = s.market.filter(Boolean), cards = all();
  UG.recall(s); assert.equal(s.market.filter(Boolean).length, 4); assert.ok(before.every(id => !s.market.includes(id)));
  assert.deepEqual(all(), cards, 'no card is lost or doubled'); UG.takeCard(s, 0); assert.equal(s.held.length, 2);
  assert.throws(() => UG.recall(s), /no ember/);
});

test('finishing a card earns an ember', () => {
  const s = blank(); s.held = [{ id: 'swift', n: 1 }]; put(s, '0,0', 'basalt', 'basalt', 'basalt'); put(s, '1,0', 'basalt', 'basalt');
  UG.settle(s, 0, '0,0'); assert.equal(s.embers, 2);
});

test('plans: building exactly what is missing makes the habitat, for every creature', () => {
  for (const card of Cards.CREATURES) for (const c of Cards.CAVERNS) {
    const s = blank(c.id), list = UG.plans(s, card.id); assert.ok(list.length, card.id + ' fits somewhere in ' + c.id);
    for (const p of list) {
      const x = UG.clone(s); let n = 0;
      for (const cell of p.cells) for (const m of cell.need) { assert.ok(UG.canPlace(x, m, cell.k), `${card.id} ${m} on ${cell.k}`); x.hexes[cell.k].stack.push(m); n++; }
      assert.equal(n, p.missing); assert.ok(UG.habitats(x, card.id).some(h => h.home === p.home), card.id + ' at ' + p.home);
      assert.equal(UG.plans(x, card.id)[0].missing, 0);
    }
  }
  const s = blank(); put(s, '0,0', 'stem'); put(s, '1,0', 'moss');
  assert.deepEqual(UG.plans(s, 'lampmoth')[0].cells, [{ k: '0,0', need: ['cap'] }, { k: '1,0', need: [] }]);
  s.hexes['0,0'].light = 'olm'; assert.ok(!UG.plans(s, 'lampmoth').some(p => p.home === '0,0'));
});

test('wishes: one of each kind per deal, scored only when met', () => {
  for (let g = 0; g < 40; g++) assert.deepEqual(UG.newGame('cradle', g).wishes.map(id => Cards.wishById[id].kind), ['build', 'creature']);
  const s = blank(), look = id => { const w = UG.wish(s, id); return [w.now, w.met]; };
  for (const w of Cards.WISHES) assert.deepEqual(look(w.id), [0, false], w.id);
  ['0,0', '1,0', '2,0', '0,1'].forEach(k => put(s, k, 'spring')); assert.deepEqual(look('pools'), [1, false]);
  ['0,-2', '1,-2', '2,-2', '1,-3'].forEach(k => put(s, k, 'spring')); assert.deepEqual(look('pools'), [2, true]);
  s.wishes = ['pools', 'crowd']; assert.equal(UG.score(s).by.wishes, 10); s.wishes = ['canopy', 'crowd']; assert.equal(UG.score(s).by.wishes, 0);
  const b = blank(); put(b, '0,0', 'basalt'); put(b, '1,0', 'basalt', 'basalt'); put(b, '2,0', 'basalt', 'basalt', 'basalt'); put(b, '-2,0', 'basalt');
  assert.equal(UG.wish(b, 'skyline').met, true); assert.equal(UG.wish(b, 'pillars').now, 4); put(b, '-3,0', 'basalt'); assert.equal(UG.wish(b, 'pillars').now, 3, 'twins do not count');
  const c = blank(); put(c, '0,0', 'stem', 'stem', 'stem', 'cap'); put(c, '1,0', 'stem', 'stem', 'cap'); put(c, '0,1', 'spring'); put(c, '-1,0', 'moss'); put(c, '-2,0', 'moss');
  assert.deepEqual([UG.wish(c, 'giants').met, UG.wish(c, 'canopy').met], [true, true]); assert.equal(UG.wish(c, 'shore').now, 2); assert.equal(UG.wish(c, 'carpet').now, 2);
  c.hexes['0,0'].light = 'owlet'; c.hexes['1,0'].light = 'stag'; c.hexes['-2,0'].light = 'fox'; c.done = [{ id: 'owlet', n: 2 }, { id: 'stag', n: 1 }];
  assert.deepEqual(['crowd', 'thread', 'kinds', 'kept', 'heights'].map(id => UG.wish(c, id).now), [3, 2, 3, 1, 2]);
});

test('a saved game from the first version still loads', () => {
  const s = UG.newGame('fault', 9), old = UG.clone(s); old.v = 1; delete old.embers; delete old.propped; delete old.wishes;
  assert.deepEqual(UG.restore(old), s); assert.equal(UG.restore({ v: 99 }), null); assert.equal(UG.restore(null), null);
  const breaks = [s => { s.cavern = 'nowhere'; }, s => { s.hexes = {}; }, s => { s.hexes['0,0'].stack = ['gold']; }, s => { Object.values(s.hexes).find(h => !h.stack.length).light = 'olm'; }, s => { s.hexes['0,0'] = null; }, s => { s.held = [{ id: 'dragon', n: 0 }]; }, s => { s.held = [{ id: 'olm', n: 9 }]; }, s => { delete s.bag; }, s => { s.market = null; },
    s => { s.ledges[0] = {}; }, s => { s.ledges = []; }, s => { s.wishes = ['riches']; }, s => { s.deck.push(7); }, s => { s.turn = 'x'; }, s => { delete s.done; }, s => { s.v = 3; }, s => { s.scenario = 'gone'; }, s => { s.goals = [{ t: 'odd' }]; }];
  breaks.forEach((f, i) => { const bad = UG.clone(s); f(bad); assert.equal(UG.restore(bad), null, 'damage ' + i); }); assert.equal(UG.restore('text'), null); assert.equal(UG.restore([]), null); assert.ok(UG.restore(UG.clone(s)));
});

test('random play always finishes legally in every cavern', () => {
  for (const c of Cards.CAVERNS) for (let g = 0; g < 60; g++) {
    const s = UG.newGame(c.id, g), rand = UG.rng('p' + g);
    const pick = l => l[Math.floor(rand() * l.length)];
    const total = s.bag.length + 12;
    while (!s.over) {
      assert.ok(s.turn < 40);
      if (rand() < .3 && UG.canProp(s)) UG.prop(s);
      if (rand() < .3 && UG.canRecall(s)) UG.recall(s);
      if (rand() < .2 && s.held.length) UG.letGo(s, 0);
      UG.draft(s, Math.floor(rand() * 4));
      if (s.held.length < 4) UG.takeCard(s, Math.floor(rand() * 4));
      while (s.hand.length) {
        const spots = UG.spotsFor(s, s.hand[0]);
        if (spots.length) UG.place(s, 0, pick(spots)); else UG.dump(s, 0);
      }
      for (let i = s.held.length - 1; i >= 0; i--) {
        const h = UG.habitats(s, s.held[i].id);
        if (h.length) UG.settle(s, i, h[0].home);
      }
      UG.endTurn(s);
      const sc = UG.score(s);
      assert.equal(sc.total, sc.parts.reduce((a, p) => a + p.pts, 0));
      const ids = [...s.deck, ...s.market.filter(Boolean), ...s.held.map(h => h.id), ...s.done.map(h => h.id)];
      assert.equal(ids.length, 24); assert.equal(new Set(ids).size, 24, 'every creature is in exactly one place');
    }
    assert.equal(total, 126);
    assert.throws(() => UG.draft(s, 0), /over/);
  }
});
