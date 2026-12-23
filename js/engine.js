/* Underglow: rules only. No drawing, no timers, no DOM, so it can be tested alone.
 * The state is plain JSON: copy it to undo, store it to save. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'));
  else root.UG = factory(root.UGCards);
})(typeof self !== 'undefined' ? self : this, function (Cards) {
  'use strict';
  const MATERIALS = ['spring', 'moss', 'basalt', 'stem', 'cap', 'amber'];
  const BAG = { spring: 24, moss: 21, basalt: 24, stem: 24, cap: 20, amber: 13 };
  const LEDGES = 4, CLUSTER = 3, MARKET = 4, HOLD = 4, END_OPEN = 2;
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
  function newGame(cavernId, seed) {
    const cavern = Cards.CAVERNS.find(c => c.id === cavernId) || Cards.CAVERNS[0];
    const rand = rng(cavern.id + ':' + seed);
    const bag = [];
    for (const m of MATERIALS) for (let i = 0; i < BAG[m]; i++) bag.push(m);
    shuffle(bag, rand);
    const deck = shuffle(Cards.CREATURES.map(c => c.id), rand);
    const hexes = {};
    for (const [q, r] of cavern.hexes) {
      const k = key(q, r);
      hexes[k] = { stack: (cavern.native[k] || []).slice(), light: null };
    }
    const s = {
      v: 1, cavern: cavern.id, seed: String(seed), hexes, bag, deck,
      ledges: [], market: [], held: [], done: [],
      hand: [], drafted: false, took: false, turn: 1, dust: 0, over: false
    };
    for (let i = 0; i < LEDGES; i++) s.ledges.push({ p: bag.splice(-CLUSTER), age: LEDGES - 1 - i });
    for (let i = 0; i < MARKET; i++) s.market.push(deck.pop());
    return s;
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
    need(s.held.length < HOLD, 'You can only follow four creatures at once.');
    s.held.push({ id: s.market[i], n: 0 });
    s.market[i] = null;
    s.took = true;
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

  /** Every hex where this creature could settle now: { home, cells }. */
  function habitats(s, id) {
    const out = [];
    for (const k of Object.keys(s.hexes)) {
      if (s.hexes[k].light) continue;
      const [q, r] = unkey(k);
      for (const cells of orientations(id)) {
        if (cells.every(c => fits(s.hexes[key(q + c.q, r + c.r)], c))) {
          out.push({ home: k, cells: cells.map(c => key(q + c.q, r + c.r)) });
          break;
        }
      }
    }
    return out;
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
    if (full) s.done.push(s.held.splice(heldIndex, 1)[0]);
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
  function endTurn(s) {
    need(!s.over, 'The game is over.');
    need(s.drafted, 'Take a cluster first.');
    need(!s.hand.length, 'Place your pieces first.');
    const ev = { crumbled: crumbling(s), lost: null, refilled: [], arrived: -1, over: false, why: '' };
    ev.lost = s.ledges[ev.crumbled].p;
    s.ledges[ev.crumbled] = null;
    const floorFull = openCount(s) <= END_OPEN, bagOut = s.bag.length < CLUSTER * 2;
    if (floorFull || bagOut) {
      s.over = ev.over = true;
      ev.why = floorFull ? 'floor' : 'bag';
      return ev;
    }
    for (const l of s.ledges) if (l) l.age++;
    s.ledges.forEach((l, i) => {
      if (!l) { s.ledges[i] = { p: s.bag.splice(-CLUSTER), age: ev.refilled.length ? 0 : 0.5 }; ev.refilled.push(i); }
    });
    const gap = s.market.indexOf(null);
    if (gap >= 0 && s.deck.length) { s.market[gap] = s.deck.pop(); ev.arrived = gap; }
    s.turn++; s.drafted = false; s.took = false;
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
  const cardPoints = c => (c.n ? Cards.byId[c.id].pts[c.n - 1] : 0);

  /** Score now. parts lists what earned each amount, so the UI can show it. */
  function score(s) {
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
    const by = { spring: 0, moss: 0, basalt: 0, cap: 0, amber: 0, creatures: 0, web: 0, dust: 0 };
    for (const p of parts) by[p.cat] += p.pts;
    return { total: Object.values(by).reduce((a, b) => a + b, 0), by, parts };
  }
  function stars(s) {
    const c = Cards.CAVERNS.find(x => x.id === s.cavern), t = score(s).total;
    return c.stars.filter(x => t >= x).length;
  }

  return {
    MATERIALS, BAG, LEDGES, CLUSTER, MARKET, HOLD, END_OPEN, DIRS, POOL, PILLAR, CAP,
    key, unkey, top, rng, newGame, clone, canPlace, spotsFor, openCount, draft, place, dump,
    takeCard, orientations, habitats, settle, crumbling, endTurn, neighbours, score, cardPoints, stars
  };
});
