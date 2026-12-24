/* Underglow: the creatures, the habitats they want, and the caverns.
 * A habitat is a list of cells in axial coordinates. The first cell is the home,
 * where the creature settles. m = material on top, h = exact height (omit = any). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UGCards = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const c = (q, r, m, h) => (h ? { q, r, m, h } : { q, r, m });

  // pts[n] = total points once n+1 of this creature have settled
  const CREATURES = [
    { id: 'lampmoth',   name: 'Lampmoth',       pts: [3, 8, 14],     cells: [c(0,0,'cap',2), c(1,0,'moss')] },
    { id: 'olm',        name: 'Olm',            pts: [3, 8, 14],     cells: [c(0,0,'spring'), c(1,0,'spring'), c(-1,0,'basalt',1)] },
    { id: 'glasssnail', name: 'Glass Snail',    pts: [2, 5, 9, 14],  cells: [c(0,0,'moss'), c(1,0,'cap',1)] },
    { id: 'foldedbat',  name: 'Folded Bat',     pts: [6, 14],        cells: [c(0,0,'basalt',3), c(1,0,'spring')] },
    { id: 'embernewt',  name: 'Ember Newt',     pts: [2, 6, 11],     cells: [c(0,0,'amber',1), c(1,0,'spring')] },
    { id: 'cricket',    name: 'Cave Cricket',   pts: [3, 9, 16],     cells: [c(0,0,'moss'), c(1,0,'moss'), c(-1,0,'moss')] },
    { id: 'blindfish',  name: 'Blindfish',      pts: [3, 8],        cells: [c(0,0,'spring'), c(1,0,'spring'), c(0,1,'spring')] },
    { id: 'whipspider', name: 'Whip Spider',    pts: [4, 10, 17],     cells: [c(0,0,'basalt',2), c(1,0,'basalt',1)] },
    { id: 'mosshare',   name: 'Moss Hare',      pts: [2, 6, 11],     cells: [c(0,0,'moss'), c(1,0,'moss'), c(0,1,'stem')] },
    { id: 'paleheron',  name: 'Pale Heron',     pts: [5, 13],        cells: [c(0,0,'spring'), c(1,0,'cap',3)] },
    { id: 'beetle',     name: 'Quartz Beetle',  pts: [7, 17],        cells: [c(0,0,'amber',2), c(1,0,'basalt',1)] },
    { id: 'rootvole',   name: 'Root Vole',      pts: [3, 7, 12],     cells: [c(0,0,'moss'), c(1,0,'cap',2)] },
    { id: 'toad',       name: 'Lantern Toad',   pts: [3, 8, 14],     cells: [c(0,0,'spring'), c(1,0,'cap',1), c(-1,1,'moss')] },
    { id: 'gecko',      name: 'Stone Gecko',    pts: [2, 6, 11],     cells: [c(0,0,'basalt',1), c(1,0,'amber')] },
    { id: 'velvetworm', name: 'Velvet Worm',    pts: [2, 5, 9, 14],  cells: [c(0,0,'cap',1), c(1,0,'cap')] },
    { id: 'owlet',      name: 'Gloom Owlet',    pts: [10, 22],        cells: [c(0,0,'cap',4), c(1,0,'moss')] },
    { id: 'weaver',     name: 'Silk Weaver',    pts: [5, 12],        cells: [c(0,0,'cap',2), c(2,0,'cap',2)] },
    { id: 'wasp',       name: 'Amber Wasp',     pts: [6, 14],        cells: [c(0,0,'amber'), c(1,0,'moss'), c(-1,0,'cap',2)] },
    { id: 'swift',      name: 'Cavern Swift',   pts: [10, 22],        cells: [c(0,0,'basalt',3), c(1,0,'basalt',2)] },
    { id: 'axolotl',    name: 'Axolotl',        pts: [3, 8, 14],     cells: [c(0,0,'spring'), c(1,0,'moss'), c(0,1,'moss')] },
    { id: 'fox',        name: 'Hollow Fox',     pts: [5, 12],        cells: [c(0,0,'moss'), c(1,0,'basalt',2), c(-1,0,'moss')] },
    { id: 'pangolin',   name: 'Pangolin',       pts: [6, 15],        cells: [c(0,0,'basalt',2), c(1,0,'moss'), c(-1,1,'moss')] },
    { id: 'crab',       name: 'Ghost Crab',     pts: [4, 11, 18],     cells: [c(0,0,'basalt',1), c(1,0,'spring'), c(-1,0,'spring')] },
    { id: 'stag',       name: 'Elder Stag',     pts: [8, 18],        cells: [c(0,0,'cap',3), c(1,0,'amber'), c(0,1,'moss')] }
  ];

  // Each deal makes two wishes, one of each kind. They score only when fully met.
  const WISHES = [
    { id: 'pools',   kind: 'build', text: '2 separate pools of 4 springs', goal: 2, pts: 10 },
    { id: 'canopy',  kind: 'build', text: '2 glowcaps, 3 high or more', goal: 2, pts: 8 },
    { id: 'giants',  kind: 'build', text: 'A glowcap 4 high', goal: 1, pts: 8 },
    { id: 'skyline', kind: 'build', text: 'Scoring basalt at heights 1, 2 and 3', goal: 3, pts: 8 },
    { id: 'pillars', kind: 'build', text: '5 basalt pillars that score', goal: 5, pts: 8 },
    { id: 'carpet',  kind: 'build', text: '5 moss in one patch', goal: 5, pts: 8 },
    { id: 'seams',   kind: 'build', text: '3 amber scoring 4 or more', goal: 3, pts: 8 },
    { id: 'shore',   kind: 'build', text: '4 glowcaps beside springs', goal: 4, pts: 8 },
    { id: 'crowd',   kind: 'creature', text: 'Settle 11 creatures', goal: 11, pts: 8 },
    { id: 'thread',  kind: 'creature', text: '8 creatures linked in one web', goal: 8, pts: 8 },
    { id: 'kinds',   kind: 'creature', text: 'Settle 7 kinds of creature', goal: 7, pts: 8 },
    { id: 'kept',    kind: 'creature', text: 'Finish 4 creature cards', goal: 4, pts: 8 },
    { id: 'heights', kind: 'creature', text: 'Settle 2 creatures, 3 high or more', goal: 2, pts: 8 }
  ];

  // Caverns are drawn as rows of an axial grid: [r, first q, last q]
  const rows = (list, holes) => {
    const out = [], gone = new Set((holes || []).map(h => h.join(',')));
    for (const [r, a, b] of list) for (let q = a; q <= b; q++) if (!gone.has(q + ',' + r)) out.push([q, r]);
    return out;
  };
  const CAVERNS = [
    { id: 'cradle', name: 'The Cradle', note: 'One round, open chamber. The place to start.',
      hexes: rows([[-3, 0, 2], [-2, -1, 2], [-1, -2, 2], [0, -3, 2], [1, -3, 1], [2, -3, 0]]), native: {},
      stars: [100, 130, 160] },
    { id: 'gallery', name: 'The Long Gallery', note: 'Three hexes wide, with an old spring at each end.',
      hexes: rows([[-1, -4, 4], [0, -5, 4], [1, -5, 3]]),
      native: { '-5,0': ['spring'], '4,0': ['spring'] }, stars: [95, 120, 150] },
    { id: 'sinkhole', name: 'The Sinkhole', note: 'A ring around a drop. Nothing connects across the middle.',
      hexes: rows([[-3, 0, 3], [-2, -1, 3], [-1, -2, 3], [0, -3, 3], [1, -3, 2], [2, -3, 1], [3, -3, 0]],
        [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1], [0, -3], [3, 0], [-3, 3]]),
      native: {}, stars: [95, 125, 155] },
    { id: 'fault', name: 'The Fault', note: 'Two chambers joined by one crossing of old basalt.',
      hexes: rows([[-2, -3, 0], [-1, -4, -1], [0, -4, -1], [1, -4, -2],
                   [-1, 2, 4], [0, 1, 4], [1, 1, 4], [2, 0, 2], [0, 0, 0]]),
      native: { '0,0': ['basalt'] }, stars: [105, 140, 175] }
  ];
  return { CREATURES, CAVERNS, WISHES, wishById: Object.fromEntries(WISHES.map(x => [x.id, x])), byId: Object.fromEntries(CREATURES.map(x => [x.id, x])) };
});
