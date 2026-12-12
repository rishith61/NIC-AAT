import { memo } from 'react';
import { DownloadButton, Explainer, SectionHead, StatusPill } from './ui.jsx';

/* SVM tuning: Firefly vs PSO (k = 'svmcmp', engine svmCmpApp) or Firefly vs Social Spider (k = 'svmsso', engine svmSsoCmpApp),
   paired batch benchmark on the precomputed CV surface. */
const TEXT = {
  svmcmp: { B: 'PSO', tab: 'SVM · PSO', script: 'pso_vs_firefly_svm.py',
    precise: <><b>Precise vs fast.</b> PSO pulls the whole swarm onto one point, so it often ends closer to the optimum. Firefly keeps a random walk (α), so it keeps exploring around the optimum. Reaching the good region can still take the same number of evaluations.</> },
  svmsso: { B: 'Social Spider', tab: 'SVM · Social Spider', script: 'sso_vs_firefly_svm.py',
    precise: <><b>Fast vs settled.</b> Social Spider reaches the good region quickly: females follow the vibrations of fitter spiders and offspring mix good coordinates. But repulsion and the random step δ keep the colony spread out, so its last fraction of a point is no better than Firefly's. Offspring cost evaluations, so a spider run has fewer iterations for the same budget.</> },
};

function SvmComparePanel({ k = 'svmcmp' }) {
  const t = TEXT[k];
  return (
    <>
      <div className="col">
        <div className="card">
          <SectionHead title="Results: who tunes the SVM better?">
            <DownloadButton id={`${k}-csv`} tip="Download every run's final result as CSV" label="CSV" />
          </SectionHead>
          <div id={`${k}-verdict`} />
          <div id={`${k}-results`}><div className="empty-note">Press <b>Run benchmark</b> to tune the SVM with Firefly and {t.B} side by side.</div></div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Mean convergence · best CV accuracy (%)</div>
              <div className="card-sub">Best-so-far CV accuracy against CV evaluations, averaged over all runs.</div>
            </div>
          </div>
          <div className="legend chart-legend cmp-legend" id={`${k}-chart-legend`} />
          <div className="chart-wrap tall"><canvas id={`${k}-chart`} /></div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Where each run ended</div>
              <div className="card-sub">Best (C, γ) of every run on the CV-error map. Hover a point for its accuracy.</div>
            </div>
          </div>
          <div className="viz-wrap"><div id={`${k}-plot`} className="plot-host" /></div>
        </div>
      </div>

      <aside className="col inspector">
        <div className="card">
          <SectionHead title="Benchmark setup"><StatusPill id={`${k}-status`} /></SectionHead>
          <div id={`${k}-params`} />
          <button className="btn primary block" id={`${k}-run`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor" /></svg>
            <span>Run benchmark</span>
          </button>
          <div className="progress"><div id={`${k}-progress`} /></div>
          <div className="route-meta" id={`${k}-progress-text`} style={{ marginTop: 8 }}>In every run both algorithms start from the same random (C, γ) positions and get the same number of CV evaluations.</div>
        </div>

        <div className="card">
          <SectionHead title="Settings used" />
          <div className="setting-grid" id={`${k}-settings`} />
          <div className="route-meta" style={{ marginTop: 10 }}>Taken live from the SVM · Firefly and {t.tab} tabs: change them there, then run again.</div>
        </div>

        <Explainer title="How to read the result" open>
          <p className="lead">Accuracy and speed are separate questions, so the verdict answers both.</p>
          <dl className="params-dl">
            <dt>Accuracy</dt><dd>Best 5-fold CV accuracy each run found within the budget. Higher is better.</dd>
            <dt>Gap</dt><dd>Grid-search optimum minus the run's best, in percentage points (pp).</dd>
            <dt>Speed</dt><dd>CV evaluations until the run is within 0.2 pp (or 0.05 pp) of the grid optimum. Fewer is faster.</dd>
            <dt>p</dt><dd>Paired Wilcoxon signed-rank test, because both algorithms share each run's starting positions. p &lt; 0.05 ⇒ significant.</dd>
          </dl>
          <ul className="steps">
            <li><b>"Significant" is not "large".</b> With many runs a gap of 0.01 pp can be significant and still make no difference to the model.</li>
            <li>{t.precise}</li>
            <li><b>Secondary ridge.</b> The map has a second high ridge at small γ and large C. A run that settles there ends about 0.5 pp short. Check the worst-run row.</li>
            <li><b>Surface vs real data.</b> These runs read a precomputed CV map. With live CV on a held-out split, the gaps here are much smaller than the noise between data splits (see <code>{t.script}</code>).</li>
          </ul>
        </Explainer>
      </aside>
    </>
  );
}

export default memo(SvmComparePanel);
