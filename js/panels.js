/* Underglow: saved settings and records, and the help, field guide and settings panels. */
(function (root) {
  'use strict';
  const Cards = root.UGCards, Art = root.UGArt, Draw = root.UGDraw, Scene = root.UGScene, Sound = root.UGAudio, X = root.UGScenarios, $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('underglow.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('underglow.' + k, JSON.stringify(v)); } catch (e) { /* private window: play on without saving */ } },
    drop(k) { try { localStorage.removeItem('underglow.' + k); } catch (e) { /* same */ } }
  };
  /** Saved results by name. Anything in them that is not a number of ours counts as nothing. */
  function table(k) {
    const got = store.get(k, null), out = {}, blank = k === 'guide' ? { lit: 0, full: 0 } : { score: 0, stars: 0, plays: 0 };
    if (got && typeof got === 'object') for (const id in got) if (got[id] && typeof got[id] === 'object') { out[id] = Object.assign({}, blank); for (const f in blank) if (Number.isFinite(got[id][f])) out[id][f] = got[id][f]; }
    return out;
  }
  const old = store.get('opts', {}) || {}, level = (v, d) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
  const opts = {
    sfx: level(old.sfx, old.sound === false ? 0 : .7), music: level(old.music, old.music === false ? 0 : .5),
    mute: !!old.mute, fast: !!old.fast, graphics: ['high', 'low'].includes(old.graphics) ? old.graphics : 'auto', autoEnd: !!old.autoEnd, tips: old.tips !== false, seenTips: Object.assign({}, typeof old.seenTips === 'object' ? old.seenTips : null)
  };
  const hq = new URLSearchParams(location.search).has('hq'); let applied = '';
  function apply() {
    Sound.set({ sfx: opts.sfx, music: opts.music, mute: opts.mute }); Scene.setSpeed(opts.fast ? .5 : 1);
    if (applied !== opts.graphics) { applied = opts.graphics; Scene.setQuality(hq ? 'high' : opts.graphics); } store.set('opts', opts);
  }

  function open(html) {
    $('panelBody').innerHTML = html; if (!$('panel').open) $('panel').showModal(); $('panel').scrollTop = 0;
    $('panelBody').querySelectorAll('[data-close]').forEach(b => { b.onclick = () => $('panel').close(); });
  }
  $('panel').addEventListener('click', e => { if (e.target === $('panel')) $('panel').close(); });
  $('panel').addEventListener('close', () => { if (api.changed) api.changed(); });

  function help() {
    const { icon, NAMES, flame, lantern } = Draw;
    const how = [['spring', 1, 'Bare floor only. Pools of 2, 3 or 4 linked springs score 2, 5 or 9. A fifth adds nothing, so start another pool.'], ['moss', 1, 'Bare floor only. Scores 1, or 2 beside a spring.'], ['basalt', 3, 'Stacks up to three. Heights 1, 2, 3 score 1, 4, 8, but nothing if a neighbouring pillar is the same height.'], ['stem', 2, 'Stacks up to three. Scores nothing until a glowcap tops it.'], ['cap', 3, 'On the floor or on stems, and it closes the stack. Total heights 1 to 4 score 1, 3, 6, 10.'], ['amber', 2, 'On the floor or on a single basalt. Scores 1 for each other kind of piece around it, and 2 more on basalt.']];
    open(`<h2>How to play</h2>
      <h3>Each turn</h3><p>Take one of the four clusters and place its three pieces. When the turn ends, the oldest ledge you left behind crumbles. It is cracked, so you can see it coming.</p>
      <h3>The pieces</h3><div class="pieces">${how.map(([m, n, t]) => `<div>${icon(m, n)}<b>${NAMES[m]}</b><p>${t}</p></div>`).join('')}</div>
      <h3>The creatures</h3><p>Call one creature a turn and follow up to four. A card shows a habitat, which counts any way round, with the exact heights to build. Point at a card to see the best place for it. When it lights up, click it: the creature moves in and that hex is closed. Build the habitat again elsewhere to score the next number on the card.</p><p>Let a creature go with the × on its card. It keeps what it has earned. Your largest group of neighbouring creatures scores 1 more for each.</p>
      <div class="pieces"><div>${flame}<b>Embers</b><p>You start with one and earn one for each card you finish. Spend one to stop the ledges crumbling this turn, or to bring four new callers and call again.</p></div><div>${lantern(true)}<b>Wishes</b><p>Every deal has two, shown at the top. Meet one by the end for its extra points.</p></div></div>
      <h3>Scenarios</h3><p>These have goals in place of wishes. Click a scenario's name at the top of the game to read its goals and rules again.</p>
      <h3>The end</h3><p>The game ends after a turn that leaves two or fewer hexes open. A piece you cannot use can be dropped in the chasm for minus 1.</p>
      <p class="keys">Drag to turn the cavern, or drag a piece onto a hex. Keys: 1 to 4 take a cluster or pick a piece, arrows and Enter place it, Enter ends the turn, Z undoes, Q and E turn the cavern, M mutes, H opens this page.</p>
      <div class="row"><button class="main" data-close>Close</button></div>`);
  }
  function guide() {
    const seen = table('guide'), met = Cards.CREATURES.filter(c => seen[c.id] && seen[c.id].lit).length;
    open(`<h2>Field guide</h2><p>${met ? `You have settled ${met} of the ${Cards.CREATURES.length} creatures.` : 'Creatures light up here once you have settled them in a finished game.'}</p>
      <div class="guide">${Cards.CREATURES.map(c => { const g = seen[c.id] || {}; return `<div class="entry${g.lit ? ' met' : ''}" style="--glow:${Art.glow(c.id)}"><span class="art">${Art.svg(c.id)}</span><b>${c.name}</b><span class="habitat">${Draw.habitat(c.id)}</span><small>${c.pts.join(', ')} points</small><small>${g.lit ? `Settled ${g.lit}, card finished ${g.full || 0}` : 'Not settled yet'}</small></div>`; }).join('')}</div>
      <div class="row"><button class="main" data-close>Close</button></div>`);
  }
  /* ---------- scenarios ---------- */
  const records = () => table('scen'), aims = x => x.goals.map(X.describe);
  /** Every scenario by chapter. pick(x) is called with the one chosen. */
  function scenarios(pick, here) {
    const got = records(), won = X.LIST.filter(x => got[x.id] && got[x.id].stars).length, stars = X.LIST.reduce((n, x) => n + ((got[x.id] || {}).stars || 0), 0);
    open(`<h2>Scenarios</h2><p>Each one sets its own goals, and many bend the rules. Meet every goal by the end for the first star. Points earn the other two. ${won ? `You have finished ${won} of ${X.LIST.length}, with ${stars} stars.` : 'Play them in any order.'}</p>
      ${X.CHAPTERS.map(ch => `<h3>${ch.name} <small>${ch.note}</small></h3><div class="scenes">${ch.list.map(x => { const r = got[x.id] || {}; return `<button class="scene${r.stars ? ' won' : ''}" data-scene="${x.id}">${Draw.cavernMap(x.map, x)}<strong>${x.no}. ${x.name}</strong><span>${aims(x).join('. ')}.</span><span class="best"><span class="stars">${Draw.starsHtml(r.stars || 0)}</span>${r.stars ? 'Best ' + r.score : ''}</span></button>`; }).join('')}</div>`).join('')}
      <div class="row"><button class="main" data-close>Close</button></div>`);
    $('panelBody').querySelectorAll('[data-scene]').forEach(b => { b.onclick = () => pick(X.byId[b.dataset.scene]); }); if (here) $('panelBody').querySelector(`[data-scene=${here}]`).scrollIntoView({ block: 'center' });
  }
  /** What a scenario asks for. how: { begin, back } on the way in, { again } while it is being played. */
  function brief(x, how) {
    const r = records()[x.id] || {}, twists = X.twists(x);
    open(`<div class="brief">${Draw.cavernMap(x.map, x)}<div><h2>${x.name}</h2><p>${x.tale}</p></div></div>
      <h3>Goals</h3><ul class="aims">${aims(x).map(t => `<li>${Draw.lantern(true)}${t}</li>`).join('')}</ul>
      ${twists.length ? `<h3>What is different</h3><ul class="twists">${twists.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
      <h3>Stars</h3><ul class="marks"><li><span class="stars">${Draw.starsHtml(1)}</span>Meet every goal</li><li><span class="stars">${Draw.starsHtml(2)}</span>and score ${x.marks[0]}</li><li><span class="stars">${Draw.starsHtml(3)}</span>and score ${x.marks[1]}</li></ul>
      ${r.plays ? `<p class="keys">Played ${r.plays === 1 ? 'once' : r.plays + ' times'}. ${r.stars ? `Best score ${r.score}.` : 'Not finished yet.'}</p>` : ''}
      <div class="row">${how.begin ? '<button class="main" id="sceneGo">Begin</button><button id="sceneBack">All scenarios</button>' : '<button class="main" data-close>Back to the game</button><button id="sceneAgain">Start again</button>'}</div>`);
    if (how.begin) { $('sceneGo').onclick = () => { $('panel').close(); how.begin(); }; $('sceneBack').onclick = how.back; $('sceneGo').focus(); } else $('sceneAgain').onclick = () => { $('panel').close(); how.again(); };
  }
  function settings() {
    const radio = (name, now, list) => `<fieldset><legend>${name[1]}</legend>${list.map(([v, t]) => `<label><input type="radio" name="${name[0]}" value="${v}"${v === now ? ' checked' : ''}> ${t}</label>`).join('')}</fieldset>`;
    open(`<h2>Settings</h2><div class="settings">
      <label class="slide">Sound <input type="range" id="setSfx" min="0" max="10" value="${Math.round(opts.sfx * 10)}"></label><label class="slide">Music <input type="range" id="setMusic" min="0" max="10" value="${Math.round(opts.music * 10)}"></label>
      <label class="check"><input type="checkbox" id="setMute"${opts.mute ? ' checked' : ''}> Mute everything</label>
      ${radio(['speed', 'Animation'], opts.fast ? 'fast' : 'normal', [['normal', 'Normal'], ['fast', 'Fast']])}${radio(['graphics', 'Graphics'], opts.graphics, [['auto', 'Adjust to this computer'], ['high', 'Always high'], ['low', 'Low']])}
      <label class="check"><input type="checkbox" id="setAuto"${opts.autoEnd ? ' checked' : ''}> End the turn by itself when nothing is left to do</label>
      <label class="check"><input type="checkbox" id="setTips"${opts.tips ? ' checked' : ''}> Show tips while I play</label></div>
      <div class="row"><button class="main" data-close>Close</button></div>`);
    $('setSfx').oninput = e => { opts.sfx = e.target.value / 10; Sound.start(); apply(); Sound.play('click'); }; $('setMusic').oninput = e => { opts.music = e.target.value / 10; Sound.start(); apply(); };
    $('setMute').onchange = e => { opts.mute = e.target.checked; apply(); }; $('setAuto').onchange = e => { opts.autoEnd = e.target.checked; apply(); };
    $('setTips').onchange = e => { opts.tips = e.target.checked; if (opts.tips) opts.seenTips = {}; apply(); };
    $('panelBody').querySelectorAll('[name=speed]').forEach(r => { r.onchange = () => { opts.fast = r.value === 'fast'; apply(); }; }); $('panelBody').querySelectorAll('[name=graphics]').forEach(r => { r.onchange = () => { opts.graphics = r.value; apply(); }; });
  }
  const api = root.UGPanels = { store, table, opts, apply, help, guide, settings, scenarios, brief, records, changed: null };
})(window);
