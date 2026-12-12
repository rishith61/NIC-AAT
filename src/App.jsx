import { useEffect, useRef, useState } from 'react';
import { startLab } from './engine/lab.js';
import SwarmPanel from './components/SwarmPanel.jsx';
import ComparePanel from './components/ComparePanel.jsx';
import SvmPanel from './components/SvmPanel.jsx';
import SvmComparePanel from './components/SvmComparePanel.jsx';
import SvmDuoPanel from './components/SvmDuoPanel.jsx';

const TABS = [
  { key: 'ff', name: 'Firefly', sub: f => `On ${f.ff}`,
    title: 'Firefly Algorithm',
    lead: 'Dimmer fireflies fly toward brighter ones. Attraction fades with distance, so the swarm can split around several minima before it settles.' },
  { key: 'pso', name: 'Particle Swarm', sub: f => `On ${f.pso}`,
    title: 'Particle Swarm Optimization',
    lead: 'Each particle keeps part of its momentum and is pulled toward its own best point and the best point the swarm has found.' },
  { key: 'cmp', name: 'Firefly vs PSO', sub: () => 'Benchmark',
    title: 'Firefly vs PSO benchmark',
    lead: 'Both algorithms run many times on the same function with the same evaluation budget, then a rank-sum test says whether the gap is real.' },
  { key: 'svm', name: 'SVM · Firefly', sub: () => 'Tuning C and γ',
    title: 'SVM hyperparameter tuning with Firefly',
    lead: 'Fireflies search C and γ of an RBF support vector machine on a precomputed 5-fold cross-validation surface, against a 3,600-point grid search.' },
  { key: 'svmp', name: 'SVM · PSO', sub: () => 'Tuning C and γ',
    title: 'SVM hyperparameter tuning with PSO',
    lead: 'Particles search C and γ of the same RBF support vector machine, pulled by momentum, their own best point and the swarm’s best point, against the same grid search.' },
  { key: 'svmcmp', name: 'SVM: Firefly vs PSO', sub: () => 'Tuning benchmark',
    title: 'SVM tuning: Firefly vs PSO',
    lead: 'Both algorithms tune the SVM many times from the same starting points with the same evaluation budget. The verdict says which finds better hyperparameters and which gets there faster.' },
  { key: 'svms', name: 'SVM · Social Spider', sub: () => 'Tuning C and γ',
    title: 'SVM hyperparameter tuning with Social Spider Optimization',
    lead: 'A colony of spiders searches C and γ of the same RBF support vector machine. Females follow the web vibrations of fitter spiders, males seek females, and mating produces new candidates, against the same grid search.' },
  { key: 'svmsso', name: 'SVM: Firefly vs Social Spider', sub: () => 'Tuning benchmark',
    title: 'SVM tuning: Firefly vs Social Spider',
    lead: 'A separate benchmark: Firefly and Social Spider Optimization tune the SVM many times from the same starting points with the same evaluation budget, including the offspring Social Spider evaluates.' },
  { key: 'svm3d', name: 'SVM 3-D: Firefly + Spider', sub: () => 'Both swarms, one surface',
    title: 'SVM 3-D: Firefly and Social Spider together',
    lead: 'Watch both algorithms tune the SVM at the same time on one 3-D cross-validation surface. They start from the same points and are kept level on the number of CV evaluations used, up to a shared budget.' },
];

const PANELS = {
  ff: <SwarmPanel k="ff" />,
  pso: <SwarmPanel k="pso" />,
  cmp: <ComparePanel />,
  svm: <SvmPanel k="svm" />,
  svmp: <SvmPanel k="svmp" />,
  svmcmp: <SvmComparePanel k="svmcmp" />,
  svms: <SvmPanel k="svms" />,
  svmsso: <SvmComparePanel k="svmsso" />,
  svm3d: <SvmDuoPanel />,
};

function Mark() {
  return (
    <span className="mark" aria-hidden="true">
      <i style={{ background: 'var(--ff)' }} />
      <i style={{ background: 'var(--pso)' }} />
      <i style={{ background: 'var(--svm)' }} />
    </span>
  );
}

const THEME_KEY = 'nic-theme';
const THEME_COLOR = { dark: '#06090f', light: '#f4f5f7' };

function ThemeToggle({ theme, onToggle }) {
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button className="theme-toggle" onClick={onToggle} aria-label={`Switch to ${next} mode`} data-tip={`Switch to ${next} mode`}>
      <span className="theme-icons" aria-hidden="true">
        <svg className="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
        </svg>
        <svg className="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        </svg>
      </span>
      <span className="theme-label">{next === 'light' ? 'Light mode' : 'Dark mode'}</span>
    </button>
  );
}

export default function App() {
  const [active, setActive] = useState('ff');
  // index.html sets data-theme before first paint (saved choice, else the system setting).
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    lab.current?.setTheme(theme);   // recolour the plots and charts (null on first mount: the engine reads data-theme itself)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode: not saved */ }
  }, [theme]);
  const [fnNames, setFnNames] = useState({ ff: 'Ackley', pso: 'Ackley' });
  const lab = useRef(null);

  // Mount the simulation engine once the markup with every id exists.
  useEffect(() => {
    lab.current = startLab({
      onTabTitle: (key, name) => setFnNames(prev => (prev[key] === name ? prev : { ...prev, [key]: name })),
    });
  }, []);

  // Tell the engine about tab changes: it pauses the old run and re-measures the new panel.
  useEffect(() => {
    lab.current?.switchTab(active);
    document.body.dataset.tab = active;
    // On a phone the nav is a horizontal strip: keep the chosen algorithm visible.
    document.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  const tab = TABS.find(t => t.key === active);

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to the visualiser</a>
      <header className="rail">
        <div className="brand">
          <Mark />
          <div>
            <div className="brand-name">NIC Lab</div>
            <div className="brand-sub">Nature-inspired computing</div>
          </div>
        </div>

        <nav className="nav" aria-label="Algorithms">
          {TABS.map(t => (
            <button
              key={t.key}
              className={'tab' + (t.key === active ? ' active' : '')}
              data-tab={t.key}
              aria-current={t.key === active ? 'page' : undefined}
              onClick={() => setActive(t.key)}
            >
              <span className="dot" aria-hidden="true" />
              <span className="tab-text">
                <span className="tab-name">{t.name}</span>
                <span className="tab-sub">{t.sub(fnNames)}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="rail-foot">
          <div className="kbd-title">Shortcuts</div>
          <div className="kbd-list">
            <span><kbd>Space</kbd>Play or pause</span>
            <span><kbd>N</kbd>Step one iteration</span>
            <span><kbd>R</kbd>Reset the run</span>
          </div>
          <p className="rail-note">Switching algorithm pauses the current run and keeps its state.</p>
          <ThemeToggle theme={theme} onToggle={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))} />
        </div>
      </header>

      <main id="main">
        <div className="page-head" key={active}>
          <h1>{tab.title}</h1>
          <p>{tab.lead}</p>
        </div>
        {TABS.map(t => (
          <section key={t.key} className={'panel' + (t.key === active ? ' active' : '')} id={'panel-' + t.key} data-accent={t.key}>
            {PANELS[t.key]}
          </section>
        ))}
      </main>

      <div id="tip" role="tooltip" />
      <div id="toasts" aria-live="polite" />
    </div>
  );
}
