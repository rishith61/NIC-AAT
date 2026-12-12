# NIC Lab 

Same visualiser as `../index.html`, rebuilt with React + Vite and a new interface design.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

On Windows you can also double-click `run.bat`: it installs dependencies if needed and opens the app.

## SVM Hyperparameter Tuning: Firefly vs Social Spider Optimization

The main study compares two nature-inspired optimisers, the **Firefly Algorithm (FA)** and
**Social Spider Optimization (SSO)** (Cuevas et al., 2013), as tuners of an RBF support vector machine
on the Breast Cancer Wisconsin data. Both search the margin penalty C and the kernel width γ in
log space (log10 C in [-3, 3], log10 γ in [-5, 1]) and minimise the 5-fold cross-validation error
f(x) = 1 − CV accuracy. Every method gets the same budget of 620 CV evaluations
(20 initial + 20 × 30).

| | Firefly Algorithm | Social Spider Optimization |
|---|---|---|
| Inspiration | Fireflies flash; dimmer ones fly toward brighter ones | Spiders feel vibrations on a shared web |
| Move rule | Attraction β0·e^(−γr²) toward every brighter firefly, plus a random walk α | Females follow (or avoid) fitter spiders, dominant males move toward females, the rest move to the male mean |
| New candidates | None: the swarm size stays fixed | Mating: dominant males and nearby females produce offspring that replace the worst spider |
| Cost per iteration | Exactly 20 evaluations | 20 plus one per offspring, so SSO stops at exactly the budget |

**Findings** (offline study, `../sso_vs_firefly_svm.py`, 100 paired seeds on the CV surface and
30 live-CV splits):

- Both reach the same accuracy ridge: about 98.39 % mean CV accuracy against a grid optimum of 98.418 %
  (C = 11.69, γ = 0.0142).
- SSO is faster to a good solution: a median of 60 evaluations to get within 0.2 pp of the optimum,
  against 80 for FA.
- On held-out test data the two are statistically indistinguishable, and a 30 × 30 grid or
  equal-budget random search matches them on this two-parameter problem.

## Screenshots

### SVM Hyperparameter Tuning with Firefly

Fireflies search C and γ of an RBF support vector machine on a precomputed 5-fold cross-validation
surface and are compared against a 3,600-point grid search.

![SVM tuning with Firefly](docs/screenshots/svm-firefly.png)

### SVM Hyperparameter Tuning with Social Spider

Social Spider Optimization tunes the same SVM. Females follow the web vibrations of fitter spiders,
dominant males move toward females, and mating produces offspring that replace the worst spider.
Every offspring costs one CV evaluation, and the cost card counts them.

![SVM tuning with Social Spider](docs/screenshots/svm-sso.png)

### SVM Tuning: Firefly vs Social Spider

Paired runs from shared starting points with the same evaluation budget, offspring included, and
Wilcoxon signed-rank tests for both accuracy and speed.

![Firefly vs Social Spider benchmark](docs/screenshots/svm-ff-vs-sso.png)

### SVM 3-D: Firefly + Social Spider

Both algorithms run live on one 3-D CV-error surface, starting from the same points (🪲 fireflies,
🕷️ spiders). Each step advances whichever swarm has used fewer CV evaluations, so the two stay level in
cost up to a shared budget (620 by default). A race chart plots best CV accuracy against evaluations,
and a head-to-head table shows accuracy, gap to the grid optimum, evaluations, iterations, time to
reach 0.2 % and swarm spread.

![Firefly and Social Spider on one surface](docs/screenshots/svm-3d-duo.png)

### Dark Mode

Every view has a light and a dark theme. Switch between them from the button at the bottom of the side rail.

## Structure

- `src/App.jsx` — shell: side rail, algorithm switching, page headers.
- `src/components/*Panel.jsx` — markup for each SVM view.
  `SvmPanel.jsx` serves the SVM tuning tabs (`k="svm"` Firefly, `k="svms"` Social Spider);
  `SvmComparePanel.jsx` serves the paired benchmark (`k="svmsso"` Firefly vs Social Spider:
  paired runs on the CV surface, Wilcoxon signed-rank tests);
  `SvmDuoPanel.jsx` is the 3-D view with both swarms on one surface (`svm3d`).
- `src/engine/lab.js` — the simulation code, plus the `[react]` lines, the `SvmSocialSpider`
  class, the `makeSvmCmpApp` factory that builds the benchmark and `makeSvmDuoApp` for the 3-D view. The drawing code (convergence charts, Plotly
  3D/2D plots) is the same except that its colours go through the theme: `C()` swaps a dark-ground
  colour for its light-ground twin (table `LIGHT`), and colour scales swap whole (`SCALES`).
  In dark mode every colour is the original.
- `src/data/svm_surface.json` — copy of `../svm_surface.json`. Re-copy it after re-running
  `precompute_svm_surface.py`.
- `src/styles.css` — the new design.

Panels are rendered once and never re-rendered (`React.memo`); the engine owns the live
contents of the stat, chart and plot elements by id.
