import { memo } from 'react';
import { Chip, DownloadButton, Explainer, FnSelect, ModeSwitch, SectionHead, Stat, StatusPill, Swatch } from './ui.jsx';

/* Firefly and PSO share one layout; the engine's makeSwarmApp() drives both by id prefix. */
const SURFACE_SWATCH = 'var(--sw-surface)';   // swatch colours follow the theme (styles.css)

const CONFIG = {
  ff: {
    links: { label: 'Attraction links', tip: 'Faint lines from each firefly to the brighter fireflies it moved toward this iteration.' },
    trails: 'Show the last few positions of each firefly.',
    legend: (
      <>
        <span><Swatch bg="var(--sw-ff)" />Firefly shade, high f to low f</span>
        <span><span className="star" style={{ color: 'var(--sw-pink)' }}>★</span>Global optimum (0, 0)</span>
        <span><Swatch bg={SURFACE_SWATCH} />f(x, y) low to high</span>
      </>
    ),
    ctl: <>Effective <span className="sym-inline">α</span></>,
    agents: 'fireflies',
    evalTip: 'Objective-function evaluations used so far: one per firefly per iteration (plus the initial swarm).',
    damp: { label: 'Damp α (×0.97)', tip: 'Multiply α by 0.97 after every iteration: explore early, fine-tune later. Strongly improves the final accuracy.' },
  },
  pso: {
    links: { label: 'Velocity vectors', tip: "Short lines showing each particle's velocity: where it will move next iteration." },
    trails: 'Show the last few positions of each particle.',
    legend: (
      <>
        <span><Swatch bg="var(--sw-pso)" />Particle shade, high f to low f</span>
        <span><Swatch dot bg="transparent" glow="0 0 0 2px var(--sw-gbest)" />Global best (gbest)</span>
        <span><span className="star" style={{ color: 'var(--sw-best)' }}>★</span>Global optimum (0, 0)</span>
        <span><Swatch bg={SURFACE_SWATCH} />f(x, y) low to high</span>
      </>
    ),
    ctl: <>Inertia <span className="sym-inline">w</span></>,
    agents: 'particles',
    evalTip: 'Objective-function evaluations used so far: one per particle per iteration (plus the initial swarm).',
    damp: { label: 'Damp w (×0.99, min 0.4)', tip: 'Multiply w by 0.99 after every iteration (never below 0.4): explore early, fine-tune later.' },
  },
};

const MAX_TIP = 'Optional hard stop: end the run after T iterations even if it has not converged yet. Off = the run ends only when it converges (no improvement > 1e-6 for 50 iterations).';
const ACC_TIP = 'Accuracy = 100 · (1 − error / f_max), where error = f_best − f* (f* = 0) and f_max is the highest value of the function on the domain. 100 % = exactly the global minimum.';

function FireflyExplainer() {
  return (
    <Explainer title="How it works">
      <p className="lead">Every firefly is a candidate solution (x, y). Its brightness is the inverse of the objective: lower f means brighter. Dimmer fireflies fly toward brighter ones, but attraction fades with distance, so the swarm can split into groups around several optima.</p>
      <div className="formula" id="ff-formula" />
      <p><b>Movement.</b> For every pair (i, j), if firefly j is brighter than i:</p>
      <div className="formula">
        x<sub>i</sub> ← x<sub>i</sub> + β<sub>0</sub> e<sup>−γ r<sub>ij</sub><sup>2</sup></sup> (x<sub>j</sub> − x<sub>i</sub>) + α · s · (rand − ½)
        <span className="note">r<sub>ij</sub> is the Euclidean distance. s scales the random step to the domain size (s = 1 for the ±5 domains, s = 0.2 for Ackley on ±1), and r<sub>ij</sub> is measured in the same units, so α and γ behave alike on every function. The first term is attraction (fading with distance); the second is a random walk that keeps exploration alive. The brightest firefly only does the random walk. Positions are clamped to the domain.</span>
      </div>
      <ol className="steps">
        <li>Record every firefly's brightness at the start of the iteration.</li>
        <li>Move each firefly toward every brighter one (formula above).</li>
        <li>Move the brightest firefly randomly; clamp; re-evaluate f.</li>
        <li>Optionally damp α ← 0.97 α.</li>
      </ol>
      <dl className="params-dl">
        <dt>α</dt><dd>Random-walk step size: exploration strength.</dd>
        <dt>β₀</dt><dd>Attractiveness at distance 0: how far a firefly jumps toward a brighter one.</dd>
        <dt>γ</dt><dd>Light absorption: how fast attraction fades with distance (large γ ⇒ local groups).</dd>
        <dt>n</dt><dd>Number of fireflies in the swarm.</dd>
      </dl>
    </Explainer>
  );
}

