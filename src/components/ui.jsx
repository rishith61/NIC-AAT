/* Small presentational pieces shared by every panel.
   They render static markup only: the engine attaches its listeners by id. */

export function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </svg>
  );
}

export function DownloadButton({ id, tip, label }) {
  return (
    <button className="btn sm ghost" id={id} data-tip={tip}>
      <DownloadIcon />
      {label}
    </button>
  );
}

/** A toggle the engine reads through its checkbox (uncontrolled). */
export function Chip({ id, tip, children, checked = false }) {
  return (
    <label className="chip" data-tip={tip}>
      <input type="checkbox" id={id} defaultChecked={checked} />
      <span>{children}</span>
    </label>
  );
}

export function Stat({ id, label, hero, small, wide, tip, children = '—' }) {
  const cls = ['stat', hero && 'hero', wide && 'wide'].filter(Boolean).join(' ');
  return (
    <div className={cls} data-tip={tip}>
      <div className="k">{label}</div>
      <div className={small ? 'v small' : 'v'} id={id}>{children}</div>
    </div>
  );
}

export function SectionHead({ title, children }) {
  return (
    <div className="card-head">
      <div className="card-title">{title}</div>
      <span className="spacer" />
      {children}
    </div>
  );
}

export function StatusPill({ id }) {
  return <span className="status-pill st-ready" id={id}>Ready</span>;
}

export function Chevron() {
  return (
    <svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** Collapsible explainer. */
export function Explainer({ title, open = false, children }) {
  return (
    <details className="card how" open={open}>
      <summary>
        <div className="card-title">{title}</div>
        <Chevron />
      </summary>
      <div className="body">{children}</div>
    </details>
  );
}

export function ModeSwitch({ id, second }) {
  return (
    <div className="seg" id={id} role="group" aria-label="View">
      <button className="on" data-mode="3d">3D surface</button>
      <button data-mode="2d">{second}</button>
    </div>
  );
}

export function Swatch({ bg, glow, dot, size }) {
  if (dot) return <i className="dt" style={{ background: bg, boxShadow: glow, width: size, height: size }} />;
  return <i className="sw" style={{ background: bg }} />;
}

/** Same fn names as the engine's FUNCS, for the selects. */
export function FnSelect({ id, short }) {
  return (
    <select className="select" id={id} defaultValue="ackley">
      <option value="ackley">{short ? 'Ackley — x, y ∈ [−1, 1]' : 'Ackley — x, y ∈ [−1, 1], deep centre hole'}</option>
      <option value="rastrigin">{short ? 'Rastrigin — x, y ∈ [−5.12, 5.12]' : 'Rastrigin — many local minima'}</option>
      <option value="sphere">{short ? 'Sphere — x, y ∈ [−5.12, 5.12]' : 'Sphere — smooth bowl'}</option>
    </select>
  );
}
