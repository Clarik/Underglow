/* Underglow: joins the rules, the scene and the page. */
(function () {
  'use strict';
  const UG = window.UG, Cards = window.UGCards, Art = window.UGArt, Scene = window.UGScene, Sound = window.UGAudio;
  const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
  const NAMES = { spring: 'Spring', moss: 'Moss', basalt: 'Basalt', stem: 'Stem', cap: 'Glowcap', amber: 'Amber' };
  const RULE = {
    spring: 'Springs need bare floor.', moss: 'Moss needs bare floor.', basalt: 'Basalt goes on bare floor or on basalt, three high at most.',
    stem: 'Stems go on bare floor or on a stem, three high at most.', cap: 'Glowcaps go on bare floor or on top of stems.', amber: 'Amber goes on bare floor or on a single basalt.'
  };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('underglow.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('underglow.' + k, JSON.stringify(v)); } catch (e) { /* private window: play on without saving */ } },
    drop(k) { try { localStorage.removeItem('underglow.' + k); } catch (e) { /* same */ } }
  };
  const opts = Object.assign({ sound: true, music: true, seen: false }, store.get('opts', {}));
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let S = null, past = [], sel = -1, choosing = -1, busy = false, inMenu = true, tab = 'market', cursor = -1, shown = 0, hoverLedge = -1, daily = false;

  /* ---------- small drawings: pieces, habitats, maps, stars ---------- */
  const INK = { spring: ['#35bfca', '#a8f3f3'], moss: ['#7ba83f', '#cbe873'], basalt: ['#6573ac', '#a5b2e2'], stem: ['#b9a6e6', '#efe6ff'], cap: ['#e0457f', '#ffd9c8'], amber: ['#ff9d2e', '#ffd98f'] };
  // One layer seen from the side, 24 wide, sitting on y
  function layer(m, x, y) {
    const [a, b] = INK[m];
    if (m === 'spring') return `<ellipse cx="${x}" cy="${y - 3}" rx="12" ry="5" fill="#5a6d8c"/><ellipse cx="${x}" cy="${y - 4}" rx="9.6" ry="3.7" fill="${a}"/><path d="M${x - 5} ${y - 4.6}q2.5-1.6 5 0t5 0" stroke="${b}" stroke-width="1.2" fill="none"/>`;
    if (m === 'moss') return `<path d="M${x - 12} ${y}q1-8 12-8t12 8z" fill="${a}"/><path d="M${x - 7} ${y - 5}l1.4-4l1.6 3.4M${x - 1} ${y - 7}l1.4-4l1.6 4M${x + 5} ${y - 5}l1.6-4l1.2 4.6" stroke="${b}" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`;
    if (m === 'basalt') return `<path d="M${x - 11} ${y}v-7h7.3v7zM${x - 3.7} ${y}v-8.4h7.4v8.4zM${x + 3.7} ${y}v-7h7.3v7z" fill="${a}"/><path d="M${x - 11} ${y - 7}h7.3M${x - 3.7} ${y - 8.4}h7.4M${x + 3.7} ${y - 7}h7.3" stroke="${b}" stroke-width="1.7"/>`;
    if (m === 'stem') return `<path d="M${x - 3.6} ${y}l.6-8h6l.6 8z" fill="${a}"/><path d="M${x - 4.6} ${y - 7.6}h9.2" stroke="${b}" stroke-width="2.2" stroke-linecap="round"/>`;
    if (m === 'cap') return `<path d="M${x - 12} ${y - 1}q1-10.500 12-10.500t12 10.500q-12 3-24 0z" fill="${a}"/><circle cx="${x - 5}" cy="${y - 5}" r="1.7" fill="${b}"/><circle cx="${x + 1}" cy="${y - 8}" r="1.6" fill="${b}"/><circle cx="${x + 6}" cy="${y - 4.500}" r="1.8" fill="${b}"/>`;
    return `<path d="M${x} ${y - 14}l4 5v9h-8v-9z" fill="${b}"/><path d="M${x - 8} ${y - 9}l4.500 3v6h-6zM${x + 8} ${y - 9}l-4.500 3v6h6z" fill="${a}"/>`;
  }
  const icon = (m, stack) => `<svg viewBox="0 0 28 34" aria-hidden="true">${pile(m, stack || 1, 14, 29)}</svg>`;
  function pile(m, h, x, y) {
    const under = m === 'cap' ? 'stem' : m === 'amber' ? 'basalt' : m; let s = '', at = y;
    for (let i = 0; i < h - 1; i++) { s += layer(under, x, at); at -= 7.4; }
    return s + layer(m, x, at);
  }
  // A pile enlarged to fill a habitat cell
  function tall(m, h, x, y, any) {
    const k = h > 2 ? 1.2 : 1.45, up = 7.4 * (h - 1) + (m === 'amber' ? 14 : m === 'cap' ? 11 : 8.4);
    return `<g transform="translate(${x} ${(y + up * k / 2 - (any ? 4 : 0)).toFixed(1)}) scale(${k})">${pile(m, h, 0, 0)}</g>`;
  }
  const hexPath = (x, y, r) => 'M' + [0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3; return (x + r * Math.sin(a)).toFixed(1) + ' ' + (y - r * Math.cos(a)).toFixed(1); }).join('L') + 'z';
  function habitat(id) {
    const cells = Cards.byId[id].cells, R = 25, at = cells.map(c => [Math.sqrt(3) * R * (c.q + c.r / 2), 1.5 * R * c.r]);
    const xs = at.map(p => p[0]), ys = at.map(p => p[1]), glow = Art.glow(id);
    const x0 = Math.min(...xs) - 26, y0 = Math.min(...ys) - 30, w = Math.max(...xs) - x0 + 26, h = Math.max(...ys) - y0 + 28;
    const draw = cells.map((c, i) => {
      const [x, y] = at[i], n = c.h || 1, any = !c.h && ['cap', 'amber', 'stem', 'basalt'].includes(c.m);
      return `<path d="${hexPath(x, y, R - 1.500)}" fill="${i ? '#2c2545' : '#3b3258'}" stroke="${i ? '#4d4370' : glow}" stroke-width="${i ? 1.500 : 3}"/>` + tall(c.m, n, x, y, any) +
        (any ? `<text x="${x}" y="${y + 17}" text-anchor="middle" font-size="9.500" font-weight="700" fill="#cfc4e4">any</text>` : '');
    });
    draw.push(draw.shift()); // the home is drawn last so its outline stays whole
    return `<svg viewBox="${x0} ${y0} ${w} ${h}" aria-hidden="true">${draw.join('')}</svg>`;
  }
  const describe = id => Cards.byId[id].cells.map((c, i) => (i ? '' : 'home: ') + NAMES[c.m] + (c.h > 1 ? ' ' + c.h + ' high' : '')).join(', next to ');
  const starSvg = on => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1l2.700 5.900l6.300.700l-4.700 4.300l1.300 6.300L10 15l-5.600 3.200l1.300-6.300L1 7.600l6.300-.700z"/></svg>`;
  const starsHtml = n => [0, 1, 2].map(i => starSvg(i < n)).join('');
  function cavernMap(c) {
    const p = c.hexes.map(([q, r]) => [Math.sqrt(3) * (q + r / 2), 1.5 * r]), xs = p.map(a => a[0]), ys = p.map(a => a[1]);
    const x = Math.min(...xs) - 1, y = Math.min(...ys) - 1.100;
    return `<svg class="map" viewBox="${x} ${y} ${Math.max(...xs) - x + 1} ${Math.max(...ys) - y + 1.100}" aria-hidden="true">` + p.map((a, i) => { const m = c.native[c.hexes[i].join(',')]; return `<path d="${hexPath(a[0], a[1], .9)}" fill="${m ? INK[m[0]][0] : '#6a5d92'}"/>`; }).join('') + '</svg>';
  }

  /* ---------- cards ---------- */
  function card(id, n, extra) {
    const c = Cards.byId[id], el = document.createElement('button');
    el.className = 'card ' + (extra || ''); el.style.setProperty('--glow', Art.glow(id)); el.dataset.id = id;
    el.innerHTML = `<span class="art">${Art.svg(id)}</span><span class="habitat">${habitat(id)}</span><span class="foot"><span class="name">${c.name}</span><span class="pips">${c.pts.map((p, i) => `<span class="pip${i < n ? ' on' : i === n ? ' next' : ''}">${p}</span>`).join('')}</span></span>`;
    el.setAttribute('aria-label', `${c.name}. ${describe(id)}. Points: ${c.pts.join(', ')}. ${n} settled.`);
    const show = () => { if (S && choosing < 0) Scene.highlight(sel >= 0 ? UG.spotsFor(S, S.hand[sel]) : UG.habitats(S, id).map(h => h.home), sel >= 0 ? undefined : Art.glow(id)); };
    el.addEventListener('pointerenter', show); el.addEventListener('pointerleave', () => hints());
    return el;
  }
  const slotSig = new WeakMap();
  function fill(list, i, sig, make) {
    const old = list.children[i]; if (old && slotSig.get(old) === sig) return old;
    const el = make(); slotSig.set(el, sig); if (old) old.replaceWith(el); else list.append(el); return el;
  }
  function renderCards() {
    const m = $('market').querySelector('.list'), h = $('held').querySelector('.list');
    S.market.forEach((id, i) => {
      const el = fill(m, i, 'm' + id, () => { if (id) return card(id, 0, 'enter'); const d = document.createElement('div'); d.className = 'slot'; d.textContent = S.deck.length ? 'Another will come' : 'No more creatures'; return d; });
      if (id) { el.disabled = S.took || S.over; el.onclick = () => take(i); }
    });
    for (let i = 0; i < UG.HOLD; i++) {
      const c = S.held[i], el = fill(h, i, c ? 'h' + c.id + c.n : 'h-', () => { if (c) return card(c.id, c.n); const d = document.createElement('div'); d.className = 'slot'; d.textContent = 'Free place'; return d; });
      if (c) { const ready = !S.over && UG.habitats(S, c.id).length > 0; el.classList.toggle('ready', ready); el.classList.toggle('choosing', choosing === i); el.onclick = () => chooseSettle(i); }
    }
    $('market').classList.toggle('spent', S.took || S.held.length >= UG.HOLD);
    $('heldNote').textContent = `${S.held.length} of ${UG.HOLD}`;
    $('done').innerHTML = S.done.map(c => `<span style="--glow:${Art.glow(c.id)}" title="${Cards.byId[c.id].name}: all settled, ${UG.cardPoints(c)} points">${Art.svg(c.id)}</span>`).join('');
    const hot = S.held.some(c => UG.habitats(S, c.id).length);
    document.querySelectorAll('#tabs button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tab === tab); b.classList.toggle('hot', b.dataset.tab === 'held' && hot && !S.over); });
    $('market').classList.toggle('off', tab !== 'market'); $('held').classList.toggle('off', tab !== 'held');
  }

  /* ---------- score ---------- */
  const CATS = [
    ['spring', 'Springs', 'Pools of 2, 3 or 4 score 2, 5 or 9. More than 4 adds nothing.'], ['moss', 'Moss', '1 each, or 2 beside a spring.'],
    ['basalt', 'Basalt', 'Heights 1, 2, 3 score 1, 4, 8, unless a neighbour is the same height.'], ['cap', 'Glowcaps', 'Heights 1 to 4 score 1, 3, 6, 10.'],
    ['amber', 'Amber', '1 for each other kind around it, and 2 more if raised on basalt.'], ['creatures', 'Creatures', 'The highest number lit on each card.'],
    ['web', 'Web of light', '1 for each creature in your largest linked group.'], ['dust', 'Dropped pieces', 'Minus 1 each.']
  ];
  const catIcon = k => (NAMES[k] ? icon(k, k === 'cap' ? 2 : 1) : k === 'creatures' ? Art.svg('lampmoth') : k === 'web' ? '<svg viewBox="0 0 24 24"><path d="M5 17L12 6L19 16" stroke="#fff3c9" stroke-width="2" fill="none"/><circle cx="5" cy="17" r="3.500" fill="#6fe8e0"/><circle cx="12" cy="6" r="3.500" fill="#ffc66e"/><circle cx="19" cy="16" r="3.500" fill="#ff8fb8"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 4v14M6 12l6 7l6-7" stroke="#b9aecb" stroke-width="2.500" fill="none"/></svg>');
  const tally = (by, rules) => '<table class="tally">' + CATS.filter(c => c[0] !== 'dust' || by.dust).map(([k, n, r]) => `<tr data-cat="${k}"><td>${catIcon(k)}</td><td>${n}${rules ? `<small>${r}</small>` : ''}</td><td>${by[k]}</td></tr>`).join('') + '</table>';
  function renderScore() {
    const sc = UG.score(S), from = shown, to = sc.total, el = $('score'), t0 = performance.now(); shown = to;
    if (from === to) el.textContent = to;
    else (function tick(t) { const u = Math.min(1, Math.max(0, (t - t0) / 450)); if (shown !== to) return; el.textContent = Math.round(from + (to - from) * u); if (u < 1) requestAnimationFrame(tick); })(t0);
    const c = Cards.CAVERNS.find(x => x.id === S.cavern), n = UG.stars(S);
    $('starRow').innerHTML = starsHtml(n); $('scoreBtn').title = `Stars at ${c.stars.join(', ')}. Click for the breakdown.`; $('scoreBtn').setAttribute('aria-label', `Score ${to}, ${n} of 3 stars. Show the breakdown.`);
    $('scorePanel').innerHTML = tally(sc.by, true) + `<p class="keys">Stars at ${c.stars.join(', ')} points.</p>`;
    const open = UG.openCount(S), turns = Math.ceil(S.bag.length / 6);
    $('facts').innerHTML = `<span class="opt">${c.name}</span><span>Turn <b>${S.turn}</b></span><span class="${open <= 6 ? 'low' : ''}" title="The game ends when ${UG.END_OPEN} or fewer are open at the end of a turn"><b>${open}</b> open hex${open === 1 ? '' : 'es'}</span><span class="opt" title="How many turns the bag can still refill the ledges">Bag: <b>${turns}</b> turns</span>`;
  }

  /* ---------- what to do now ---------- */
  function say(text, no) { const p = $('prompt'); p.textContent = text; p.classList.remove('no'); if (no) { void p.offsetWidth; p.classList.add('no'); Sound.play('no'); } }
  function promptNow() {
    if (S.over) return say('');
    if (choosing >= 0) return say(`Choose a glowing hex for the ${Cards.byId[S.held[choosing].id].name}.`);
    if (!S.drafted) return say(S.turn === 1 && !past.length ? 'Take one of the four clusters below.' : 'Take a cluster.');
    if (S.hand.length) return say(`Place the ${NAMES[S.hand[sel]] || 'piece'} on a glowing hex.${S.hand.length > 1 ? ` ${S.hand.length} left.` : ''}`);
    if (S.held.some(c => UG.habitats(S, c.id).length)) return say('A creature can settle. Click its card.');
    say(!S.took && S.held.length < UG.HOLD ? 'Call a creature to follow, or end the turn.' : 'All placed. End the turn.');
  }
  function hints() {
    if (!S || inMenu) return;
    if (choosing >= 0) Scene.highlight(UG.habitats(S, S.held[choosing].id).map(h => h.home), Art.glow(S.held[choosing].id));
    else Scene.highlight(sel >= 0 && S.hand[sel] ? UG.spotsFor(S, S.hand[sel]) : []);
    Scene.danger(S.over ? -1 : UG.crumbling(S, S.drafted ? undefined : hoverLedge));
  }
  function refresh() {
    if (sel >= S.hand.length) sel = S.hand.length - 1; Scene.select(sel); cursor = -1;
    renderCards(); renderScore(); promptNow(); hints();
    $('undoBtn').disabled = busy || !past.length; $('dumpBtn').hidden = !S.hand.length; $('endBtn').disabled = busy || S.over || !S.drafted || S.hand.length > 0;
  }
  function act(fn) { past.push(JSON.stringify(S)); try { return fn(); } catch (e) { past.pop(); throw e; } finally { store.set('save', S); } }
  const free = () => S && !inMenu && !busy && !S.over;

  /* ---------- numbers that float ---------- */
  function pop(at, text, colour, delay = 0) {
    if (!at) return; const d = document.createElement('div'); d.className = 'pop'; d.textContent = text; if (colour) d.style.setProperty('--c', colour); $('float').append(d);
    const half = d.offsetWidth * .63 + 6, px = Math.min(innerWidth - half, Math.max(half, at.x)), x = `translate(${px}px,${at.y}px) translate(-50%,-50%)`;
    d.animate([{ transform: x + ' scale(.3)', opacity: 0 }, { transform: x + ' translateY(-14px) scale(1.25)', opacity: 1, offset: .2 }, { transform: x + ' translateY(-26px) scale(1)', opacity: 1, offset: .7 }, { transform: x + ' translateY(-54px)', opacity: 0 }], { duration: 1300, delay, easing: 'ease-out', fill: 'both' }).finished.then(() => d.remove(), () => d.remove());
  }
  const signed = n => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
  let tip = null;
  function setTip(html, at) { if (!html) { if (tip) tip.hidden = true; return; } if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; $('float').append(tip); } tip.hidden = false; tip.innerHTML = html; tip.at = at; moveTip(); }
  function moveTip() { if (tip && !tip.hidden) { const p = tip.at(); if (p) tip.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-150%)`; } }

  /* ---------- the player's actions ---------- */
  async function draft(i) {
    if (!free() || S.drafted || !S.ledges[i]) return;
    hoverLedge = -1; setTip(null); act(() => UG.draft(S, i)); sel = 0; Sound.play('pick'); const go = Scene.draft(i); refresh(); await go;
  }
  function choose(i) { if (!free() || !S.hand[i]) return; choosing = -1; if (sel !== i) Sound.play('click'); sel = i; Scene.setGhost(null); setTip(null); refresh(); }
  async function place(k) {
    if (!free() || !S.hand[sel]) return; const m = S.hand[sel], i = sel;
    if (!UG.canPlace(S, m, k)) return say(S.hexes[k].light ? 'A creature lives there. Nothing more can go on top.' : RULE[m], true);
    const before = UG.score(S).total; act(() => UG.place(S, i, k)); const diff = UG.score(S).total - before;
    sel = S.hand.length ? Math.min(i, S.hand.length - 1) : -1; setTip(null); const game = S, go = Scene.place(i, k); refresh(); await Scene.wait(.46);
    if (diff && S === game && !inMenu) pop(Scene.screen(k), signed(diff), diff > 0 ? '#fff3c9' : '#ff9d8a'); await go;
  }
  async function dump() { if (!free() || !S.hand.length) return; const i = Math.max(0, sel), at = Scene.handScreen(i); act(() => UG.dump(S, i)); pop(at, '−1', '#ff9d8a'); Sound.play('undo'); const go = Scene.dump(i); sel = S.hand.length ? Math.min(i, S.hand.length - 1) : -1; refresh(); await go; }
  function take(i) {
    if (!free() || S.took || !S.market[i]) return;
    if (S.held.length >= UG.HOLD) return say('You already follow four creatures. Settle one fully to free a place.', true);
    const from = $('market').querySelector('.list').children[i], a = from.getBoundingClientRect(), slot = S.held.length;
    act(() => UG.takeCard(S, i)); Sound.play('call'); const fly = from.cloneNode(true); if (innerWidth <= 900) tab = 'held'; refresh();
    const to = $('held').querySelector('.list').children[slot], b = to.getBoundingClientRect(); if (calmQuery.matches) return;
    fly.classList.add('flying'); fly.classList.remove('enter'); fly.removeAttribute('id'); Object.assign(fly.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' }); document.body.append(fly); to.style.visibility = 'hidden';
    fly.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: `translate(${(a.left - b.left) / 2}px,${(a.top - b.top) / 2 - 46}px) scale(1.080) rotate(2deg)`, offset: .5 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,.1,.2,1)' }).finished.catch(() => {}).then(() => { fly.remove(); to.style.visibility = ''; });
  }
  function chooseSettle(i) {
    if (!free() || !S.held[i]) return; if (choosing === i) { choosing = -1; return refresh(); }
    const c = S.held[i], spots = UG.habitats(S, c.id);
    if (!spots.length) return say(`No home for the ${Cards.byId[c.id].name} yet. The outlined hex on its card is where it settles.`, true);
    if (spots.length === 1) return settle(i, spots[0].home); choosing = i; Scene.setGhost(null); Sound.play('click'); refresh();
  }
  async function settle(i, k) {
    const id = S.held[i].id, before = UG.score(S).total, r = act(() => UG.settle(S, i, k)), diff = UG.score(S).total - before; choosing = -1; setTip(null); Scene.highlight([]);
    const game = S, go = Scene.settle(k, r.spot.cells, id, UG.clone(S)); refresh(); await Scene.wait(.55); if (S !== game || inMenu) return;
    const at = Scene.screen(k); at.y -= 62; pop(at, signed(diff), Art.glow(id)); if (r.full) pop(Scene.screen(k, .2), Cards.byId[id].name + ' complete', Art.glow(id), 350); await go;
  }
  async function endTurn() {
    if (!free()) return; if (!S.drafted) return say('Take a cluster first.', true); if (S.hand.length) return say('Place or drop your pieces first.', true);
    const ev = UG.endTurn(S); past = []; choosing = -1; sel = -1; busy = true; store.set('save', S); if (innerWidth <= 900) tab = 'market'; refresh(); const game = S;
    await Scene.endTurn(ev, S); if (S !== game || inMenu) return; busy = false; if (ev.over) return finish(ev.why); refresh();
  }
  function undo() { if (busy || !past.length || inMenu) return; S = JSON.parse(past.pop()); store.set('save', S); sel = S.hand.length ? 0 : -1; choosing = -1; setTip(null); Sound.play('undo'); Scene.load(S); refresh(); }

  /* ---------- the end ---------- */
  async function finish(why) {
    const game = S, sc = UG.score(S), stars = UG.stars(S), best = store.get('best', {}), old = best[S.cavern] || { score: 0, stars: 0 }, record = sc.total > old.score, again = S.cavern;
    if (record) { best[S.cavern] = { score: sc.total, stars }; store.set('best', best); } store.drop('save');
    refresh(); Scene.highlight([]); say(why === 'floor' ? 'The floor is full.' : 'The bag is empty.');
    $('endBody').innerHTML = `<h2>${stars === 3 ? 'The cavern is ablaze' : stars === 2 ? 'The cavern glows' : stars === 1 ? 'A light in the dark' : 'A first glimmer'}</h2><div class="total"><b>0</b><span class="stars">${starsHtml(0)}</span></div>${tally({ spring: 0, moss: 0, basalt: 0, cap: 0, amber: 0, creatures: 0, web: 0, dust: sc.by.dust }, false)}<p id="record" class="keys">&nbsp;</p><div class="row"><button class="main" id="again">New deal</button><button id="same">Same deal again</button><button id="leave">Caverns</button></div>`;
    $('again').onclick = () => { daily = false; begin(again, fresh()); }; $('same').onclick = () => begin(again, game.seed); $('leave').onclick = () => { $('end').close(); openMenu(); };
    await Scene.wait(.9); let sum = 0, n = 0; const live = () => S === game && !inMenu;
    for (const [cat] of CATS) {
      if (!live()) return; const parts = sc.parts.filter(p => p.cat === cat && p.pts); if (!parts.length) continue;
      const colour = Scene.DUST[cat] || '#fff3c9'; Scene.highlight(parts.flatMap(p => p.keys), colour); parts.forEach(p => { Scene.pulse(p.keys, colour); if (p.keys.length) pop(Scene.screen(p.keys[0]), signed(p.pts), colour); });
      Sound.play('count', n++); say(`${CATS.find(c => c[0] === cat)[1]}: ${sc.by[cat]}`); await Scene.wait(.85);
    }
    if (!live()) return; Scene.highlight([]); Scene.finale(); say(''); $('end').showModal(); n = 0;
    for (const row of $('endBody').querySelectorAll('tr')) { if (!live() || !$('end').open) return; const v = sc.by[row.dataset.cat]; sum += v; row.lastChild.textContent = v; $('endBody').querySelector('.total b').textContent = sum; if (v) { Sound.play('count', n++); await Scene.wait(.16); } }
    for (let i = 1; i <= stars; i++) { await Scene.wait(.32); if (!live()) return; $('endBody').querySelector('.stars').innerHTML = starsHtml(i); Sound.play('star', i); }
    const c = Cards.CAVERNS.find(x => x.id === again); $('record').textContent = record ? (old.score ? `A new best. The old one was ${old.score}.` : 'Your first score in this cavern.') : `Your best here is ${old.score}. ${stars < 3 ? `Next star at ${c.stars[stars]}.` : ''}`;
  }

  /* ---------- menu, help, start ---------- */
  const fresh = () => Math.random().toString(36).slice(2, 9);
  const today = () => { const d = new Date(); return `day-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function insets() {
    const w = innerWidth; if (inMenu) return Scene.setInsets(w > 900 ? { l: w * .42, r: w * .03, t: 10, b: innerHeight * .3 } : { l: 0, r: 0, t: 0, b: innerHeight * .5 });
    Scene.setInsets(w > 900 ? { l: (w > 1120 ? 232 : 196) + 22, r: (w > 1120 ? 232 : 196) + 22, t: 66, b: 74 } : { l: 4, r: 4, t: w > 560 ? 54 : 78, b: 276 });
  }
  function demo() { // a finished-looking cavern behind the menu
    const s = UG.newGame('cradle', 'menu'), put = { '0,0': ['stem', 'stem', 'stem', 'cap'], '1,0': ['moss'], '-1,0': ['spring'], '-1,1': ['spring'], '-2,1': ['spring'], '0,1': ['basalt', 'amber'], '1,-1': ['basalt', 'basalt', 'basalt'], '0,-1': ['basalt', 'basalt'], '-1,-1': ['cap'], '-2,0': ['moss'], '2,-1': ['stem', 'cap'], '0,-2': ['amber'], '1,-2': ['stem', 'stem', 'cap'], '-3,1': ['basalt', 'basalt'], '-2,2': ['moss'], '0,-3': ['moss'], '-1,2': ['stem', 'cap'], '2,-2': ['spring'], '2,-3': ['moss'] };
    for (const k in put) s.hexes[k].stack = put[k]; Object.entries({ '0,0': 'owlet', '1,0': 'mosshare', '-1,0': 'axolotl', '1,-1': 'swift', '-1,2': 'lampmoth', '2,-2': 'olm' }).forEach(([k, id]) => { s.hexes[k].light = id; }); return s;
  }
  function openMenu() {
    inMenu = true; busy = false; setTip(null); $('game').hidden = true; $('menu').hidden = false; $('menu').classList.remove('gone'); $('scorePanel').hidden = true;
    const best = store.get('best', {}), saved = store.get('save', null); $('continueBtn').hidden = !(saved && saved.v === 1 && !saved.over);
    $('caverns').innerHTML = ''; for (const c of Cards.CAVERNS) { const b = document.createElement('button'), r = best[c.id]; b.className = 'cavern'; b.dataset.cavern = c.id; b.innerHTML = `${cavernMap(c)}<strong>${c.name}</strong><span>${c.note}</span><span class="best"><span class="stars">${starsHtml(r ? r.stars : 0)}</span>${r ? 'Best ' + r.score : 'Not played yet'}</span>`; b.onclick = () => begin(c.id, $('daily').checked ? today() : fresh()); $('caverns').append(b); }
    Scene.showLedges(false); insets(); Scene.load(demo(), true); Scene.danger(-1); Scene.highlight([]);
  }
  async function enter(state, intro) {
    Sound.start(); S = state; past = []; sel = S.hand.length ? 0 : -1; choosing = -1; shown = UG.score(S).total; tab = 'market'; hoverLedge = -1; inMenu = false; busy = true;
    if ($('end').open) $('end').close(); $('float').querySelectorAll('.pop').forEach(p => p.remove()); $('menu').classList.add('gone'); setTimeout(() => { if (!inMenu) $('menu').hidden = true; }, 420); $('game').hidden = false; $('scorePanel').hidden = true; $('scoreBtn').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.list').forEach(l => { l.innerHTML = ''; }); Scene.showLedges(true); insets(); store.set('save', S); const game = S, go = Scene.load(S, intro); refresh();
    if (!opts.seen) { opts.seen = true; store.set('opts', opts); help(); } await go; if (S !== game || inMenu) return; busy = false; refresh();
  }
  const begin = (cavern, seed) => enter(UG.newGame(cavern, seed), true);
  function resume() { const s = store.get('save', null); if (s) enter(s, true); }
  function help() {
    const how = [['spring', 1, 'Bare floor only. Pools of 2, 3 or 4 linked springs score 2, 5 or 9. A fifth adds nothing, so start another pool.'], ['moss', 1, 'Bare floor only. Scores 1, or 2 beside a spring.'], ['basalt', 3, 'Stacks up to three. Heights 1, 2, 3 score 1, 4, 8, but nothing if a neighbouring pillar is the same height.'], ['stem', 2, 'Stacks up to three. Scores nothing until a glowcap tops it.'], ['cap', 3, 'On the floor or on stems, and it closes the stack. Total heights 1 to 4 score 1, 3, 6, 10.'], ['amber', 2, 'On the floor or on a single basalt. Scores 1 for each other kind of piece around it, and 2 more on basalt.']];
    $('helpBody').innerHTML = `<h2>How to play</h2>
      <h3>Each turn</h3><p>Take one of the four clusters and place its three pieces. When you end the turn, the oldest ledge you left behind crumbles and its pieces are lost. It is marked, so you can see it coming.</p>
      <h3>The pieces</h3><div class="pieces">${how.map(([m, n, t]) => `<div>${icon(m, n)}<b>${NAMES[m]}</b><p>${t}</p></div>`).join('')}</div>
      <h3>The creatures</h3><p>Once a turn you can call a creature and follow up to four. Its card shows a habitat, which counts any way round. Build it with the exact heights shown and the card lights up: click it, and the creature settles on the outlined hex. That hex is then closed. Build the habitat again elsewhere to settle more and score the next number.</p><p>Your largest group of neighbouring creatures scores 1 more for each.</p>
      <h3>The end</h3><p>The game ends after a turn that leaves two or fewer hexes open, or when the bag runs out. Any piece you cannot use can go in the chasm for minus 1.</p>
      <p class="keys">Drag to turn the cavern. Keys: 1 to 4 take a cluster or pick a piece, arrows and Enter place it, Enter ends the turn, Z undoes, Q and E turn the cavern, Escape cancels.</p>
      <div class="row"><button class="main" id="helpOk">Got it</button></div>`;
    if (!$('help').open) $('help').showModal(); $('help').scrollTop = 0; $('helpOk').onclick = () => $('help').close();
  }

  /* ---------- wiring ---------- */
  function onHover(at) {
    if (!free()) { Scene.setGhost(null); setTip(null); return false; }
    const was = hoverLedge; hoverLedge = at && at.type === 'ledge' && !S.drafted ? at.i : -1; if (was !== hoverLedge) Scene.danger(UG.crumbling(S, S.drafted ? undefined : hoverLedge));
    if (at && at.type === 'hex' && choosing >= 0) return UG.habitats(S, S.held[choosing].id).some(h => h.home === at.k);
    if (at && at.type === 'hex' && S.hand[sel] && UG.canPlace(S, S.hand[sel], at.k)) { preview(at.k); return true; }
    Scene.setGhost(null); setTip(null);
    if (hoverLedge >= 0 && S.ledges[hoverLedge]) { const i = hoverLedge; setTip(S.ledges[i].p.map(m => NAMES[m]).join(', '), () => Scene.ledgeScreen(i, 1.7)); return true; }
    return !!at && at.type === 'hand';
  }
  let lastPreview = '';
  function preview(k) {
    const sig = k + sel + S.hand.join() + past.length; Scene.setGhost(S.hand[sel], k); if (sig === lastPreview && tip && !tip.hidden) return; lastPreview = sig;
    const c = UG.clone(S), before = UG.score(S).total; UG.place(c, sel, k); const d = UG.score(c).total - before;
    const homes = S.held.filter(h => UG.habitats(c, h.id).length > UG.habitats(S, h.id).length).map(h => Cards.byId[h.id].name); setTip(`${signed(d)}${homes.length ? `<em>${homes.join(' and ')} could settle</em>` : ''}`, () => Scene.screen(k, 2.2));
  }
  function onTap(at) {
    if (!free()) return; if (at.type === 'ledge') return S.drafted ? undefined : draft(at.i); if (at.type === 'hand') return choose(at.i);
    if (choosing >= 0) { if (UG.habitats(S, S.held[choosing].id).some(h => h.home === at.k)) return settle(choosing, at.k); choosing = -1; return refresh(); }
    if (S.hand[sel]) return place(at.k); if (!S.drafted) say('Take a cluster first.', true);
  }
  function onFrame() {
    moveTip(); const d = $('doom'); if (!S || inMenu) return; const i = S.over || busy || S.drafted ? -1 : UG.crumbling(S, hoverLedge); d.hidden = i < 0; if (i >= 0) { const p = Scene.ledgeScreen(i, -.2, 1.45); d.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-10%)`; }
  }
  function onKey(ev) {
    if (ev.ctrlKey && ev.key.toLowerCase() === 'z') { ev.preventDefault(); return undo(); } if (ev.ctrlKey || ev.metaKey || ev.altKey || inMenu || document.querySelector('dialog[open]')) return;
    const k = ev.key, n = Number(k), onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (n >= 1 && n <= 4) return S.drafted ? choose(n - 1) : draft(n - 1); if (k === 'z' || k === 'Z') return undo(); if (k === 'q' || k === 'Q') return Scene.rotate(-1); if (k === 'e' || k === 'E') return Scene.rotate(1);
    if (k === 'Escape') { choosing = -1; $('scorePanel').hidden = true; $('scoreBtn').setAttribute('aria-expanded', 'false'); Scene.setGhost(null); setTip(null); return S && refresh(); } if (!free()) return;
    const spots = choosing >= 0 ? UG.habitats(S, S.held[choosing].id).map(h => h.home) : S.hand[sel] ? UG.spotsFor(S, S.hand[sel]) : [];
    if (k.startsWith('Arrow') && spots.length) { ev.preventDefault(); if (onButton) document.activeElement.blur(); const step = k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1; cursor = cursor < 0 ? 0 : (cursor + step + spots.length) % spots.length; if (choosing < 0) preview(spots[cursor]); else Scene.highlight([spots[cursor]], Art.glow(S.held[choosing].id)); return; }
    if (k === 'Enter' && !onButton) { if (cursor >= 0 && spots[cursor]) return choosing >= 0 ? settle(choosing, spots[cursor]) : place(spots[cursor]); if (!S.hand.length && S.drafted) endTurn(); }
  }
  function toggles() { $('musicBtn').textContent = 'Music ' + (opts.music ? 'on' : 'off'); $('soundBtn').textContent = 'Sound ' + (opts.sound ? 'on' : 'off'); $('musicBtn').setAttribute('aria-pressed', opts.music); $('soundBtn').setAttribute('aria-pressed', opts.sound); Sound.set({ sound: opts.sound, music: opts.music }); store.set('opts', opts); }

  try {
    Scene.init($('stage'), { tap: onTap, press: h => choose(h.i), hover: onHover, frame: onFrame, sound: (...a) => Sound.play(...a) }, { calm: calmQuery.matches, lockQuality: query.has('hq') });
  } catch (e) { const d = document.createElement('div'); d.className = 'sorry'; d.textContent = 'Underglow draws in 3D and needs WebGL, which this browser has turned off. Turn on hardware acceleration in its settings, or try another browser.'; document.body.append(d); return; }
  calmQuery.addEventListener('change', e => Scene.setCalm(e.matches));
  $('undoBtn').onclick = undo; $('dumpBtn').onclick = dump; $('endBtn').onclick = endTurn; $('turnL').onclick = () => Scene.rotate(-1); $('turnR').onclick = () => Scene.rotate(1); $('toMenu').onclick = openMenu;
  $('helpBtn').onclick = $('menuHelp').onclick = help; $('continueBtn').onclick = resume; $('soundBtn').onclick = () => { opts.sound = !opts.sound; toggles(); Sound.play('click'); }; $('musicBtn').onclick = () => { opts.music = !opts.music; toggles(); };
  $('scoreBtn').onclick = () => { const p = $('scorePanel'); p.hidden = !p.hidden; $('scoreBtn').setAttribute('aria-expanded', !p.hidden); };
  document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.tab; refresh(); const r = tab === 'held' && document.querySelector('#held .ready'); if (r) r.scrollIntoView({ block: 'nearest', inline: 'center' }); }; });
  $('help').addEventListener('click', e => { if (e.target === $('help')) $('help').close(); }); $('end').addEventListener('cancel', e => e.preventDefault());
  addEventListener('keydown', onKey); addEventListener('resize', insets); toggles(); openMenu();
  window.UGApp = { get state() { return S; }, get busy() { return busy; }, get inMenu() { return inMenu; } };
})();
