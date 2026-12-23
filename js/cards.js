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
    { id: 'olm',        name: 'Olm',            pts: [3, 7, 12],     cells: [c(0,0,'spring'), c(1,0,'spring'), c(-1,0,'basalt',1)] },
    { id: 'glasssnail', name: 'Glass Snail',    pts: [2, 5, 9, 14],  cells: [c(0,0,'moss'), c(1,0,'cap',1)] },
    { id: 'foldedbat',  name: 'Folded Bat',     pts: [6, 14],        cells: [c(0,0,'basalt',3), c(1,0,'spring')] },
    { id: 'embernewt',  name: 'Ember Newt',     pts: [3, 8, 14],     cells: [c(0,0,'amber',1), c(1,0,'spring')] },
    { id: 'cricket',    name: 'Cave Cricket',   pts: [3, 8, 14],     cells: [c(0,0,'moss'), c(1,0,'moss'), c(-1,0,'moss')] },
    { id: 'blindfish',  name: 'Blindfish',      pts: [4, 10],        cells: [c(0,0,'spring'), c(1,0,'spring'), c(0,1,'spring')] },
    { id: 'whipspider', name: 'Whip Spider',    pts: [4, 9, 15],     cells: [c(0,0,'basalt',2), c(1,0,'basalt',1)] },
    { id: 'mosshare',   name: 'Moss Hare',      pts: [2, 6, 11],     cells: [c(0,0,'moss'), c(1,0,'moss'), c(0,1,'stem')] },
    { id: 'paleheron',  name: 'Pale Heron',     pts: [5, 12],        cells: [c(0,0,'spring'), c(1,0,'cap',3)] },
    { id: 'beetle',     name: 'Quartz Beetle',  pts: [5, 12],        cells: [c(0,0,'amber',2), c(1,0,'basalt',1)] },
    { id: 'rootvole',   name: 'Root Vole',      pts: [3, 7, 12],     cells: [c(0,0,'moss'), c(1,0,'cap',2)] },
    { id: 'toad',       name: 'Lantern Toad',   pts: [4, 9, 15],     cells: [c(0,0,'spring'), c(1,0,'cap',1), c(-1,1,'moss')] },
    { id: 'gecko',      name: 'Stone Gecko',    pts: [3, 8, 14],     cells: [c(0,0,'basalt',1), c(1,0,'amber')] },
    { id: 'velvetworm', name: 'Velvet Worm',    pts: [2, 5, 9, 14],  cells: [c(0,0,'cap',1), c(1,0,'cap')] },
    { id: 'owlet',      name: 'Gloom Owlet',    pts: [8, 18],        cells: [c(0,0,'cap',4), c(1,0,'moss')] },
    { id: 'weaver',     name: 'Silk Weaver',    pts: [6, 14],        cells: [c(0,0,'cap',2), c(2,0,'cap',2)] },
    { id: 'wasp',       name: 'Amber Wasp',     pts: [5, 12],        cells: [c(0,0,'amber'), c(1,0,'moss'), c(-1,0,'cap',2)] },
    { id: 'swift',      name: 'Cavern Swift',   pts: [7, 16],        cells: [c(0,0,'basalt',3), c(1,0,'basalt',2)] },
    { id: 'axolotl',    name: 'Axolotl',        pts: [3, 8, 14],     cells: [c(0,0,'spring'), c(1,0,'moss'), c(0,1,'moss')] },
    { id: 'fox',        name: 'Hollow Fox',     pts: [4, 10],        cells: [c(0,0,'moss'), c(1,0,'basalt',2), c(-1,0,'moss')] },
    { id: 'pangolin',   name: 'Pangolin',       pts: [5, 12],        cells: [c(0,0,'basalt',2), c(1,0,'moss'), c(-1,1,'moss')] },
    { id: 'crab',       name: 'Ghost Crab',     pts: [4, 9, 15],     cells: [c(0,0,'basalt',1), c(1,0,'spring'), c(-1,0,'spring')] },
    { id: 'stag',       name: 'Elder Stag',     pts: [7, 16],        cells: [c(0,0,'cap',3), c(1,0,'amber'), c(0,1,'moss')] }
  ];

  // Caverns are drawn as rows of an axial grid: [r, first q, last q]
  const rows = (list, holes) => {
    const out = [], gone = new Set((holes || []).map(h => h.join(',')));
    for (const [r, a, b] of list) for (let q = a; q <= b; q++) if (!gone.has(q + ',' + r)) out.push([q, r]);
    return out;
  };
  const CAVERNS = [
    { id: 'cradle', name: 'The Cradle', note: 'A round, open chamber. The place to start.',
      hexes: rows([[-2, 0, 2], [-1, -1, 2], [0, -2, 2], [1, -2, 2], [2, -2, 1]]), native: {},
      stars: [55, 75, 95] },
    { id: 'gallery', name: 'The Long Gallery', note: 'Three hexes wide, with a spring at each end.',
      hexes: rows([[-1, -3, 4], [0, -4, 4], [1, -4, 3]], [[4, 0]]),
      native: { '-4,0': ['spring'], '3,0': ['spring'] }, stars: [55, 75, 95] },
    { id: 'sinkhole', name: 'The Sinkhole', note: 'A ring around a drop. Nothing connects across the middle.',
      hexes: rows([[-3, 0, 3], [-2, -1, 3], [-1, -2, 3], [0, -3, 3], [1, -3, 2], [2, -3, 1], [3, -3, 0]],
        [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1],[0,-3],[3,-3],[3,0],[0,3],[-3,3],[-3,0]]),
      native: {}, stars: [55, 75, 95] },
    { id: 'fault', name: 'The Fault', note: 'Two chambers joined by one narrow crossing of old basalt.',
      hexes: rows([[-2, -2, 0], [-1, -3, 0], [0, -3, -1], [1, -3, -2],
                   [-1, 3, 3], [0, 1, 3], [1, 0, 3], [2, 0, 2]].concat([[0, 0, 0]])),
      native: { '0,0': ['basalt'] }, stars: [55, 75, 95] }
  ];
  return { CREATURES, CAVERNS, byId: Object.fromEntries(CREATURES.map(x => [x.id, x])) };
});
