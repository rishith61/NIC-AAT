import { memo } from 'react';
import { Chip, DownloadButton, Explainer, FnSelect, SectionHead, StatusPill } from './ui.jsx';

/* Firefly vs PSO: batch benchmark with equal evaluation budgets (engine: cmpApp). */
function ComparePanel() {
  return (
    <>
      <div className="col">
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Mean convergence over all runs</div>
              <div className="card-sub">Best-so-far f against function evaluations, averaged (mean and median) over the independent runs.</div>
            </div>
            <span className="spacer" />
            <Chip id="cmp-log" checked tip="Plot the y-axis on a logarithmic scale.">Log scale</Chip>
          </div>
          <div className="legend chart-legend cmp-legend" id="cmp-chart-legend" />
          <div className="chart-wrap tall"><canvas id="cmp-chart" /></div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">Results: accuracy &amp; performance</div>
            <span className="spacer" />
            <DownloadButton id="cmp-csv" tip="Download every run's final result as CSV" label="CSV" />
          </div>
          <div id="cmp-verdict" />
          <div id="cmp-results"><div className="empty-note">Press <b>Run benchmark</b> to run Firefly and PSO side by side.</div></div>
        </div>
      </div>

      <aside className="col inspector">
        <div className="card">
          <SectionHead title="Benchmark setup"><StatusPill id="cmp-status" /></SectionHead>
          <div className="field-label" data-tip="The objective both algorithms minimise.">Objective function <span className="info">i</span></div>
          <FnSelect id="cmp-fn" short />
          <div className="divider" />
          <div id="cmp-params" />
          <button className="btn primary block" id="cmp-run">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor" /></svg>
            <span>Run benchmark</span>
          </button>
          <div className="progress"><div id="cmp-progress" /></div>
          <div className="route-meta" id="cmp-progress-text" style={{ marginTop: 8 }}>Both algorithms start from the same random positions in each run and get the same number of function evaluations.</div>
        </div>

        <div className="card">
          <SectionHead title="Settings used" />
          <div className="setting-grid" id="cmp-settings" />
          <div className="route-meta" style={{ marginTop: 10 }}>Taken live from the Firefly and PSO tabs (including their Max iterations limit): change them there, then run again. Each run stops at the evaluation budget or the iteration limit, whichever comes first.</div>
        </div>

        <Explainer title="What affects the result" open>
          <p className="lead">Metaheuristics are random, so one run proves little. The benchmark repeats both algorithms many times with an equal evaluation budget and compares the distributions.</p>
          <p><b>Metrics</b></p>
          <dl className="params-dl">
            <dt>err</dt><dd>Error = f<sub>best</sub> − f*, with f* = 0 at (0, 0). Lower is better.</dd>
            <dt>acc</dt><dd>Accuracy = 100 · (1 − err / f<sub>max</sub>), f<sub>max</sub> = highest f on the domain.</dd>
            <dt>dig</dt><dd>Correct digits = −log₁₀(err): precision of the answer.</dd>
            <dt>SR</dt><dd>Success rate: share of runs with err &lt; 1e-4 (reliability).</dd>
            <dt>FE</dt><dd>Evaluations to reach f &lt; 1e-2: convergence speed.</dd>
            <dt>p</dt><dd>Wilcoxon rank-sum (Mann–Whitney U) p-value; p &lt; 0.05 ⇒ the difference is statistically significant.</dd>
          </dl>
          <p><b>Factors that change the outcome</b></p>
          <ul className="steps">
            <li><b>Evaluation budget</b>: more evaluations ⇒ lower error, until the swarm stagnates.</li>
            <li><b>Swarm size n</b>: with a fixed budget, a bigger swarm explores more but runs fewer iterations.</li>
            <li><b>Firefly α and damping</b>: a constant α keeps the swarm jittering, so precision stalls around α-sized steps; damping α is what lets Firefly refine.</li>
            <li><b>Firefly γ, β₀</b>: γ sets how local the attraction is (multimodal search vs fast collapse).</li>
            <li><b>PSO w, c₁, c₂</b>: the exploration / exploitation balance; too large w or c ⇒ oscillation, too small ⇒ premature convergence.</li>
            <li><b>Landscape</b>: Ackley's flat outer region and many shallow dips punish early convergence; Sphere has no traps at all.</li>
            <li><b>Random initialisation</b>: why 30 runs and a statistical test are needed.</li>
            <li><b>Cost per iteration</b>: Firefly compares every pair (O(n²)), PSO is O(n), which shows up in CPU time.</li>
          </ul>
        </Explainer>
      </aside>
    </>
  );
}

export default memo(ComparePanel);
