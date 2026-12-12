import { memo } from 'react';
import { Chip, DownloadButton, Explainer, ModeSwitch, SectionHead, StatusPill } from './ui.jsx';

/* SVM 3-D: Firefly and Social Spider live on one CV-error surface (engine svmDuoApp, k = 'svm3d').
   Both start from the same points and advance on equal CV-evaluation counts until the budget. */
const K = 'svm3d';
const ROWS = [
  ['acc', 'Best CV accuracy'],
  ['gap', 'Gap to grid optimum'],
  ['evals', 'Evaluations used'],
  ['iter', 'Iterations'],
  ['reach', 'Within 0.2 % after'],
  ['spread', 'Swarm spread (decades)'],
];

function SvmDuoPanel() {
  return (
    <>
      <div className="col">
        <div className="card stage">
          <div className="card-head">
            <div>
              <div className="card-title">Both swarms on the CV-error surface</div>
              <div className="card-sub" id={`${K}-sub`}>Drag to rotate, scroll to zoom — even while running.</div>
            </div>
            <span className="spacer" />
            <ModeSwitch id={`${K}-mode`} second="Top-down heatmap" />
            <div className="chips">
              <Chip id={`${K}-show-ff`} checked tip="Show or hide the fireflies.">Firefly</Chip>
              <Chip id={`${K}-show-sso`} checked tip="Show or hide the spiders.">Social Spider</Chip>
              <Chip id={`${K}-trails`} checked tip="Show the last few positions of every agent.">Trails</Chip>
              <Chip id={`${K}-links`} tip="Attraction links (Firefly) and vibration links (Social Spider) of the last iteration.">Links</Chip>
            </div>
            <DownloadButton id={`${K}-png`} tip="Download the current plot as a PNG image" label="PNG" />
          </div>
          <div className="viz-wrap" id={`${K}-wrap`}>
            <div id={`${K}-plot`} className="plot-host" />
            <div className="hud" id={`${K}-hud`} />
          </div>
          <div className="legend">
            <span><span className="duo-mark">🪲</span>Firefly (blue ring = its best so far)</span>
            <span><span className="duo-mark">🕷️</span>Social Spider (orange diamond = its best so far)</span>
            <span><span className="star" style={{ color: 'var(--sw-pink)' }}>★</span>Grid-search best (3600 evaluations)</span>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">Race · best CV accuracy (%) vs evaluations</div>
            <div className="legend chart-legend" id={`${K}-chart-legend`} />
            <span className="spacer" />
            <DownloadButton id={`${K}-csv`} tip="Download both convergence histories as CSV" label="CSV" />
          </div>
          <div className="chart-wrap"><canvas id={`${K}-chart`} /></div>
        </div>

        <Explainer title="How this view works" open>
          <p className="lead">The two swarms tune the same RBF SVM on the same precomputed 5-fold CV surface, starting from the same random (C, γ) points. Only their search rules differ.</p>
          <ul className="steps">
            <li><b>Equal cost, not equal iterations.</b> Each step advances whichever swarm has used fewer CV evaluations, so they stay neck and neck in cost. A Social Spider iteration costs n evaluations plus one per offspring, so it takes fewer iterations to spend the same budget.</li>
            <li><b>Same budget.</b> Both stop at the evaluation budget (620 by default, as in the report). Social Spider stops exactly on it; Firefly in whole iterations of n.</li>
            <li><b>What to watch.</b> Social Spider usually reaches the bright diagonal ridge first; Firefly keeps a steady random-walk spread. Both end within a few hundredths of a percentage point of the grid optimum.</li>
          </ul>
        </Explainer>
      </div>

      <aside className="col inspector">
        <div className="card" id={`${K}-playback`} />

        <div className="card">
          <SectionHead title="Head to head"><StatusPill id={`${K}-status`} /></SectionHead>
          <div className="duo-lead tie" id={`${K}-lead`} />
          <table className="hp-table duo-table">
            <thead><tr><th /><th className="duo-ff">Firefly</th><th className="duo-sso">Social Spider</th></tr></thead>
            <tbody>
              {ROWS.map(([id, label]) => (
                <tr key={id}><th>{label}</th><td id={`${K}-ff-${id}`}>—</td><td id={`${K}-sso-${id}`}>—</td></tr>
              ))}
              <tr><th>Offspring evaluated</th><td>—</td><td id={`${K}-sso-off`}>0</td></tr>
            </tbody>
          </table>
          <div className="cmp-bars" style={{ marginTop: 12 }}>
            <div className="cmp-row"><span>Firefly</span><div className="cmp-track"><div className="cmp-fill ff duo-bar-ff" id={`${K}-ff-bar`} /></div><span /></div>
            <div className="cmp-row"><span>Spider</span><div className="cmp-track"><div className="cmp-fill duo-bar-sso" id={`${K}-sso-bar`} /></div><span /></div>
          </div>
        </div>

        <div className="card">
          <SectionHead title="Best hyperparameters" />
          <table className="hp-table">
            <thead><tr><th /><th className="duo-ff">Firefly</th><th className="duo-sso">Spider</th><th>Grid</th></tr></thead>
            <tbody>
              <tr><th>C</th><td id={`${K}-h-ff-c`}>—</td><td id={`${K}-h-sso-c`}>—</td><td id={`${K}-g-c`}>—</td></tr>
              <tr><th>γ (SVM)</th><td id={`${K}-h-ff-g`}>—</td><td id={`${K}-h-sso-g`}>—</td><td id={`${K}-g-g`}>—</td></tr>
              <tr><th>CV acc.</th><td id={`${K}-h-ff-acc`}>—</td><td id={`${K}-h-sso-acc`}>—</td><td id={`${K}-g-acc`}>—</td></tr>
            </tbody>
          </table>
        </div>

        <div className="card">
          <SectionHead title="Run"><span className="card-note">n applies on Reset</span></SectionHead>
          <div id={`${K}-run-params`} />
        </div>
        <div className="card">
          <SectionHead title="Firefly parameters"><span className="card-note">apply next iteration</span></SectionHead>
          <div id={`${K}-ff-params`} />
          <div className="row-toggles"><Chip id={`${K}-damp-ff`} tip="Multiply α by 0.97 after every iteration.">Damp α (×0.97)</Chip></div>
        </div>
        <div className="card">
          <SectionHead title="Social Spider parameters"><span className="card-note">apply next iteration</span></SectionHead>
          <div id={`${K}-sso-params`} />
          <div className="row-toggles"><Chip id={`${K}-damp-sso`} tip="Multiply δ by 0.97 after every iteration.">Damp δ (×0.97)</Chip></div>
        </div>
      </aside>
    </>
  );
}

export default memo(SvmDuoPanel);
