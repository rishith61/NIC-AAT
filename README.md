# NIC Lab 

Same visualiser as `../index.html`, rebuilt with React + Vite and a new interface design.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

On Windows you can also double-click `run.bat`: it installs dependencies if needed and opens the app.

## Screenshots

### Firefly Algorithm

Dimmer fireflies fly toward brighter ones on a 3D view of the test function, with live stats,
a convergence chart and adjustable parameters.

![Firefly Algorithm](docs/screenshots/firefly.png)

### Particle Swarm Optimization

Particles keep part of their momentum and are pulled toward their own best point and the swarm's best point.

![Particle Swarm Optimization](docs/screenshots/pso.png)

### Firefly vs PSO Benchmark

Both algorithms run many times on the same function with the same evaluation budget. A Wilcoxon
rank-sum test then says whether the difference is significant.

![Firefly vs PSO benchmark](docs/screenshots/benchmark.png)

### SVM Hyperparameter Tuning with Firefly

Fireflies search C and γ of an RBF support vector machine on a precomputed 5-fold cross-validation
surface and are compared against a 3,600-point grid search.

![SVM tuning with Firefly](docs/screenshots/svm-firefly.png)

### SVM Hyperparameter Tuning with PSO

The same SVM tuning task, solved by particle swarm optimization.

![SVM tuning with PSO](docs/screenshots/svm-pso.png)

### SVM Tuning: Firefly vs PSO

Paired runs from shared starting points, with Wilcoxon signed-rank tests for both accuracy and speed.

![SVM tuning benchmark](docs/screenshots/svm-benchmark.png)

### Dark Mode

Every view has a light and a dark theme. Switch between them from the button at the bottom of the side rail.

![Dark mode](docs/screenshots/dark-mode.png)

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
