import { memo } from 'react';
import { Chip, DownloadButton, Explainer, ModeSwitch, SectionHead, Stat, StatusPill, Swatch } from './ui.jsx';

/* SVM hyperparameter tuning on a precomputed CV surface, with the Firefly Algorithm (k = 'svm', engine svmApp)
   Particle Swarm Optimization (k = 'svmp', engine svmpApp) or Social Spider Optimization (k = 'svms', engine svmsApp). */
const TEXT = {
  svm: { Name: 'Firefly', Agent: 'Firefly', agents: 'fireflies', sw: 'var(--sw-ff)', ctl: <>Effective <span className="sym-inline">α</span></>,
    linksChip: 'Attraction links', linksTip: 'Faint lines from each firefly to the brighter (lower-error) fireflies it moved toward this iteration.',
    damp: 'Damp α (×0.97)', dampTip: 'Multiply α by 0.97 after every iteration: explore early, fine-tune later.' },
  svmp: { Name: 'PSO', Agent: 'Particle', agents: 'particles', sw: 'var(--sw-pso)', ctl: <>Effective <span className="sym-inline">w</span></>,
    linksChip: 'Velocity vectors', linksTip: 'Lines from each particle to where its current velocity will carry it.',
    damp: 'Damp w (×0.97, floor 0.4)', dampTip: 'Multiply the inertia w by 0.97 after every iteration, down to 0.4: wide exploration early, fine-tuning later.' },
  svms: { Name: 'Social Spider', Agent: 'Spider', agents: 'spiders', sw: 'var(--sw-sso)', ctl: <>Effective <span className="sym-inline">δ</span></>,
    linksChip: 'Vibration links', linksTip: 'Lines from each spider to the spiders whose web vibrations moved it this iteration (nearest better spider, best spider, or nearest female).',
    damp: 'Damp δ (×0.97)', dampTip: 'Multiply the random step δ by 0.97 after every iteration: explore early, fine-tune later.' },
};

