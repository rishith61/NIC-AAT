# NIC Lab 

Same visualiser as `../index.html`, rebuilt with React + Vite and a new interface design.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

On Windows you can also double-click `run.bat`: it installs dependencies if needed and opens the app.

## Screenshots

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

### SVM Hyperparameter Tuning with Social Spider

A separate section: Social Spider Optimization (Cuevas et al., 2013) tunes the same SVM. Females follow
the web vibrations of fitter spiders, dominant males move toward females, and mating produces offspring
that replace the worst spider. Every offspring costs one CV evaluation, and the cost card counts them.

### SVM Tuning: Firefly vs Social Spider

The same paired benchmark as Firefly vs PSO, with Social Spider in place of PSO. Social Spider stops at
exactly the evaluation budget, offspring included, so both algorithms spend the same number of CV
evaluations. The offline study behind it is `../sso_vs_firefly_svm.py`.

### SVM 3-D: Firefly + Social Spider

Both algorithms run live on one 3-D CV-error surface, starting from the same points. Each step advances
whichever swarm has used fewer CV evaluations, so the two stay level in cost up to a shared budget
(620 by default). A race chart plots best CV accuracy against evaluations, and a head-to-head table shows
accuracy, gap to the grid optimum, evaluations, iterations, time to reach 0.2 % and swarm spread.

### Dark Mode

Every view has a light and a dark theme. Switch between them from the button at the bottom of the side rail.

## Structure

- `src/App.jsx` — shell: side rail, algorithm switching, page headers.
- `src/components/*Panel.jsx` — markup for each SVM view.
  `SvmPanel.jsx` serves the three SVM tabs (`k="svm"` Firefly, `k="svmp"` PSO, `k="svms"` Social Spider);
  `SvmComparePanel.jsx` serves both benchmarks (`k="svmcmp"` Firefly vs PSO, `k="svmsso"` Firefly vs
  Social Spider: paired runs on the CV surface, Wilcoxon signed-rank tests);
  `SvmDuoPanel.jsx` is the 3-D view with both swarms on one surface (`svm3d`).
- `src/engine/lab.js` — the original simulation code, plus the `[react]` lines, the `SvmSocialSpider`
  class, the `makeSvmCmpApp` factory that builds both benchmarks and `makeSvmDuoApp` for the 3-D view.
  The Firefly and PSO algorithms are exactly as before. The drawing code (convergence charts, Plotly
  3D/2D plots) is the same except that its colours go through the theme: `C()` swaps a dark-ground
  colour for its light-ground twin (table `LIGHT`), and colour scales swap whole (`SCALES`).
  In dark mode every colour is the original.
- `src/data/svm_surface.json` — copy of `../svm_surface.json`. Re-copy it after re-running
  `precompute_svm_surface.py`.
- `src/styles.css` — the new design.

Panels are rendered once and never re-rendered (`React.memo`); the engine owns the live
contents of the stat, chart and plot elements by id.