function PsoExplainer() {
  return (
    <Explainer title="How it works">
      <p className="lead">Every particle is a candidate solution (x, y) with a velocity. It remembers the best point it has visited (pbest), and the whole swarm shares the best point anyone has found (gbest). Each iteration the particle keeps part of its momentum and is pulled toward both.</p>
      <div className="formula" id="pso-formula" />
      <p><b>Movement</b> (inertia-weight PSO, Shi &amp; Eberhart 1998):</p>
      <div className="formula">
        v<sub>i</sub> ← w · v<sub>i</sub> + c<sub>1</sub> r<sub>1</sub> (pbest<sub>i</sub> − x<sub>i</sub>) + c<sub>2</sub> r<sub>2</sub> (gbest − x<sub>i</sub>)<br />
        x<sub>i</sub> ← x<sub>i</sub> + v<sub>i</sub>
        <span className="note">r<sub>1</sub>, r<sub>2</sub> are fresh uniform random numbers in [0, 1] for every particle and dimension. Each velocity component is clamped to ±v<sub>max</sub> = 20 % of the domain width. A particle that leaves the domain is put back on the border and that velocity component is set to 0.</span>
      </div>
      <ol className="steps">
        <li>Update every velocity (momentum + cognitive pull + social pull).</li>
        <li>Move every particle; clamp to the domain; evaluate f.</li>
        <li>Update each pbest, then gbest.</li>
        <li>Optionally damp w ← max(0.4, 0.99 w).</li>
      </ol>
      <dl className="params-dl">
        <dt>w</dt><dd>Inertia: how much of the previous velocity is kept (large ⇒ exploration, small ⇒ exploitation).</dd>
        <dt>c₁</dt><dd>Cognitive coefficient: pull toward the particle's own best (pbest).</dd>
        <dt>c₂</dt><dd>Social coefficient: pull toward the swarm's best (gbest).</dd>
        <dt>n</dt><dd>Number of particles in the swarm.</dd>
      </dl>
      <p><b>Firefly vs PSO.</b> PSO follows one global leader with momentum and memory; Firefly has neither and follows every brighter neighbour, with attraction that fades with distance. Defaults here are Clerc's constriction-equivalent values w = 0.729, c₁ = c₂ = 1.494.</p>
    </Explainer>
  );
}

