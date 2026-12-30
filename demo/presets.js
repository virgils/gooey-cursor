// Settings to start from, by the `data-preset` of their button in index.html.
// Whatever is not named here goes back to its default.
export const PRESETS = {
  honey: {
    color: '#f2a516', radius: 16, release: 220, followMs: 110, slideMs: 500, snapMs: 1000,
    pull: 60, pullDepth: 130, pullWidth: 60,
  },
  bubblegum: {
    color: '#f492c4', radius: 30, release: 240, followMs: 50, slideMs: 200, snapMs: 1400,
    pull: 100, pullDepth: 180, pullWidth: 140,
  },
  elastic: { color: '#2438f5', radius: 8, release: 240, followMs: 0, slideMs: 0, snapMs: 1200 },
  whale: {
    color: '#2438f5', circle: 'color', contrast: 'switch', radius: 40, release: 200, followMs: 260, slideMs: 700, snapMs: 900,
  },
  ink: { renderer: 'svg', color: '#141417', contrast: 'switch', radius: 14, release: 130, followMs: 60, slideMs: 300, snapMs: 700 },
  soap: { color: '#8fd3f4', radius: 20, release: 110, followMs: 160, slideMs: 350, snapMs: 600 },
  needle: { color: '#f0643c', radius: 4, release: 60, followMs: 0, slideMs: 40, snapMs: 150 },
};
