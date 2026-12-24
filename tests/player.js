/* A player for tests: it can follow a written line of moves, or think one step ahead by itself.
 * Moves: d2 take ledge 2, p1:0,3 place piece 1, x0 drop piece 0, c1 call card 1, l0 let go of card 0,
 * s0:1,1 settle card 0, h hold the ledges, r new callers, e end the turn. */
const UG = require('../js/engine.js'), Cards = require('../js/cards.js');

function act(s, move) {
  const n = Number(move[1]), k = move.split(':')[1];
  switch (move[0]) {
    case 'd': UG.draft(s, n); break; case 'p': UG.place(s, n, k); break; case 'x': UG.dump(s, n); break;
    case 'c': UG.takeCard(s, n); break; case 'l': UG.letGo(s, n); break; case 's': UG.settle(s, n, k); break;
    case 'h': UG.prop(s); break; case 'r': UG.recall(s); break; case 'e': return UG.endTurn(s);
    default: throw new Error('Unknown move ' + move);
  }
}
const follow = (s, line) => { for (const m of line) act(s, m); return s; };

/* ---------- judging a position ---------- */
const CODE = { spring: 'w', moss: 'm', basalt: 'b', stem: 't', cap: 'c', amber: 'a' }, code = stack => { let c = ''; for (const m of stack) c += CODE[m]; return c; };
const lacks = new Map();
/** Pieces still needed to turn a pile into one that fits a cell, or 99 if it cannot be done. */
function lack(c, pile) {
  const id = c.m + (c.h || 0) + pile; let v = lacks.get(id); if (v !== undefined) return v;
  const done = c.piles.map(code), t = pile[pile.length - 1]; v = pile && t === CODE[c.m] && (!c.h || pile.length === c.h) ? 0 : 99;
  if (v) for (const p of done) if (p.length > pile.length && p.startsWith(pile)) v = Math.min(v, p.length - pile.length);
  lacks.set(id, v); return v;
}
const size = Object.fromEntries(Cards.CREATURES.map(c => [c.id, c.cells.reduce((n, x) => n + (x.h || 1), 0)]));
/** The same number as plans(s, id)[0].missing, without the details. -1 when there is no room. */
function nearest(s, id, piles) {
  let best = 99;
  for (const k in s.hexes) {
    if (s.hexes[k].light) continue;
    for (const cells of UG.sites(id, k)) {
      let sum = 0;
      for (const c of cells) { const h = s.hexes[c.k]; if (!h) { sum = 99; break; } const v = lack(c, piles[c.k]); if (v && h.light) { sum = 99; break; } sum += v; if (sum >= best) break; }
      if (sum < best) { best = sum; if (!best) return 0; }
    }
  }
  return best === 99 ? -1 : best;
}
const pilesOf = s => { const out = {}; for (const k in s.hexes) out[k] = code(s.hexes[k].stack); return out; };
const promise = (s, id, piles = pilesOf(s)) => { const n = nearest(s, id, piles); return n < 0 ? 0 : Math.max(.1, 1 - n / size[id]); };
const potential = h => { if (h.light) return 0; const t = UG.top(h), n = h.stack.length; return t === 'stem' ? [0, 1.2, 2.6, 4][n] : t === 'basalt' ? [0, 1, 1.2, 0][n] : 0; };
const spans = {};
/** Fewest hexes still to be lit on any path of light between two sides. */
function gap(s, [from, to]) {
  const cost = {}, end = new Set(to); let ring = from.filter(k => s.hexes[k]), n = 0, wait = [];
  for (const k of ring) if (!s.hexes[k].light) wait.push(k); ring = ring.filter(k => s.hexes[k].light);
  for (; n < 30; n++, ring = wait, wait = []) while (ring.length) { const k = ring.pop(); if (k in cost) continue; cost[k] = n; if (end.has(k)) return n; for (const x of UG.neighbours(s, k)) if (!(x in cost)) (s.hexes[x].light ? ring : wait).push(x); }
  return n;
}