function SvmPanel({ k = 'svm' }) {
  const t = TEXT[k];
  return (
    <>
      <div className="col">
        <div className="card stage">
          <div className="card-head">
            <div>
              <div className="card-title">CV-error surface</div>
              <div className="card-sub" id={`${k}-sub`}>Drag to rotate, scroll to zoom — even while running.</div>
            </div>
            <span className="spacer" />
            <ModeSwitch id={`${k}-mode`} second="Top-down heatmap" />
            <div className="chips">
              <Chip id={`${k}-links`} tip={t.linksTip}>{t.linksChip}</Chip>
              <Chip id={`${k}-trails`} tip={`Show the last few positions of each ${t.Agent.toLowerCase()}.`}>Trails</Chip>
            </div>
            <DownloadButton id={`${k}-png`} tip="Download the current plot as a PNG image" label="PNG" />
          </div>
          <div className="viz-wrap" id={`${k}-wrap`}>
            <div id={`${k}-plot`} className="plot-host" />
            <div className="hud" id={`${k}-hud`} />
          </div>
          <div className="legend">
            <span><Swatch bg={t.sw} />{t.Agent} shade and size, high to low CV error</span>
            <span><span className="star" style={{ color: 'var(--sw-pink)' }}>★</span>Grid-search best (3600 evaluations)</span>
            <span><Swatch bg="var(--sw-surface)" />CV error low to high</span>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">Convergence · best CV accuracy (%)</div>
            <div className="legend chart-legend" id={`${k}-chart-legend`} />
            <span className="spacer" />
            <DownloadButton id={`${k}-csv`} tip="Download the convergence history as CSV" label="CSV" />
          </div>
          <div className="chart-wrap"><canvas id={`${k}-chart`} /></div>
        </div>

        <Explainer title="Why this surface looks like this" open>
          <p className="lead">Each point is a full 5-fold cross-validation of an RBF SVM with C = 10<sup>x</sup> and γ = 10<sup>y</sup>. The height is the CV error (100 % − accuracy).</p>
          <ul className="steps">
            <li><b>Flat, high-error plateau at large γ (top of the map).</b> The RBF kernel becomes so narrow that each training point only "sees" itself. The SVM memorises the training folds (overfitting) and predicts the majority class on unseen points, so accuracy collapses to about <span id={`${k}-why-base`}>63 %</span> (the share of benign tumours).</li>
            <li><b>Flat plateau at small C (left side).</b> A tiny C makes margin violations almost free, so the model barely fits the data at all (underfitting) and again falls back to the majority class.</li>
            <li><b>A diagonal valley of good accuracy.</b> C and γ trade off against each other: a smoother kernel (smaller γ) needs a larger C to fit the data, and a sharper kernel (larger γ) needs a smaller C to avoid overfitting. Many (C, γ) pairs along that ridge are almost equally good.</li>
            <li><b>Small bumps</b> on the valley floor come from the finite data and the fixed CV folds: one or two samples flipping between folds changes accuracy by about 0.18 %.</li>
          </ul>
        </Explainer>
      </div>

      <aside className="col inspector">
        <div className="card" id={`${k}-playback`} />

        <div className="card">
          <SectionHead title="Live stats"><StatusPill id={`${k}-status`} /></SectionHead>
          <div className="stats">
            <Stat hero id={`${k}-s-acc`} label={`Best ${t.Agent.toLowerCase()} CV accuracy`} />
            <Stat id={`${k}-s-iter`} label="Iteration">0</Stat>
            <Stat id={`${k}-s-gap`} label="Gap to optimum" />
            <Stat small id={`${k}-s-mean`} label="Swarm mean accuracy" />
            <Stat small id={`${k}-s-alpha`} label={t.ctl} />
          </div>
        </div>

        <div className="card">
          <SectionHead title="Best hyperparameters" />
          <table className="hp-table">
            <thead><tr><th /><th>{t.Name} (best so far)</th><th>Grid search</th></tr></thead>
            <tbody>
              <tr><th>C</th><td id={`${k}-h-c`}>—</td><td id={`${k}-g-c`}>—</td></tr>
              <tr><th>γ (SVM)</th><td id={`${k}-h-g`}>—</td><td id={`${k}-g-g`}>—</td></tr>
              <tr><th>log₁₀ C</th><td id={`${k}-h-lc`}>—</td><td id={`${k}-g-lc`}>—</td></tr>
              <tr><th>log₁₀ γ</th><td id={`${k}-h-lg`}>—</td><td id={`${k}-g-lg`}>—</td></tr>
              <tr><th>CV accuracy</th><td id={`${k}-h-acc`}>—</td><td id={`${k}-g-acc`}>—</td></tr>
            </tbody>
          </table>
          <div className="route-meta" id={`${k}-data-meta`} style={{ marginTop: 12 }} />
        </div>

        <div className="card cmp-card">
          <SectionHead title="Cost comparison" />
          <div className="cmp-headline">{t.Name} used <b id={`${k}-c-evals`}>0</b> evaluations <span className="cmp-formula" id={`${k}-c-formula`} /> vs Grid Search used <b id={`${k}-c-grid`}>3600</b></div>
          <div className="cmp-bars">
            <div className="cmp-row"><span>{t.Name}</span><div className="cmp-track"><div className="cmp-fill ff" id={`${k}-c-bar-ff`} /></div><span id={`${k}-c-pct`}>0 %</span></div>
            <div className="cmp-row"><span>Grid</span><div className="cmp-track"><div className="cmp-fill grid" style={{ width: '100%' }} /></div><span>100 %</span></div>
          </div>
          <div className="cmp-reach" id={`${k}-c-reach`}>Not yet within 0.2 % of the grid-search optimum.</div>
          <div className="route-meta">One evaluation = one 5-fold CV run (5 SVM fits). In this demo the swarm reads them from the precomputed grid so it runs instantly; in practice each one would cost the same as a grid point.</div>
        </div>

        <div className="card">
          <SectionHead title="Parameters"><span className="card-note">changes apply next iteration</span></SectionHead>
          <div id={`${k}-params`} />
          <div className="row-toggles">
            <Chip id={`${k}-damp`} tip={t.dampTip} checked={k === 'svmp'}>{t.damp}</Chip>
          </div>
        </div>

{k === 'svms' ? (
        <Explainer title="How it works">
          <p className="lead">Each spider is a pair of SVM hyperparameters (x, y) = (log₁₀ C, log₁₀ γ) living on a shared web. Its weight is its fitness: w = 1 for the spider with the lowest CV error, 0 for the highest.</p>
          <div className="formula">
            Vib<sub>ij</sub> = w<sub>j</sub> · e<sup>−d<sub>ij</sub><sup>2</sup></sup>
            <span className="note">The vibration spider i feels from spider j: strong when j is fit and close. d is measured as a fraction of each axis range.</span>
          </div>
          <p><b>Females</b> (65–90 % of the colony) feel the nearest better spider c and the best spider b. With probability PF they move toward them, otherwise away:</p>
          <div className="formula">
            x ← x ± [α·Vib<sub>c</sub>(x<sub>c</sub> − x) + β·Vib<sub>b</sub>(x<sub>b</sub> − x)] + δ·rand·(rand − ½)
            <span className="note">α, β and rand are uniform random numbers in [0, 1], drawn for every move.</span>
          </div>
          <p><b>Males.</b> Dominant males (weight above the male median) move toward the nearest female, plus a random step; the others move toward the weighted mean of all males.</p>
          <p><b>Mating.</b> Each dominant male mates with the females within 3 decades of him. The child takes each coordinate from a parent picked with probability proportional to weight, and replaces the worst spider if it is better. Every child costs one CV evaluation.</p>
          <dl className="params-dl">
            <dt>PF</dt><dd>Attraction probability for females; 1 − PF of the moves are repulsions.</dd>
            <dt>δ</dt><dd>Random-step scale in decades. Damping it gives wide search early and fine-tuning late.</dd>
            <dt>n</dt><dd>Colony size. Each iteration costs n CV evaluations plus one per offspring.</dd>
          </dl>
        </Explainer>
) : k === 'svm' ? (
        <Explainer title="How it works">
          <p className="lead">Each firefly is a pair of SVM hyperparameters (x, y) = (log₁₀ C, log₁₀ γ). Its brightness is the inverse of the cross-validation error: lower error means brighter.</p>
          <div className="formula">
            error(x, y) = 1 − CV accuracy(C = 10<sup>x</sup>, γ = 10<sup>y</sup>)
            <span className="note">Read from the precomputed 60 × 60 grid with bilinear interpolation, so fireflies can sit anywhere in x ∈ [−3, 3], y ∈ [−5, 1].</span>
          </div>
          <p><b>Movement.</b> For every pair (i, j), if firefly j has lower error than i:</p>
          <div className="formula">
            x<sub>i</sub> ← x<sub>i</sub> + β<sub>0</sub> e<sup>−γ<sub>ff</sub> r<sub>ij</sub><sup>2</sup></sup> (x<sub>j</sub> − x<sub>i</sub>) + α (rand − ½) · range
            <span className="note">r<sub>ij</sub> is the Euclidean distance in (log C, log γ) space and range = 6 is the width of each axis. γ<sub>ff</sub> is the firefly's light absorption, not the SVM's γ. The brightest firefly only does the random walk. Positions are clamped to the domain.</span>
          </div>
          <dl className="params-dl">
            <dt>α</dt><dd>Random-walk step size, as a fraction of the axis range.</dd>
            <dt>β₀</dt><dd>Attractiveness at distance 0.</dd>
            <dt>γ<sub>ff</sub></dt><dd>Light absorption: how fast attraction fades with distance. Large γ<sub>ff</sub> ⇒ sub-swarms form around different good regions.</dd>
            <dt>n</dt><dd>Number of fireflies.</dd>
          </dl>
        </Explainer>
) : (
        <Explainer title="How it works">
          <p className="lead">Each particle is a pair of SVM hyperparameters (x, y) = (log₁₀ C, log₁₀ γ) with a velocity. Its fitness is the cross-validation error: lower is better.</p>
          <div className="formula">
            error(x, y) = 1 − CV accuracy(C = 10<sup>x</sup>, γ = 10<sup>y</sup>)
            <span className="note">Read from the same precomputed 60 × 60 grid as the Firefly tab, with bilinear interpolation.</span>
          </div>
          <p><b>Movement.</b> Every iteration, each particle updates its velocity and position:</p>
          <div className="formula">
            v ← w·v + c₁ r₁ (pbest − x) + c₂ r₂ (gbest − x)<br />x ← x + v
            <span className="note">r₁, r₂ are uniform random numbers in [0, 1]. pbest is the particle's own best (C, γ), gbest the best of the whole swarm. Each velocity component is clamped to 20 % of the axis range (1.2 decades); a particle that hits the edge of the box stops there.</span>
          </div>
          <dl className="params-dl">
            <dt>w</dt><dd>Inertia: how much of its previous velocity a particle keeps. Damping it from 0.9 toward 0.4 gives wide search early and fine-tuning late.</dd>
            <dt>c₁</dt><dd>Cognitive pull toward the particle's own best hyperparameters.</dd>
            <dt>c₂</dt><dd>Social pull toward the swarm's best hyperparameters.</dd>
            <dt>n</dt><dd>Number of particles. Each iteration costs n CV evaluations, the same as n fireflies.</dd>
          </dl>
        </Explainer>
)}

      </aside>
    </>
  );
}

export default memo(SvmPanel);
