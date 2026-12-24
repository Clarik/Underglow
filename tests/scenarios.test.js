const test = require('node:test');
const assert = require('node:assert/strict');
const UG = require('../js/engine.js'), X = require('../js/scenarios.js'), { act, follow } = require('./player.js'), LINES = require('./lines.json');

const plain = (extra = {}) => Object.assign({ id: 'test', map: X.MAPS.cradle, deal: 'x', goals: [{ t: 'lit', n: 1 }], marks: [50, 60] }, extra);
const put = (s, k, ...stack) => { assert.ok(s.hexes[k], 'hex ' + k); s.hexes[k].stack = stack; };
/** Play a turn that puts every piece on the given hexes, or drops it. */
const turn = (s, ...where) => { UG.draft(s, s.ledges.findIndex(Boolean)); while (s.hand.length) { const k = where.find(k => UG.canPlace(s, s.hand[0], k)); if (k) UG.place(s, 0, k); else UG.dump(s, 0); } return UG.endTurn(s); };

test('there are thirty scenarios, all different and well formed', () => {
  assert.equal(X.LIST.length, 30);
  for (const f of ['id', 'name', 'tale']) assert.equal(new Set(X.LIST.map(x => x[f])).size, 30, f);
  for (const x of X.LIST) {
    const s = UG.begin(x), start = UG.goals(s);
    assert.ok(x.goals.length >= 1 && x.goals.length <= 3, x.id + ' goals');
    assert.ok(start.some(g => !g.met), x.id + ' must not be won at the start');
    for (const g of x.goals) { assert.ok(X.describe(g).length > 5); for (const k of (g.keys || []).concat(...(g.sides || []))) assert.ok(s.hexes[k], `${x.id} names ${k}`); }
    for (const k in x.start || {}) assert.ok(s.hexes[k], `${x.id} starts with ${k}`);
    const floor = Math.max(0, ...x.goals.filter(g => g.t === 'score').map(g => g.n)); assert.ok(floor < x.marks[0] && x.marks[0] < x.marks[1], x.id + ' marks');
    assert.ok(Array.isArray(X.twists(x))); assert.deepEqual(UG.begin(x), s, x.id + ' always deals the same');
    assert.deepEqual(UG.restore(JSON.parse(JSON.stringify(s))), s, x.id + ' survives saving');
  }
});

for (const x of X.LIST) test(`${x.no}. ${x.name} can be won with three stars`, () => {
  const s = follow(UG.begin(x), LINES[x.id].line.split(' '));
  assert.ok(s.over); assert.deepEqual(UG.goals(s).map(g => g.met), x.goals.map(() => true)); assert.equal(UG.score(s).total, LINES[x.id].score); assert.equal(UG.stars(s), 3);
});

test('an ordinary deal has no trace of scenarios', () => {
  const s = UG.newGame('cradle', 1); for (const k of ['goals', 'rules', 'scenario', 'omen', 'marks']) assert.ok(!(k in s)); assert.equal(UG.hold(s), 4); assert.equal(UG.lastTurn(s), false);
});

test('stars: none until every goal is met, however high the score', () => {
  const s = UG.begin(plain({ goals: [{ t: 'caps', h: 4, n: 1 }, { t: 'dust', max: 0 }], marks: [10, 12] }));
  for (const k of ['0,-3', '2,-3', '0,2', '-3,2']) put(s, k, 'basalt', 'basalt', 'basalt'); assert.equal(UG.score(s).total, 32); assert.equal(UG.stars(s), 0);
  put(s, '0,0', 'stem', 'stem', 'stem', 'cap'); assert.equal(UG.stars(s), 3); s.dust = 1; assert.equal(UG.stars(s), 0, 'a broken limit');
});

test('falling pieces strike the marked hex on time, and a covered hex is safe', () => {
  const s = UG.begin(plain({ rules: { event: { kind: 'fall', m: 'spring', every: 2 } } })), mark = s.omen.k; assert.equal(s.omen.turn, 2);
  const spare = Object.keys(s.hexes).filter(k => k !== mark); let ev = turn(s); assert.ok(!ev.event); assert.equal(s.omen.k, mark, 'the mark stays put');
  ev = turn(s, spare[0]); assert.deepEqual(ev.event, { kind: 'fall', m: 'spring', k: mark, hit: true }); assert.deepEqual(s.hexes[mark].stack, ['spring']);
  assert.ok(s.omen.k !== mark && s.omen.turn === 4 && !s.hexes[s.omen.k].stack.length, 'a new mark on an open hex');
  const next = s.omen.k; turn(s); put(s, next, 'moss'); ev = turn(s); assert.equal(ev.event.hit, false); assert.deepEqual(s.hexes[next].stack, ['moss']);
});

