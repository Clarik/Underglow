/* Underglow: rules only. No drawing, no timers, no DOM, so it can be tested alone.
 * The state is plain JSON: copy it to undo, store it to save. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'));
  else root.UG = factory(root.UGCards);
})(typeof self !== 'undefined' ? self : this, function (Cards) {
  'use strict';
  const MATERIALS = ['spring', 'moss', 'basalt', 'stem', 'cap', 'amber'];
  const BAG = { spring: 24, moss: 21, basalt: 24, stem: 24, cap: 20, amber: 13 };
  const LEDGES = 4, CLUSTER = 3, MARKET = 4, HOLD = 4, END_OPEN = 2, EMBERS = 1, VERSION = 2;
  const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const POOL = [0, 0, 2, 5, 9], PILLAR = [0, 1, 4, 8], CAP = [0, 1, 3, 6, 10];

  const key = (q, r) => q + ',' + r;
  const unkey = k => k.split(',').map(Number);
  const top = h => h.stack[h.stack.length - 1];

  /* ---------- seeded randomness ---------- */
  function hash(str) {
    let h = 2166136261;
    for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = hash(seed);
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* ---------- setup ---------- */
  /** A scenario (see scenarios.js) changes the floor, the bag, the callers or the rules, and has goals in place of wishes. */
  function newGame(cavernId, seed, scenario) {
    const plot = scenario || {}, cavern = plot.map || Cards.CAVERNS.find(c => c.id === cavernId) || Cards.CAVERNS[0];
    const rand = rng((plot.id || cavern.id) + ':' + seed);
    const bag = [], amount = Object.assign({}, BAG, plot.bag), shelves = plot.ledges || LEDGES;
    for (const m of MATERIALS) for (let i = 0; i < amount[m]; i++) bag.push(m);
    shuffle(bag, rand);
    const friends = plot.held || [], deck = shuffle((plot.deck || Cards.CREATURES.map(c => c.id)).filter(id => !friends.includes(id)), rand);
    const hexes = {}, ruins = Object.assign({}, cavern.native, plot.start);
    for (const [q, r] of cavern.hexes) {
      const k = key(q, r);
      hexes[k] = { stack: (ruins[k] || []).slice(), light: null };
    }
    const s = {
      v: VERSION, cavern: cavern.id, seed: String(seed), hexes, bag, deck,
      ledges: [], market: [], held: [], done: [],
      hand: [], drafted: false, took: false, turn: 1, dust: 0, over: false,
      embers: EMBERS, propped: false, wishes: []
    };
    for (let i = 0; i < shelves; i++) s.ledges.push({ p: bag.splice(-CLUSTER), age: shelves - 1 - i });
    for (let i = 0; i < MARKET; i++) s.market.push(deck.pop() || null);
    if (scenario) return setUp(s, scenario, rand);
    for (const kind of ['build', 'creature']) {
      const list = Cards.WISHES.filter(w => w.kind === kind);
      s.wishes.push(list[Math.floor(rand() * list.length)].id);
    }
    return s;
  }
  const begin = (scenario, seed) => newGame(null, seed === undefined ? scenario.deal : seed, scenario);
  function setUp(s, plot, rand) {
    s.scenario = plot.id; s.goals = clone(plot.goals); s.marks = plot.marks.slice(); s.rules = clone(plot.rules || {});
    s.held = (plot.held || []).map(id => ({ id, n: 0 }));
    if (plot.embers !== undefined) s.embers = plot.embers;
    if (s.rules.event) { // hexes that a goal names are never struck
      const safe = s.goals.flatMap(g => g.keys || []);
      s.omens = shuffle(Object.keys(s.hexes).filter(k => !safe.includes(k)), rand); s.omen = nextOmen(s);
    }
    return s;
  }
  const hold = s => (s.rules && s.rules.hold) || HOLD;
  const lastTurn = s => !!(s.rules && s.rules.turns) && s.turn >= s.rules.turns;
  /** The hex that the cave will strike next, and the turn it happens. Only open hexes are ever marked. */
  function nextOmen(s) {
    for (let i = s.omens.length; i > 0; i--) {
      const k = s.omens.shift(); if (!s.hexes[k]) continue;
      s.omens.push(k); if (!s.hexes[k].stack.length) return { k, turn: s.turn + s.rules.event.every - 1 };
    }
    return null;
  }
  const struck = s => !!s.omen && s.turn >= s.omen.turn && !!s.hexes[s.omen.k] && !s.hexes[s.omen.k].stack.length;
  /** Bring a saved game up to date, or return null if it cannot be used. */
  function restore(s) {
    if (!s || typeof s !== 'object' || !s.hexes || !Array.isArray(s.ledges) || !Array.isArray(s.held)) return null;
    if (s.v === 1) Object.assign(s, { v: VERSION, embers: EMBERS, propped: false, wishes: newGame(s.cavern, s.seed).wishes });
    return s.v === VERSION && usable(s) ? s : null;
  }
  /** Saved games can be damaged, or come from a version with other pieces and creatures. */
  function usable(s) {
    const all = (list, test) => Array.isArray(list) && list.every(test), num = Number.isFinite, piece = m => MATERIALS.includes(m), known = id => !!Cards.byId[id], card = c => !!c && known(c.id) && num(c.n) && c.n >= 0 && c.n <= Cards.byId[c.id].pts.length;
    const floor = Object.keys(s.hexes), hex = k => { const h = s.hexes[k]; return /^-?\d+,-?\d+$/.test(k) && !!h && all(h.stack, piece) && h.stack.length <= 4 && (h.light === null || (known(h.light) && h.stack.length > 0)); };
    return floor.length > 0 && floor.every(hex) && s.ledges.length > 0 && s.ledges.every(l => l === null || (!!l && all(l.p, piece) && num(l.age))) && all(s.bag, piece) && all(s.hand, piece)
      && all(s.deck, known) && all(s.market, id => id === null || known(id)) && all(s.held, card) && all(s.done, card) && all(s.wishes, id => !!Cards.wishById[id]) && [s.turn, s.dust, s.embers].every(num)
      && (s.scenario ? all(s.goals, g => !!g && !!COUNT[g.t]) && all(s.marks, num) && !!s.rules : !s.goals && Cards.CAVERNS.some(c => c.id === s.cavern));
  }
  const clone = s => JSON.parse(JSON.stringify(s));

  /* ---------- placing ---------- */
  function canPlace(s, m, k) {
    const h = s.hexes[k];
    if (!h || h.light) return false;
    const n = h.stack.length;
    if (n === 0) return true;
    const t = top(h);
    if (m === 'basalt') return t === 'basalt' && n < 3;
    if (m === 'stem') return t === 'stem' && n < 3;
    if (m === 'cap') return t === 'stem';
    if (m === 'amber') return t === 'basalt' && n === 1;
    return false; // spring and moss need bare floor
  }
  const spotsFor = (s, m) => Object.keys(s.hexes).filter(k => canPlace(s, m, k));
  const openCount = s => Object.values(s.hexes).filter(h => !h.stack.length).length;

  const need = (ok, msg) => { if (!ok) throw new Error(msg); };

  function draft(s, i) {
    need(!s.over, 'The game is over.');
    need(!s.drafted, 'You already took a cluster this turn.');
    need(s.ledges[i], 'That ledge is empty.');
    s.hand = s.ledges[i].p.slice();
    s.ledges[i] = null;
    s.drafted = true;
  }
  function place(s, handIndex, k) {
    const m = s.hand[handIndex];
    need(m, 'No such piece in hand.');
    need(canPlace(s, m, k), 'That piece cannot go there.');
    s.hexes[k].stack.push(m);
    s.hand.splice(handIndex, 1);
    return m;
  }
  /** Drop a piece in the chasm: costs a point. */
  function dump(s, handIndex) {
    need(s.hand[handIndex], 'No such piece in hand.');
    s.dust++;
    return s.hand.splice(handIndex, 1)[0];
  }

  /* ---------- creatures ---------- */
  function takeCard(s, i) {
    need(!s.over, 'The game is over.');
    need(!s.took, 'You already called a creature this turn.');
    need(s.market[i], 'No creature there.');
    need(s.held.length < hold(s), `You can only follow ${['', 'one', 'two', 'three', 'four'][hold(s)]} creatures at once.`);
    s.held.push({ id: s.market[i], n: 0 });
    s.market[i] = null;
    s.took = true;
  }
  /** Stop following a creature. Any points it has earned stay; one that never settled goes back under the deck. */
  function letGo(s, i) {
    need(!s.over, 'The game is over.');
    need(s.held[i], 'No such creature.');
    const card = s.held.splice(i, 1)[0];
    if (card.n) s.done.push(card); else s.deck.unshift(card.id);
    return card;
  }

  /* ---------- embers: one is spent for each of these ---------- */
  const canProp = s => !s.over && s.embers > 0 && !s.propped;
  /** Nothing crumbles at the end of this turn. */
  function prop(s) {
    need(canProp(s), s.propped ? 'The ledges are already held.' : 'You have no ember to spend.');
    s.embers--; s.propped = true;
  }
  const canRecall = s => !s.over && s.embers > 0 && s.deck.length >= MARKET;
  /** Four new callers, and you may call again this turn. */
  function recall(s) {
    need(canRecall(s), s.embers > 0 ? 'No more creatures are waiting.' : 'You have no ember to spend.');
    const old = s.market.filter(Boolean);
    for (let i = 0; i < MARKET; i++) s.market[i] = s.deck.pop();
    s.deck.unshift(...old);
    s.embers--; s.took = false;
  }

  // All ways to turn or mirror a habitat, computed once per creature
  const orientCache = {};
  function orientations(id) {
    if (orientCache[id]) return orientCache[id];
    const seen = new Set(), out = [];
    for (let mirror = 0; mirror < 2; mirror++) for (let turn = 0; turn < 6; turn++) {
      const cells = Cards.byId[id].cells.map(c => {
        let q = c.q, r = c.r;
        if (mirror) [q, r] = [r, q];
        for (let t = 0; t < turn; t++) [q, r] = [-r, q + r];
        return { q, r, m: c.m, h: c.h };
      });
      const sig = cells.map(c => [c.q, c.r, c.m, c.h || 0].join('.')).sort().join('|');
      if (!seen.has(sig)) { seen.add(sig); out.push(cells); }
    }
    return (orientCache[id] = out);
  }
  const fits = (h, c) => !!h && h.stack.length > 0 && top(h) === c.m && (!c.h || h.stack.length === c.h);

  // The hexes each turn of a habitat covers from a given home. Never changes, so it is worked out once.
  const siteCache = {};
  function sites(id, k) {
    const c = siteCache[id] || (siteCache[id] = {});
    if (c[k]) return c[k];
    const [q, r] = unkey(k);
    return (c[k] = orientations(id).map(cells => cells.map(x => ({ k: key(q + x.q, r + x.r), m: x.m, h: x.h, piles: piles(x) }))));
  }
  /** Every hex where this creature could settle now: { home, cells }. */
  function habitats(s, id) {
    const out = [];
    for (const k of Object.keys(s.hexes)) {
      if (s.hexes[k].light) continue;
      for (const cells of sites(id, k)) {
        if (cells.every(c => fits(s.hexes[c.k], c))) {
          out.push({ home: k, cells: cells.map(c => c.k) });
          break;
        }
      }
    }
    return out;
  }
  // Every pile that would satisfy one cell of a habitat
  function piles(c) {
    const of = (m, n) => Array(n).fill(m);
    if (c.m === 'cap') return (c.h ? [c.h] : [1, 2, 3, 4]).map(h => of('stem', h - 1).concat('cap'));
    if (c.m === 'amber') return (c.h ? [c.h] : [1, 2]).map(h => of('basalt', h - 1).concat('amber'));
    return (c.h ? [c.h] : c.m === 'basalt' || c.m === 'stem' ? [1, 2, 3] : [1]).map(h => of(c.m, h));
  }
  /** Where this creature's habitat could still be built, nearest to finished first.
   *  Each plan: { home, missing, cells: [{ k, need: [materials still to add, in order] }] } */
  function plans(s, id) {
    const out = [];
    for (const k of Object.keys(s.hexes)) {
      if (s.hexes[k].light) continue;
      let best = null;
      for (const cells of sites(id, k)) {
        const plan = { home: k, missing: 0, begun: 0, cells: [] };
        for (const c of cells) {
          const at = c.k, h = s.hexes[at]; let need = null;
          if (h && fits(h, c)) need = [];
          else if (h && !h.light) for (const p of c.piles) {
            if (p.length > h.stack.length && h.stack.every((m, i) => m === p[i]) && (!need || p.length - h.stack.length < need.length)) need = p.slice(h.stack.length);
          }
          if (!need) { plan.missing = -1; break; }
          plan.missing += need.length; plan.begun += h.stack.length; plan.cells.push({ k: at, need });
        }
        if (plan.missing >= 0 && (!best || plan.missing < best.missing || (plan.missing === best.missing && plan.begun > best.begun))) best = plan;
      }
      if (best) out.push(best);
    }
    return out.sort((a, b) => a.missing - b.missing || b.begun - a.begun);
  }
  function settle(s, heldIndex, k) {
    need(!s.over, 'The game is over.');
    const card = s.held[heldIndex];
    need(card, 'No such creature.');
    const spot = habitats(s, card.id).find(x => x.home === k);
    need(spot, 'The habitat is not right there.');
    s.hexes[k].light = card.id;
    card.n++;
    const full = card.n >= Cards.byId[card.id].pts.length;
    if (full) { s.done.push(s.held.splice(heldIndex, 1)[0]); s.embers++; }
    return { spot, full };
  }

  /* ---------- end of turn ---------- */
  /** The ledge that will crumble if the turn ended now (skipIndex = the one being taken). */
  function crumbling(s, skipIndex) {
    let best = -1;
    s.ledges.forEach((l, i) => {
      if (l && i !== skipIndex && (best < 0 || l.age > s.ledges[best].age)) best = i;
    });
    return best;
  }
  /** Would ending the turn now end the game? */
  const spent = s => openCount(s) <= END_OPEN || s.bag.length < CLUSTER * 2 || lastTurn(s);
  const finishing = s => spent(s) || (struck(s) && openCount(s) - 1 <= END_OPEN);
  function endTurn(s) {
    need(!s.over, 'The game is over.');
    need(s.drafted, 'Take a cluster first.');
    need(!s.hand.length, 'Place your pieces first.');
    const ev = { crumbled: s.propped ? -1 : crumbling(s), held: s.propped, lost: null, refilled: [], arrived: -1, over: false, why: '' };
    if (ev.crumbled >= 0) { ev.lost = s.ledges[ev.crumbled].p; s.ledges[ev.crumbled] = null; }
    // The cave moves only if the game is still going. A covered hex is safe.
    if (!spent(s) && s.omen && s.turn >= s.omen.turn) {
      const { k } = s.omen, { kind, m } = s.rules.event; ev.event = { kind, m, k, hit: struck(s) };
      if (ev.event.hit) { if (kind === 'cave') delete s.hexes[k]; else s.hexes[k].stack.push(m); }
      s.omen = null;
    }
    if (spent(s)) {
      s.over = ev.over = true; s.omen = null;
      ev.why = openCount(s) <= END_OPEN ? 'floor' : lastTurn(s) ? 'turns' : 'bag';
      return ev;
    }
    for (const l of s.ledges) if (l) l.age++;
    s.ledges.forEach((l, i) => {
      if (!l) { s.ledges[i] = { p: s.bag.splice(-CLUSTER), age: ev.refilled.length ? 0 : 0.5 }; ev.refilled.push(i); }
    });
    const gap = s.market.indexOf(null);
    if (gap >= 0 && s.deck.length) { s.market[gap] = s.deck.pop(); ev.arrived = gap; }
    s.turn++; s.drafted = false; s.took = false; s.propped = false;
    if (s.omens && !s.omen) s.omen = nextOmen(s);
    return ev;
  }

  /* ---------- scoring ---------- */
  function neighbours(s, k) {
    const [q, r] = unkey(k), out = [];
    for (const d of DIRS) { const n = key(q + d[0], r + d[1]); if (s.hexes[n]) out.push(n); }
    return out;
  }
  function groups(s, test) {
    const seen = new Set(), out = [];
    for (const k of Object.keys(s.hexes)) {
      if (seen.has(k) || !test(s.hexes[k])) continue;
      const g = [], todo = [k]; seen.add(k);
      while (todo.length) {
        const x = todo.pop(); g.push(x);
        for (const n of neighbours(s, x)) if (!seen.has(n) && test(s.hexes[n])) { seen.add(n); todo.push(n); }
      }
      out.push(g);
    }
    return out;
  }
  /** How far along a wish is: { id, now, goal, pts, met, keys } */
  function wish(s, id, base) {
    const w = Cards.wishById[id], keys = Object.keys(s.hexes), parts = base || baseParts(s), tall = k => s.hexes[k].stack.length;
    const scoring = (cat, min) => parts.filter(p => p.cat === cat && p.pts >= min).map(p => p.keys[0]);
    const lit = keys.filter(k => s.hexes[k].light), caps = keys.filter(k => top(s.hexes[k]) === 'cap');
    let hit = [], now = 0;
    if (id === 'pools') { const g = groups(s, h => top(h) === 'spring').filter(x => x.length >= 4); hit = g.flat(); now = g.length; }
    else if (id === 'canopy') hit = caps.filter(k => tall(k) >= 3);
    else if (id === 'giants') hit = caps.filter(k => tall(k) === 4);
    else if (id === 'skyline') { hit = scoring('basalt', 1); now = new Set(hit.map(tall)).size; }
    else if (id === 'pillars') hit = scoring('basalt', 1);
    else if (id === 'carpet') hit = groups(s, h => top(h) === 'moss').sort((a, b) => b.length - a.length)[0] || [];
    else if (id === 'seams') hit = scoring('amber', 4);
    else if (id === 'shore') hit = caps.filter(k => neighbours(s, k).some(n => top(s.hexes[n]) === 'spring'));
    else if (id === 'crowd') hit = lit;
    else if (id === 'thread') hit = groups(s, h => !!h.light).sort((a, b) => b.length - a.length)[0] || [];
    else if (id === 'kinds') { hit = lit; now = new Set(lit.map(k => s.hexes[k].light)).size; }
    else if (id === 'kept') { const f = s.done.filter(c => c.n >= Cards.byId[c.id].pts.length).map(c => c.id); hit = lit.filter(k => f.includes(s.hexes[k].light)); now = f.length; }
    else if (id === 'heights') hit = lit.filter(k => tall(k) >= 3);
    if (!['pools', 'skyline', 'kinds', 'kept'].includes(id)) now = hit.length;
    return { id, now: Math.min(now, w.goal), goal: w.goal, pts: w.pts, met: now >= w.goal, keys: hit };
  }
  const cardPoints = c => (c.n ? Cards.byId[c.id].pts[c.n - 1] : 0);

  function baseParts(s) {
    const parts = [], add = (cat, keys, pts) => parts.push({ cat, keys, pts });
    for (const g of groups(s, h => top(h) === 'spring')) add('spring', g, POOL[Math.min(g.length, 4)]);
    for (const k of Object.keys(s.hexes)) {
      const h = s.hexes[k], t = top(h), n = h.stack.length, near = neighbours(s, k);
      if (t === 'moss') add('moss', [k], near.some(x => top(s.hexes[x]) === 'spring') ? 2 : 1);
      if (t === 'basalt') {
        const twin = near.some(x => top(s.hexes[x]) === 'basalt' && s.hexes[x].stack.length === n);
        add('basalt', [k], twin ? 0 : PILLAR[n]);
      }
      if (t === 'cap') add('cap', [k], CAP[n]);
      if (t === 'amber') {
        const kinds = new Set(near.map(x => top(s.hexes[x])).filter(m => m && m !== 'amber'));
        add('amber', [k], kinds.size + (n === 2 ? 2 : 0));
      }
    }
    for (const c of s.done.concat(s.held)) if (c.n) {
      add('creatures', Object.keys(s.hexes).filter(k => s.hexes[k].light === c.id), cardPoints(c));
    }
    const web = groups(s, h => !!h.light).sort((a, b) => b.length - a.length)[0];
    if (web && web.length > 1) add('web', web, web.length);
    if (s.dust) add('dust', [], -s.dust);
    return parts;
  }
  /** Score now. parts lists what earned each amount, so the UI can show it. */
  function score(s) {
    const parts = baseParts(s);
    for (const w of s.wishes.map(id => wish(s, id, parts))) if (w.met) parts.push({ cat: 'wishes', keys: w.keys, pts: w.pts, id: w.id });
    const by = { spring: 0, moss: 0, basalt: 0, cap: 0, amber: 0, creatures: 0, web: 0, wishes: 0, dust: 0 };
    for (const p of parts) by[p.cat] += p.pts;
    return { total: Object.values(by).reduce((a, b) => a + b, 0), by, parts };
  }
  /* ---------- scenario goals ---------- */
  const FLOOR = ['spring', 'moss', 'basalt', 'cap', 'amber'];
  // Each returns the hexes that count, or { now, keys } when the hexes are not what is counted
  const COUNT = {
    score: (s, g, x) => ({ now: x.sum(() => true), keys: [] }),
    cat: (s, g, x) => ({ now: x.sum(p => p.cat === g.of), keys: x.parts.filter(p => p.cat === g.of && p.pts > 0).flatMap(p => p.keys) }),
    cats: (s, g, x) => { const good = FLOOR.filter(c => x.sum(p => p.cat === c) >= g.per); return { now: good.length, keys: x.parts.filter(p => good.includes(p.cat) && p.pts > 0).flatMap(p => p.keys) }; },
    lit: (s, g, x) => x.lit.filter(k => (!g.of || s.hexes[k].light === g.of) && (!g.on || top(s.hexes[k]) === g.on) && (!g.h || x.tall(k) >= g.h)),
    kinds: (s, g, x) => ({ now: new Set(x.lit.map(k => s.hexes[k].light)).size, keys: x.lit }),
    kept: (s, g, x) => { const f = s.done.filter(c => c.n >= Cards.byId[c.id].pts.length).map(c => c.id); return { now: f.length, keys: x.lit.filter(k => f.includes(s.hexes[k].light)) }; },
    web: s => groups(s, h => !!h.light).sort((a, b) => b.length - a.length)[0] || [],
    link: (s, g) => { const touch = w => g.sides.filter(side => side.some(k => w.includes(k))).length, w = groups(s, h => !!h.light).sort((a, b) => touch(b) - touch(a) || b.length - a.length)[0]; return { now: w ? touch(w) : 0, keys: w || [] }; },
    each: (s, g, x) => { const good = g.sides.filter(side => side.filter(k => x.lit.includes(k)).length >= g.per); return { now: good.length, keys: x.lit }; },
    caps: (s, g, x) => x.is('cap').filter(k => x.tall(k) >= g.h),
    pools: s => { const p = groups(s, h => top(h) === 'spring').filter(w => w.length >= 4); return { now: p.length, keys: p.flat() }; },
    patch: (s, g) => groups(s, h => top(h) === g.of).sort((a, b) => b.length - a.length)[0] || [],
    pillars: (s, g, x) => x.parts.filter(p => p.cat === 'basalt' && p.pts > 0 && x.tall(p.keys[0]) >= (g.h || 1)).map(p => p.keys[0]),
    seams: (s, g, x) => x.parts.filter(p => p.cat === 'amber' && p.pts >= g.per).map(p => p.keys[0]),
    beside: (s, g, x) => x.is(g.of).filter(k => neighbours(s, k).some(n => top(s.hexes[n]) === g.by)),
    at: (s, g, x) => g.keys.filter(k => s.hexes[k] && (g.of ? top(s.hexes[k]) === g.of && x.tall(k) >= (g.h || 1) : !!s.hexes[k].light)),
    embers: s => ({ now: s.embers, keys: [] }),
    dust: s => ({ now: s.dust, keys: [] }),
    bare: (s, g, x) => x.is('stem')
  };
  /** How far along a goal is: { now, goal, met, limit, keys }. A goal with max is a limit to stay within. */
  function goal(s, g, base) {
    const parts = base || baseParts(s), all = Object.keys(s.hexes), x = {
      parts, tall: k => s.hexes[k].stack.length, lit: all.filter(k => s.hexes[k].light), is: m => all.filter(k => top(s.hexes[k]) === m),
      sum: test => parts.reduce((a, p) => a + (test(p) ? p.pts : 0), 0)
    };
    const r = COUNT[g.t](s, g, x), keys = Array.isArray(r) ? r : r.keys, now = Array.isArray(r) ? r.length : r.now, limit = g.max !== undefined;
    return { now, goal: limit ? g.max : g.n, met: limit ? now <= g.max : now >= g.n, limit, keys };
  }
  const goals = (s, base) => { const parts = base || baseParts(s); return (s.goals || []).map(g => goal(s, g, parts)); };

  const starsAt = (cavernId, total) => Cards.CAVERNS.find(x => x.id === cavernId).stars.filter(x => total >= x).length;
  /** In a scenario the first star is for meeting every goal, and the others for points on top of that. */
  function stars(s) {
    if (!s.goals) return starsAt(s.cavern, score(s).total);
    const sc = score(s); return goals(s).every(g => g.met) ? 1 + s.marks.filter(x => sc.total >= x).length : 0;
  }

  return {
    MATERIALS, BAG, LEDGES, CLUSTER, MARKET, HOLD, END_OPEN, DIRS, POOL, PILLAR, CAP,
    key, unkey, top, rng, newGame, begin, hold, lastTurn, clone, canPlace, spotsFor, openCount, draft, place, dump,
    restore, takeCard, letGo, canProp, prop, canRecall, recall, orientations, sites, habitats, plans, settle,
    crumbling, finishing, endTurn, neighbours, wish, goal, goals, score, cardPoints, stars, starsAt
  };
});