function SwarmPanel({ k }) {
  const c = CONFIG[k];
  const id = s => `${k}-${s}`;
  return (
    <>
      <div className="col">
        <div className="card stage">
          <div className="card-head">
            <div>
              <div className="card-title"><span id={id('fn-title')}>Ackley</span> landscape</div>
              <div className="card-sub">Drag to rotate, scroll to zoom — even while running.</div>
            </div>
            <span className="spacer" />
            <ModeSwitch id={id('mode')} second="Top-down contour" />
            <div className="chips">
              <Chip id={id('links')} tip={c.links.tip}>{c.links.label}</Chip>
              <Chip id={id('trails')} tip={c.trails}>Trails</Chip>
            </div>
            <DownloadButton id={id('png')} tip="Download the current plot as a PNG image" label="PNG" />
          </div>
          <div className="viz-wrap" id={id('wrap')}>
            <div id={id('plot')} />
            <div className="hud" id={id('hud')} />
            <div className="ff-banner" id={id('banner')} />
          </div>
          <div className="legend">{c.legend}</div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">Convergence</div>
            <div className="legend chart-legend" id={id('chart-legend')} />
            <span className="spacer" />
            <Chip id={id('log')} checked tip="Plot the y-axis on a logarithmic scale (useful as f approaches 0).">Log scale</Chip>
            <DownloadButton id={id('csv')} tip="Download the convergence history as CSV" label="CSV" />
          </div>
          <div className="chart-wrap"><canvas id={id('chart')} /></div>
        </div>
      </div>

      <aside className="col inspector">
        <div className="card" id={id('playback')} />

        <div className="card">
          <SectionHead title="Live stats"><StatusPill id={id('status')} /></SectionHead>
          <div className="stats">
            <Stat hero id={id('s-best')} label="Best-ever f(x, y)" />
            <Stat id={id('s-iter')} label="Iteration">0</Stat>
            <Stat id={id('s-cur')} label="Current best (iter)" />
            <Stat small id={id('s-avg')} label="Swarm average" />
            <Stat small id={id('s-ctl')} label={c.ctl} />
            <Stat small id={id('s-acc')} label="Accuracy" tip={ACC_TIP} />
            <Stat small id={id('s-evals')} label="Evaluations" tip={c.evalTip} />
            <Stat small wide id={id('s-pos')} label="Best-ever position (x, y)" />
          </div>
        </div>

        <div className="card final-route final-ff" id={id('final')}>
          <SectionHead title="Final result & accuracy">
            <button className="btn sm ghost" id={id('final-copy')} data-tip="Copy the final result to the clipboard">Copy</button>
          </SectionHead>
          <div className="stats">
            <Stat hero id={id('r-f')} label="Minimum found f(x*, y*)" />
            <Stat wide id={id('r-pos')} label="Best position (x*, y*)" />
            <Stat id={id('r-err')} label="Error vs true min" tip="Absolute error |f_best − f*|. The true minimum of all three functions is f* = 0 at (0, 0)." />
            <Stat id={id('r-acc')} label="Accuracy" tip="Accuracy = 100 · (1 − error / f_max), with f_max the highest value of the function on the domain." />
            <Stat id={id('r-digits')} label="Correct digits" tip="Precision in correct decimal digits: −log₁₀(error). 4 means f is within 1e-4 of the true minimum." />
            <Stat id={id('r-success')} label="Success (err < 1e-4)" tip="Success = the run reached error < 1e-4 (the global basin was found and refined)." />
            <Stat id={id('r-dist')} label="Distance to (0, 0)" tip="Euclidean distance between the best position found and the true optimum (0, 0)." />
            <Stat id={id('r-spread')} label="Final swarm spread" tip={`Mean distance of the ${c.agents} from the best position at the end: a measure of how much diversity is left.`} />
            <Stat id={id('r-iter')} label="Iterations run" />
            <Stat id={id('r-found')} label="Best found at" />
            <Stat id={id('r-evals')} label="Function evaluations" />
            <Stat id={id('r-speed')} label="Evals to f < 1e-2" tip="Convergence speed: evaluations needed until the best-so-far value first dropped below 1e-2." />
          </div>
          <div className="route-meta" id={id('r-meta')} style={{ marginTop: 12 }} />
        </div>

        <div className="card">
          <SectionHead title="Parameters"><span className="card-note">changes apply next iteration</span></SectionHead>
          <div className="field-label" data-tip="The objective to minimise. Changing it resets the run (the domain and landscape change).">Objective function <span className="info">i</span></div>
          <FnSelect id={id('fn')} />
          <div className="divider" />
          <div id={id('params')} />
          <div className="row-toggles">
            <Chip id={id('damp')} tip={c.damp.tip}>{c.damp.label}</Chip>
            <Chip id={id('use-max')} tip={MAX_TIP}>Max iterations</Chip>
          </div>
        </div>

        {k === 'ff' ? <FireflyExplainer /> : <PsoExplainer />}
      </aside>
    </>
  );
}

export default memo(SwarmPanel);