test('a loose hex falls away for good, and never one that a goal names', () => {
  const s = UG.begin(plain({ goals: [{ t: 'at', of: 'cap', h: 1, keys: ['0,0', '1,0'], n: 2 }], rules: { event: { kind: 'cave', every: 1 } } })), size = Object.keys(s.hexes).length, gone = [];
  while (!s.over) { const ev = turn(s); if (ev.event && ev.event.hit) { gone.push(ev.event.k); assert.ok(!s.hexes[ev.event.k]); assert.ok(!UG.canPlace(s, 'moss', ev.event.k)); assert.ok(UG.neighbours(s, '0,0').every(k => s.hexes[k])); } }
  assert.ok(gone.length > 5 && Object.keys(s.hexes).length === size - gone.length && !gone.includes('0,0') && !gone.includes('1,0')); UG.score(s);
});

test('finishing() warns of the last turn in every case', () => {
  for (const x of X.LIST) for (let g = 0; g < 6; g++) {
    const s = UG.begin(x, 'w' + g), r = UG.rng(x.id + g);
    while (!s.over) { UG.draft(s, s.ledges.map((l, i) => (l ? i : -1)).filter(i => i >= 0)[Math.floor(r() * s.ledges.length)]); while (s.hand.length) { const l = UG.spotsFor(s, s.hand[0]); act(s, l.length ? `p0:${l[Math.floor(r() * l.length)]}` : 'x0'); } const said = UG.finishing(s), before = s.turn; assert.equal(UG.endTurn(s).over, said, `${x.id} turn ${before}`); assert.ok(s.turn < 40); }
    assert.equal(s.omen || null, null);
  }
});

test('turn limits, fewer ledges, fewer followers, no ember', () => {
  const s = UG.begin(plain({ ledges: 3, embers: 0, held: ['owlet'], rules: { turns: 3, hold: 2 } })); assert.equal(s.ledges.length, 3); assert.ok(!UG.canProp(s) && !UG.canRecall(s)); assert.ok(!s.market.includes('owlet') && !s.deck.includes('owlet'));
  UG.takeCard(s, 0); s.took = false; assert.throws(() => UG.takeCard(s, 1), /two creatures/);
  assert.equal(turn(s).over, false); assert.equal(turn(s).over, false); const ev = turn(s); assert.ok(ev.over && ev.why === 'turns'); assert.equal(s.ledges.filter(Boolean).length, 1);
});

test('goals count what they say', () => {
  const s = UG.begin(plain()), g = x => UG.goal(s, x), light = (k, id) => { s.hexes[k].light = id; };
  put(s, '0,0', 'moss'); put(s, '1,0', 'moss'); put(s, '2,0', 'moss'); put(s, '-2,0', 'moss'); assert.equal(g({ t: 'patch', of: 'moss', n: 5 }).now, 3); assert.equal(g({ t: 'cat', of: 'moss', n: 5 }).now, 4);
  light('0,0', 'olm'); light('1,0', 'fox'); light('-2,0', 'olm'); assert.equal(g({ t: 'web', n: 3 }).now, 2); assert.equal(g({ t: 'lit', of: 'olm', n: 2 }).met, true); assert.equal(g({ t: 'lit', on: 'moss', n: 3 }).now, 3); assert.equal(g({ t: 'kinds', n: 3 }).now, 2);
  const link = { t: 'link', sides: [['-2,0'], ['1,0']], n: 2 }; assert.equal(g(link).now, 1); put(s, '-1,0', 'moss'); light('-1,0', 'fox'); assert.equal(g(link).met, true);
  put(s, '0,-3', 'stem', 'stem', 'cap'); put(s, '2,-3', 'stem'); assert.equal(g({ t: 'caps', h: 3, n: 1 }).met, true); assert.equal(g({ t: 'caps', h: 4, n: 1 }).met, false); assert.equal(g({ t: 'bare', max: 0 }).met, false); assert.equal(g({ t: 'at', of: 'cap', h: 3, keys: ['0,-3', '2,-3'], n: 2 }).now, 1);
  put(s, '0,2', 'basalt', 'amber'); put(s, '-1,2', 'spring'); put(s, '0,1', 'cap'); assert.equal(g({ t: 'seams', per: 4, n: 1 }).met, true); assert.equal(g({ t: 'at', of: 'amber', h: 2, keys: ['0,2'], n: 1 }).met, true); assert.equal(g({ t: 'beside', of: 'cap', by: 'spring', n: 1 }).now, 1);
  assert.equal(g({ t: 'each', sides: [['0,0', '1,0'], ['-2,0', '2,0']], per: 2, n: 2 }).now, 1); assert.equal(g({ t: 'pillars', n: 1 }).now, 0); assert.equal(g({ t: 'score', n: 10 }).now, UG.score(s).total);
});