/** From 0 to 1, how close a goal is. Counts half-built things too, so there is always a slope to climb. */
function lean(s, g, r, sc, piles, late) {
  if (r.limit) return r.met ? 1 : g.t === 'bare' ? 1 - Math.min(1, (r.now - g.max) * .3) * late : -2;
  if (r.met) return 1;
  const part = Math.min(1, r.now / r.goal), left = r.goal - r.now, more = (list, w = .8) => list.sort((a, b) => b - a).slice(0, left).reduce((a, b) => a + b, 0) * w / r.goal;
  const tops = m => Object.keys(s.hexes).filter(k => UG.top(s.hexes[k]) === m && !s.hexes[k].light);
  switch (g.t) {
    case 'at': return part + more(g.keys.filter(k => !r.keys.includes(k)).map(k => { if (!g.of) return s.hexes[k].stack.length ? .5 : 0; const h = g.h || 1, under = g.of === 'cap' ? 't' : 'b', p = piles[k]; return p === '' ? .1 : /^t+$/.test(p) && under === 't' ? Math.min(.8, .1 + .7 * p.length / (h - 1 || 1)) : p === 'b' && under === 'b' ? .7 : -1; }), 1);
    case 'caps': return part + more(tops('stem').map(k => s.hexes[k].stack.length / Math.max(1, g.h - 1)).map(x => Math.min(1, x) * .7));
    case 'pools': { const p = []; const seen = new Set(); for (const k of tops('spring').concat(Object.keys(s.hexes).filter(k => s.hexes[k].light && UG.top(s.hexes[k]) === 'spring'))) if (!seen.has(k)) { const todo = [k]; seen.add(k); let n = 0; while (todo.length) { const x = todo.pop(); n++; for (const y of UG.neighbours(s, x)) if (!seen.has(y) && UG.top(s.hexes[y]) === 'spring') { seen.add(y); todo.push(y); } } if (n < 4) p.push(n / 4); } return part + more(p, .8); }
    case 'lit': return part + (g.of ? .8 * promise(s, g.of, piles) / r.goal : 0);
    case 'cats': return ['spring', 'moss', 'basalt', 'cap', 'amber'].reduce((a, c) => a + Math.min(1, sc.by[c] / g.per), 0) / g.n;
    case 'seams': return part + more(sc.parts.filter(p => p.cat === 'amber' && p.pts < g.per).map(p => p.pts / g.per), .7);
    case 'each': return g.sides.reduce((a, side) => a + Math.min(g.per, side.filter(k => s.hexes[k] && s.hexes[k].light).length) / g.per, 0) / g.n;
    case 'link': { const far = spans[s.scenario] || (spans[s.scenario] = gap({ hexes: Object.fromEntries(Object.keys(s.hexes).map(k => [k, { stack: [], light: null }])) }, g.sides)); return .9 * (1 - gap(s, g.sides) / far); }
    default: return part;
  }
}
/** mind: { goal, card, wild } how much goals, unfinished cards and chance matter. */
function value(s, mind) {
  const sc = UG.score(s), piles = pilesOf(s); let v = sc.total;
  for (const k in s.hexes) v += potential(s.hexes[k]);
  for (const c of s.held) { const pts = Cards.byId[c.id].pts, next = pts[c.n] - (c.n ? pts[c.n - 1] : 0); v += next * mind.card * promise(s, c.id, piles) ** 2; }
  for (const id of s.wishes) { const w = UG.wish(s, id, sc.parts); if (!w.met) v += w.pts * .6 * (w.now / w.goal) ** 2; }
  if (s.goals) { const late = Math.min(1, 6 / Math.max(1, UG.openCount(s) - 2)); UG.goals(s, sc.parts).forEach((r, i) => { const g = s.goals[i], w = g.t === 'score' ? .3 : 1; v += mind.goal * w * lean(s, g, r, sc, piles, late) + (r.met ? mind.goal * .35 * w : 0); }); }
  return v;
}

/* ---------- playing ---------- */
function play(s, mind = { goal: 30, card: .75, wild: 0 }, rand = Math.random) {
  const line = [], fuzz = () => mind.wild * rand(), wants = new Set((s.goals || []).filter(g => g.t === 'lit' && g.of).map(g => g.of)), thrift = (s.goals || []).some(g => g.t === 'embers');
  const go = (st, log, m) => { act(st, m); log.push(m); };
  const settleAll = (st, log) => {
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < st.held.length; i++) {
        const spots = UG.habitats(st, st.held[i].id); if (!spots.length) continue;
        const home = spots.map(x => { const c = UG.clone(st); UG.settle(c, i, x.home); return [value(c, mind), x.home]; }).sort((a, b) => b[0] - a[0])[0][1];
        go(st, log, `s${i}:${home}`); again = true; break;
      }
    }
  };
  const placeAll = (st, log) => {
    while (st.hand.length) {
      let best = null; const tried = new Set();
      st.hand.forEach((m, i) => { if (tried.has(m)) return; tried.add(m); for (const k of UG.spotsFor(st, m)) { st.hexes[k].stack.push(m); const v = value(st, mind) + fuzz(); st.hexes[k].stack.pop(); if (!best || v > best.v) best = { v, m: `p${i}:${k}` }; } });
      go(st, log, best ? best.m : 'x0'); settleAll(st, log);
    }
  };
  while (!s.over) {
    const worth = c => promise(s, c.id) * (Cards.byId[c.id].pts[c.n] - (c.n ? Cards.byId[c.id].pts[c.n - 1] : 0)) + (wants.has(c.id) && promise(s, c.id) ? 50 : 0);
    if (s.held.length === UG.hold(s) && s.market.some(Boolean)) { const dead = s.held.map((c, i) => [worth(c), i]).sort((a, b) => a[0] - b[0])[0]; if (dead[0] < 1.2 + fuzz() * .4) go(s, line, 'l' + dead[1]); }
    if (!thrift && UG.canRecall(s) && s.turn > 2 && s.held.length < UG.hold(s) && s.market.every(id => !id || promise(s, id) < .5)) go(s, line, 'r');
    if (s.held.length < UG.hold(s)) { const pick = s.market.map((id, i) => (id ? [promise(s, id) * 4 + Cards.byId[id].pts[0] * .3 + fuzz() + (wants.has(id) ? 50 : 0), i] : [-1, i])).sort((a, b) => b[0] - a[0])[0]; if (pick && pick[0] >= 0) go(s, line, 'c' + pick[1]); }
    settleAll(s, line);
    let best = null;
    s.ledges.forEach((l, i) => { if (!l) return; const c = UG.clone(s), log = []; go(c, log, 'd' + i); placeAll(c, log); const v = value(c, mind) + fuzz(); if (!best || v > best.v) best = { v, c, log }; });
    s = best.c; line.push(...best.log); go(s, line, 'e');
  }
  return { s, line };
}
module.exports = { act, follow, play, value, promise, nearest, pilesOf };
