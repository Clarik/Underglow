/* Underglow: the scenarios. Each is a fixed deal with goals to meet and often a rule bent out of shape.
 * goals: what must all be true when the game ends (engine.js, COUNT). marks: points for the second and third star.
 * deal: the seed that tests/lines.json proves can be won with three stars. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'));
  else root.UGScenarios = factory(root.UGCards);
})(typeof self !== 'undefined' ? self : this, function (Cards) {
  'use strict';
  const rows = list => list.flatMap(([r, a, b]) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, r]));
  const near = ([q, r], n) => { const out = []; for (let a = -n; a <= n; a++) for (let b = Math.max(-n, -a - n); b <= Math.min(n, -a + n); b++) out.push([q + a, r + b]); return out; };
  const far = ([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), keys = list => list.map(h => h.join(','));
  const cavern = id => Cards.CAVERNS.find(c => c.id === id), floor = (id, name, hexes) => ({ id, name, hexes, native: {} });

  const isles = [near([0, 0], 1).concat([[-1, -1], [-2, 1]]), near([4, 0], 1).concat([[5, -2], [6, -1]]), near([0, 4], 1).concat([[0, 6], [-1, 6]])];
  const arms = [[1, 0], [-1, 1], [0, -1]], beside = [[0, 1], [-1, 0], [1, -1]];
  const MAPS = {
    chamber: floor('chamber', 'The Small Chamber', near([0, 0], 2)),
    islets: floor('islets', 'The Islets', isles.flat()),
    shoe: floor('shoe', 'The Horseshoe', near([0, 0], 3).filter(h => far(h) > 1 && !['-1,2', '-1,3', '-2,3', '0,2', '-2,2'].includes(h.join(',')))),
    fork: floor('fork', 'The Fork', [[0, 0]].concat(arms.flatMap(([q, r], i) => [1, 2, 3, 4].flatMap(n => [[q * n, r * n], [q * n + beside[i][0], r * n + beside[i][1]]]))))
  };
  for (const c of Cards.CAVERNS) MAPS[c.id] = c;
  const side = (id, test) => keys(cavern(id).hexes.filter(test));
  const stems = n => Array(n).fill('stem');

  const CHAPTERS = [
    { name: 'First light', note: 'One idea at a time.', list: [
      { id: 'pools', name: 'Two Pools', map: 'cradle', tale: 'Water runs in from two sides tonight. Keep it apart.', bag: { spring: 30 },
        goals: [{ t: 'pools', n: 2 }, { t: 'kinds', n: 3 }] },
      { id: 'lamplighter', name: 'The Lamplighter', map: 'cradle', tale: 'A lampmoth has followed you down. Give it somewhere to land.', held: ['lampmoth'],
        goals: [{ t: 'lit', of: 'lampmoth', n: 2 }, { t: 'caps', h: 2, n: 3 }] },
      { id: 'soft', name: 'Soft Landing', map: 'cradle', tale: 'The small ones will only come down onto moss, and plenty of it.',
        goals: [{ t: 'patch', of: 'moss', n: 5 }, { t: 'lit', on: 'moss', n: 3 }] },
      { id: 'steps', name: 'Stone Steps', map: 'gallery', tale: 'Raise the basalt in steps. Two pillars of one height, side by side, are worth nothing.',
        goals: [{ t: 'cat', of: 'basalt', n: 24 }, { t: 'pillars', n: 4 }] },
      { id: 'seams', name: 'Warm Seams', map: 'fault', tale: 'Amber glows brightest in mixed company.', bag: { amber: 18 },
        goals: [{ t: 'seams', per: 4, n: 3 }, { t: 'cat', of: 'amber', n: 16 }] },
      { id: 'house', name: 'Open House', map: 'cradle', tale: 'Word has spread. Find room for everyone.',
        goals: [{ t: 'lit', n: 9 }] }] },
    { name: 'Close quarters', note: 'Less time, less room, fewer ledges.', list: [
      { id: 'eight', name: 'Eight Turns', map: 'cradle', tale: 'The lamp oil lasts for eight turns and not one more.', rules: { turns: 8 },
        goals: [{ t: 'lit', n: 6 }, { t: 'score', n: 85 }] },
      { id: 'small', name: 'The Small Chamber', map: 'chamber', tale: 'Nineteen hexes. Every one of them has to earn its keep.',
        goals: [{ t: 'kinds', n: 4 }, { t: 'score', n: 70 }] },
      { id: 'rooms', name: 'Two Rooms', map: 'fault', tale: 'The two chambers have never met. A stone gecko has offered to sit at the crossing.', held: ['gecko'],
        goals: [{ t: 'link', name: 'both chambers', sides: [side('fault', h => h[0] < 0), side('fault', h => h[0] > 0)], n: 2 }, { t: 'lit', n: 6 }] },
      { id: 'islets', name: 'Three Islets', map: 'islets', tale: 'Three rocks with a drop between them. Leave none of them dark.',
        goals: [{ t: 'each', name: 'islet', sides: isles.map(keys), per: 3, n: 3 }] },
      { id: 'drop', name: 'Around the Drop', map: 'sinkhole', tale: 'One unbroken thread of light, round the edge of nothing.',
        goals: [{ t: 'web', n: 10 }, { t: 'kinds', n: 5 }] },
      { id: 'shelf', name: 'Short Shelf', map: 'gallery', tale: 'One ledge has already gone. Choose from the three that are left.', ledges: 3,
        goals: [{ t: 'kept', n: 3 }, { t: 'score', n: 110 }] }] },
    { name: 'Old works', note: 'Someone was here before you.', list: [
      { id: 'towers', name: 'Unfinished Towers', map: 'shoe', tale: 'Whoever raised these stems never came back to cap them.', bag: { stem: 14 },
        start: { '0,-3': stems(3), '3,-3': stems(2), '-3,0': stems(3), '3,0': stems(3), '-2,0': stems(2) },
        goals: [{ t: 'bare', max: 0 }, { t: 'caps', h: 4, n: 4 }, { t: 'lit', n: 7 }] },
      { id: 'wall', name: 'The Old Wall', map: 'cradle', tale: 'A low wall crosses the floor, all one height. Break its line and it will count again.',
        start: Object.fromEntries([-3, -2, -1, 0, 1, 2].map(q => [q + ',0', ['basalt']])),
        goals: [{ t: 'pillars', n: 6 }, { t: 'lit', on: 'basalt', n: 5 }] },
      { id: 'lanterns', name: 'Four Lanterns', map: 'cradle', tale: 'Four posts once marked the way out. Light them again.',
        goals: [{ t: 'at', of: 'cap', h: 3, keys: ['1,-3', '-2,-1', '2,0', '-2,2'], n: 4 }] },
      { id: 'mirror', name: 'The Mirror Pool', map: 'cradle', tale: 'The pool in the middle is very old and very still. Plant the shore.',
        start: { '0,0': ['spring'], '-1,0': ['spring'], '0,-1': ['spring'], '-1,1': ['spring'] },
        goals: [{ t: 'beside', of: 'cap', by: 'spring', n: 6 }, { t: 'lit', on: 'spring', n: 4 }] },
      { id: 'crown', name: 'The Amber Crown', map: 'sinkhole', tale: 'Three sockets of bare rock, cut to hold raised amber.', bag: { amber: 18 },
        goals: [{ t: 'at', of: 'amber', h: 2, keys: ['3,-3', '-3,0', '0,3'], n: 3 }, { t: 'lit', n: 8 }] },
      { id: 'friends', name: 'Three Old Friends', map: 'cradle', tale: 'An owlet, a stag and a heron have waited a long time. They ask for a lot.', held: ['owlet', 'stag', 'paleheron'],
        goals: [{ t: 'lit', of: 'owlet', n: 1 }, { t: 'lit', of: 'stag', n: 2 }, { t: 'lit', of: 'paleheron', n: 2 }] }] },
    { name: 'The restless cave', note: 'The floor has plans of its own.', list: [
      { id: 'water', name: 'Rising Water', map: 'cradle', tale: 'Every second turn another spring breaks through.', rules: { event: { kind: 'fall', m: 'spring', every: 2 } },
        goals: [{ t: 'cat', of: 'moss', n: 14 }, { t: 'lit', n: 8 }] },
      { id: 'rockfall', name: 'Rockfall', map: 'cradle', tale: 'The roof is letting go. Build around what lands.', rules: { event: { kind: 'fall', m: 'basalt', every: 2 } },
        goals: [{ t: 'caps', h: 3, n: 3 }, { t: 'lit', n: 8 }] },
      { id: 'overgrowth', name: 'Overgrowth', map: 'fault', tale: 'The moss does not wait for you. It takes a hex every turn.', rules: { event: { kind: 'fall', m: 'moss', every: 1 } },
        goals: [{ t: 'kinds', n: 5 }, { t: 'score', n: 100 }] },
      { id: 'loose', name: 'Loose Floor', map: 'cradle', tale: 'Bare hexes drop away. Whatever you build on will hold.', rules: { event: { kind: 'cave', every: 2 } },
        goals: [{ t: 'web', n: 9 }, { t: 'score', n: 110 }] },
      { id: 'dry', name: 'Dry Season', map: 'sinkhole', tale: 'There are only ten springs left in the whole cave.', bag: { spring: 10 },
        goals: [{ t: 'pools', n: 1 }, { t: 'lit', on: 'spring', n: 2 }] },
      { id: 'flame', name: 'Keep the Flame', map: 'gallery', tale: 'You came down without an ember. Leave with four.', embers: 0,
        goals: [{ t: 'embers', n: 4 }] }] },
    { name: 'The deep', note: 'For keepers who know the cave well.', list: [
      { id: 'pair', name: 'Two at a Time', map: 'cradle', tale: 'The path is narrow. Only two creatures can follow you.', rules: { hold: 2 },
        goals: [{ t: 'lit', n: 10 }, { t: 'score', n: 130 }] },
      { id: 'clean', name: 'Clean Hands', map: 'shoe', tale: 'Waste nothing, and leave nothing half done.', ledges: 3,
        goals: [{ t: 'dust', max: 0 }, { t: 'bare', max: 0 }, { t: 'score', n: 90 }] },
      { id: 'giants', name: 'Land of Giants', map: 'fork', tale: 'Grow them as tall as they go, and find someone to live up there.', held: ['owlet'], bag: { stem: 30 },
        goals: [{ t: 'caps', h: 4, n: 3 }, { t: 'lit', h: 3, n: 3 }] },
      { id: 'thread', name: 'The Long Thread', map: 'gallery', tale: 'Carry one thread of light from one end to the other.',
        goals: [{ t: 'link', name: 'both ends', sides: [side('gallery', h => h[0] + h[1] / 2 < -3), side('gallery', h => h[0] + h[1] / 2 > 2)], n: 2 }] },
      { id: 'everything', name: 'A Bit of Everything', map: 'fault', tale: 'No favourites tonight.',
        goals: [{ t: 'cats', per: 10, n: 5 }, { t: 'lit', n: 6 }] },
      { id: 'lastlamp', name: 'The Last Lamp', map: 'fork', tale: 'Three ledges, a failing floor, and one lamp still lit. Make it a good one.', ledges: 3, rules: { event: { kind: 'cave', every: 3 } },
        goals: [{ t: 'web', n: 6 }, { t: 'kinds', n: 5 }, { t: 'score', n: 100 }] }] }
  ];

  // Second and third star, and the deal, as found by tests/solve.js
  const TUNED = {
    pools: ['a', 120, 145], lamplighter: ['a', 120, 145], soft: ['a', 110, 130], steps: ['a', 90, 110], seams: ['a', 120, 145],
    house: ['a', 145, 180], eight: ['b', 90, 100], small: ['a', 90, 105], rooms: ['d', 140, 170], islets: ['c', 130, 155],
    drop: ['b', 115, 140], shelf: ['c', 115, 130], towers: ['a', 135, 165], wall: ['b', 125, 150], lanterns: ['c', 135, 165],
    mirror: ['b', 120, 145], crown: ['b', 115, 140], friends: ['c', 130, 155], water: ['a', 80, 100], rockfall: ['a', 110, 135],
    overgrowth: ['a', 110, 135], loose: ['c', 115, 130], dry: ['b', 100, 125], flame: ['c', 130, 160], pair: ['b', 135, 145],
    clean: ['b', 95, 105], giants: ['c', 115, 135], thread: ['d', 125, 155], everything: ['c', 130, 155], lastlamp: ['c', 105, 120]
  };
  const LIST = CHAPTERS.flatMap((ch, c) => ch.list.map(x => { const t = TUNED[x.id] || ['a', 100, 120]; return Object.assign(x, { map: MAPS[x.map], chapter: c, deal: t[0], marks: [t[1], t[2]] }); }));
  LIST.forEach((x, i) => { x.no = i + 1; });

  /* ---------- in words ---------- */
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], num = n => NUM[n] || String(n);
  const PLURAL = { spring: 'springs', moss: 'moss', basalt: 'basalt', stem: 'stems', cap: 'glowcaps', amber: 'amber' };
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`, nameOf = id => Cards.byId[id].name;
  function describe(g) {
    const n = g.n;
    switch (g.t) {
      case 'score': return `Score ${n}`;
      case 'cat': return `${n} points from ${PLURAL[g.of]}`;
      case 'cats': return `${g.per} points from each of the five scoring pieces`;
      case 'lit': return g.of ? (n === 1 ? `Settle the ${nameOf(g.of)}` : `Settle ${n} of the ${nameOf(g.of)}`) : `Settle ${count(n, 'creature', 'creatures')}${g.on ? ` on ${PLURAL[g.on]}` : ''}${g.h ? `, ${g.h} high or more` : ''}`;
      case 'kinds': return `Settle ${n} kinds of creature`;
      case 'kept': return `Finish ${count(n, 'creature card', 'creature cards')}`;
      case 'web': return `${n} creatures linked in one web`;
      case 'link': return `One web that reaches ${g.name}`;
      case 'each': return `${count(g.per, 'creature', 'creatures')} on every ${g.name}`;
      case 'caps': return `${count(n, 'glowcap', 'glowcaps')}, ${g.h} high${g.h < 4 ? ' or more' : ''}`;
      case 'pools': return n === 1 ? 'A pool of 4 springs' : `${n} separate pools of 4 springs`;
      case 'patch': return `${n} ${PLURAL[g.of]} in one patch`;
      case 'pillars': return `${n} basalt pillars that score`;
      case 'seams': return `${n} amber scoring ${g.per} or more`;
      case 'beside': return `${n} ${PLURAL[g.of]} beside ${PLURAL[g.by]}`;
      case 'at': return g.of === 'amber' ? 'Raised amber on every marked hex' : `A glowcap ${g.h} high or more on every marked hex`;
      case 'embers': return `Hold ${n} embers at the end`;
      case 'dust': return 'Drop nothing';
      case 'bare': return 'Leave no stem without a glowcap';
    }
    throw new Error('Unknown goal ' + g.t);
  }
  /** The rules a scenario changes, one sentence each. */
  function twists(x) {
    const out = [], r = x.rules || {}, e = r.event, when = e && (e.every === 1 ? 'every turn' : `every ${e.every === 2 ? 'second' : 'third'} turn`);
    if (r.turns) out.push(`The game ends after turn ${r.turns}.`);
    if (x.ledges) out.push(`There are only ${num(x.ledges)} ledges.`);
    if (r.hold) out.push(`You can follow only ${num(r.hold)} creatures at once.`);
    if (x.embers !== undefined) out.push(x.embers ? `You start with ${num(x.embers)} embers.` : 'You start with no ember.');
    if (e) out.push(e.kind === 'cave' ? `At the end of ${when}, the marked hex falls away if it is still bare. Build on it to keep it.` : `At the end of ${when}, ${e.m === 'spring' ? 'a spring rises' : e.m === 'moss' ? 'moss grows' : 'a basalt falls'} on the marked hex if it is still bare. Build on it first to stop that.`);
    if (x.start) out.push('Some hexes are already built on.');
    if (x.held) out.push(`You start with ${x.held.length === 1 ? 'the ' + nameOf(x.held[0]) : num(x.held.length) + ' creatures'} already following you.`);
    for (const m in x.bag || {}) { const usual = { spring: 24, moss: 21, basalt: 24, stem: 24, cap: 20, amber: 13 }[m]; out.push(`There ${m === 'moss' || m === 'basalt' || m === 'amber' ? 'is' : 'are'} ${x.bag[m] > usual ? 'more' : 'far fewer'} ${PLURAL[m]} than usual.`); }
    return out;
  }
  return { CHAPTERS, LIST, MAPS, describe, twists, byId: Object.fromEntries(LIST.map(x => [x.id, x])) };
});
