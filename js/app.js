/* Underglow: joins the rules, the scene and the page. */
(function () {
  'use strict';
  const UG = window.UG, Cards = window.UGCards, Art = window.UGArt, Draw = window.UGDraw, Scene = window.UGScene, Sound = window.UGAudio, Panels = window.UGPanels, Plots = window.UGScenarios;
  const { store, opts } = Panels, { NAMES, icon, starsHtml, flame, lantern } = Draw, $ = id => document.getElementById(id);
  const RULE = {
    spring: 'Springs need bare floor.', moss: 'Moss needs bare floor.', basalt: 'Basalt goes on bare floor or on basalt, three high at most.',
    stem: 'Stems go on bare floor or on a stem, three high at most.', cap: 'Glowcaps go on bare floor or on top of stems.', amber: 'Amber goes on bare floor or on a single basalt.'
  };
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let S = null, past = [], sel = -1, choosing = -1, busy = false, inMenu = true, tab = 'market', cursor = -1, shown = 0, hoverLedge = -1;
  let pin = null, hoverCard = null, armed = false, results = false, wished = new Set(), autoTimer = 0, late = false, omenText = '', tookBack = false; // late: the cave has struck but the page has not shown it yet
  const plotOf = s => (s.scenario ? Plots.byId[s.scenario] : null), titleOf = s => (plotOf(s) || cavernOf(s)).name, NUM = ['no', 'one', 'two', 'three', 'four'];
  const nameOf = id => Cards.byId[id].name, cavernOf = s => Cards.CAVERNS.find(c => c.id === s.cavern), phoneQuery = matchMedia('(max-width: 900px) and (min-height: 561px), (max-width: 599px)'), phone = () => phoneQuery.matches; // the same condition as in style.css
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`, readyCards = () => S.held.filter(c => UG.habitats(S, c.id).length);
  const free = () => !!S && !inMenu && !busy && !S.over;

  /* ---------- cards ---------- */
  function card(id, n, extra) {
    const c = Cards.byId[id], el = document.createElement('div');
    el.className = 'card ' + (extra || ''); el.style.setProperty('--glow', Art.glow(id)); el.dataset.id = id; el.dataset.n = n;
    el.innerHTML = `<button class="body"><span class="art">${Art.svg(id)}</span><span class="habitat">${Draw.habitat(id)}</span><span class="foot"><span class="name">${c.name}</span><span class="pips">${c.pts.map((p, i) => `<span class="pip${i < n ? ' on' : i === n ? ' next' : ''}">${p}</span>`).join('')}</span></span></button>`;
    el.firstChild.setAttribute('aria-label', `${c.name}. ${Draw.describe(id)}. Points: ${c.pts.join(', ')}. ${n} settled.`);
    const show = () => { if (hoverCard !== id) { hoverCard = id; hints(); } }, hide = () => { if (hoverCard === id) { hoverCard = null; hints(); } };
    el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') show(); }); el.addEventListener('pointerleave', hide);
    el.addEventListener('focusin', () => { if (el.firstChild.matches(':focus-visible')) show(); }); el.addEventListener('focusout', hide);
    return el;
  }
  const enterCard = (id, n) => { const el = card(id, 0, 'enter'); el.style.animationDelay = n * 70 + 'ms'; return el; };
  const sigs = new WeakMap();
  function fill(list, i, sig, make) {
    const old = list.children[i]; if (old && sigs.get(old) === sig) return old;
    const el = make(); sigs.set(el, sig); if (old) { if (old.dataset.id === hoverCard) hoverCard = null; old.replaceWith(el); } else list.append(el); return el;
  }
  const slot = text => { const d = document.createElement('div'); d.className = 'slot'; d.textContent = text; return d; };
  const spots = () => { const out = {}; for (const e of $('held').querySelectorAll('.card')) out[e.dataset.id] = { e, r: e.getBoundingClientRect(), n: +e.dataset.n }; return out; };
  /** Followed cards slide to their new places, cards that leave fade away, and a newly lit number jumps. */
  function glide(old) {
    if (calmQuery.matches) return; const now = spots(), soft = 'cubic-bezier(.2,.9,.25,1)';
    for (const id in now) {
      const a = old[id], b = now[id]; if (!a) continue; const dx = a.r.left - b.r.left, dy = a.r.top - b.r.top;
      if (a.r.width && b.r.width && Math.abs(dx) + Math.abs(dy) > 2) b.e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: soft });
      if (b.n > a.n) [...b.e.querySelectorAll('.pip.on')].pop().animate([{ transform: 'scale(1)' }, { transform: 'scale(1.9)', offset: .3 }, { transform: 'scale(1)' }], { duration: 620, delay: 180, easing: 'ease-out' });
    }
    for (const id in old) if (!now[id] && old[id].r.width) {
      const { e, r } = old[id], g = e.cloneNode(true); g.classList.remove('ready', 'enter', 'choosing'); g.classList.add('flying'); g.inert = true; Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.append(g);
      g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(26px,-12px) scale(.94)', opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => g.remove());
    }
  }
  /** For buttons where the second half of a double click would do something else, or spend something more. */
  const once = fn => e => { if (e.detail < 2) fn(); };
  let heldSig = '';
  function renderCards(quiet) {
    const m = $('market').querySelector('.list'), h = $('held').querySelector('.list'), sig = S.held.map(c => c.id + c.n).join(), old = !quiet && sig !== heldSig ? spots() : null; let fresh = 0; heldSig = sig;
    S.market.forEach((id, i) => {
      const gaps = S.market.slice(0, i).filter(x => !x).length, note = id || S.over ? '' : S.deck.length <= gaps ? 'No more creatures' : gaps ? 'Another comes later' : 'Another comes next turn', el = fill(m, i, 'm' + id + note, () => (id ? enterCard(id, fresh++) : slot(note)));
      if (id) { el.firstChild.disabled = S.took || S.over; el.firstChild.onclick = () => take(i); }
    });
    for (let i = 0; i < UG.hold(S); i++) {
      const c = S.held[i], el = fill(h, i, c ? 'h' + c.id + c.n : 'h-', () => {
        if (!c) return slot('Free place'); const d = card(c.id, c.n), x = document.createElement('button');
        x.className = 'letgo'; x.textContent = '×'; x.title = c.n ? 'Let go, and keep its points' : 'Let go'; x.setAttribute('aria-label', `Let the ${nameOf(c.id)} go`); d.append(x); return d;
      });
      if (!c) continue;
      el.classList.toggle('ready', !S.over && UG.habitats(S, c.id).length > 0); el.classList.toggle('choosing', choosing === i); el.classList.toggle('pinned', !!pin && pin.id === c.id);
      el.firstChild.onclick = e => clickHeld(i, e.detail > 1); el.lastChild.onclick = once(() => letGo(i)); el.lastChild.disabled = S.over;
    }
    $('market').classList.toggle('spent', S.took); $('market').querySelector('h2 span').textContent = S.took && !S.over ? 'Next turn' : 'Calling'; $('heldNote').textContent = `${S.held.length} of ${UG.hold(S)}`;
    $('recallBtn').innerHTML = `New callers ${flame}`; $('recallBtn').hidden = S.embers < 1 || S.over; $('recallBtn').disabled = busy || !UG.canRecall(S);
    $('recallBtn').title = 'Spend an ember: four new creatures, and one more call this turn. Cannot be undone.';
    $('done').innerHTML = S.done.map(c => { const all = c.n >= Cards.byId[c.id].pts.length; return `<span class="${all ? 'full' : ''}" style="--glow:${Art.glow(c.id)}" title="${nameOf(c.id)}: ${all ? 'card finished' : 'let go'}, ${plural(UG.cardPoints(c), 'point')}">${Art.svg(c.id)}</span>`; }).join('');
    document.querySelectorAll('#tabs button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tab === tab); b.classList.toggle('hot', b.dataset.tab === 'held' && !S.over && readyCards().length > 0); });
    $('market').classList.toggle('off', tab !== 'market'); $('held').classList.toggle('off', tab !== 'held'); if (old) glide(old);
  }

  /* ---------- score, facts and wishes ---------- */
  const CATS = [
    ['spring', 'Springs', 'Pools of 2, 3 or 4 score 2, 5 or 9. More than 4 adds nothing.'], ['moss', 'Moss', '1 each, or 2 beside a spring.'],
    ['basalt', 'Basalt', 'Heights 1, 2, 3 score 1, 4, 8, unless a neighbour is the same height.'], ['cap', 'Glowcaps', 'Heights 1 to 4 score 1, 3, 6, 10.'],
    ['amber', 'Amber', '1 for each other kind around it, and 2 more if raised on basalt.'], ['creatures', 'Creatures', 'The highest number lit on each card.'],
    ['web', 'Web of light', '1 for each creature in your largest linked group.'], ['wishes', 'Wishes', 'Each wish you have met.'], ['dust', 'Dropped pieces', 'Minus 1 each.']
  ];
  const catIcon = k => (NAMES[k] ? icon(k, k === 'cap' ? 2 : 1) : k === 'creatures' ? Art.svg('lampmoth') : k === 'wishes' ? lantern(true) : k === 'web' ? '<svg viewBox="0 0 24 24"><path d="M5 17L12 6L19 16" stroke="#fff3c9" stroke-width="2" fill="none"/><circle cx="5" cy="17" r="3.500" fill="#6fe8e0"/><circle cx="12" cy="6" r="3.500" fill="#ffc66e"/><circle cx="19" cy="16" r="3.500" fill="#ff8fb8"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 4v14M6 12l6 7l6-7" stroke="#b9aecb" stroke-width="2.500" fill="none"/></svg>');
  const tally = (by, rules) => '<table class="tally">' + CATS.filter(c => (c[0] !== 'dust' || by.dust) && (c[0] !== 'wishes' || !S.goals)).map(([k, n, r]) => `<tr data-cat="${k}"><td>${catIcon(k)}</td><td>${n}${rules ? `<small>${r}</small>` : ''}</td><td>${by[k]}</td></tr>`).join('') + '</table>';
  function renderScore() {
    const sc = UG.score(S), from = shown, to = sc.total, el = $('score'), t0 = performance.now(), marks = S.goals ? S.marks : cavernOf(S).stars, n = UG.stars(S), open = UG.openCount(S); shown = to;
    if (to > from && !calmQuery.matches) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: .35 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' });
    if (from === to) el.textContent = to;
    else (function tick(t) { if (shown !== to) return; const u = Math.min(1, Math.max(0, (t - t0) / 450)); el.textContent = Math.round(from + (to - from) * u); if (u < 1) requestAnimationFrame(tick); })(t0);
    if ($('starRow').dataset.n !== String(n)) { const more = n > Number($('starRow').dataset.n || 9); $('starRow').innerHTML = starsHtml(n); $('starRow').dataset.n = n; if (more && !calmQuery.matches) $('starRow').children[n - 1].animate([{ transform: 'scale(.2) rotate(-70deg)' }, { transform: 'scale(1.7)', offset: .6 }, { transform: 'none' }], { duration: 700, easing: 'ease-out' }); } $('nextStar').textContent = n > 2 ? 'all three stars' : S.goals && !n ? 'meet every goal' : `next star at ${marks[S.goals ? n - 1 : n]}`;
    $('scoreBtn').title = 'Where the points come from'; $('scoreBtn').setAttribute('aria-label', `Score ${to}, ${n} of 3 stars. Show where the points come from.`);
    $('scorePanel').innerHTML = tally(sc.by, true) + '<p class="keys">Point at a line to see it on the floor.</p>';
    $('scorePanel').querySelectorAll('tr').forEach(r => { r.onpointerenter = () => Scene.highlight(sc.parts.filter(p => p.cat === r.dataset.cat && p.pts > 0).flatMap(p => p.keys), Scene.DUST[r.dataset.cat] || '#fff3c9'); r.onpointerleave = hints; });
    $('facts').innerHTML = `${S.goals ? `<button id="plotBtn" title="Read the goals and rules again">${titleOf(S)}</button>` : `<span class="opt">${titleOf(S)}</span>`}<span class="${UG.lastTurn(S) ? 'low' : ''}">Turn <b>${S.turn}</b>${S.rules && S.rules.turns ? ` of ${S.rules.turns}` : ''}</span><span class="${open <= UG.END_OPEN + 3 ? 'low' : ''}" title="The game ends after a turn that leaves ${UG.END_OPEN} or fewer open"><b>${open}</b> open</span><span id="emberCount" title="Embers: spend one to hold the ledges for a turn, or for new callers">${flame}<b>${S.embers}</b></span>`;
    if (S.goals) $('plotBtn').onclick = () => { if (!busy) Panels.brief(plotOf(S), { again: () => replay(S.seed) }); };
    return renderAims();
  }
  /** The wishes of an ordinary deal, or the goals of a scenario: { id, text, now, goal, met, limit, keys, pts }. */
  function aims(s = S) {
    if (!s.goals) return s.wishes.map(id => Object.assign(UG.wish(s, id), { text: Cards.wishById[id].text }));
    return UG.goals(s).map((g, i) => { const x = s.goals[i]; return Object.assign(g, { id: 'g' + i, text: Plots.describe(x), now: Math.max(0, Math.min(g.now, g.goal)), keys: g.keys.length ? g.keys : (x.keys || (x.sides || []).flat()).filter(k => s.hexes[k]) }); });
  }
  function renderAims() {
    const list = aims(); $('wishes').innerHTML = '';
    for (const w of list) {
      const b = document.createElement('button'), { text } = w; b.className = 'wish' + (w.met ? ' met' : w.limit ? ' broken' : ''); b.dataset.id = w.id;
      b.innerHTML = `${lantern(w.met)}<span>${text}</span>${w.goal > 1 && !w.limit ? `<b>${w.now}/${w.goal}</b>` : ''}${w.pts ? `<em>+${w.pts}</em>` : ''}`; b.setAttribute('aria-label', `${S.goals ? 'Goal' : 'Wish'}: ${text}. ${w.met ? 'Met' : w.limit ? 'Not kept' : `${w.now} of ${w.goal}`}.${w.pts ? ` Worth ${w.pts}.` : ''}`);
      const show = () => Scene.highlight(w.keys, '#ffd98a'); b.onpointerenter = b.onclick = show; b.onpointerleave = hints; $('wishes').append(b);
    }
    return list;
  }
  /** Celebrate wishes that have just come true. */
  function checkWishes(list) {
    const all = S.goals && list.every(w => w.met);
    for (const w of list) if (w.met && !w.limit && !wished.has(w.id)) {
      Sound.play('wish'); Scene.pulse(w.keys, '#ffd98a'); const el = $('wishes').querySelector(`[data-id=${w.id}]`), r = el.getBoundingClientRect(); el.classList.add('fresh'); pop({ x: r.left + r.width / 2, y: r.bottom + 34 }, all ? 'Every goal met' : S.goals ? 'Goal met' : `Wish met, +${w.pts}`, '#ffd98a');
    }
    wished = new Set(list.filter(w => w.met).map(w => w.id));
  }

  /* ---------- what to do now ---------- */
  function say(text, no) { const p = $('prompt'); p.textContent = text; p.classList.remove('no'); if (no) { void p.offsetWidth; p.classList.add('no'); Sound.play('no'); } }
  function promptNow() {
    if (S.over || busy) return say('');
    if (choosing >= 0) return say(`Choose a ringed hex for the ${nameOf(S.held[choosing].id)}.`);
    if (S.hand.length) return say(`Place the ${NAMES[S.hand[sel]] || 'piece'}.${S.hand.length > 1 ? ` ${S.hand.length} left.` : ' Last piece.'}`);
    if (!S.drafted) return say(UG.finishing(S) ? 'Take a cluster. This is the last turn.' : UG.openCount(S) - 3 <= UG.END_OPEN ? 'Take a cluster. This could be the last turn.' : 'Take a cluster.');
    if (readyCards().length) return say('A creature can settle. Click its card.');
    if (!S.took && S.market.some(Boolean)) return say(S.held.length < UG.hold(S) ? 'Call a creature, or end the turn.' : 'Let a creature go to call another, or end the turn.');
    if (!UG.finishing(S)) return say('All done. End the turn.');
    say(`${UG.openCount(S) <= UG.END_OPEN ? 'The floor is full.' : UG.lastTurn(S) ? 'That was the last turn.' : S.bag.length < UG.CLUSTER * 2 ? 'The bag is empty.' : 'The next strike of the cave ends the game.'} Finish when you are ready.`);
  }
  function planFor(id, home) { const list = UG.plans(S, id); return (home && list.find(p => p.home === home)) || list[0] || null; }
  function hints() {
    if (!S || inMenu) return;
    if (pin && !S.held.some(c => c.id === pin.id)) pin = null;
    if (S.over) { Scene.setPlan(null); Scene.highlight([]); Scene.danger(-1); return; }
    const id = hoverCard || (pin && pin.id), plan = choosing < 0 && id ? planFor(id, pin && pin.id === id ? pin.home : null) : null;
    Scene.setPlan(plan, id && Art.glow(id), id);
    if (choosing >= 0) Scene.highlight(UG.habitats(S, S.held[choosing].id).map(h => h.home), Art.glow(S.held[choosing].id));
    else Scene.highlight(sel >= 0 && S.hand[sel] ? UG.spotsFor(S, S.hand[sel]) : []);
    const first = UG.crumbling(S, S.drafted ? undefined : hoverLedge); let then = -1;
    if (first >= 0) S.ledges.forEach((l, i) => { if (l && i !== first && i !== hoverLedge && (then < 0 || l.age > S.ledges[then].age)) then = i; });
    Scene.danger(first, then);
  }
  function refresh(quiet) {
    if (sel >= S.hand.length) sel = S.hand.length - 1; Scene.select(sel); cursor = -1; armed = false; seen = ''; doomHalf = 0; clearTimeout(autoTimer);
    renderCards(quiet); const list = late ? [] : renderScore(); if (late) doomHalf = 0; else if (quiet) wished = new Set(list.filter(w => w.met).map(w => w.id)); else checkWishes(list); promptNow(); hints(); showMarks();
    const done = S.drafted && !S.hand.length, end = $('endBtn'); $('undoBtn').disabled = busy || !past.length; $('dumpBtn').hidden = !S.hand.length || S.over;
    end.textContent = S.over ? 'Results' : done && UG.finishing(S) ? 'Finish' : 'End turn'; end.disabled = S.over ? !results : busy || !done;
    $('holdBtn').innerHTML = `Hold it ${flame}`; $('holdBtn').hidden = !UG.canProp(S); $('holdBtn').title = 'Spend an ember: nothing crumbles this turn'; $('doom').classList.toggle('held', S.propped); $('doom').firstElementChild.textContent = S.propped ? 'Held this turn' : 'Crumbles next';
    if (opts.autoEnd && !tookBack && free() && done && !UG.finishing(S) && !readyCards().length && (S.took || S.held.length >= UG.hold(S) || !S.market.some(Boolean))) autoTimer = setTimeout(() => { if (free() && !document.querySelector('dialog[open]')) endTurn(); }, 900);
    tips();
  }
  /** Hexes that a goal names, and the one the cave will strike next. */
  function showMarks() {
    const named = (S.goals || []).flatMap((x, i) => { const done = x.keys ? UG.goal(S, x).keys : []; return (x.keys || []).map(k => ({ k, done: done.includes(k) })); }), o = !S.over && !late && S.omen, e = o && S.rules.event;
    if (busy && (S.omen || late)) return; const turns = o ? o.turn - S.turn : 0, covered = !!o && S.hexes[o.k].stack.length > 0; Scene.setMarks(named, o ? { k: o.k, kind: e.kind, m: e.m, soon: turns === 0, covered } : null);
    omenText = !o ? '' : covered ? 'Safe' : `${e.kind === 'cave' ? 'Falls' : { spring: 'Spring', moss: 'Moss', basalt: 'Rock' }[e.m]} ${turns ? (turns === 1 ? 'next turn' : `in ${turns} turns`) : 'this turn'}`; const b = $('omen'); b.hidden = !o; b.half = 0; if (o) { b.textContent = omenText; b.className = covered ? 'safe' : e.kind === 'cave' ? 'cave' : e.m; }
  }
  function act(fn) { const was = JSON.stringify(S), out = fn(); past.push(was); tookBack = false; store.set('save', S); return out; }

  /* ---------- numbers and labels that float over the floor ---------- */
  function pop(at, text, colour, delay = 0) {
    if (!at) return; const d = document.createElement('div'); d.className = 'pop'; d.textContent = text; if (colour) d.style.setProperty('--c', colour); $('float').append(d);
    const half = d.offsetWidth * .63 + 6, px = Math.min(innerWidth - half, Math.max(half, at.x)), x = `translate(${px}px,${at.y}px) translate(-50%,-50%)`;
    d.animate([{ transform: x + ' scale(.3)', opacity: 0 }, { transform: x + ' translateY(-14px) scale(1.25)', opacity: 1, offset: .2 }, { transform: x + ' translateY(-26px) scale(1)', opacity: 1, offset: .7 }, { transform: x + ' translateY(-54px)', opacity: 0 }], { duration: 1300, delay, easing: 'ease-out', fill: 'both' }).finished.then(() => d.remove(), () => d.remove());
  }
  const signed = n => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
  let label = null, seen = '', doomHalf = 0; // seen: what the label already explains
  function setLabel(html, at) {
    seen = ''; if (!html) { if (label) label.hidden = true; return; } if (!label) { label = document.createElement('div'); label.className = 'tip'; $('float').append(label); }
    if (label.hidden && !calmQuery.matches) label.animate([{ opacity: 0 }, { opacity: 1 }], 140); label.hidden = false; if (label.html !== html) { label.html = html; label.innerHTML = html; label.half = 0; } label.at = at; moveLabel();
  }
  /** Write a transform only when it changes. */
  const moveTo = (el, x) => { if (el.at_ !== x) { el.at_ = x; el.style.transform = x; } };
  function moveLabel() { if (!label || label.hidden) return; const p = label.at(); if (!p) return; const half = label.half = label.half || label.offsetWidth / 2 + 6; moveTo(label, `translate(${Math.min(innerWidth - half, Math.max(half, p.x)).toFixed(1)}px,${Math.max(100, p.y).toFixed(1)}px) translate(-50%,-150%)`); }
  /** Say what a hex holds, what it scores and why. */
  function explain(k) {
    const h = S.hexes[k]; if (!h) return ''; const n = h.stack.length, m = UG.top(h); // no hex: the cave has just taken it
    if (!n) { const x = (S.goals || []).find(g => (g.keys || []).includes(k)); return S.omen && S.omen.k === k ? `${omenText}<em>unless you build here first</em>` : x ? `Marked<em>${Plots.describe(x)}</em>` : ''; }
    const part = UG.score(S).parts.find(p => p.cat === m && p.keys.includes(k)), pts = part ? part.pts : 0, high = n > 1 ? `, ${n} high` : ''; let why;
    if (m === 'spring') why = part.keys.length === 1 ? 'a pool needs two springs' : `for a pool of ${part.keys.length}${part.keys.length > 4 ? ', where only four count' : ''}`;
    else if (m === 'moss') why = pts === 2 ? 'beside a spring' : 'would be 2 beside a spring'; else if (m === 'basalt') why = pts ? '' : 'a neighbour is the same height'; else if (m === 'stem') why = 'until a glowcap tops it';
    else if (m === 'amber') { const kinds = pts - (n === 2 ? 2 : 0); why = `${plural(kinds, 'kind')} around it${n === 2 ? ', 2 for being raised' : ''}`; }
    return `${NAMES[m]}${high}: ${pts}${why ? `<em>${why}</em>` : ''}${h.light ? `<br><em class="own">Home of the ${nameOf(h.light)}</em>` : ''}`;
  }
  function tell(k) { if (seen !== 'tell' + k) { setLabel(explain(k), () => Scene.screen(k)); seen = 'tell' + k; } }
  function flyEmber(from) {
    const to = $('emberCount'); if (!to || !from || calmQuery.matches) return; const r = to.getBoundingClientRect(), d = document.createElement('div'); d.className = 'pop'; d.innerHTML = flame; $('float').append(d); const w = Math.max(60, innerWidth);
    d.animate([{ transform: `translate(${from.x}px,${from.y}px) scale(.4)`, opacity: 0 }, { transform: `translate(${from.x}px,${from.y - 60}px) scale(2.200)`, opacity: 1, offset: .3 }, { transform: `translate(${(from.x + r.left) / 2}px,${Math.min(from.y, r.top) + 40}px) scale(1.600)`, opacity: 1, offset: .7 }, { transform: `translate(${Math.min(w, r.left)}px,${r.top}px) scale(1)`, opacity: 1 }], { duration: 1100, delay: 500, easing: 'ease-in-out', fill: 'both' }).finished.catch(() => {}).then(() => { d.remove(); const e = $('emberCount'); if (e) e.animate([{ transform: 'scale(1.700)' }, { transform: 'none' }], 300); });
  }

  /* ---------- the player's actions ---------- */
  async function draft(i) {
    if (!free() || S.drafted || !S.ledges[i]) return;
    hoverLedge = -1; setLabel(null); act(() => UG.draft(S, i)); sel = 0; Sound.play('pick'); const go = Scene.draft(i); refresh(); await go;
  }
  function choose(i) { if (!free() || !S.hand[i]) return; choosing = -1; if (sel !== i) Sound.play('click'); sel = i; Scene.setGhost(null); setLabel(null); refresh(); }
  async function place(k) {
    if (!free() || !S.hand[sel]) return; const m = S.hand[sel], i = sel;
    if (!UG.canPlace(S, m, k)) return say(S.hexes[k].light ? 'A creature lives there. Nothing more can go on top.' : RULE[m], true);
    const before = UG.score(S), game = S; act(() => UG.place(S, i, k)); const after = UG.score(S), diff = after.total - after.by.wishes - before.total + before.by.wishes;
    sel = S.hand.length ? Math.min(i, S.hand.length - 1) : -1; setLabel(null); const go = Scene.place(i, k); refresh(); await go;
    if (diff && S === game && !inMenu) pop(Scene.screen(k), signed(diff), diff > 0 ? '#fff3c9' : '#ff9d8a');
  }
  async function dump() { if (!free() || !S.hand.length) return; const i = Math.max(0, sel), at = Scene.handScreen(i); act(() => UG.dump(S, i)); pop(at, '−1', '#ff9d8a'); Sound.play('undo'); const go = Scene.dump(i); sel = S.hand.length ? Math.min(i, S.hand.length - 1) : -1; refresh(); if ((S.goals || []).some(g => g.t === 'dust')) say('That breaks a goal. Undo takes it back.', true); await go; }
  function take(i) {
    if (!free() || S.took || !S.market[i]) return;
    if (S.held.length >= UG.hold(S)) return say(`You already follow ${NUM[UG.hold(S)]}. Let one go with the × on its card.`, true);
    const from = $('market').querySelector('.list').children[i], a = from.getBoundingClientRect(), at = S.held.length; hoverCard = null;
    act(() => UG.takeCard(S, i)); Sound.play('call'); const fly = from.cloneNode(true); if (phone()) tab = 'held'; refresh();
    const to = $('held').querySelector('.list').children[at]; if (phone()) to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = to.getBoundingClientRect(); if (calmQuery.matches) return;
    fly.classList.add('flying'); fly.classList.remove('enter'); fly.inert = true; Object.assign(fly.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' }); document.body.append(fly); to.style.visibility = 'hidden';
    fly.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: `translate(${(a.left - b.left) / 2}px,${(a.top - b.top) / 2 - 46}px) scale(1.080) rotate(2deg)`, offset: .5 }, { transform: 'none' }], { duration: opts.fast ? 280 : 480, easing: 'cubic-bezier(.3,.1,.2,1)' }).finished.catch(() => {}).then(() => { fly.remove(); to.style.visibility = ''; });
  }
  function letGo(i) { if (!free() || !S.held[i]) return; const c = S.held[i], name = nameOf(c.id); hoverCard = null; choosing = -1; act(() => UG.letGo(S, i)); Sound.play('undo'); refresh();
    if ((S.goals || []).some(g => g.of === c.id && !UG.goal(S, g).met)) return say(`A goal needs the ${name}. Undo brings it back.`, true); // it may never call again
    say(c.n ? `The ${name} moves on. Its ${plural(UG.cardPoints(c), 'point')} stay.` : `The ${name} moves on.`); }
  function clickHeld(i, again) {
    if (!free() || !S.held[i]) return; if (choosing === i) { if (again) return; choosing = -1; return refresh(); }
    const c = S.held[i], spots = UG.habitats(S, c.id);
    if (spots.length === 1) return settle(i, spots[0].home); if (spots.length) { choosing = i; Scene.setGhost(null); Sound.play('click'); return refresh(); }
    const list = UG.plans(S, c.id).slice(0, 5), at = pin && pin.id === c.id ? list.findIndex(p => p.home === pin.home) + 1 : 0; choosing = -1;
    if (!list.length) return say(`There is no room left for the ${nameOf(c.id)}.`, true); Sound.play('click');
    if (at >= list.length) { pin = null; hoverCard = null; return refresh(); } pin = { id: c.id, home: list[at].home }; refresh(); say(`${nameOf(c.id)}: ${plural(list[at].missing, 'piece')} to go here. Click again for another place.`);
  }
  async function settle(i, k) {
    const id = S.held[i].id, before = UG.score(S), game = S, r = act(() => UG.settle(S, i, k)), after = UG.score(S), diff = after.total - after.by.wishes - before.total + before.by.wishes; choosing = -1; hoverCard = null; setLabel(null);
    const go = Scene.settle(k, r.spot.cells, id, UG.clone(S)); refresh(); Scene.highlight([]); await go; if (S !== game || inMenu) return;
    const at = Scene.screen(k); at.y -= 62; pop(at, signed(diff), Art.glow(id)); if (r.full) { pop(Scene.screen(k, .2), `${nameOf(id)} finished`, Art.glow(id), 350); flyEmber(Scene.screen(k)); Sound.play('ember'); }
  }
  function hold() { if (!free() || !UG.canProp(S)) return; act(() => UG.prop(S)); Sound.play('ember'); Scene.hold(); refresh(); say('The ledges will hold this turn.'); }
  function recall() { if (!free() || !UG.canRecall(S)) return; UG.recall(S); past = []; hoverCard = null; store.set('save', S); Sound.play('ember'); $('market').querySelector('.list').innerHTML = ''; refresh(); say('Four new callers. You can call one more this turn.'); }
  async function endTurn() {
    if (S && S.over && results && !inMenu) return $('end').open || $('end').showModal();
    if (!free()) return; if (!S.drafted) return say('Take a cluster first.', true); if (S.hand.length) return say('Place or drop your pieces first.', true);
    const waiting = readyCards(); if (UG.finishing(S) && waiting.length && !armed) { say(`The ${nameOf(waiting[0].id)} can still settle. Press Finish again to end without it.`, true); armed = true; return; }
    const ev = UG.endTurn(S), game = S; late = !!(ev.event && ev.event.hit); past = []; choosing = -1; sel = -1; pin = ev.over ? null : pin; hoverCard = null; busy = true; setLabel(null); const rec = ev.over ? record() : null; if (!ev.over) store.set('save', S); if (phone()) tab = 'market'; refresh();
    await Scene.endTurn(ev, S); if (S !== game || inMenu) return; busy = late = false; if (ev.over) return finish(ev.why, rec); refresh();
  }
  const floorOf = s => JSON.stringify([s.hexes, s.ledges, s.hand, s.propped]);
  function undo() {
    if (busy || !past.length || inMenu || S.over) return; const was = floorOf(S); S = JSON.parse(past.pop()); tookBack = true; // whoever takes something back is not done yet
    store.set('save', S); sel = S.hand.length ? 0 : -1; choosing = -1; hoverCard = null; setLabel(null); Sound.play('undo'); if (floorOf(S) !== was) Scene.rewind(S); refresh(true);
  }

  /* ---------- the end ---------- */
  /** Write the result down at once, so closing the page during the count loses nothing. */
  function record() {
    const total = UG.score(S).total, stars = UG.stars(S), shelf = S.goals ? 'scen' : 'best', id = S.scenario || S.cavern, counts = !S.goals || stars > 0; // a scenario's score counts only once it is won
    const best = Panels.table(shelf), was = best[id] || { score: 0, stars: 0, plays: 0 }, guide = Panels.table('guide');
    best[id] = { score: Math.max(was.score, counts ? total : 0), stars: Math.max(was.stars, stars), plays: was.plays + 1 }; store.set(shelf, best);
    for (const h of Object.values(S.hexes)) if (h.light) { const g = guide[h.light] = guide[h.light] || { lit: 0, full: 0 }; g.lit++; }
    for (const c of S.done) if (c.n >= Cards.byId[c.id].pts.length) { const g = guide[c.id] = guide[c.id] || { lit: 0, full: 0 }; g.full++; } store.set('guide', guide); store.drop('save');
    return { was, total, stars, first: S.goals ? !was.stars : !was.plays && !was.score, better: total > was.score };
  }
  const endButtons = (plot, stars) => (stars && plot.no < Plots.LIST.length ? '<button class="main" id="nextPlot">Next scenario</button><button id="same">Same deal again</button>' : '<button class="main" id="same">Try this deal again</button>') + '<button id="again">Another deal</button>';
  async function finish(why, rec) {
    const game = S, sc = UG.score(S), plot = plotOf(S), goals = S.goals ? aims() : [], live = () => S === game && !inMenu, blank = Object.fromEntries(CATS.map(c => [c[0], 0]));
    refresh(true); say(why === 'floor' ? 'The floor is full.' : why === 'turns' ? 'That was the last turn.' : 'The bag is empty.');
    $('endBody').innerHTML = `<h2>${plot ? (rec.stars ? `${plot.name}, finished` : 'Not this time') : ['A first glimmer', 'A light in the dark', 'The cavern glows', 'The cavern is ablaze'][rec.stars]}</h2><div class="total"><b>0</b><span class="stars">${starsHtml(0)}</span></div>${plot ? `<ul class="aims">${goals.map(g => `<li class="${g.met ? '' : 'missed'}">${lantern(g.met)}${g.text}${g.met || g.limit ? '' : `<b>${g.now}/${g.goal}</b>`}</li>`).join('')}</ul>` : ''}${tally(Object.assign(blank, { dust: sc.by.dust }), false)}<p id="record" class="keys">&nbsp;</p><div class="row">${plot ? endButtons(plot, rec.stars) : '<button class="main" id="again">New deal</button><button id="same">Same deal again</button>'}<button id="look">Look at the cavern</button><button id="leave">${plot ? 'Scenarios' : 'Caverns'}</button></div>`;
    $('again').onclick = () => replay(fresh()); $('same').onclick = () => replay(game.seed); $('look').onclick = () => $('end').close(); $('leave').onclick = () => { $('end').close(); openMenu(); if (plot) pickPlot(plot.id); };
    if ($('nextPlot')) $('nextPlot').onclick = () => { $('end').close(); openMenu(); briefPlot(Plots.LIST[plot.no]); };
    const marks = plot ? plot.marks : cavernOf(S).stars, next = rec.stars < 3 ? ` Next star at ${marks[plot ? rec.stars - 1 : rec.stars]}.` : ''; $('record').textContent = plot && !rec.stars ? 'Every goal has to be met by the end.' : (rec.first ? (plot ? 'Your first time finishing this one.' : 'Your first score in this cavern.') : rec.better ? `A new best. The old one was ${rec.was.score}.` : `Your best here is ${rec.was.score}.`) + next;
    await Scene.wait(.7); let sum = 0, n = 0;
    for (const [cat, name] of CATS) {
      if (!live()) return; const parts = sc.parts.filter(p => p.cat === cat && p.pts); if (!parts.length) continue;
      const colour = Scene.DUST[cat] || '#fff3c9'; Scene.highlight(parts.flatMap(p => p.keys), colour); parts.forEach(p => { Scene.pulse(p.keys, colour); if (p.keys.length) pop(Scene.screen(p.keys[0]), signed(p.pts), colour); });
      Sound.play('count', n++); say(`${name}: ${sc.by[cat]}`); await Scene.wait(.8);
    }
    if (!live()) return; Scene.highlight([]); Scene.finale(); Scene.sway(.12); say(''); results = true; refresh(true); if (!$('end').open) $('end').showModal(); n = 0;
    for (const row of $('endBody').querySelectorAll('tr')) { if (!live()) return; const v = sc.by[row.dataset.cat]; sum += v; row.lastChild.textContent = v; $('endBody').querySelector('.total b').textContent = sum; if (v) { Sound.play('count', n++); await Scene.wait(.13); } }
    for (let i = 1; i <= rec.stars; i++) { await Scene.wait(.3); if (!live()) return; $('endBody').querySelector('.stars').innerHTML = starsHtml(i); Sound.play('star', i); }
  }

  /* ---------- tips: one at a time, beside the thing they describe ---------- */
  const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top, r }; };
  const TIPS = [
    { id: 'goals', when: () => !!S.goals && !S.drafted, at: () => { const p = mid($('wishes')); return { x: p.x, y: p.r.bottom + 8, below: true }; }, text: 'These are the goals of this scenario. Meet all of them by the end for the first star. Point at one to see it on the floor.', stay: true },
    { id: 'omen', when: () => !!S.omen && !S.hexes[S.omen.k].stack.length && !S.drafted, at: () => Scene.screen(S.omen.k), text: 'The cave will strike this hex. Build on it first if you want to stop that.', stay: true },
    { id: 'take', when: () => !S.drafted, at: () => Scene.ledgeScreen(1, 1.2), text: 'Take any of these sets of three pieces. The cracked ledge falls at the end of the turn.' },
    { id: 'place', when: () => S.hand.length === 3, at: () => Scene.handScreen(sel), text: 'Click a ringed hex to place the raised piece, or drag it there. Click another piece to place that one first.' },
    { id: 'stack', when: () => S.hand[sel] && UG.spotsFor(S, S.hand[sel]).some(k => S.hexes[k].stack.length), at: () => { const k = S.hand[sel] && UG.spotsFor(S, S.hand[sel]).find(x => S.hexes[x].stack.length); return k && Scene.screen(k); }, text: 'A bright ring means this piece can go on top. Taller stacks usually score more.' },
    { id: 'settle', when: () => readyCards().length > 0, at: () => { const e = document.querySelector('#held .card.ready'); return phone() && tab !== 'held' ? mid(document.querySelector('[data-tab=held]')) : e && mid(e); }, text: 'This habitat is built. Click the card and the creature moves in.' },
    { id: 'call', when: () => S.drafted && !S.hand.length && !S.took && S.held.length < UG.hold(S), at: () => mid(phone() && tab !== 'market' ? document.querySelector('[data-tab=market]') : $('market')), text: 'Call one creature a turn. Its card shows the habitat it wants, and the outlined hex is its home.' },
    { id: 'plan', when: () => S.turn > 1 && S.held.length > 0 && !readyCards().length, at: () => mid(phone() && tab !== 'held' ? document.querySelector('[data-tab=held]') : $('held')), text: 'Point at a creature to see the best place for it. Click its card to keep that on the floor while you build.', stay: true },
    { id: 'end', when: () => S.drafted && !S.hand.length && S.took, at: () => mid($('endBtn')), text: 'End the turn when you are done. You can undo anything before that.' },
    { id: 'wish', when: () => !S.goals && S.turn > 2 && !S.hand.length, at: () => { const p = mid($('wishes')); return { x: p.x, y: p.r.bottom + 8, below: true }; }, text: 'Each deal has two wishes. Meet them by the end for extra points.', stay: true },
    { id: 'ember', when: () => S.turn > 3 && UG.canProp(S) && !S.drafted, at: () => mid($('doom')), text: 'Like something on this ledge? An ember holds every ledge for one turn. You earn an ember for each creature card you finish.', stay: true }
  ];
  let tipNow = null;
  const saveTips = () => store.set('opts', opts);
  function tips() {
    if (tipNow && !tipNow.when()) { opts.seenTips[tipNow.id] = 1; saveTips(); tipNow = null; }
    const on = opts.tips && free(); if (!on) tipNow = null; else if (!tipNow) tipNow = TIPS.find(t => !opts.seenTips[t.id] && t.when()) || null;
    $('tipBox').hidden = !tipNow; if (tipNow) { const b = $('tipBox'); if (b.now !== tipNow.id) { b.now = tipNow.id; b.firstElementChild.textContent = tipNow.text; b.w = 0; b.firstElementChild.parentElement.animate([{ opacity: 0 }, { opacity: 1 }], 260); } moveTip(); } else $('tipBox').now = '';
  }
  function moveTip() {
    if (!tipNow || $('tipBox').hidden) return; const p = tipNow.at(); if (!p) return; const b = $('tipBox'); if (!b.w) { b.w = b.offsetWidth; b.h = b.offsetHeight; } const { w, h } = b; let x = p.x - w / 2, y = p.y - h - 16;
    if (p.r && !phone() && (p.r.left < 300 || p.r.right > innerWidth - 300) && p.r.height > 90) { x = p.r.left < innerWidth / 2 ? p.r.right + 12 : p.r.left - w - 12; y = p.r.top + 20; } else if (p.below) y = p.y;
    moveTo(b, `translate(${Math.round(Math.min(innerWidth - w - 8, Math.max(8, x)))}px,${Math.round(Math.min(innerHeight - h - 8, Math.max(8, y)))}px)`);
  }

  /* ---------- menu and starting ---------- */
  const fresh = () => Math.random().toString(36).slice(2, 9);
  const today = () => { const d = new Date(); return `day-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  let edge = 0; // how far the cards reach in from both sides
  function insets() {
    const w = innerWidth, h = innerHeight, cards = $('market').getBoundingClientRect(), side = cards.width + 22, tight = cards.top < 60; edge = phone() || inMenu ? 0 : side - 10;
    if (inMenu) Scene.setInsets(phone() ? { l: 0, r: 0, t: 0, b: h * .5 } : { l: w * .42, r: w * .03, t: 10, b: h * .3 });
    else { // the floor starts below the goals or wishes, however many rows they take
      const low = $('wishes').children.length ? Math.round($('wishes').getBoundingClientRect().bottom) : 128; Scene.setInsets(phone() ? { l: 4, r: 4, t: low + 4, b: 276 } : { l: side, r: side, t: low + (tight ? 6 : 13), b: tight ? 90 : 104 });
    }
  }
  function demo() { // a finished-looking cavern behind the menu
    const s = UG.newGame('cradle', 'menu'), put = { '0,0': ['stem', 'stem', 'stem', 'cap'], '1,0': ['moss'], '-1,0': ['spring'], '-1,1': ['spring'], '-2,1': ['spring'], '0,1': ['basalt', 'amber'], '1,-1': ['basalt', 'basalt', 'basalt'], '0,-1': ['basalt', 'basalt'], '-1,-1': ['cap'], '-2,0': ['moss'], '2,-1': ['stem', 'cap'], '0,-2': ['amber'], '1,-2': ['stem', 'stem', 'cap'], '-3,1': ['basalt', 'basalt'], '-2,2': ['moss'], '0,-3': ['moss'], '-1,2': ['stem', 'cap'], '2,-2': ['spring'], '2,-3': ['moss'] };
    for (const k in put) s.hexes[k].stack = put[k]; Object.entries({ '0,0': 'owlet', '1,0': 'mosshare', '-1,0': 'axolotl', '1,-1': 'swift', '-1,2': 'lampmoth', '2,-2': 'olm' }).forEach(([k, id]) => { s.hexes[k].light = id; }); return s;
  }
  function openMenu() {
    inMenu = true; busy = false; clearTimeout(autoTimer); tipNow = null; $('tipBox').hidden = true; setLabel(null); $('game').hidden = true; $('menu').hidden = false; $('menu').classList.remove('gone'); $('scorePanel').hidden = true; $('scoreBtn').setAttribute('aria-expanded', 'false');
    const best = Panels.table('best'), saved = savedGame(); $('continueBtn').hidden = !(saved && !saved.over); if (saved) $('continueBtn').textContent = `Continue ${titleOf(saved)}, turn ${saved.turn}`;
    const got = Panels.records(), won = Plots.LIST.filter(x => got[x.id] && got[x.id].stars).length; $('scenBtn').innerHTML = `${lantern(true)}<strong>Scenarios</strong><span>${Plots.LIST.length} deals with goals and rules of their own.${won ? ` ${won} finished.` : ''}</span>`;
    $('caverns').innerHTML = ''; for (const c of Cards.CAVERNS) { const b = document.createElement('button'), r = best[c.id]; b.className = 'cavern'; b.dataset.cavern = c.id; b.innerHTML = `${Draw.cavernMap(c)}<strong>${c.name}</strong><span>${c.note}</span><span class="best"><span class="stars">${starsHtml(r ? r.stars : 0)}</span>${r ? 'Best ' + r.score : `First star at ${c.stars[0]}`}</span>`; b.onclick = () => begin(c.id, $('daily').checked ? today() : fresh()); $('caverns').append(b); }
    Scene.showLedges(false); Scene.sway(.16); insets(); Scene.load(demo(), true); Scene.danger(-1); Scene.highlight([]);
  }
  async function enter(state) {
    Sound.start(); clearTimeout(autoTimer); S = state; past = []; tookBack = false; sel = S.hand.length ? 0 : -1; choosing = -1; shown = UG.score(S).total; tab = 'market'; late = false; hoverLedge = -1; hoverCard = pin = null; results = false; inMenu = false; busy = true;
    for (const d of document.querySelectorAll('dialog[open]')) d.close(); setLabel(null); $('float').querySelectorAll('.pop').forEach(p => p.remove()); $('menu').classList.add('gone'); setTimeout(() => { if (!inMenu) $('menu').hidden = true; }, 620); $('game').hidden = false; $('scorePanel').hidden = true; $('scoreBtn').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.list').forEach(l => { l.innerHTML = ''; }); Scene.showLedges(true); Scene.sway(0); renderAims(); insets(); store.set('save', S); const game = S, go = Scene.load(S, true); refresh(true);
    await go; if (S !== game || inMenu) return; busy = false; refresh(true);
  }
  const begin = (cavern, seed) => enter(UG.newGame(cavern, seed));
  /** The unfinished game, unless it is a scenario that no longer exists. */
  function savedGame() { const s = UG.restore(store.get('save', null)); return s && (!s.scenario || plotOf(s)) ? s : null; }
  function resume() { const s = savedGame(); if (s && !s.over) enter(s); }
  const replay = seed => enter(S.goals ? UG.begin(plotOf(S), seed) : UG.newGame(S.cavern, seed));
  const pickPlot = here => Panels.scenarios(briefPlot, here), briefPlot = x => Panels.brief(x, { begin: () => enter(UG.begin(x)), back: () => pickPlot(x.id) });

  /* ---------- wiring ---------- */
  function onHover(at) {
    if (!free()) { Scene.setGhost(null); if (at && at.type === 'hex' && S && S.over && !inMenu) tell(at.k); else setLabel(null); return false; }
    if (choosing < 0) cursor = -1; // the pointer now says where the piece is shown, not the arrow keys
    const was = hoverLedge; hoverLedge = at && at.type === 'ledge' && !S.drafted ? at.i : -1; if (was !== hoverLedge) hints();
    if (at && at.type === 'hex' && choosing >= 0) { setLabel(null); return UG.habitats(S, S.held[choosing].id).some(h => h.home === at.k); }
    if (at && at.type === 'hex' && S.hand[sel] && UG.canPlace(S, S.hand[sel], at.k)) { preview(at.k); return true; }
    Scene.setGhost(null);
    if (at && at.type === 'hex') { tell(at.k); return false; }
    if (hoverLedge >= 0 && S.ledges[hoverLedge]) { const i = hoverLedge; setLabel(S.ledges[i].p.map(m => NAMES[m]).join(', '), () => Scene.ledgeScreen(i, 1.7)); return true; }
    setLabel(null); return !!at && at.type === 'hand';
  }
  function preview(k) {
    if (seen === 'try' + k) return;
    const m = S.hand[sel], c = UG.clone(S), a = UG.score(S); Scene.setGhost(m, k); UG.place(c, sel, k); const b = UG.score(c), d = b.total - b.by.wishes - a.total + a.by.wishes, notes = [];
    const homes = S.held.filter(h => UG.habitats(c, h.id).length > UG.habitats(S, h.id).length).map(h => nameOf(h.id)); if (homes.length) notes.push(`${homes.join(' and ')} could settle`);
    const now = aims(), then = aims(c), kind = S.goals ? 'goal' : 'wish'; if (then.some((w, i) => w.met && !now[i].met)) notes.push(`meets a ${kind}`); if (then.some((w, i) => !w.met && now[i].met && !(w.limit && S.goals[i].t === 'bare'))) notes.push(`breaks a ${kind}`);
    if (S.omen && S.omen.k === k) notes.push('covers the marked hex');
    if (pin && !homes.length) { const p = planFor(pin.id, pin.home), cell = p && p.cells.find(x => x.k === k); if (cell && cell.need[0] === m) notes.push(`fits the ${nameOf(pin.id)}`); else if (cell && cell.need.length) notes.push(`blocks the ${nameOf(pin.id)} here`); }
    setLabel(`${signed(d)}${notes.length ? `<em>${notes.join(', ')}</em>` : ''}`, () => Scene.screen(k, 2.2)); seen = 'try' + k;
  }
  function onTap(at) {
    if (!free()) return; if (at.type === 'ledge') return S.drafted ? undefined : draft(at.i); if (at.type === 'hand') return choose(at.i);
    if (choosing >= 0) { if (UG.habitats(S, S.held[choosing].id).some(h => h.home === at.k)) return settle(choosing, at.k); choosing = -1; return refresh(); }
    if (S.hand[sel]) return place(at.k); if (S.hexes[at.k].stack.length) return tell(at.k); tell(at.k); if (!S.drafted) say('Take a cluster first.', true);
  }
  const between = (half, x) => Math.min(innerWidth - edge - half, Math.max(edge + half, x)).toFixed(1); // keeps a label clear of the cards
  function onFrame() {
    moveLabel(); moveTip(); const d = $('doom'), m = $('omen');
    if (S && !inMenu && !m.hidden) { if (busy || S.over || !S.omen) m.hidden = true; else { const p = Scene.screen(S.omen.k), half = m.half = m.half || m.offsetWidth / 2 + 4; moveTo(m, `translate(${between(half, p.x)}px,${p.y.toFixed(1)}px) translate(-50%,-135%)`); } } if (!S || inMenu) return; const i = S.over || busy ? -1 : UG.crumbling(S, S.drafted ? undefined : hoverLedge); if (d.hidden !== i < 0) d.hidden = i < 0; if (i < 0) return;
    const p = Scene.ledgeScreen(i, -.2, 1.45), half = doomHalf = doomHalf || d.offsetWidth / 2 + 4; moveTo(d, `translate(${between(half, p.x)}px,${p.y.toFixed(1)}px) translate(-50%,-10%)`);
  }
  function onKey(ev) {
    if (ev.repeat && (ev.key === 'Enter' || ev.key === ' ')) return ev.preventDefault(); // one press, one action: a key held down must not go on to end the turn or spend an ember
    if (document.querySelector('dialog[open]')) return; if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); return undo(); } if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key, n = Number(k), onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (k === 'h') return Panels.help(); if (k === 'm') { opts.mute = !opts.mute; Panels.apply(); if (!inMenu) say(opts.mute ? 'Muted. Press M for sound.' : 'Sound on.'); return; } if (inMenu || !S) return;
    if (n >= 1 && n <= 4) return S.drafted ? choose(n - 1) : draft(n - 1); if (k === 'z') return undo(); if (k === 'q') return Scene.rotate(-1); if (k === 'e') return Scene.rotate(1);
    if (k === 'Escape') { choosing = -1; pin = hoverCard = null; $('scorePanel').hidden = true; $('scoreBtn').setAttribute('aria-expanded', 'false'); Scene.setGhost(null); setLabel(null); return refresh(true); } if (!free()) return;
    const spots = choosing >= 0 ? UG.habitats(S, S.held[choosing].id).map(h => h.home) : S.hand[sel] ? UG.spotsFor(S, S.hand[sel]) : [];
    if (k.startsWith('Arrow') && spots.length) { ev.preventDefault(); if (onButton) document.activeElement.blur(); const step = k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1; cursor = cursor < 0 ? 0 : (cursor + step + spots.length) % spots.length; if (choosing < 0) preview(spots[cursor]); else Scene.highlight([spots[cursor]], Art.glow(S.held[choosing].id)); return; }
    if (k === 'Enter' && !onButton) { if (cursor >= 0 && spots[cursor]) return choosing >= 0 ? settle(choosing, spots[cursor]) : place(spots[cursor]); if (!S.hand.length && S.drafted) endTurn(); }
  }

  try {
    Scene.init($('stage'), { tap: onTap, press: h => choose(h.i), hover: onHover, frame: onFrame, sound: (...a) => Sound.play(...a) }, { calm: calmQuery.matches });
  } catch (e) { const d = document.createElement('div'); d.className = 'sorry'; d.textContent = 'Underglow draws in 3D and needs WebGL, which this browser has turned off. Turn on hardware acceleration in its settings, or try another browser.'; document.body.append(d); return; }
  calmQuery.addEventListener('change', e => Scene.setCalm(e.matches));
  const click = (id, fn) => { $(id).onclick = () => fn(); };
  click('undoBtn', undo); click('dumpBtn', dump); $('endBtn').onclick = once(endTurn); click('turnL', () => Scene.rotate(-1)); click('turnR', () => Scene.rotate(1)); click('toMenu', openMenu); click('holdBtn', hold); $('recallBtn').onclick = once(recall); click('continueBtn', resume); click('scenBtn', () => pickPlot());
  click('helpBtn', Panels.help); click('menuHelp', Panels.help); click('guideBtn', Panels.guide); click('menuGuide', Panels.guide); click('setBtn', Panels.settings); click('menuSet', Panels.settings); Panels.changed = () => { if (S && !inMenu) refresh(true); };
  click('tipOk', () => { if (tipNow) opts.seenTips[tipNow.id] = 1; tipNow = null; saveTips(); tips(); }); click('tipOff', () => { opts.tips = false; tipNow = null; saveTips(); tips(); });
  click('scoreBtn', () => { const p = $('scorePanel'); p.hidden = !p.hidden; $('scoreBtn').setAttribute('aria-expanded', !p.hidden); hints(); });
  document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.tab; refresh(true); const r = tab === 'held' && document.querySelector('#held .ready'); if (r) r.scrollIntoView({ block: 'nearest', inline: 'center' }); }; });
  addEventListener('keydown', onKey); addEventListener('resize', () => { doomHalf = 0; if (label) label.half = 0; $('tipBox').w = 0; insets(); }); Panels.apply(); openMenu();
  window.UGApp = { get state() { return S; }, get busy() { return busy; }, get inMenu() { return inMenu; }, get tip() { return tipNow && tipNow.id; } };
})();
