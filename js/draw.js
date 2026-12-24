/* Underglow: the small flat drawings on the page: pieces, habitats, maps, stars, icons. */
(function (root) {
  'use strict';
  const Cards = root.UGCards, Art = root.UGArt;
  const NAMES = { spring: 'Spring', moss: 'Moss', basalt: 'Basalt', stem: 'Stem', cap: 'Glowcap', amber: 'Amber' };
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
  /** A small map. A scenario adds what is already built and which hexes it marks. */
  function cavernMap(c, plot) {
    const built = Object.assign({}, c.native, plot && plot.start), named = plot ? plot.goals.flatMap(g => g.keys || []) : [];
    const p = c.hexes.map(([q, r]) => [Math.sqrt(3) * (q + r / 2), 1.5 * r]), xs = p.map(a => a[0]), ys = p.map(a => a[1]);
    const x = Math.min(...xs) - 1, y = Math.min(...ys) - 1.100;
    return `<svg class="map" viewBox="${x} ${y} ${Math.max(...xs) - x + 1} ${Math.max(...ys) - y + 1.100}" aria-hidden="true">` + p.map((a, i) => { const k = c.hexes[i].join(','), m = built[k]; return `<path d="${hexPath(a[0], a[1], .9)}" fill="${m ? INK[m[m.length - 1]][0] : named.includes(k) ? '#ffc66e' : '#6a5d92'}"/>`; }).join('') + '</svg>';
  }
  const flame = '<svg class="flame" viewBox="0 0 16 20" aria-hidden="true"><path d="M8 0c1 4 6 6 6 12a6 6 0 0 1-12 1c-.2-3 2-4 2-7c2 1 2.600 2 3 3.400C8.600 7 8.800 3 8 0z" fill="#ff9d3c"/><path d="M8 9c.6 2 3 3 3 5.600a3 3 0 0 1-6 0C5 12.600 7.500 11.500 8 9z" fill="#ffe08a"/></svg>';
  const lantern = met => `<svg class="lantern${met ? ' on' : ''}" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 6h8l1.500 9h-11z"/><path d="M7 6a3 3 0 0 1 6 0M4 17h12" fill="none" stroke-width="1.800" stroke-linecap="round"/></svg>`;
  root.UGDraw = { NAMES, INK, icon, habitat, describe, starsHtml, cavernMap, flame, lantern };
})(window);
