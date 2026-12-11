# NIC Lab — React version

Same visualiser as `../index.html`, rebuilt with React + Vite and a new interface design.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Structure

- `src/App.jsx` — shell: side rail, algorithm switching, page headers.
- `src/components/*Panel.jsx` — markup for each algorithm (Firefly/PSO, benchmark, SVM).
  `SvmPanel.jsx` serves both SVM tabs (`k="svm"` Firefly, `k="svmp"` PSO); `SvmComparePanel.jsx` is the
  SVM Firefly-vs-PSO benchmark (paired runs on the CV surface, Wilcoxon signed-rank tests).
- `src/engine/lab.js` — the original simulation code, unchanged apart from the lines marked `[react]`.
  The algorithms are exactly as before. The drawing code (convergence charts, Plotly
  3D/2D plots) is the same except that its colours go through the theme: `C()` swaps a dark-ground
  colour for its light-ground twin (table `LIGHT`), and colour scales swap whole (`SCALES`).
  In dark mode every colour is the original.
- `src/data/svm_surface.json` — copy of `../svm_surface.json`. Re-copy it after re-running
  `precompute_svm_surface.py`.
- `src/styles.css` — the new design.

Panels are rendered once and never re-rendered (`React.memo`); the engine owns the live
contents of the stat, chart and plot elements by id.
