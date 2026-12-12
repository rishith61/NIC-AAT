/* =========================================================================
   Simulation engine, ported verbatim from the original single-file index.html.
   Algorithms, canvas drawing, the convergence charts and every Plotly 3D / 2D
   plot are unchanged. The only edits are marked [react]:
     - wrapped in startLab() so React can mount the markup first;
     - Plotly and the SVM surface come from npm / an imported JSON file;
     - tab classes and the nav label are owned by React.
   ========================================================================= */
import Plotly from 'plotly.js-dist-min';
import SVM_SURFACE from '../data/svm_surface.json';

let started = null;

export function startLab({ onTabTitle = () => {} } = {}) {
if (started) return started;           // [react] mount once (guards double effects)
window.Plotly = Plotly;                // [react] the engine checks window.Plotly


/* =========================================================================
   0. SMALL UTILITIES
   ========================================================================= */
const $ = (sel, root = document) => root.querySelector(sel);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* -------------------------------------------------------------------------
   [react] THEME. Every colour in the drawing code is written for the dark
   ground. In light mode C() swaps it for a light-ground equivalent (same hue,
   darker so it reads on white); colours not in the table are used as they are.
   Only colours change: no algorithm, layout or camera does.
   ------------------------------------------------------------------------- */
let THEME = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
const isLight = () => THEME === 'light';
const LIGHT = {
  // grounds and ink
  '#060a14': '#ffffff', '#0b1222': '#ffffff', '#0a0f1c': '#ffffff',
  '#5b6b86': '#8a94a6', '#8b9ab4': '#5b6474', '#e2e8f0': '#11151c', '#cbd5e1': '#343b47', '#334155': '#d5dbe4',
  'rgba(148,163,184,.12)': 'rgba(15,23,42,.10)', 'rgba(148,163,184,.08)': 'rgba(15,23,42,.07)',
  'rgba(148,163,184,.18)': 'rgba(15,23,42,.18)', 'rgba(148,163,184,.25)': 'rgba(15,23,42,.16)',
  'rgba(226,232,240,.25)': 'rgba(15,23,42,.28)', 'rgba(11,18,34,.95)': 'rgba(255,255,255,.97)',
  'rgba(148,163,184,0.14)': 'rgba(15,23,42,0.09)', 'rgba(148,163,184,0.25)': 'rgba(15,23,42,0.18)',
  // series and markers
  '#22d3ee': '#0891b2', 'rgba(34,211,238,.16)': 'rgba(8,145,178,.12)',
  '#f59e0b': '#d97706', '#a78bfa': '#7c3aed', '#fdba74': '#ea580c',
  '#a3e635': '#65a30d', 'rgba(163,230,53,.14)': 'rgba(101,163,13,.12)', 'rgba(163,230,53,.10)': 'rgba(101,163,13,.09)',
  '#fde047': '#ca8a04', '#fb7185': '#e11d48', 'rgba(251,113,133,.14)': 'rgba(225,29,72,.10)', 'rgba(251,113,133,.10)': 'rgba(225,29,72,.08)',
  '#38bdf8': '#0284c7', 'rgba(56,189,248,.14)': 'rgba(2,132,199,.10)',
  '#f472b6': '#db2777', '#fbcfe8': '#9d174d', '#d9f99d': '#365314',
  // surface contour lines, SVM firefly trails / links / halos
  'rgba(255,255,255,0.13)': 'rgba(15,23,42,0.12)', 'rgba(255,255,255,0.15)': 'rgba(15,23,42,0.12)',
  'rgba(163,230,53,0.55)': 'rgba(77,124,15,0.5)', 'rgba(163,230,53,0.6)': 'rgba(77,124,15,0.5)',
  'rgba(254,240,138,0.35)': 'rgba(77,124,15,0.28)', 'rgba(254,240,138,0.28)': 'rgba(77,124,15,0.28)',
  '#fef9c3': '#65a30d', 'rgba(254,249,195,0.28)': 'rgba(101,163,13,0.18)',
  '#fecdd3': '#e11d48', 'rgba(254,205,211,0.28)': 'rgba(225,29,72,0.16)',
};
const C = c => (THEME === 'light' && LIGHT[c]) || c;
/* Colour scales cannot go through C() stop by stop (one colour plays different roles), so they swap whole. */
const SCALES = {
  surface: { dark: [[0, '#0c1a3d'], [0.22, '#1e3a8a'], [0.45, '#3730a3'], [0.7, '#7c3aed'], [1, '#c026d3']],
             light: [[0, '#f8fafc'], [0.22, '#e2e8f0'], [0.45, '#cbd5e1'], [0.7, '#94a3b8'], [1, '#64748b']] },
  firefly: { dark: [[0, '#84cc16'], [0.4, '#d9f99d'], [0.75, '#fde047'], [1, '#ffffff']],
             light: [[0, '#a3e635'], [0.4, '#65a30d'], [0.75, '#3f6212'], [1, '#1a2e05']] },
  particle: { dark: [[0, '#e11d48'], [0.4, '#fb7185'], [0.75, '#fecdd3'], [1, '#ffffff']],
              light: [[0, '#fecdd3'], [0.4, '#fb7185'], [0.75, '#e11d48'], [1, '#881337']] },
  spider: { dark: [[0, '#d97706'], [0.4, '#f59e0b'], [0.75, '#fde68a'], [1, '#ffffff']],
            light: [[0, '#fde68a'], [0.4, '#f59e0b'], [0.75, '#b45309'], [1, '#78350f']] },
};
const cscale = k => SCALES[k][THEME];

/** Human-friendly number formatting for stats. */
function fmtVal(v) {
  if (v == null || !isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a < 1e-3 || a >= 1e6) return v.toExponential(3);
  if (a < 1) return v.toFixed(5);
  if (a < 100) return v.toFixed(4);
  return v.toFixed(2);
}

/** Trigger a browser download of a Blob. */
function downloadBlob(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function downloadCSV(filename, header, rows) {
  const text = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
  downloadBlob(filename, new Blob([text], { type: 'text/csv' }));
}

const ICONS = {
  play:  '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>',
  step:  '<svg viewBox="0 0 24 24"><path d="M5 4.5v15l10-7.5z M16 4.5h3.2v15H16z" fill="currentColor"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/></svg>',
  dice:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/></svg>',
};

/* =========================================================================
   1. UI HELPERS: toasts, tooltips, sliders, playback card
   ========================================================================= */

/** Small notification in the bottom-right corner. */
function toast(title, message, color) {
  const t = document.createElement('div');
  t.className = 'toast';
  if (color) t.style.setProperty('--tc', color);
  const b = document.createElement('b'); b.textContent = title;
  const s = document.createElement('span'); s.textContent = message;
  t.append(b, s);
  $('#toasts').appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    t.addEventListener('animationend', () => t.remove(), { once: true });
  }, 4200);
}

/** One floating tooltip for every element with a data-tip attribute. */
(function setupTooltips() {
  const tip = $('#tip');
  let current = null;
  document.addEventListener('mouseover', e => {
    const t = e.target.closest('[data-tip]');
    if (t === current) return;
    current = t;
    if (!t) { tip.classList.remove('show'); return; }
    tip.textContent = t.dataset.tip;
    const r = t.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let top = r.top - h - 8;
    if (top < 64) top = r.bottom + 8;
    tip.style.left = clamp(r.left, 8, window.innerWidth - w - 8) + 'px';
    tip.style.top = top + 'px';
    tip.classList.add('show');
  });
  window.addEventListener('scroll', () => { tip.classList.remove('show'); current = null; }, { passive: true });
})();

/**
 * Builds one labelled range slider.
 * cfg: { sym, label, min, max, step, value, tip, fmt }
 * Returns a small handle to read/write it from code.
 */
function makeSlider(host, cfg, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'ctrl';
  const head = document.createElement('div');
  head.className = 'ctrl-head';
  const label = document.createElement('label');
  label.dataset.tip = cfg.tip;
  label.innerHTML = (cfg.sym ? `<span class="sym">${cfg.sym}</span>` : '') + `<span></span><span class="info">i</span>`;
  label.children[cfg.sym ? 1 : 0].textContent = cfg.label;
  const val = document.createElement('span');
  val.className = 'ctrl-val';
  const pending = document.createElement('span');
  pending.className = 'pending';
  pending.textContent = 'applies on Reset';
  const out = document.createElement('output');
  val.append(pending, out);
  head.append(label, val);
  const input = document.createElement('input');
  input.type = 'range';
  Object.assign(input, { min: cfg.min, max: cfg.max, step: cfg.step, value: cfg.value });
  input.setAttribute('aria-label', cfg.label);
  wrap.append(head, input);
  host.appendChild(wrap);

  const fmt = cfg.fmt || (v => String(v));
  const sync = () => {
    const v = parseFloat(input.value);
    out.textContent = fmt(v);
    input.style.setProperty('--pct', ((v - cfg.min) / (cfg.max - cfg.min) * 100) + '%');
  };
  input.addEventListener('input', () => { sync(); onChange(parseFloat(input.value)); });
  sync();
  return {
    input,
    get value() { return parseFloat(input.value); },
    set(v) { input.value = v; sync(); },
    setPending(on) { pending.classList.toggle('show', !!on); },
    setDisabled(on) { input.disabled = !!on; wrap.classList.toggle('disabled', !!on); },
  };
}

/** Builds the Play / Step / Reset / New instance card for one algorithm tab. */
function mountPlayback(host, { onToggle, onStep, onReset, onNew, onSpeed, speed, newLabel }) {
  host.innerHTML = `
    <div class="card-head"><div class="card-title">Playback</div></div>
    <div class="pb-grid">
      <button class="btn primary" data-act="play" data-tip="Play / pause the run (Space)">${ICONS.play}<span>Play</span></button>
      <button class="btn" data-act="step" data-tip="Advance exactly one iteration (N)">${ICONS.step}<span>Step</span></button>
      <button class="btn" data-act="reset" data-tip="Stop the run and return to a fresh initial state on the same instance (R)">${ICONS.reset}<span>Reset</span></button>
    </div>
    <button class="btn pb-new" data-act="new" data-tip="Generate a brand-new random instance and reset">${ICONS.dice}<span>${newLabel}</span></button>
    <div class="speed-host" style="margin-top:16px"></div>
    <div class="kbd-row" style="margin-top:12px"><span><kbd>Space</kbd>play / pause</span><span><kbd>N</kbd>step</span><span><kbd>R</kbd>reset</span></div>`;
  const playBtn = host.querySelector('[data-act="play"]');
  playBtn.addEventListener('click', onToggle);
  host.querySelector('[data-act="step"]').addEventListener('click', onStep);
  host.querySelector('[data-act="reset"]').addEventListener('click', onReset);
  host.querySelector('[data-act="new"]').addEventListener('click', onNew);
  makeSlider(host.querySelector('.speed-host'), {
    label: 'Speed', min: 0.25, max: 20, step: 0.25, value: speed,
    tip: 'Iterations per second while playing (0.25 to 20).', fmt: v => v + ' it/s',
  }, onSpeed);
  return {
    setRunning(running) {
      playBtn.innerHTML = (running ? ICONS.pause : ICONS.play) + `<span>${running ? 'Pause' : 'Play'}</span>`;
    },
  };
}

const STATUS_TEXT = { ready: 'Ready', running: 'Running', paused: 'Paused', converged: 'Converged', finished: 'Finished' };
function setStatusPill(el, state) {
  el.className = 'status-pill st-' + state;
  el.textContent = STATUS_TEXT[state];
}

/* =========================================================================
   2. RUN SCHEDULER
   A time-based scheduler driven by requestAnimationFrame: each frame adds the
   elapsed time to an accumulator and runs one iteration for every
   (1000 / speed) ms accumulated. Unlike setInterval it does not drift, and it
   never runs while paused, so Pause freezes everything instantly.
   ========================================================================= */
class Runner {
  constructor(stepFn, onStateChange) {
    this.stepFn = stepFn;            // runs ONE iteration; returns 'converged' or 'finished' to auto-stop
    this.onStateChange = onStateChange;
    this.state = 'ready';            // ready | running | paused | converged
    this.speed = 2;                  // iterations per second
    this.acc = 0;                    // ms accumulated toward the next iteration
  }
  get interval() { return 1000 / this.speed; }
  /** 0..1: how far we are between two iterations (used for ant animation). */
  get progress() { return clamp(this.acc / this.interval, 0, 1); }
  setState(s) {
    if (s === this.state) return;
    this.state = s;
    this.onStateChange(s);
  }
  play() {
    if (this.state === 'running') return;
    this.acc = this.interval;        // first iteration fires on the very next frame
    this.setState('running');
  }
  pause() { if (this.state === 'running') this.setState('paused'); }
  toggle() { this.state === 'running' ? this.pause() : this.play(); }
  /** Exactly one iteration; also pauses a running simulation. */
  step() {
    const result = this.stepFn();
    this.acc = 0;
    this.setState(result === 'converged' || result === 'finished' ? result : 'paused');
  }
  reset() { this.acc = 0; this.setState('ready'); }
  /** Called once per animation frame with the elapsed milliseconds. */
  tick(dt) {
    if (this.state !== 'running') return;
    this.acc += dt;
    const iv = this.interval;
    let done = 0;
    while (this.acc >= iv && done < 6) {   // cap work per frame so the UI never stalls
      this.acc -= iv;
      done++;
      const r = this.stepFn();
      if (r === 'converged' || r === 'finished') { this.acc = 0; this.setState(r); return; }
    }
    if (this.acc > iv) this.acc = iv;      // drop any backlog instead of "catching up"
  }
}

/**
 * Glide: smoothly moves the DRAWN firefly positions from where they were to
 * where the last iteration put them (smoothstep easing). The algorithm itself
 * is untouched; only the picture is interpolated.
 *   - while running, a move lasts 85 % of one iteration interval;
 *   - after pressing Step it lasts FF_STEP_GLIDE_MS.
 */
const FF_STEP_GLIDE_MS = 1500;
class Glide {
  constructor(durationFn) { this.durationFn = durationFn; this.from = null; this.start = 0; }
  /** Call just BEFORE an iteration moves the fireflies. */
  begin(cur, now) { this.from = this.positions(cur, now).map(p => p.slice()); this.start = now; }
  clear() { this.from = null; }
  /** Positions to draw right now (the real positions once the glide is over). */
  positions(cur, now) {
    if (!this.from || this.from.length !== cur.length) { this.from = null; return cur; }
    let t = (now - this.start) / this.durationFn();
    if (t >= 1) { this.from = null; return cur; }
    t = t * t * (3 - 2 * t);
    return cur.map((p, i) => [this.from[i][0] + (p[0] - this.from[i][0]) * t, this.from[i][1] + (p[1] - this.from[i][1]) * t]);
  }
  get active() { return !!this.from; }
}

/**
 * Convergence rule: the best value improved by less than `tol` for `window`
 * consecutive iterations. Fires once; re-arms after the next real improvement.
 */
class ConvergenceTracker {
  constructor(window = 50, tol = 1e-6) { this.window = window; this.tol = tol; this.reset(); }
  reset() { this.ref = Infinity; this.stall = 0; this.fired = false; }
  update(best) {
    if (this.ref - best > this.tol) { this.ref = best; this.stall = 0; this.fired = false; }
    else this.stall++;
    if (!this.fired && this.stall >= this.window) { this.fired = true; return true; }
    return false;
  }
}

/* =========================================================================
   3. CONVERGENCE CHART (lightweight canvas line chart, no library)
   ========================================================================= */
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
}
function niceTicks(lo, hi, count) {
  if (!(hi > lo)) return [lo];
  const step = niceStep((hi - lo) / count);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
function fmtTick(v) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-2) return v.toExponential(0).replace('e+', 'e');
  return String(+v.toPrecision(4));
}

class LineChart {
  /**
   * series: [{ key, label, color, width, dash, fill }]
   * data:   { key: number[] }  (index 0 = iteration 1)
   */
  constructor(canvas, legendHost, series, { log = false, xName = 'Iteration', xVal = null, emptyText = null } = {}) {
    this.canvas = canvas;
    this.xName = xName;                // x-axis quantity shown in the hover tooltip
    this.xVal = xVal;                  // optional: data index -> x value (default: iteration = index + 1)
    this.emptyText = emptyText || 'Press Play or Step to start — convergence will be plotted here';
    this.ctx = canvas.getContext('2d');
    this.series = series;
    this.log = log;
    this.data = {};
    this.hover = null;
    this.dirty = true;
    this.w = 0; this.h = 0;
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    canvas.addEventListener('mousemove', e => {
      const r = canvas.getBoundingClientRect();
      this.hover = { x: e.clientX - r.left, y: e.clientY - r.top };
      this.dirty = true;
    });
    canvas.addEventListener('mouseleave', () => { this.hover = null; this.dirty = true; });
    // Clickable legend toggles each series
    this.swatches = [];
    for (const s of series) {
      const b = document.createElement('button');
      b.innerHTML = `<i class="sw" style="background:${C(s.color)}"></i>`;
      this.swatches.push([b.firstChild, s]);
      b.append(s.label);
      b.title = 'Show / hide';
      b.classList.toggle('off', !!s.hidden);
      b.addEventListener('click', () => { s.hidden = !s.hidden; b.classList.toggle('off', s.hidden); this.dirty = true; });
      legendHost.appendChild(b);
    }
  }
  resize() {
    const p = this.canvas.parentElement;
    const dpr = window.devicePixelRatio || 1;
    this.w = p.clientWidth; this.h = p.clientHeight;
    if (!this.w) return;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.dirty = true;
  }
  setData(d) { this.data = d; this.dirty = true; }
  invalidate() { this.dirty = true; }
  /** [react] Theme changed: recolour the legend swatches and redraw. */
  retheme() { for (const [el, s] of this.swatches) el.style.background = C(s.color); this.dirty = true; }
  setLog(on) { this.log = on; this.dirty = true; }

  draw() {
    if (!this.dirty || !this.w) return;
    this.dirty = false;
    const ctx = this.ctx, W = this.w, H = this.h;
    const P = { l: 60, r: 16, t: 12, b: 28 };
    const pw = W - P.l - P.r, ph = H - P.t - P.b;
    ctx.clearRect(0, 0, W, H);
    ctx.font = '11px Inter, system-ui, sans-serif';

    const visible = this.series.filter(s => !s.hidden);
    const n = Math.max(0, ...visible.map(s => (this.data[s.key] || []).length));
    const T = v => this.log ? Math.log10(Math.max(v, 1e-12)) : v;   // value -> plotted coordinate

    let lo = Infinity, hi = -Infinity;
    for (const s of visible) for (const v of (this.data[s.key] || [])) {
      const t = T(v);
      if (isFinite(t)) { if (t < lo) lo = t; if (t > hi) hi = t; }
    }
    if (!n || !isFinite(lo)) {
      ctx.strokeStyle = C('rgba(148,163,184,.12)');
      ctx.strokeRect(P.l + .5, P.t + .5, pw, ph);
      ctx.fillStyle = C('#5b6b86'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '13px Inter, system-ui, sans-serif';
      ctx.fillText(this.emptyText, P.l + pw / 2, P.t + ph / 2);
      return;
    }
    if (hi - lo < 1e-12) { const d = this.log ? 0.5 : Math.max(Math.abs(hi) * 0.05, 1e-6); lo -= d; hi += d; }
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;

    const xMax = Math.max(n, 10);
    const X = i => P.l + (i / (xMax - 1)) * pw;          // i = data index (iteration i+1)
    const Y = t => P.t + (1 - (t - lo) / (hi - lo)) * ph;

    // --- y grid & labels
    let ticks;
    if (this.log) {
      ticks = [];
      for (let d = Math.ceil(lo); d <= Math.floor(hi); d++) ticks.push(d);
      if (ticks.length < 2) ticks = niceTicks(10 ** lo, 10 ** hi, 4).filter(v => v > 0).map(Math.log10);
      while (ticks.length > 7) ticks = ticks.filter((_, i) => i % 2 === 0);
    } else ticks = niceTicks(lo, hi, 5);
    ctx.lineWidth = 1;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const t of ticks) {
      const y = Math.round(Y(t)) + .5;
      if (y < P.t - 1 || y > P.t + ph + 1) continue;
      ctx.strokeStyle = C('rgba(148,163,184,.08)');
      ctx.beginPath(); ctx.moveTo(P.l, y); ctx.lineTo(P.l + pw, y); ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(fmtTick(this.log ? 10 ** t : t), P.l - 8, y);
    }
    // --- x labels
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const k of niceTicks(1, xMax, 6)) {
      if (k < 1 || k > xMax || !Number.isInteger(k)) continue;
      ctx.fillStyle = '#64748b';
      ctx.fillText(this.xVal ? fmtTick(this.xVal(k - 1)) : String(k), X(k - 1), P.t + ph + 8);
    }
    ctx.strokeStyle = C('rgba(148,163,184,.18)');
    ctx.beginPath(); ctx.moveTo(P.l + .5, P.t); ctx.lineTo(P.l + .5, P.t + ph); ctx.lineTo(P.l + pw, P.t + ph + .5); ctx.stroke();

    // --- series
    ctx.save();
    ctx.beginPath(); ctx.rect(P.l, P.t - 2, pw + 2, ph + 4); ctx.clip();
    const stride = Math.max(1, Math.floor(n / (pw * 1.5)));
    for (const s of visible) {
      const arr = this.data[s.key] || [];
      if (!arr.length) continue;
      const pts = [];
      for (let i = 0; i < arr.length; i += stride) pts.push([X(i), Y(T(arr[i]))]);
      if ((arr.length - 1) % stride) pts.push([X(arr.length - 1), Y(T(arr[arr.length - 1]))]);
      if (s.fill) {
        const g = ctx.createLinearGradient(0, P.t, 0, P.t + ph);
        g.addColorStop(0, C(s.fill)); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath(); ctx.moveTo(pts[0][0], P.t + ph);
        for (const [x, y] of pts) ctx.lineTo(x, y);
        ctx.lineTo(pts[pts.length - 1][0], P.t + ph); ctx.closePath();
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.beginPath();
      pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.strokeStyle = C(s.color); ctx.lineWidth = s.width || 2; ctx.lineJoin = 'round';
      ctx.setLineDash(s.dash || []);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // --- hover crosshair + tooltip
    const hv = this.hover;
    if (hv && hv.x >= P.l && hv.x <= P.l + pw && hv.y >= P.t && hv.y <= P.t + ph) {
      const k = clamp(Math.round((hv.x - P.l) / pw * (xMax - 1)), 0, n - 1);
      const x = X(k);
      ctx.strokeStyle = C('rgba(226,232,240,.25)'); ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, P.t); ctx.lineTo(x, P.t + ph); ctx.stroke(); ctx.setLineDash([]);
      const lines = [`${this.xName} ${this.xVal ? this.xVal(k).toLocaleString() : k + 1}`];
      for (const s of visible) {
        const v = (this.data[s.key] || [])[k];
        if (v == null) continue;
        ctx.beginPath(); ctx.arc(x, Y(T(v)), 4, 0, Math.PI * 2);
        ctx.fillStyle = C(s.color); ctx.fill();
        ctx.strokeStyle = C('#0b1222'); ctx.lineWidth = 2; ctx.stroke();
        lines.push([s, `${s.label}: ${fmtVal(v)}`]);
      }
      ctx.font = '12px Inter, system-ui, sans-serif';
      const bw = Math.max(...lines.map(l => ctx.measureText(typeof l === 'string' ? l : l[1]).width)) + 30;
      const bh = lines.length * 18 + 12;
      let bx = x + 14; if (bx + bw > W - 4) bx = x - 14 - bw;
      const by = clamp(hv.y - bh / 2, 4, H - bh - 4);
      ctx.fillStyle = C('rgba(11,18,34,.95)'); ctx.strokeStyle = C('rgba(148,163,184,.25)'); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      lines.forEach((l, i) => {
        const ly = by + 15 + i * 18;
        if (typeof l === 'string') { ctx.fillStyle = C('#e2e8f0'); ctx.font = '600 12px Inter, system-ui, sans-serif'; ctx.fillText(l, bx + 10, ly); }
        else {
          ctx.fillStyle = C(l[0].color); ctx.fillRect(bx + 10, ly - 1.5, 10, 3);
          ctx.fillStyle = C('#cbd5e1'); ctx.font = '12px Inter, system-ui, sans-serif'; ctx.fillText(l[1], bx + 26, ly);
        }
      });
    }
  }
}

/* =========================================================================
   6. FIREFLY ALGORITHM — algorithm (Yang 2008)
   ========================================================================= */
const FUNCS = {
  // Rastrigin: f(x) = 10n + Σ (x_i² − 10 cos(2π x_i)), n = 2. Global min 0 at (0,0).
  rastrigin: {
    name: 'Rastrigin', lim: 5.12, scale: 1,
    formula: 'f(x) = 10n + Σ<sub>i=1..n</sub> [ x<sub>i</sub><sup>2</sup> − 10 cos(2π x<sub>i</sub>) ], &nbsp; n = 2, &nbsp; x<sub>i</sub> ∈ [−5.12, 5.12]',
    note: 'Rastrigin: global minimum f = 0 at (0, 0), surrounded by a regular grid of local minima.',
    f: (x, y) => 20 + (x * x - 10 * Math.cos(2 * Math.PI * x)) + (y * y - 10 * Math.cos(2 * Math.PI * y)),
  },
  // Sphere: f(x) = Σ x_i². A single smooth bowl. Global min 0 at (0,0).
  sphere: { name: 'Sphere', lim: 5.12, scale: 1, f: (x, y) => x * x + y * y,
    formula: 'f(x, y) = x<sup>2</sup> + y<sup>2</sup>, &nbsp; x, y ∈ [−5.12, 5.12]',
    note: 'Sphere: a single smooth bowl, global minimum f = 0 at (0, 0).' },
  // Ackley on x, y ∈ [−1, 1]: wavy ridges (f ≈ 4.6 at the edges) around a deep hole. Global min 0 at (0,0).
  ackley: {
    name: 'Ackley', lim: 1, scale: 0.2,
    formula: 'f(x, y) = −20 exp(−0.2 √(0.5 (x<sup>2</sup> + y<sup>2</sup>))) − exp(0.5 (cos 2πx + cos 2πy)) + e + 20, &nbsp; x, y ∈ [−1, 1]',
    note: 'Ackley: global minimum f = 0 at (0, 0). Ridges at the domain edge reach f ≈ 4.6, with local dips in between and one steep funnel at the centre.',
    f: (x, y) => -20 * Math.exp(-0.2 * Math.sqrt(0.5 * (x * x + y * y)))
      - Math.exp(0.5 * (Math.cos(2 * Math.PI * x) + Math.cos(2 * Math.PI * y))) + Math.E + 20,
  },
};

/* ---- Accuracy metrics shared by the Firefly, PSO and comparison tabs ----
   All three functions have their global minimum f* = 0 at (0, 0). */
const F_STAR = 0;
const SUCCESS_TOL = 1e-4;      // a run "succeeds" when error < 1e-4
const SPEED_TOL = 1e-2;        // convergence speed: evaluations until best-so-far < 1e-2
const FN_MAX = {};
/** Highest value of the function on its domain (grid scan, cached): the worst possible error. */
function fnMax(key) {
  if (FN_MAX[key] == null) {
    const fn = FUNCS[key], res = 241;
    let m = -Infinity;
    for (let i = 0; i < res; i++) for (let j = 0; j < res; j++) {
      const v = fn.f(-fn.lim + (2 * fn.lim * i) / (res - 1), -fn.lim + (2 * fn.lim * j) / (res - 1));
      if (v > m) m = v;
    }
    FN_MAX[key] = m;
  }
  return FN_MAX[key];
}
/** err = f − f*, accuracy % = 100·(1 − err / f_max), digits = −log10(err), success = err < 1e-4. */
function accuracyMetrics(key, f, pos) {
  const err = Math.max(0, f - F_STAR);
  return {
    err,
    acc: 100 * (1 - err / (fnMax(key) - F_STAR)),
    digits: err > 0 ? Math.max(0, -Math.log10(err)) : 16,
    dist: pos ? Math.hypot(pos[0], pos[1]) : NaN,
    success: err < SUCCESS_TOL,
  };
}
const fmtAcc = a => (a >= 100 - 5e-7 ? (a >= 100 ? '100 %' : '≈ 100 %') : a >= 99.99 ? a.toFixed(6) + ' %' : a.toFixed(3) + ' %');
const fmtDigits = d => (d >= 16 ? '≥ 16' : d.toFixed(1));

class FireflySwarm {
  /** unit: initial positions in [0,1]² (scaled to the domain), so Reset can replay them. */
  constructor(unit, fnKey, p) {
    const fn = FUNCS[fnKey];
    this.fn = fn.f;
    this.lim = fn.lim;
    this.scale = fn.scale || 1;  // random-walk scale relative to a ±5 domain
    this.x = unit.map(([u, v]) => [-this.lim + 2 * this.lim * u, -this.lim + 2 * this.lim * v]);
    this.f = this.x.map(([x, y]) => this.fn(x, y));
    this.evals = this.x.length;  // objective-function evaluations so far
    this.alpha = p.alpha;        // effective α (may be damped over time)
    this.iter = 0;
    this.links = [];             // flat pairs [i, j, i, j, ...]: i moved toward j this iteration
    this.trails = this.x.map(q => [q.slice()]);
    this.bestVal = Infinity;
    this.bestPos = null;
    this.updateBest();
  }
  /** The control parameter shown in the live stats (effective α). */
  get ctl() { return this.alpha; }
  set ctl(v) { this.alpha = v; }

  updateBest() {
    this.f.forEach((v, i) => { if (v < this.bestVal) { this.bestVal = v; this.bestPos = this.x[i].slice(); } });
  }

  /** Change the swarm size mid-run: extra fireflies are removed, new ones start at random spots. */
  resize(n) {
    const lim = this.lim;
    this.x.length = this.f.length = this.trails.length = Math.min(this.x.length, n);
    while (this.x.length < n) {
      const q = [-lim + 2 * lim * Math.random(), -lim + 2 * lim * Math.random()];
      this.x.push(q); this.f.push(this.fn(q[0], q[1])); this.trails.push([q.slice()]);
      this.evals++;
    }
    this.links = [];
    this.updateBest();
  }

  /** Attraction links (i → brighter j) of the last iteration, drawn on the drawn positions X. */
  forEachSegment(X, cb) {
    const L = this.links;
    for (let k = 0; k < L.length; k += 2) if (X[L[k]] && X[L[k + 1]]) cb(X[L[k]], X[L[k + 1]]);
  }

  /** ONE iteration. p = { beta0, gamma, damp } */
  step(p) {
    const n = this.x.length, X = this.x, lim = this.lim, a = this.alpha * this.scale;
    // Light intensity is the inverse of f (lower f = brighter). We snapshot it
    // at the start of the iteration so all comparisons use the same brightness.
    const F = this.f.slice();
    let brightest = 0;
    for (let i = 1; i < n; i++) if (F[i] < F[brightest]) brightest = i;

    const links = [];
    for (let i = 0; i < n; i++) {
      if (i === brightest) continue;
      const xi = X[i];
      for (let j = 0; j < n; j++) {
        if (!(F[j] < F[i])) continue;            // only move toward BRIGHTER fireflies
        const xj = X[j];
        const dx = xj[0] - xi[0], dy = xj[1] - xi[1];
        // r_ij² (Euclidean distance squared), measured in ±5-domain units so γ means the same on every function
        const r2 = (dx * dx + dy * dy) / (this.scale * this.scale);
        const beta = p.beta0 * Math.exp(-p.gamma * r2);   // attractiveness β0·e^(−γ r²) fades with distance
        // x_i = x_i + β (x_j − x_i) + α (rand − 0.5)   — attraction + random walk
        xi[0] = clamp(xi[0] + beta * dx + a * (Math.random() - 0.5), -lim, lim);
        xi[1] = clamp(xi[1] + beta * dy + a * (Math.random() - 0.5), -lim, lim);
        links.push(i, j);
      }
    }
    // The brightest firefly has nobody to follow: it only performs the random walk
    const xb = X[brightest];
    xb[0] = clamp(xb[0] + a * (Math.random() - 0.5), -lim, lim);
    xb[1] = clamp(xb[1] + a * (Math.random() - 0.5), -lim, lim);

    // Re-evaluate the objective (new brightness)
    let sum = 0, iterBest = Infinity;
    for (let i = 0; i < n; i++) {
      const v = this.fn(X[i][0], X[i][1]);
      this.f[i] = v; sum += v;
      if (v < iterBest) iterBest = v;
      const tr = this.trails[i];
      tr.push(X[i].slice());
      if (tr.length > 10) tr.shift();
    }
    this.evals += n;
    this.updateBest();
    this.links = links;
    this.iter++;
    const used = this.alpha;
    if (p.damp) this.alpha *= 0.97;              // optional α damping: explore → exploit
    return { iterBest, mean: sum / n, ctl: used };
  }
}

/* =========================================================================
   6b. PARTICLE SWARM OPTIMIZATION — algorithm (inertia-weight PSO,
       Kennedy & Eberhart 1995; Shi & Eberhart 1998)
   ========================================================================= */
class ParticleSwarm {
  constructor(unit, fnKey, p) {
    const fn = FUNCS[fnKey];
    this.fn = fn.f;
    this.lim = fn.lim;
    const range = 2 * this.lim;
    this.vmax = 0.2 * range;                     // velocity clamp: 20 % of the domain width
    this.x = unit.map(([u, v]) => [-this.lim + range * u, -this.lim + range * v]);
    // small random initial velocities (±10 % of the domain width)
    this.v = this.x.map(() => [(Math.random() - 0.5) * 0.2 * range, (Math.random() - 0.5) * 0.2 * range]);
    this.f = this.x.map(([x, y]) => this.fn(x, y));
    this.evals = this.x.length;
    this.pbest = this.x.map(q => q.slice());     // each particle's own best position
    this.pbestF = this.f.slice();
    this.w = p.w;                                // effective inertia (may be damped)
    this.iter = 0;
    this.trails = this.x.map(q => [q.slice()]);
    this.bestVal = Infinity;                     // gbest value
    this.bestPos = null;                         // gbest position
    this.updateBest();
  }
  get ctl() { return this.w; }
  set ctl(v) { this.w = v; }

  updateBest() {
    this.pbestF.forEach((v, i) => { if (v < this.bestVal) { this.bestVal = v; this.bestPos = this.pbest[i].slice(); } });
  }

  resize(n) {
    const lim = this.lim, m = Math.min(this.x.length, n);
    for (const a of [this.x, this.v, this.f, this.pbest, this.pbestF, this.trails]) a.length = m;
    while (this.x.length < n) {
      const q = [-lim + 2 * lim * Math.random(), -lim + 2 * lim * Math.random()];
      const fv = this.fn(q[0], q[1]);
      this.x.push(q); this.v.push([0, 0]); this.f.push(fv);
      this.pbest.push(q.slice()); this.pbestF.push(fv); this.trails.push([q.slice()]);
      this.evals++;
    }
    this.updateBest();
  }

  /** Velocity vectors: from each particle to where its current velocity will carry it. */
  forEachSegment(X, cb) {
    const lim = this.lim;
    X.forEach((q, i) => {
      const v = this.v[i];
      if (v) cb(q, [clamp(q[0] + v[0], -lim, lim), clamp(q[1] + v[1], -lim, lim)]);
    });
  }

  /** ONE iteration. p = { c1, c2, damp } (w lives on the swarm so it can be damped). */
  step(p) {
    const n = this.x.length, X = this.x, V = this.v, lim = this.lim, vmax = this.vmax, w = this.w;
    const g = this.bestPos;
    for (let i = 0; i < n; i++) {
      const xi = X[i], vi = V[i], pb = this.pbest[i];
      for (let d = 0; d < 2; d++) {
        // v = w·v + c1·r1·(pbest − x) + c2·r2·(gbest − x)
        let vd = w * vi[d] + p.c1 * Math.random() * (pb[d] - xi[d]) + p.c2 * Math.random() * (g[d] - xi[d]);
        vd = clamp(vd, -vmax, vmax);
        let xd = xi[d] + vd;
        if (xd < -lim || xd > lim) { xd = clamp(xd, -lim, lim); vd = 0; }   // absorbing wall
        vi[d] = vd; xi[d] = xd;
      }
    }
    let sum = 0, iterBest = Infinity;
    for (let i = 0; i < n; i++) {
      const fv = this.fn(X[i][0], X[i][1]);
      this.f[i] = fv; sum += fv;
      if (fv < iterBest) iterBest = fv;
      if (fv < this.pbestF[i]) { this.pbestF[i] = fv; this.pbest[i] = X[i].slice(); }
      const tr = this.trails[i];
      tr.push(X[i].slice());
      if (tr.length > 10) tr.shift();
    }
    this.evals += n;
    this.updateBest();                           // synchronous gbest update
    this.iter++;
    if (p.damp) this.w = Math.max(0.4, this.w * 0.99);
    return { iterBest, mean: sum / n, ctl: w };
  }
}

/* =========================================================================
   7. SWARM TAB — view & controller shared by Firefly and PSO
      (Plotly 3D surface / contour, controls, live stats, final result)
   ========================================================================= */
function makeSwarmApp(cfg) {
  const K = cfg.key;
  const id = s => $('#' + K + '-' + s);
  const plotDiv = id('plot');
  const panel = $('#panel-' + K);
  const BG = '#060a14';
  const SURF_CS = [[0, '#0c1a3d'], [0.22, '#1e3a8a'], [0.45, '#3730a3'], [0.7, '#7c3aed'], [1, '#c026d3']];
  const AG_CS = () => cscale(cfg.scale);   // [react] agent colour scale for the current theme
  const cv = k => (isLight() && cfg.light && cfg.light[k]) || C(cfg[k]);
  const hasPlotly = typeof window.Plotly !== 'undefined';

  // ---- State
  const params = { ...cfg.defaults, n: 25, damp: false, fn: 'ackley', maxIter: 200, useMaxIter: false };
  const view = { mode: '3d', links: false, trails: false };
  const randomUnit = n => Array.from({ length: n }, () => [Math.random(), Math.random()]);
  let unitInit = randomUnit(params.n);
  let swarm;
  const hist = { best: [], iterBest: [], avg: [], ctl: [], evals: [] };
  const conv = new ConvergenceTracker(50, 1e-6);
  let surf = null;                 // precomputed landscape grid
  let plotDirty = true, plotBusy = false, lastPlot = 0, plotMode = null, shown = false;
  let uiDirty = true, lastBestShown = null;

  // ---- Chart
  const chart = new LineChart(id('chart'), id('chart-legend'), [
    { key: 'best', label: 'Best-so-far', color: cfg.accent, width: 2.4, fill: cfg.accentFill },
    { key: 'iterBest', label: 'Iteration best', color: cfg.iterColor, width: 1.3, dash: [2, 3] },
    { key: 'avg', label: 'Swarm average', color: '#a78bfa', width: 1.8 },
  ], { log: true });

  // ---- Runner
  const runner = new Runner(stepOnce, state => {
    playback.setRunning(state === 'running');
    setStatusPill(id('status'), state);
    plotDirty = uiDirty = true;   // show / hide the final-result overlay
  });
  const glide = new Glide(() => (runner.state === 'running' ? runner.interval * 0.85 : FF_STEP_GLIDE_MS));
  const isFinal = () => (runner.state === 'converged' || runner.state === 'finished') && swarm && swarm.bestPos;
  const limitHit = () => params.useMaxIter && swarm.iter >= params.maxIter;

  function stepOnce() {
    // Hard stop: never run past the iteration limit.
    if (limitHit()) {
      toast('Iteration limit reached', `The run ended at ${params.maxIter} iterations. Raise or turn off "Max iterations" to continue, or press Reset.`, cfg.accent);
      return 'finished';
    }
    glide.begin(swarm.x, performance.now());
    const r = swarm.step(params);
    hist.best.push(swarm.bestVal);
    hist.iterBest.push(r.iterBest);
    hist.avg.push(r.mean);
    hist.ctl.push(r.ctl);
    hist.evals.push(swarm.evals);
    chart.invalidate();
    plotDirty = uiDirty = true;
    const converged = conv.update(swarm.bestVal);
    if (limitHit()) {
      toast('Run finished', `Reached the maximum of ${params.maxIter} iterations. Best f = ${fmtVal(swarm.bestVal)}, accuracy ${fmtAcc(accuracyMetrics(params.fn, swarm.bestVal).acc)}.`, cfg.accent);
      return 'finished';
    }
    if (converged) {
      toast(`${cfg.title} converged`, `Best f = ${fmtVal(swarm.bestVal)} improved by less than 1e-6 over the last 50 iterations (iteration ${swarm.iter}). Press Play to keep going.`, cfg.accent);
      return 'converged';
    }
  }

  function buildSurface() {
    const fn = FUNCS[params.fn], lim = fn.lim, res = 111;
    const xs = Array.from({ length: res }, (_, i) => -lim + (2 * lim * i) / (res - 1));
    const Z = xs.map(y => xs.map(x => fn.f(x, y)));   // Z[row = y][col = x]
    let zmin = Infinity, zmax = -Infinity;
    for (const row of Z) for (const v of row) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
    surf = { xs, Z, zmin, zmax, lim, key: params.fn };
    surf.trace3d = {
      type: 'surface', uid: 'surf', x: xs, y: xs, z: Z, colorscale: SURF_CS, showscale: false, opacity: 0.85,
      lighting: { ambient: 0.65, diffuse: 0.55, specular: 0.25, roughness: 0.55, fresnel: 0.2 },
      contours: { z: { show: false } },
      hovertemplate: 'x = %{x:.2f}<br>y = %{y:.2f}<br>f = %{z:.3f}<extra></extra>',
    };
    surf.trace2d = {
      type: 'contour', uid: 'surf2d', x: xs, y: xs, z: Z, colorscale: SURF_CS, showscale: false, ncontours: 26,
      line: { width: 0.6, color: 'rgba(255,255,255,0.13)' },
      hovertemplate: 'x = %{x:.2f}<br>y = %{y:.2f}<br>f = %{z:.3f}<extra></extra>',
    };
    id('fn-title').textContent = fn.name;
    onTabTitle(K, fn.name);   // [react] the nav label is React state
    id('formula').innerHTML = `${fn.formula}<span class="note">${fn.note}</span>`;
  }

  /** Fresh swarm from the stored initial positions. */
  function rebuild() {
    swarm = new cfg.Algo(unitInit, params.fn, params);
    for (const k in hist) hist[k].length = 0;
    conv.reset();
    runner.reset();
    glide.clear();
    chart.setData(hist);
    sliders.n.setPending(false);
    plotDirty = uiDirty = true;
  }

  function fitInit(n) {
    unitInit = unitInit.slice(0, n);
    while (unitInit.length < n) unitInit.push([Math.random(), Math.random()]);
  }
  function reset() {
    if (params.n !== unitInit.length) fitInit(params.n);
    rebuild();
  }
  /** Live swarm-size change: a fresh run simply restarts with n agents; a run in progress keeps going. */
  function resizeSwarm(n) {
    fitInit(n);
    if (swarm.iter === 0) return rebuild();
    swarm.resize(n);
    glide.clear();
    plotDirty = uiDirty = true;
  }

  // ---- Controls
  const playback = mountPlayback(id('playback'), {
    speed: 2, newLabel: `New instance (random ${cfg.agents})`,
    onToggle: () => runner.toggle(),
    onStep: () => runner.step(),
    onReset: () => reset(),
    onNew: () => { unitInit = randomUnit(params.n); rebuild(); },
    onSpeed: v => { runner.speed = v; },
  });
  runner.speed = 2;

  const host = id('params');
  const sliders = {};
  for (const d of cfg.sliders) {
    sliders[d.key] = makeSlider(host, { ...d, value: params[d.key] }, v => {
      params[d.key] = v;
      if (d.ctl && swarm) swarm.ctl = v;     // the damped parameter lives on the swarm
      uiDirty = true;
    });
  }
  sliders.n = makeSlider(host, { sym: 'n', label: `Number of ${cfg.agents}`, min: 5, max: 60, step: 1, value: params.n,
    tip: `n — swarm size. Applies immediately, even mid-run: extra ${cfg.agents} are removed, new ones appear at random spots.` },
    v => { params.n = v; resizeSwarm(v); });
  sliders.maxIter = makeSlider(host, { sym: 'T', label: 'Max iterations', min: 10, max: 1000, step: 10, value: params.maxIter,
    tip: 'T — hard limit on the number of iterations. Only used when "Max iterations" is switched on below; the run then stops at T even if it has not converged.' },
    v => { params.maxIter = v; applyLimit(); });
  sliders.maxIter.setDisabled(true);
  /** Re-check the limit after it was changed: a raised / disabled limit lets a finished run continue. */
  function applyLimit() {
    if (runner.state === 'finished' && !limitHit()) runner.setState('paused');
    else if (limitHit() && runner.state !== 'ready') runner.setState('finished');
    uiDirty = true;
  }
  id('use-max').addEventListener('change', e => {
    params.useMaxIter = e.target.checked;
    sliders.maxIter.setDisabled(!params.useMaxIter);
    applyLimit();
  });

  id('damp').addEventListener('change', e => { params.damp = e.target.checked; });
  id('fn').addEventListener('change', e => {
    params.fn = e.target.value;
    buildSurface();
    rebuild();
    plotMode = null;   // force a fresh plot (new axes / camera)
    toast('Objective changed', `Now minimising ${FUNCS[params.fn].name}. The run was reset.`, cfg.accent);
  });
  id('links').addEventListener('change', e => { view.links = e.target.checked; plotDirty = true; });
  id('trails').addEventListener('change', e => { view.trails = e.target.checked; plotDirty = true; });
  id('log').addEventListener('change', e => chart.setLog(e.target.checked));
  id('mode').addEventListener('click', e => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === view.mode) return;
    view.mode = b.dataset.mode;
    id('mode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    $('.card-sub', panel).textContent = view.mode === '3d' ? 'Drag to rotate, scroll to zoom — even while running.' : 'Drag to zoom into a region, double-click to zoom out.';
    plotDirty = true;
  });

  // ---- Exports
  id('png').addEventListener('click', () => {
    if (!hasPlotly) return;
    Plotly.downloadImage(plotDiv, { format: 'png', filename: `${cfg.file}-${params.fn}`, width: plotDiv.clientWidth * 2, height: plotDiv.clientHeight * 2 });
  });
  id('csv').addEventListener('click', () => {
    if (!hist.best.length) return toast('Nothing to export yet', 'Run at least one iteration first.', cfg.accent);
    downloadCSV(`${cfg.file}-${params.fn}-convergence.csv`, ['iteration', 'evaluations', 'best_so_far', 'iteration_best', 'swarm_avg', cfg.ctlName, 'accuracy_pct'],
      hist.best.map((b, i) => [i + 1, hist.evals[i], b, hist.iterBest[i], hist.avg[i], hist.ctl[i], accuracyMetrics(params.fn, b).acc]));
  });

  // ---- Plot construction
  function lineSegments(pairsFn, zFn) {
    const x = [], y = [], z = [];
    pairsFn((a, b) => {
      x.push(a[0], b[0], null); y.push(a[1], b[1], null);
      if (zFn) z.push(zFn(a), zFn(b), null);
    });
    return { x, y, z };
  }

  function buildTraces(now) {
    const X = glide.positions(swarm.x, now), F = swarm.f;
    let fmin = Infinity, fmax = -Infinity;
    for (const v of F) { if (v < fmin) fmin = v; if (v > fmax) fmax = v; }
    // quality ∈ [0,1]: 1 = the best (lowest f) agent in the swarm
    const bright = F.map(v => (fmax - fmin < 1e-12 ? 1 : (fmax - v) / (fmax - fmin)));
    const xs = X.map(p => p[0]), ys = X.map(p => p[1]);
    const ids = X.map((_, i) => '#' + (i + 1));
    const fnf = FUNCS[params.fn].f;
    const hover = `${cfg.agentName} %{text}<br>x = %{x:.3f}, y = %{y:.3f}<br>f = %{customdata:.4f}<extra></extra>`;
    const links = cb => swarm.forEachSegment(X, cb);
    const trails = cb => swarm.trails.forEach((tr, i) => { for (let k = 1; k < tr.length; k++) cb(tr[k - 1], k === tr.length - 1 ? X[i] : tr[k]); });
    const showBest = swarm.bestPos && (isFinal() || cfg.alwaysShowBest);
    const bestLabel = isFinal() ? `best f = ${fmtVal(swarm.bestVal)}` : cfg.bestLabel;
    const traces = [];

    if (view.mode === '3d') {
      const zOff = (surf.zmax - surf.zmin) * 0.045;      // lift dots so they float just above the surface
      const zOf = p => fnf(p[0], p[1]) + zOff;
      const zs = X.map(zOf);
      traces.push({ ...surf.trace3d, colorscale: cscale('surface') });
      if (view.trails) traces.push({ type: 'scatter3d', uid: 'trail', mode: 'lines', ...lineSegments(trails, zOf), line: { color: cv('trailColor'), width: 3 }, hoverinfo: 'skip' });
      if (view.links) traces.push({ type: 'scatter3d', uid: 'link', mode: 'lines', ...lineSegments(links, zOf), line: { color: cv('linkColor'), width: cfg.linkWidth3d || 2 }, hoverinfo: 'skip' });
      traces.push({ type: 'scatter3d', uid: 'halo', mode: 'markers', x: xs, y: ys, z: zs, hoverinfo: 'skip',
        marker: { size: bright.map(b => 16 + 12 * b), color: cv('haloColor'), opacity: 0.3, line: { width: 0 } } });
      traces.push({ type: 'scatter3d', uid: 'ff', mode: 'markers', x: xs, y: ys, z: zs, text: ids, customdata: F, hovertemplate: hover,
        marker: { size: bright.map(b => 7 + 5 * b), color: bright, colorscale: AG_CS(), cmin: 0, cmax: 1, opacity: 1,
          line: { color: C('#0a0f1c'), width: 2 } } });
      if (showBest) {
        const [bx, by] = swarm.bestPos;
        traces.push({ type: 'scatter3d', uid: 'final', mode: 'markers+text', x: [bx], y: [by], z: [swarm.bestVal + zOff * 3],
          text: [bestLabel], textposition: 'top center', textfont: { color: cv('labelColor'), size: 13 },
          marker: { symbol: 'circle-open', size: 22, color: cv('accent'), line: { color: cv('accent'), width: 4 } },
          hovertemplate: `${isFinal() ? 'Final best' : cfg.bestLabel}<br>x* = %{x:.5f}, y* = %{y:.5f}<br>f = ${fmtVal(swarm.bestVal)}<extra></extra>` });
      }
      traces.push({ type: 'scatter3d', uid: 'opt', mode: 'markers+text', x: [0], y: [0], z: [fnf(0, 0) + zOff * 1.5],
        text: ['★ global min'], textposition: 'top center', textfont: { color: cv('optLabel'), size: 12 },
        marker: { symbol: 'diamond', size: 7, color: cv('optColor'), line: { color: '#fff', width: 1 } },
        hovertemplate: 'Global optimum (0, 0)<br>f = 0<extra></extra>' });
    } else {
      traces.push({ ...surf.trace2d, colorscale: cscale('surface'), line: { ...surf.trace2d.line, color: C(surf.trace2d.line.color) } });
      if (view.trails) traces.push({ type: 'scatter', uid: 'trail', mode: 'lines', ...lineSegments(trails), line: { color: cv('trailColor'), width: 1.6 }, hoverinfo: 'skip' });
      if (view.links) traces.push({ type: 'scatter', uid: 'link', mode: 'lines', ...lineSegments(links), line: { color: cv('linkColor'), width: cfg.linkWidth2d || 1 }, hoverinfo: 'skip' });
      traces.push({ type: 'scatter', uid: 'halo', mode: 'markers', x: xs, y: ys, hoverinfo: 'skip',
        marker: { size: bright.map(b => 24 + 14 * b), color: cv('haloColor2d'), line: { width: 0 } } });
      traces.push({ type: 'scatter', uid: 'ff', mode: 'markers', x: xs, y: ys, text: ids, customdata: F, hovertemplate: hover,
        marker: { size: bright.map(b => 11 + 6 * b), color: bright, colorscale: AG_CS(), cmin: 0, cmax: 1, line: { width: 2, color: C('#0a0f1c') } } });
      if (showBest) {
        const [bx, by] = swarm.bestPos;
        traces.push({ type: 'scatter', uid: 'final', mode: 'markers+text', x: [bx], y: [by],
          text: [bestLabel], textposition: 'top right', textfont: { color: cv('labelColor'), size: 13 },
          marker: { symbol: 'circle-open', size: 34, color: cv('accent'), line: { color: cv('accent'), width: 3 } },
          hovertemplate: `${isFinal() ? 'Final best' : cfg.bestLabel}<br>x* = %{x:.5f}, y* = %{y:.5f}<br>f = ${fmtVal(swarm.bestVal)}<extra></extra>` });
      }
      traces.push({ type: 'scatter', uid: 'opt', mode: 'markers', x: [0], y: [0],
        marker: { symbol: 'star', size: 20, color: cv('optColor'), line: { color: '#fff', width: 1.2 } },
        hovertemplate: 'Global optimum (0, 0)<br>f = 0<extra></extra>' });
    }
    return traces;
  }

  function buildLayout() {
    const lim = surf.lim;
    const axis = title => ({
      title: { text: title }, color: C('#8b9ab4'), gridcolor: C('rgba(148,163,184,0.14)'), zerolinecolor: C('rgba(148,163,184,0.25)'),
      backgroundcolor: C(BG), showbackground: true, showspikes: false,
    });
    const base = {
      paper_bgcolor: C(BG), plot_bgcolor: C(BG), showlegend: false,
      font: { family: 'Inter, system-ui, sans-serif', color: C('#8b9ab4'), size: 11 },
      hoverlabel: { bgcolor: C('#0b1222'), bordercolor: C('#334155'), font: { color: C('#e2e8f0'), family: 'Inter' } },
    };
    if (view.mode === '3d') {
      return { ...base, margin: { l: 0, r: 0, t: 0, b: 0 },
        uirevision: '3d-' + surf.key,   // keeps the user's camera between updates
        scene: {
          xaxis: { ...axis('x'), range: [-lim, lim] },
          yaxis: { ...axis('y'), range: [-lim, lim] },
          zaxis: { ...axis('f(x, y)') },
          aspectmode: 'manual', aspectratio: { x: 1, y: 1, z: 0.62 },
          camera: { eye: { x: 1.15, y: -1.2, z: 0.78 }, center: { x: 0, y: 0, z: -0.12 } },
        } };
    }
    return { ...base, margin: { l: 48, r: 18, t: 18, b: 42 }, uirevision: '2d-' + surf.key, hovermode: 'closest',
      xaxis: { ...axis('x'), range: [-lim, lim], zeroline: false, constrain: 'domain' },
      yaxis: { ...axis('y'), range: [-lim, lim], zeroline: false, scaleanchor: 'x', scaleratio: 1, constrain: 'domain' } };
  }

  const PLOT_CONFIG = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['toImage', 'resetCameraLastSave3d'] };

  function renderPlot(now) {
    if (glide.active) plotDirty = true;          // keep animating while agents glide
    if (!hasPlotly || !shown || !plotDirty || plotBusy) return;
    // Throttle heavy WebGL redraws to ~25 fps while running; immediate otherwise
    if (runner.state === 'running' && now - lastPlot < 40) return;
    plotDirty = false; plotBusy = true; lastPlot = now;
    const modeKey = view.mode + ':' + surf.key;
    let p;
    if (plotMode !== modeKey) {
      // Switching between 3D and 2D (or function): start from a clean plot
      Plotly.purge(plotDiv);
      p = Plotly.newPlot(plotDiv, buildTraces(now), buildLayout(), PLOT_CONFIG);
      plotMode = modeKey;
    } else {
      p = Plotly.react(plotDiv, buildTraces(now), buildLayout(), PLOT_CONFIG);
    }
    Promise.resolve(p).catch(err => console.error(err)).finally(() => { plotBusy = false; });
  }

  function updateUI() {
    if (!uiDirty) return;
    uiDirty = false;
    const it = swarm.iter;
    id('s-iter').textContent = params.useMaxIter ? `${it} / ${params.maxIter}` : String(it);
    id('s-cur').textContent = it ? fmtVal(hist.iterBest[it - 1]) : '—';
    id('s-avg').textContent = it ? fmtVal(hist.avg[it - 1]) : '—';
    id('s-ctl').textContent = swarm.ctl.toFixed(4);
    id('s-acc').textContent = fmtAcc(accuracyMetrics(params.fn, swarm.bestVal).acc);
    id('s-evals').textContent = swarm.evals.toLocaleString();
    id('s-pos').textContent = swarm.bestPos ? `(${swarm.bestPos[0].toFixed(4)}, ${swarm.bestPos[1].toFixed(4)})` : '—';
    const bestEl = id('s-best'), txt = fmtVal(swarm.bestVal);
    if (txt !== bestEl.textContent) {
      bestEl.textContent = txt;
      if (lastBestShown !== null) { bestEl.classList.remove('flash'); void bestEl.offsetWidth; bestEl.classList.add('flash'); }
      lastBestShown = txt;
    }
    id('hud').innerHTML = `<b>${FUNCS[params.fn].name}</b> · <b>${swarm.x.length}</b> ${cfg.agents} · iteration <b>${it}</b>${params.useMaxIter ? ' / ' + params.maxIter : ''}`;
    updateFinal();
  }

  /** Final-result card + banner, shown once the swarm has converged. */
  function finalSummary() {
    const [bx, by] = swarm.bestPos, n = swarm.x.length, it = swarm.iter;
    const found = hist.best.findIndex(b => b <= swarm.bestVal) + 1 || it;
    const spread = swarm.x.reduce((s, p) => s + Math.hypot(p[0] - bx, p[1] - by), 0) / n;
    const si = hist.best.findIndex(b => b < SPEED_TOL);
    return { bx, by, n, it, found, spread, evals: swarm.evals, speed: si < 0 ? null : hist.evals[si],
      ...accuracyMetrics(params.fn, swarm.bestVal, swarm.bestPos) };
  }
  function updateFinal() {
    const show = isFinal();
    id('final').classList.toggle('show', !!show);
    id('banner').classList.toggle('show', !!show);
    if (!show) return;
    const r = finalSummary(), fn = FUNCS[params.fn], stopped = runner.state === 'finished';
    id('r-f').textContent = fmtVal(swarm.bestVal);
    id('r-pos').textContent = `(${r.bx.toFixed(5)}, ${r.by.toFixed(5)})`;
    id('r-err').textContent = fmtVal(r.err);
    id('r-acc').textContent = fmtAcc(r.acc);
    id('r-digits').textContent = fmtDigits(r.digits);
    const sEl = id('r-success');
    sEl.textContent = r.success ? 'Yes' : 'No';
    sEl.className = 'v ' + (r.success ? 'ok' : 'bad');
    id('r-dist').textContent = r.dist.toExponential(2);
    id('r-iter').textContent = r.it;
    id('r-found').textContent = `iter ${r.found}`;
    id('r-evals').textContent = r.evals.toLocaleString();
    id('r-spread').textContent = r.spread.toExponential(2);
    id('r-speed').textContent = r.speed == null ? 'never' : r.speed.toLocaleString();
    id('r-meta').textContent = `${fn.name} on [−${fn.lim}, ${fn.lim}]² · ${r.n} ${cfg.agents} · ${cfg.paramText(params)} · f_max on domain = ${fnMax(params.fn).toFixed(3)} · ${stopped ? `stopped: reached the maximum of ${params.maxIter} iterations` : 'converged: no improvement > 1e-6 for 50 iterations'}`;
    id('banner').textContent = `${stopped ? 'Max iterations reached' : 'Converged'} · min f = ${fmtVal(swarm.bestVal)} at (${r.bx.toFixed(4)}, ${r.by.toFixed(4)}) · accuracy ${fmtAcc(r.acc)} · ${r.it} iterations`;
  }
  id('final-copy').addEventListener('click', () => {
    if (!isFinal()) return;
    const r = finalSummary();
    const txt = `${cfg.title} on ${FUNCS[params.fn].name}: min f = ${swarm.bestVal} at (x, y) = (${r.bx}, ${r.by}); error = ${r.err}; accuracy = ${r.acc}%; correct digits = ${fmtDigits(r.digits)}; distance to optimum = ${r.dist}; iterations = ${r.it}; best found at iteration ${r.found}; evaluations = ${r.evals}; ${cfg.paramText(params)}`;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
      .then(() => toast('Result copied', txt, cfg.accent))
      .catch(() => toast('Copy failed', txt, '#f59e0b'));
  });

  if (!hasPlotly) {
    plotDiv.innerHTML = '<div class="plot-fallback">Plotly.js could not be loaded (are you offline?).<br>The algorithm, stats and convergence chart still work.</div>';
  }

  buildSurface();
  rebuild();

  return {
    runner,
    params,
    step: () => runner.step(),
    reset,
    onShow() {
      shown = true; plotDirty = true;
      chart.resize();
      if (hasPlotly && plotMode) Plotly.Plots.resize(plotDiv);
    },
    onTheme() { chart.retheme(); plotDirty = true; },
    frame(now) { renderPlot(now); updateUI(); chart.draw(); },
  };
}

const ffApp = makeSwarmApp({
  key: 'ff', file: 'firefly', title: 'Firefly swarm', tabName: 'Firefly Algorithm',
  agents: 'fireflies', agentName: 'Firefly', Algo: FireflySwarm, ctlName: 'alpha',
  accent: '#a3e635', accentFill: 'rgba(163,230,53,.14)', iterColor: '#fde047', labelColor: '#d9f99d',
  scale: 'firefly',   // [react] colour scale by theme (SCALES): light even for the dimmest firefly on the dark ground
  light: { haloColor: '#65a30d', haloColor2d: 'rgba(101,163,13,0.18)', trailColor: 'rgba(77,124,15,0.5)', linkColor: 'rgba(77,124,15,0.28)', labelColor: '#365314', optLabel: '#9d174d' },
  haloColor: '#fef9c3', haloColor2d: 'rgba(254,249,195,0.28)',
  trailColor: 'rgba(163,230,53,0.55)', linkColor: 'rgba(254,240,138,0.32)',
  optColor: '#f472b6', optLabel: '#fbcfe8',
  defaults: { alpha: 0.25, beta0: 1, gamma: 0.1 },
  sliders: [
    { key: 'alpha', sym: 'α', label: 'Randomness', min: 0, max: 1, step: 0.01, ctl: true, fmt: v => v.toFixed(2),
      tip: 'α — size of the random step every move adds. Scaled to the domain size, so it means the same on every function. Keeps exploration alive; 0 = pure attraction.' },
    { key: 'beta0', sym: 'β₀', label: 'Attractiveness', min: 0, max: 2, step: 0.05, fmt: v => v.toFixed(2),
      tip: 'β₀ — attraction at distance 0: the fraction of the gap a firefly closes toward a brighter one when they are close.' },
    { key: 'gamma', sym: 'γ', label: 'Light absorption', min: 0.01, max: 2, step: 0.01, fmt: v => v.toFixed(2),
      tip: 'γ — how quickly attraction fades with distance, β = β₀·e^(−γr²). Large γ ⇒ only near neighbours attract ⇒ local clusters.' },
  ],
  paramText: p => `α = ${p.alpha}, β₀ = ${p.beta0}, γ = ${p.gamma}${p.damp ? ' (α damped ×0.97)' : ''}`,
});

const psoApp = makeSwarmApp({
  key: 'pso', file: 'pso', title: 'Particle swarm', tabName: 'Particle Swarm',
  agents: 'particles', agentName: 'Particle', Algo: ParticleSwarm, ctlName: 'inertia_w',
  accent: '#fb7185', accentFill: 'rgba(251,113,133,.14)', iterColor: '#fdba74', labelColor: '#ffe4e6',
  scale: 'particle',
  light: { haloColor: '#e11d48', haloColor2d: 'rgba(225,29,72,0.14)', trailColor: 'rgba(225,29,72,0.45)', linkColor: 'rgba(136,19,55,0.6)', labelColor: '#881337', optLabel: '#155e75' },
  haloColor: '#ffe4e6', haloColor2d: 'rgba(255,228,230,0.22)',
  trailColor: 'rgba(251,113,133,0.55)', linkColor: 'rgba(255,241,242,0.75)', linkWidth3d: 3, linkWidth2d: 1.6,
  optColor: '#22d3ee', optLabel: '#a5f3fc',
  alwaysShowBest: true, bestLabel: 'gbest',
  defaults: { w: 0.729, c1: 1.494, c2: 1.494 },
  sliders: [
    { key: 'w', sym: 'w', label: 'Inertia weight', min: 0, max: 1.2, step: 0.001, ctl: true, fmt: v => v.toFixed(3),
      tip: 'w — fraction of the previous velocity a particle keeps. Large w ⇒ particles fly far (exploration); small w ⇒ they settle quickly (exploitation). w > 1 makes the swarm diverge.' },
    { key: 'c1', sym: 'c₁', label: 'Cognitive (pbest pull)', min: 0, max: 3, step: 0.001, fmt: v => v.toFixed(3),
      tip: 'c₁ — strength of the pull toward the particle\'s OWN best position. High c₁ ⇒ independent explorers.' },
    { key: 'c2', sym: 'c₂', label: 'Social (gbest pull)', min: 0, max: 3, step: 0.001, fmt: v => v.toFixed(3),
      tip: 'c₂ — strength of the pull toward the SWARM\'s best position. High c₂ ⇒ fast but risk of premature convergence to a local minimum.' },
  ],
  paramText: p => `w = ${p.w}, c₁ = ${p.c1}, c₂ = ${p.c2}${p.damp ? ' (w damped ×0.99, min 0.4)' : ''}, v_max = 20 % of domain`,
});

/* =========================================================================
   7b. FIREFLY vs PSO — batch benchmark with equal evaluation budgets
   ========================================================================= */
/** Standard normal CDF (Abramowitz & Stegun 7.1.26 erf approximation). */
function normCdf(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
/** Wilcoxon rank-sum / Mann–Whitney U test (two-sided, normal approximation with tie correction). */
function rankSum(a, b) {
  const all = a.map(v => [v, 0]).concat(b.map(v => [v, 1])).sort((p, q) => p[0] - q[0]);
  const N = all.length, ranks = new Array(N);
  let tie = 0;
  for (let i = 0; i < N;) {
    let j = i;
    while (j + 1 < N && all[j + 1][0] === all[i][0]) j++;
    const r = (i + j) / 2 + 1, t = j - i + 1;
    for (let k = i; k <= j; k++) ranks[k] = r;
    tie += t * t * t - t;
    i = j + 1;
  }
  let R1 = 0;
  all.forEach((p, k) => { if (p[1] === 0) R1 += ranks[k]; });
  const n1 = a.length, n2 = b.length;
  const U = R1 - n1 * (n1 + 1) / 2, mu = n1 * n2 / 2;
  const sd = Math.sqrt(n1 * n2 / 12 * ((N + 1) - tie / (N * (N - 1))));
  if (!(sd > 0)) return { U, z: 0, p: 1 };
  const z = (U - mu) / sd;
  return { U, z, p: Math.min(1, 2 * (1 - normCdf(Math.abs(z)))) };
}
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const std = a => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / Math.max(1, a.length - 1)); };
const median = a => { const s = a.slice().sort((p, q) => p - q), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const cmpApp = (() => {
  const CP = 50;                       // convergence checkpoints per run
  const params = { fn: 'ackley', runs: 30, budget: 5000 };
  let results = null, running = false, runToken = 0;
  const curves = { ffMean: [], ffMed: [], psoMean: [], psoMed: [] };

  const chart = new LineChart($('#cmp-chart'), $('#cmp-chart-legend'), [
    { key: 'ffMean', label: 'Firefly mean', color: '#a3e635', width: 2.4, fill: 'rgba(163,230,53,.10)' },
    { key: 'ffMed', label: 'Firefly median', color: '#a3e635', width: 1.4, dash: [4, 4] },
    { key: 'psoMean', label: 'PSO mean', color: '#fb7185', width: 2.4, fill: 'rgba(251,113,133,.10)' },
    { key: 'psoMed', label: 'PSO median', color: '#fb7185', width: 1.4, dash: [4, 4] },
  ], { log: true, xName: 'Evaluations', xVal: i => Math.round((i + 1) * params.budget / CP),
       emptyText: 'Press Run benchmark — mean convergence of both algorithms will be plotted here' });
  chart.setData(curves);

  const host = $('#cmp-params');
  makeSlider(host, { label: 'Independent runs', min: 5, max: 50, step: 1, value: params.runs,
    tip: 'How many times each algorithm is run from fresh random positions. 30 is the usual minimum for a statistical comparison.' },
    v => { params.runs = v; });
  makeSlider(host, { label: 'Evaluation budget per run', min: 500, max: 20000, step: 500, value: params.budget,
    tip: 'Number of objective-function evaluations each algorithm may use per run. Comparing on evaluations (not iterations) is fair even if the swarm sizes differ.',
    fmt: v => v.toLocaleString() }, v => { params.budget = v; renderSettings(); });
  $('#cmp-fn').addEventListener('change', e => { params.fn = e.target.value; });
  $('#cmp-log').addEventListener('change', e => chart.setLog(e.target.checked));

  function renderSettings() {
    const f = ffApp.params, p = psoApp.params;
    const its = q => { const b = Math.floor((params.budget - q.n) / q.n); return q.useMaxIter && q.maxIter < b ? `${q.maxIter} iterations (max-iterations limit)` : `${b} iterations`; };
    $('#cmp-settings').innerHTML = `
      <span class="h ff">Firefly</span><span>n = ${f.n} · ${its(f)}</span>
      <span></span><span>α = ${f.alpha}, β₀ = ${f.beta0}, γ = ${f.gamma}${f.damp ? ', α damped' : ''}</span>
      <span class="h pso">PSO</span><span>n = ${p.n} · ${its(p)}</span>
      <span></span><span>w = ${p.w}, c₁ = ${p.c1}, c₂ = ${p.c2}${p.damp ? ', w damped' : ''}</span>`;
  }

  /** One complete run of one algorithm under the evaluation budget. */
  function runOne(Algo, unit, fnKey, p) {
    const t0 = performance.now();
    const s = new Algo(unit, fnKey, p), n = s.x.length;
    const curve = [];
    let next = 1;                                     // next checkpoint index
    const record = () => { while (next <= CP && s.evals >= next * params.budget / CP) { curve.push(s.bestVal); next++; } };
    let speed = null;
    record();
    const maxIt = p.useMaxIter ? p.maxIter : Infinity;   // the tab's "Max iterations" limit, if switched on
    while (s.evals + n <= params.budget && s.iter < maxIt) {
      s.step(p);
      if (speed == null && s.bestVal < SPEED_TOL) speed = s.evals;
      record();
    }
    while (curve.length < CP) curve.push(s.bestVal);  // budget not a multiple of n: hold the last value
    const ms = performance.now() - t0;
    const [bx, by] = s.bestPos;
    const spread = s.x.reduce((a, q) => a + Math.hypot(q[0] - bx, q[1] - by), 0) / n;
    return { f: s.bestVal, pos: s.bestPos, iters: s.iter, evals: s.evals, speed, ms, spread, curve,
      ...accuracyMetrics(fnKey, s.bestVal, s.bestPos) };
  }

  function start() {
    if (running) return;
    running = true;
    const token = ++runToken;
    const fnKey = params.fn, runs = params.runs;
    // Snapshot the parameters so moving a slider mid-benchmark does not change the experiment
    const pf = { ...ffApp.params }, pp = { ...psoApp.params };
    results = { fnKey, runs, budget: params.budget, pf, pp, ff: [], pso: [] };
    renderSettings();
    $('#cmp-run').disabled = true;
    setStatusPill($('#cmp-status'), 'running');
    let r = 0;
    const tick = () => {
      if (token !== runToken) return;
      const t0 = performance.now();
      // a few runs per slice keeps the page responsive
      while (r < runs && performance.now() - t0 < 30) {
        // Same random starting positions for both algorithms in this run
        const unit = Array.from({ length: Math.max(pf.n, pp.n) }, () => [Math.random(), Math.random()]);
        results.ff.push(runOne(FireflySwarm, unit.slice(0, pf.n), fnKey, pf));
        results.pso.push(runOne(ParticleSwarm, unit.slice(0, pp.n), fnKey, pp));
        r++;
      }
      $('#cmp-progress').style.width = (100 * r / runs) + '%';
      $('#cmp-progress-text').textContent = `Run ${r} / ${runs} on ${FUNCS[fnKey].name} · ${params.budget.toLocaleString()} evaluations per run per algorithm`;
      updateCurves();
      if (r < runs) return setTimeout(tick, 0);
      running = false;
      $('#cmp-run').disabled = false;
      setStatusPill($('#cmp-status'), 'finished');
      renderResults();
      toast('Benchmark finished', `${runs} runs of Firefly and PSO on ${FUNCS[fnKey].name}. See the results table for accuracy and significance.`, '#c4b5fd');
    };
    tick();
  }

  function updateCurves() {
    for (const [alg, mk, dk] of [['ff', 'ffMean', 'ffMed'], ['pso', 'psoMean', 'psoMed']]) {
      const rs = results[alg];
      curves[mk] = []; curves[dk] = [];
      if (!rs.length) continue;
      for (let k = 0; k < CP; k++) {
        const col = rs.map(x => x.curve[k]);
        curves[mk].push(mean(col)); curves[dk].push(median(col));
      }
    }
    chart.setData(curves);
  }

  function renderResults() {
    const R = results, A = R.ff, B = R.pso, fnName = FUNCS[R.fnKey].name;
    const col = (rs, k) => rs.map(x => x[k]);
    const succ = rs => rs.filter(x => x.success).length;
    const speeds = rs => rs.filter(x => x.speed != null).map(x => x.speed);
    const test = rankSum(col(A, 'f'), col(B, 'f'));
    const mA = median(col(A, 'f')), mB = median(col(B, 'f'));
    const sig = test.p < 0.05;
    const winner = mA < mB ? 'ff' : mB < mA ? 'pso' : null;
    const name = { ff: 'Firefly', pso: 'PSO' };
    $('#cmp-verdict').innerHTML = `<div class="verdict">${
      !winner ? 'Both algorithms reached the same median result.'
      : sig ? `<b class="${winner}">${name[winner]}</b> is significantly more accurate on ${fnName} (lower median error).`
            : `<b class="${winner}">${name[winner]}</b> has the lower median error on ${fnName}, but the difference is <b>not</b> statistically significant.`}
      <small>Wilcoxon rank-sum test on the final f of ${R.runs} runs each: U = ${test.U.toFixed(1)}, z = ${test.z.toFixed(2)}, p = ${test.p < 1e-4 ? test.p.toExponential(2) : test.p.toFixed(4)} ${sig ? '(< 0.05 ⇒ significant)' : '(≥ 0.05 ⇒ not significant)'}.</small></div>`;

    // rows: [label, sub, ffVal, psoVal, fmt, better: 'low' | 'high' | null]
    const sA = speeds(A), sB = speeds(B);
    const rows = [
      ['sec', 'Accuracy (solution quality)'],
      ['Mean error ± std', 'f_best − f*, lower is better', mean(col(A, 'err')), mean(col(B, 'err')), v => fmtVal(v), 'low', [std(col(A, 'err')), std(col(B, 'err'))]],
      ['Median error', 'robust to outlier runs', median(col(A, 'err')), median(col(B, 'err')), fmtVal, 'low'],
      ['Best run', '', Math.min(...col(A, 'err')), Math.min(...col(B, 'err')), fmtVal, 'low'],
      ['Worst run', '', Math.max(...col(A, 'err')), Math.max(...col(B, 'err')), fmtVal, 'low'],
      ['Mean accuracy', '100 · (1 − err / f_max)', mean(col(A, 'acc')), mean(col(B, 'acc')), fmtAcc, 'high'],
      ['Mean correct digits', '−log₁₀(err)', mean(col(A, 'digits')), mean(col(B, 'digits')), v => v.toFixed(2), 'high'],
      ['Mean distance to (0, 0)', '‖x* − x_opt‖', mean(col(A, 'dist')), mean(col(B, 'dist')), v => v.toExponential(2), 'low'],
      ['sec', 'Reliability & speed'],
      ['Success rate', 'runs with err < 1e-4', succ(A) / A.length, succ(B) / B.length, v => (100 * v).toFixed(0) + ' %', 'high'],
      ['Evals to reach f < 1e-2', 'mean over runs that got there', sA.length ? mean(sA) : Infinity, sB.length ? mean(sB) : Infinity,
        v => (isFinite(v) ? Math.round(v).toLocaleString() : 'never'), 'low'],
      ['Runs that reached f < 1e-2', '', sA.length / A.length, sB.length / B.length, v => (100 * v).toFixed(0) + ' %', 'high'],
      ['Final swarm spread', 'diversity left at the end', mean(col(A, 'spread')), mean(col(B, 'spread')), v => v.toExponential(2), null],
      ['CPU time per run', 'ms, in this browser', mean(col(A, 'ms')), mean(col(B, 'ms')), v => v.toFixed(2) + ' ms', 'low'],
      ['sec', 'Experiment'],
      ['Function evaluations / run', '', mean(col(A, 'evals')), mean(col(B, 'evals')), v => Math.round(v).toLocaleString(), null],
      ['Iterations / run', '', mean(col(A, 'iters')), mean(col(B, 'iters')), v => Math.round(v).toLocaleString(), null],
      ['Swarm size n', '', R.pf.n, R.pp.n, v => v, null],
    ];
    let html = `<table class="cmp-table"><thead><tr><th style="text-align:left">${fnName} · ${R.runs} runs · ${R.budget.toLocaleString()} evals</th><th class="ff">Firefly</th><th class="pso">PSO</th><th style="text-align:center">Better</th></tr></thead><tbody>`;
    for (const row of rows) {
      if (row[0] === 'sec') { html += `<tr class="sec"><th colspan="4">${row[1]}</th></tr>`; continue; }
      const [label, sub, a, b, fmt, better, sds] = row;
      let w = null;
      if (better && a !== b) w = (better === 'low' ? a < b : a > b) ? 'ff' : 'pso';
      const cell = (v, k, i) => `<td class="${w === k ? 'win ' + k : ''}">${fmt(v)}${sds ? ` <small style="color:var(--faint)">± ${fmtVal(sds[i])}</small>` : ''}</td>`;
      html += `<tr><th>${label}${sub ? `<small>${sub}</small>` : ''}</th>${cell(a, 'ff', 0)}${cell(b, 'pso', 1)}<td class="tag">${w ? name[w] : better ? 'tie' : ''}</td></tr>`;
    }
    html += '</tbody></table>';
    html += `<div class="route-meta" style="margin-top:10px">f* = 0 at (0, 0); f_max on the domain = ${fnMax(R.fnKey).toFixed(3)}. Firefly: α = ${R.pf.alpha}, β₀ = ${R.pf.beta0}, γ = ${R.pf.gamma}${R.pf.damp ? ' (α damped)' : ''}. PSO: w = ${R.pp.w}, c₁ = ${R.pp.c1}, c₂ = ${R.pp.c2}${R.pp.damp ? ' (w damped)' : ''}.</div>`;
    $('#cmp-results').innerHTML = html;
  }

  $('#cmp-run').addEventListener('click', start);
  $('#cmp-csv').addEventListener('click', () => {
    if (!results || !results.ff.length) return toast('Nothing to export yet', 'Run the benchmark first.', '#c4b5fd');
    const rows = [];
    for (const alg of ['ff', 'pso']) results[alg].forEach((x, i) => rows.push([alg === 'ff' ? 'firefly' : 'pso', i + 1, x.f, x.pos[0], x.pos[1], x.err, x.acc, x.digits, x.dist, x.success ? 1 : 0, x.speed ?? '', x.iters, x.evals, x.ms.toFixed(3)]));
    downloadCSV(`firefly-vs-pso-${results.fnKey}.csv`, ['algorithm', 'run', 'best_f', 'x', 'y', 'error', 'accuracy_pct', 'correct_digits', 'dist_to_opt', 'success', 'evals_to_1e-2', 'iterations', 'evaluations', 'cpu_ms'], rows);
  });

  // Minimal runner so the shared keyboard shortcuts work: Space / N start the benchmark, R clears it.
  const runner = { get state() { return running ? 'running' : 'ready'; }, pause() {}, toggle: start, tick() {} };
  function reset() {
    runToken++; running = false; results = null;
    for (const k in curves) curves[k] = [];
    chart.setData(curves);
    $('#cmp-run').disabled = false;
    $('#cmp-progress').style.width = '0';
    $('#cmp-verdict').innerHTML = '';
    $('#cmp-results').innerHTML = '<div class="empty-note">Press <b>Run benchmark</b> to run Firefly and PSO side by side.</div>';
    setStatusPill($('#cmp-status'), 'ready');
  }
  renderSettings();
  return {
    runner, step: start, reset,
    onShow() { renderSettings(); chart.resize(); },
    onTheme() { chart.retheme(); },
    frame() { chart.draw(); },
  };
})();

/* =========================================================================
   8. SVM HYPERPARAMETER TUNING — Firefly Algorithm on a precomputed
      5-fold CV accuracy surface (svm_surface.js, from precompute_svm_surface.py)
   ========================================================================= */
const SVM_DATA = SVM_SURFACE || null;

/** The precomputed grid + bilinear interpolation, so any continuous (x, y) can be evaluated instantly. */
class SvmSurface {
  constructor(d) {
    this.xs = d.log_c;          // x = log10(C), columns
    this.ys = d.log_gamma;      // y = log10(gamma), rows
    this.A = d.accuracy;        // A[row = gamma index][col = C index]
    this.nx = this.xs.length; this.ny = this.ys.length;
    this.xlo = this.xs[0]; this.xhi = this.xs[this.nx - 1];
    this.ylo = this.ys[0]; this.yhi = this.ys[this.ny - 1];
    this.dx = (this.xhi - this.xlo) / (this.nx - 1);
    this.dy = (this.yhi - this.ylo) / (this.ny - 1);
  }
  /** Mean CV accuracy at (x, y) = (log10 C, log10 gamma), bilinearly interpolated. */
  accuracy(x, y) {
    const fx = clamp((x - this.xlo) / this.dx, 0, this.nx - 1);
    const fy = clamp((y - this.ylo) / this.dy, 0, this.ny - 1);
    const j = Math.min(Math.floor(fx), this.nx - 2), i = Math.min(Math.floor(fy), this.ny - 2);
    const tx = fx - j, ty = fy - i, A = this.A;
    return (1 - ty) * ((1 - tx) * A[i][j] + tx * A[i][j + 1])
         + ty * ((1 - tx) * A[i + 1][j] + tx * A[i + 1][j + 1]);
  }
  error(x, y) { return 1 - this.accuracy(x, y); }
}

/** Firefly Algorithm minimising CV error over (log10 C, log10 gamma). */
class SvmFireflySwarm {
  /** unit: initial positions in [0,1]² (scaled to the domain), so Reset can replay them. */
  constructor(unit, surface, p) {
    this.s = surface;
    this.lo = [surface.xlo, surface.ylo];
    this.hi = [surface.xhi, surface.yhi];
    this.range = [surface.xhi - surface.xlo, surface.yhi - surface.ylo];
    this.x = unit.map(([u, v]) => [this.lo[0] + u * this.range[0], this.lo[1] + v * this.range[1]]);
    this.err = this.x.map(([x, y]) => surface.error(x, y));
    this.evals = this.x.length;  // every initial position costs one CV evaluation
    this.alpha = p.alpha;        // effective α (may be damped)
    this.iter = 0;
    this.links = [];
    this.trails = this.x.map(p => [p.slice()]);
    this.bestErr = Infinity;
    this.bestPos = null;
    this.updateBest();
  }

  get ctl() { return this.alpha; }
  set ctl(v) { this.alpha = v; }

  updateBest() {
    this.err.forEach((v, i) => { if (v < this.bestErr) { this.bestErr = v; this.bestPos = this.x[i].slice(); } });
  }

  /** Attraction links of the last iteration: firefly -> the brighter firefly it moved toward. */
  forEachSegment(X, cb) {
    const L = this.links;
    for (let k = 0; k < L.length; k += 2) cb(X[L[k]], X[L[k + 1]]);
  }

  /** Change the swarm size mid-run: extra fireflies are removed, new ones start at random spots. */
  resize(n) {
    const { lo, range } = this;
    this.x.length = this.err.length = this.trails.length = Math.min(this.x.length, n);
    while (this.x.length < n) {
      const p = [lo[0] + Math.random() * range[0], lo[1] + Math.random() * range[1]];
      this.x.push(p); this.err.push(this.s.error(p[0], p[1])); this.trails.push([p.slice()]);
      this.evals++;
    }
    this.links = [];
    this.updateBest();
  }

  /** ONE iteration. p = { beta0, gammaFF, damp } — gammaFF is the firefly light absorption, NOT the SVM gamma. */
  step(p) {
    const n = this.x.length, X = this.x, a = this.alpha, { lo, hi, range } = this;
    const E = this.err.slice();                 // brightness snapshot for this iteration
    let brightest = 0;
    for (let i = 1; i < n; i++) if (E[i] < E[brightest]) brightest = i;

    const links = [];
    for (let i = 0; i < n; i++) {
      if (i === brightest) continue;
      const xi = X[i];
      for (let j = 0; j < n; j++) {
        if (!(E[j] < E[i])) continue;           // only move toward lower-error (brighter) fireflies
        const xj = X[j];
        const dx = xj[0] - xi[0], dy = xj[1] - xi[1];
        const r2 = dx * dx + dy * dy;           // r_ij² in log-parameter space
        const beta = p.beta0 * Math.exp(-p.gammaFF * r2);
        xi[0] = clamp(xi[0] + beta * dx + a * (Math.random() - 0.5) * range[0], lo[0], hi[0]);
        xi[1] = clamp(xi[1] + beta * dy + a * (Math.random() - 0.5) * range[1], lo[1], hi[1]);
        links.push(i, j);
      }
    }
    const xb = X[brightest];                    // the brightest firefly only random-walks
    xb[0] = clamp(xb[0] + a * (Math.random() - 0.5) * range[0], lo[0], hi[0]);
    xb[1] = clamp(xb[1] + a * (Math.random() - 0.5) * range[1], lo[1], hi[1]);

    let sum = 0, iterBest = Infinity;
    for (let i = 0; i < n; i++) {
      const v = this.s.error(X[i][0], X[i][1]);
      this.err[i] = v; sum += v;
      if (v < iterBest) iterBest = v;
      const tr = this.trails[i];
      tr.push(X[i].slice());
      if (tr.length > 10) tr.shift();
    }
    this.evals += n;
    this.updateBest();
    this.links = links;
    this.iter++;
    const usedAlpha = this.alpha;
    if (p.damp) this.alpha *= 0.97;
    return { iterBest, mean: sum / n, ctl: usedAlpha };
  }
}

/** Inertia-weight PSO minimising CV error over (log10 C, log10 gamma). Same interface as SvmFireflySwarm. */
class SvmParticleSwarm {
  constructor(unit, surface, p) {
    this.s = surface;
    this.lo = [surface.xlo, surface.ylo];
    this.hi = [surface.xhi, surface.yhi];
    this.range = [surface.xhi - surface.xlo, surface.yhi - surface.ylo];
    this.vmax = this.range.map(r => 0.2 * r);   // velocity clamp: 20 % of each axis
    this.x = unit.map(([u, v]) => [this.lo[0] + u * this.range[0], this.lo[1] + v * this.range[1]]);
    this.v = this.x.map(() => this.range.map(r => (Math.random() - 0.5) * 0.2 * r));
    this.err = this.x.map(([x, y]) => surface.error(x, y));
    this.evals = this.x.length;
    this.pbest = this.x.map(q => q.slice());
    this.pbestErr = this.err.slice();
    this.w = p.w;                                // effective inertia (may be damped)
    this.iter = 0;
    this.links = [];
    this.trails = this.x.map(q => [q.slice()]);
    this.bestErr = Infinity;
    this.bestPos = null;
    this.updateBest();
  }
  get ctl() { return this.w; }
  set ctl(v) { this.w = v; }

  updateBest() {
    this.pbestErr.forEach((v, i) => { if (v < this.bestErr) { this.bestErr = v; this.bestPos = this.pbest[i].slice(); } });
  }

  /** Velocity vectors: from each particle to where its velocity will carry it. */
  forEachSegment(X, cb) {
    const { lo, hi } = this;
    X.forEach((q, i) => {
      const v = this.v[i];
      if (v) cb(q, [clamp(q[0] + v[0], lo[0], hi[0]), clamp(q[1] + v[1], lo[1], hi[1])]);
    });
  }

  resize(n) {
    const { lo, range } = this, m = Math.min(this.x.length, n);
    for (const a of [this.x, this.v, this.err, this.pbest, this.pbestErr, this.trails]) a.length = m;
    while (this.x.length < n) {
      const q = [lo[0] + Math.random() * range[0], lo[1] + Math.random() * range[1]];
      const e = this.s.error(q[0], q[1]);
      this.x.push(q); this.v.push([0, 0]); this.err.push(e);
      this.pbest.push(q.slice()); this.pbestErr.push(e); this.trails.push([q.slice()]);
      this.evals++;
    }
    this.updateBest();
  }

  /** ONE iteration. p = { c1, c2, damp } (w lives on the swarm so it can be damped). */
  step(p) {
    const n = this.x.length, X = this.x, V = this.v, { lo, hi, vmax } = this, w = this.w, g = this.bestPos;
    for (let i = 0; i < n; i++) {
      const xi = X[i], vi = V[i], pb = this.pbest[i];
      for (let d = 0; d < 2; d++) {
        // v = w·v + c1·r1·(pbest − x) + c2·r2·(gbest − x)
        let vd = w * vi[d] + p.c1 * Math.random() * (pb[d] - xi[d]) + p.c2 * Math.random() * (g[d] - xi[d]);
        vd = clamp(vd, -vmax[d], vmax[d]);
        let xd = xi[d] + vd;
        if (xd < lo[d] || xd > hi[d]) { xd = clamp(xd, lo[d], hi[d]); vd = 0; }   // absorbing wall
        vi[d] = vd; xi[d] = xd;
      }
    }
    let sum = 0, iterBest = Infinity;
    for (let i = 0; i < n; i++) {
      const e = this.s.error(X[i][0], X[i][1]);
      this.err[i] = e; sum += e;
      if (e < iterBest) iterBest = e;
      if (e < this.pbestErr[i]) { this.pbestErr[i] = e; this.pbest[i] = X[i].slice(); }
      const tr = this.trails[i];
      tr.push(X[i].slice());
      if (tr.length > 10) tr.shift();
    }
    this.evals += n;
    this.updateBest();
    this.iter++;
    if (p.damp) this.w = Math.max(0.4, this.w * 0.97);
    return { iterBest, mean: sum / n, ctl: w };
  }
}

/** Social Spider Optimization (Cuevas et al., 2013) minimising CV error over (log10 C, log10 gamma).
 *  Same interface as SvmFireflySwarm. The colony is split into females (65–90 %) and males.
 *  Females move toward (prob. PF) or away from the nearest better spider and the best spider, weighted by the
 *  web vibration Vib = w_j·e^(−d²); dominant males move toward the nearest female, the others toward the males'
 *  weighted mean; then every dominant male mates with the females within radius r and the offspring replaces
 *  the worst spider if it is better. Offspring cost evaluations, so one iteration costs n + (number of matings). */
class SvmSocialSpider {
  static exactBudget = true;     // the benchmark stops it at exactly the budget (offspring make iterations uneven)
  constructor(unit, surface, p) {
    this.s = surface;
    this.lo = [surface.xlo, surface.ylo];
    this.hi = [surface.xhi, surface.yhi];
    this.range = [surface.xhi - surface.xlo, surface.yhi - surface.ylo];
    this.rMate = (this.range[0] + this.range[1]) / 4;          // Σ(hi − lo) / (2·D), D = 2
    this.x = unit.map(([u, v]) => [this.lo[0] + u * this.range[0], this.lo[1] + v * this.range[1]]);
    this.err = this.x.map(([x, y]) => surface.error(x, y));
    this.evals = this.x.length;
    this.fFrac = 0.9 - Math.random() * 0.25;                   // share of females, drawn once per colony
    this.nf = this.femaleCount(this.x.length);
    this.delta = p.delta;                                      // random-step scale (may be damped)
    this.iter = 0;
    this.offspring = 0;                                        // offspring evaluated so far
    this.links = [];
    this.trails = this.x.map(q => [q.slice()]);
    this.bestErr = Infinity;
    this.bestPos = null;
    this.updateBest();
  }
  get ctl() { return this.delta; }
  set ctl(v) { this.delta = v; }
  femaleCount(n) { return clamp(Math.floor(this.fFrac * n), 1, n - 1); }

  updateBest() {
    this.err.forEach((v, i) => { if (v < this.bestErr) { this.bestErr = v; this.bestPos = this.x[i].slice(); } });
  }

  /** Vibration links of the last iteration: spider -> the spider it moved toward (or away from). */
  forEachSegment(X, cb) {
    const L = this.links;
    for (let k = 0; k < L.length; k += 2) if (X[L[k]] && X[L[k + 1]]) cb(X[L[k]], X[L[k + 1]]);
  }

  resize(n) {
    const { lo, range } = this;
    this.x.length = this.err.length = this.trails.length = Math.min(this.x.length, n);
    while (this.x.length < n) {
      const q = [lo[0] + Math.random() * range[0], lo[1] + Math.random() * range[1]];
      this.x.push(q); this.err.push(this.s.error(q[0], q[1])); this.trails.push([q.slice()]);
      this.evals++;
    }
    this.nf = this.femaleCount(n);
    this.links = [];
    this.updateBest();
  }

  /** Fitness weight in [0, 1]: best spider 1, worst 0. */
  weights() {
    let b = Infinity, w = -Infinity;
    for (const v of this.err) { if (v < b) b = v; if (v > w) w = v; }
    return this.err.map(v => (w - b < 1e-15 ? 1 : (w - v) / (w - b)));
  }

  /** ONE iteration. p = { pf, damp }; cap = evaluation budget (the benchmark passes it; the live tab does not). */
  step(p, cap = Infinity) {
    const n = this.x.length, X = this.x, E = this.err, nf = this.nf, { lo, hi, range } = this, dl = this.delta;
    let wt = this.weights(), b = 0;
    for (let i = 1; i < n; i++) if (E[i] < E[b]) b = i;
    const d2 = (i, j) => { const u = (X[j][0] - X[i][0]) / range[0], v = (X[j][1] - X[i][1]) / range[1]; return u * u + v * v; };
    const vib = (i, j) => wt[j] * Math.exp(-d2(i, j));          // vibration spider i perceives from spider j
    const nearest = (i, ok) => { let k = -1, best = Infinity; for (let j = 0; j < n; j++) if (j !== i && ok(j)) { const d = d2(i, j); if (d < best) { best = d; k = j; } } return k; };
    const rnd = () => Math.random() - 0.5;
    const next = X.map(q => q.slice()), links = [];

    // Females: cooperative operator (attraction with probability PF, otherwise repulsion)
    for (let i = 0; i < nf; i++) {
      const c = nearest(i, j => wt[j] > wt[i]);
      let px = 0, py = 0;
      if (c >= 0) { const v = Math.random() * vib(i, c); px += v * (X[c][0] - X[i][0]); py += v * (X[c][1] - X[i][1]); links.push(i, c); }
      if (i !== b) { const v = Math.random() * vib(i, b); px += v * (X[b][0] - X[i][0]); py += v * (X[b][1] - X[i][1]); links.push(i, b); }
      const sg = Math.random() < p.pf ? 1 : -1, d = Math.random() * dl;
      next[i] = [X[i][0] + sg * px + d * rnd(), X[i][1] + sg * py + d * rnd()];
    }
    // Males: dominant -> nearest female, non-dominant -> weighted mean of the males
    const wm = wt.slice(nf), med = median(wm), ws = wm.reduce((a, v) => a + v, 0) || 1e-12;
    const mx = wm.reduce((a, v, k) => a + v * X[nf + k][0], 0) / ws, my = wm.reduce((a, v, k) => a + v * X[nf + k][1], 0) / ws;
    for (let i = nf; i < n; i++) {
      const a = Math.random();
      if (wt[i] > med) {
        const f = nearest(i, j => j < nf), v = a * vib(i, f), d = Math.random() * dl;
        next[i] = [X[i][0] + v * (X[f][0] - X[i][0]) + d * rnd(), X[i][1] + v * (X[f][1] - X[i][1]) + d * rnd()];
        links.push(i, f);
      } else next[i] = [X[i][0] + a * (mx - X[i][0]), X[i][1] + a * (my - X[i][1])];
    }
    let iterBest = Infinity;
    for (let i = 0; i < n; i++) {
      X[i][0] = clamp(next[i][0], lo[0], hi[0]); X[i][1] = clamp(next[i][1], lo[1], hi[1]);
      if (this.evals < cap) { E[i] = this.s.error(X[i][0], X[i][1]); this.evals++; if (E[i] < iterBest) iterBest = E[i]; }
      const tr = this.trails[i]; tr.push(X[i].slice()); if (tr.length > 10) tr.shift();
    }
    // Mating: dominant male + females within r -> one offspring (coordinates by weight-proportional roulette)
    wt = this.weights();
    const medM = median(wt.slice(nf));
    for (let m = nf; m < n && this.evals < cap; m++) {
      if (wt[m] <= medM) continue;
      const grp = [m];
      for (let j = 0; j < nf; j++) if (Math.hypot(X[j][0] - X[m][0], X[j][1] - X[m][1]) <= this.rMate) grp.push(j);
      if (grp.length < 2) continue;
      const tot = grp.reduce((a, j) => a + wt[j] + 1e-12, 0);
      const pick = () => { let r = Math.random() * tot; for (const j of grp) { r -= wt[j] + 1e-12; if (r <= 0) return j; } return grp[grp.length - 1]; };
      const child = [X[pick()][0], X[pick()][1]];
      const ec = this.s.error(child[0], child[1]); this.evals++; this.offspring++;
      if (ec < iterBest) iterBest = ec;
      let worst = 0; for (let i = 1; i < n; i++) if (E[i] > E[worst]) worst = i;
      if (ec < E[worst]) { X[worst] = child; E[worst] = ec; this.trails[worst] = [child.slice()]; }
    }
    this.updateBest();
    this.links = links;
    this.iter++;
    if (p.damp) this.delta *= 0.97;
    return { iterBest: isFinite(iterBest) ? iterBest : this.bestErr, mean: E.reduce((a, v) => a + v, 0) / n, ctl: dl };
  }
}

const SVM_SURF = SVM_DATA ? new SvmSurface(SVM_DATA) : null;

function makeSvmApp(cfg) {
  const K = cfg.key;
  const $k = id => $('#' + K + '-' + id);
  const panel = $('#panel-' + K);

  // ---- Data missing: explain how to generate it instead of failing silently.
  if (!SVM_DATA) {
    panel.innerHTML = `
      <div class="card data-missing">
        <h2>svm_surface.js was not found</h2>
        <p>This tab needs the precomputed SVM cross-validation surface. Run the Python script once, in the same folder as <code>index.html</code>, then reload this page:</p>
        <pre>pip install scikit-learn numpy joblib
python precompute_svm_surface.py</pre>
        <p class="lead">It evaluates a 60 × 60 grid of (C, γ) with 5-fold CV on the breast cancer dataset (about a minute on all CPU cores) and writes <code>svm_surface.json</code> and <code>svm_surface.js</code> next to the script.</p>
      </div>`;
    const idle = { state: 'ready', tick() {}, pause() {}, toggle() {} };
    let warned = false;
    return {
      runner: idle, step() {}, reset() {},
      onShow() { if (!warned) { warned = true; toast('SVM data missing', 'Run precompute_svm_surface.py first, then reload the page.', '#f87171'); } },
      frame() {},
    };
  }

  const surface = SVM_SURF;
  const GRID = SVM_DATA.best;                 // { log_c, log_gamma, C, gamma, accuracy }
  const GRID_EVALS = SVM_DATA.n_evaluations || surface.nx * surface.ny;
  const REACH_TOL = 0.002;                    // "within 0.2 %" of the grid optimum (absolute accuracy)
  const plotDiv = $k('plot');
  const BG = '#060a14';
  const SURF_CS = [[0, '#0c1a3d'], [0.22, '#1e3a8a'], [0.45, '#3730a3'], [0.7, '#7c3aed'], [1, '#c026d3']];
  const hasPlotly = typeof window.Plotly !== 'undefined';
  const pct = v => (v * 100).toFixed(2) + ' %';
  const fmtSci = v => (v >= 0.01 && v < 1e4) ? String(+v.toPrecision(4)) : v.toExponential(2).replace('e+', 'e');

  // ---- State
  const params = { ...cfg.params };
  const view = { mode: '3d', links: false, trails: false };
  const randomUnit = n => Array.from({ length: n }, () => [Math.random(), Math.random()]);
  let unitInit = randomUnit(params.n);
  let swarm;
  const hist = { best: [], iterBest: [], mean: [], grid: [] };
  const evalsHist = [];                       // evaluations used after each iteration (CSV)
  const conv = new ConvergenceTracker(50, 1e-9);
  let reached = null;                          // { iter, evals } when first within REACH_TOL
  let plotDirty = true, plotBusy = false, lastPlot = 0, plotMode = null, shown = false;
  let uiDirty = true, lastBestShown = null;

  // ---- Static surface traces (error in %)
  const Zerr = surface.A.map(row => row.map(a => (1 - a) * 100));
  let zmin = Infinity, zmax = -Infinity;
  for (const row of Zerr) for (const v of row) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  const surfHover = 'log₁₀C = %{x:.2f}<br>log₁₀γ = %{y:.2f}<br>CV error = %{z:.2f} %<extra></extra>';
  const trace3d = {
    type: 'surface', uid: 'surf', x: surface.xs, y: surface.ys, z: Zerr, colorscale: SURF_CS, showscale: false, opacity: 0.85,
    lighting: { ambient: 0.65, diffuse: 0.55, specular: 0.25, roughness: 0.55, fresnel: 0.2 },
    contours: { z: { show: false } }, hovertemplate: surfHover,
  };
  const trace2d = {
    type: 'contour', uid: 'surf2d', x: surface.xs, y: surface.ys, z: Zerr, colorscale: SURF_CS, showscale: false,
    contours: { coloring: 'heatmap' }, ncontours: 24, line: { width: 0.6, color: 'rgba(255,255,255,0.15)' },
    hovertemplate: surfHover,
  };

  // ---- Chart: best CV accuracy (%) vs iteration, with the grid optimum as a dashed line
  const chart = new LineChart($k('chart'), $k('chart-legend'), [
    { key: 'best', label: 'Best-so-far', color: cfg.color, width: 2.4, fill: cfg.fill },
    { key: 'iterBest', label: 'Iteration best', color: '#fde047', width: 1.3, dash: [2, 3] },
    { key: 'mean', label: 'Swarm mean', color: '#a78bfa', width: 1.4, hidden: true },
    { key: 'grid', label: 'Grid-search optimum', color: '#f472b6', width: 1.6, dash: [7, 5] },
  ]);

  // ---- Runner
  const runner = new Runner(stepOnce, state => {
    playback.setRunning(state === 'running');
    setStatusPill($k('status'), state);
  });
  const glide = new Glide(() => (runner.state === 'running' ? runner.interval * 0.85 : FF_STEP_GLIDE_MS));

  function record(iterBestErr, meanErr) {
    hist.best.push((1 - swarm.bestErr) * 100);
    hist.iterBest.push((1 - iterBestErr) * 100);
    hist.mean.push((1 - meanErr) * 100);
    hist.grid.push(GRID.accuracy * 100);
    evalsHist.push(swarm.evals);
  }

  function stepOnce() {
    glide.begin(swarm.x, performance.now());
    const r = swarm.step(params);
    record(r.iterBest, r.mean);
    chart.invalidate();
    plotDirty = uiDirty = true;
    if (!reached && GRID.accuracy - (1 - swarm.bestErr) <= REACH_TOL) {
      reached = { iter: swarm.iter, evals: swarm.evals };
      toast('Within 0.2 % of the grid optimum',
        `${cfg.Name} reached ${pct(1 - swarm.bestErr)} CV accuracy after ${swarm.evals} evaluations (grid search: ${GRID_EVALS}, best ${pct(GRID.accuracy)}).`, cfg.color);
    }
    if (conv.update(swarm.bestErr)) {
      toast('Swarm converged', `Best CV accuracy ${pct(1 - swarm.bestErr)} has not improved for 50 iterations (iteration ${swarm.iter}). Press Play to keep going.`, cfg.color);
      return 'converged';
    }
  }

  function rebuild() {
    swarm = new cfg.Swarm(unitInit, surface, params);
    for (const k in hist) hist[k].length = 0;
    evalsHist.length = 0;
    conv.reset();
    reached = null;
    runner.reset();
    glide.clear();
    chart.setData(hist);
    sliders.n.setPending(false);
    plotDirty = uiDirty = true;
  }

  function fitInit(n) {
    unitInit = unitInit.slice(0, n);
    while (unitInit.length < n) unitInit.push([Math.random(), Math.random()]);
  }
  function reset() {
    if (params.n !== unitInit.length) fitInit(params.n);
    rebuild();
  }
  /** Live swarm-size change: a fresh run simply restarts with n fireflies; a run in progress keeps going. */
  function resizeSwarm(n) {
    fitInit(n);
    if (swarm.iter === 0) return rebuild();
    swarm.resize(n);
    glide.clear();
    plotDirty = uiDirty = true;
  }

  // ---- Controls
  const playback = mountPlayback($k('playback'), {
    speed: 2, newLabel: `New instance (random ${cfg.agents})`,
    onToggle: () => runner.toggle(),
    onStep: () => runner.step(),
    onReset: () => reset(),
    onNew: () => { unitInit = randomUnit(params.n); rebuild(); },
    onSpeed: v => { runner.speed = v; },
  });
  runner.speed = 2;

  const host = $k('params');
  const sliders = cfg.sliders(host, params, {
    setCtl: v => { if (swarm) swarm.ctl = v; uiDirty = true; },
    setN: v => { params.n = v; resizeSwarm(v); },
  });

  $k('damp').addEventListener('change', e => { params.damp = e.target.checked; });
  $k('links').addEventListener('change', e => { view.links = e.target.checked; plotDirty = true; });
  $k('trails').addEventListener('change', e => { view.trails = e.target.checked; plotDirty = true; });
  $k('mode').addEventListener('click', e => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === view.mode) return;
    view.mode = b.dataset.mode;
    $k('mode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    $k('sub').textContent = view.mode === '3d' ? 'Drag to rotate, scroll to zoom — even while running.' : 'Drag to zoom into a region, double-click to zoom out.';
    plotDirty = true;
  });

  // ---- Exports
  $k('png').addEventListener('click', () => {
    if (!hasPlotly) return;
    Plotly.downloadImage(plotDiv, { format: 'png', filename: 'svm-' + cfg.file + '-' + view.mode, width: plotDiv.clientWidth * 2, height: plotDiv.clientHeight * 2 });
  });
  $k('csv').addEventListener('click', () => {
    if (!hist.best.length) return toast('Nothing to export yet', 'Run at least one iteration first.', cfg.color);
    const n = swarm.x.length;
    downloadCSV(`svm-${cfg.file}-convergence.csv`, ['iteration', 'evaluations', 'best_cv_accuracy_pct', 'iteration_best_pct', 'swarm_mean_pct', 'grid_optimum_pct'],
      hist.best.map((b, i) => [i + 1, evalsHist[i] ?? n * (i + 2), b.toFixed(4), hist.iterBest[i].toFixed(4), hist.mean[i].toFixed(4), hist.grid[i].toFixed(4)]));
  });

  // ---- Static grid-search info
  $k('g-c').textContent = fmtSci(GRID.C);
  $k('g-g').textContent = fmtSci(GRID.gamma);
  $k('g-lc').textContent = GRID.log_c.toFixed(3);
  $k('g-lg').textContent = GRID.log_gamma.toFixed(3);
  $k('g-acc').textContent = pct(GRID.accuracy);
  $k('c-grid').textContent = GRID_EVALS.toLocaleString();
  $k('data-meta').textContent = `${SVM_DATA.n_samples} samples · ${SVM_DATA.n_features} features · RBF SVC with StandardScaler · ${SVM_DATA.cv || '5-fold stratified CV'}`;
  {
    // Majority-class baseline = the accuracy of the flat plateau (most common value on the grid).
    let maxA = 0; const counts = {};
    for (const row of surface.A) for (const a of row) { const k = a.toFixed(4); counts[k] = (counts[k] || 0) + 1; if (counts[k] > maxA) { maxA = counts[k]; $k('why-base').textContent = (a * 100).toFixed(1) + ' %'; } }
  }

  // ---- Plot construction
  function lineSegments(pairsFn, zFn) {
    const x = [], y = [], z = [];
    pairsFn((a, b) => {
      x.push(a[0], b[0], null); y.push(a[1], b[1], null);
      if (zFn) z.push(zFn(a), zFn(b), null);
    });
    return { x, y, z };
  }

  function buildTraces(now) {
    const X = glide.positions(swarm.x, now), E = swarm.err, n = X.length;
    let emin = Infinity, emax = -Infinity;
    for (const v of E) { if (v < emin) emin = v; if (v > emax) emax = v; }
    const bright = E.map(v => (emax - emin < 1e-12 ? 1 : (emax - v) / (emax - emin)));
    const xs = X.map(p => p[0]), ys = X.map(p => p[1]);
    const custom = X.map((p, i) => [10 ** p[0], 10 ** p[1], (1 - E[i]) * 100, i + 1]);
    const hover = cfg.Agent + ' #%{customdata[3]}<br>C = %{customdata[0]:.4g}, γ = %{customdata[1]:.4g}<br>log₁₀C = %{x:.3f}, log₁₀γ = %{y:.3f}<br>CV accuracy = %{customdata[2]:.2f} %<extra></extra>';
    const links = cb => swarm.forEachSegment(X, cb);
    const trails = cb => swarm.trails.forEach((tr, i) => { for (let k = 1; k < tr.length; k++) cb(tr[k - 1], k === tr.length - 1 ? X[i] : tr[k]); });
    const starHover = `Grid-search best (${GRID_EVALS} evaluations)<br>C = ${fmtSci(GRID.C)}, γ = ${fmtSci(GRID.gamma)}<br>CV accuracy = ${pct(GRID.accuracy)}<extra></extra>`;
    const traces = [];

    if (view.mode === '3d') {
      const zOff = (zmax - zmin) * 0.045;
      const zOf = p => surface.error(p[0], p[1]) * 100 + zOff;
      const zs = X.map(zOf);
      traces.push({ ...trace3d, colorscale: cscale('surface') });
      if (view.trails) traces.push({ type: 'scatter3d', uid: 'trail', mode: 'lines', ...lineSegments(trails, zOf), line: { color: C('rgba(163,230,53,0.55)'), width: 3 }, hoverinfo: 'skip' });
      if (view.links) traces.push({ type: 'scatter3d', uid: 'link', mode: 'lines', ...lineSegments(links, zOf), line: { color: C('rgba(254,240,138,0.35)'), width: 2 }, hoverinfo: 'skip' });
      traces.push({ type: 'scatter3d', uid: 'halo', mode: 'markers', x: xs, y: ys, z: zs, hoverinfo: 'skip',
        marker: { size: bright.map(b => 16 + 12 * b), color: C(cfg.halo3d), opacity: 0.3, line: { width: 0 } } });
      traces.push({ type: 'scatter3d', uid: 'ff', mode: 'markers', x: xs, y: ys, z: zs, customdata: custom, hovertemplate: hover,
        marker: { size: bright.map(b => 7 + 5 * b), color: bright, colorscale: cscale(cfg.scale), cmin: 0, cmax: 1, opacity: 1, line: { color: C('#0a0f1c'), width: 2 } } });
      traces.push({ type: 'scatter3d', uid: 'opt', mode: 'markers+text', x: [GRID.log_c], y: [GRID.log_gamma], z: [(1 - GRID.accuracy) * 100 + zOff * 2],
        text: ['★ grid-search best'], textposition: 'top center', textfont: { color: C('#fbcfe8'), size: 12 },
        marker: { symbol: 'diamond', size: 8, color: C('#f472b6'), line: { color: '#fff', width: 1 } }, hovertemplate: starHover });
    } else {
      traces.push({ ...trace2d, colorscale: cscale('surface'), line: { ...trace2d.line, color: C(trace2d.line.color) } });
      if (view.trails) traces.push({ type: 'scatter', uid: 'trail', mode: 'lines', ...lineSegments(trails), line: { color: C('rgba(163,230,53,0.6)'), width: 1.6 }, hoverinfo: 'skip' });
      if (view.links) traces.push({ type: 'scatter', uid: 'link', mode: 'lines', ...lineSegments(links), line: { color: C('rgba(254,240,138,0.28)'), width: 1 }, hoverinfo: 'skip' });
      traces.push({ type: 'scatter', uid: 'halo', mode: 'markers', x: xs, y: ys, hoverinfo: 'skip',
        marker: { size: bright.map(b => 24 + 14 * b), color: C(cfg.halo2d), line: { width: 0 } } });
      traces.push({ type: 'scatter', uid: 'ff', mode: 'markers', x: xs, y: ys, customdata: custom, hovertemplate: hover,
        marker: { size: bright.map(b => 11 + 6 * b), color: bright, colorscale: cscale(cfg.scale), cmin: 0, cmax: 1, line: { width: 2, color: C('#0a0f1c') } } });
      traces.push({ type: 'scatter', uid: 'opt', mode: 'markers', x: [GRID.log_c], y: [GRID.log_gamma],
        marker: { symbol: 'star', size: 22, color: C('#f472b6'), line: { color: '#fff', width: 1.2 } }, hovertemplate: starHover });
    }
    return traces;
  }

  function buildLayout() {
    const axis = title => ({
      title: { text: title }, color: C('#8b9ab4'), gridcolor: C('rgba(148,163,184,0.14)'), zerolinecolor: C('rgba(148,163,184,0.25)'),
      backgroundcolor: C(BG), showbackground: true, showspikes: false,
    });
    const base = {
      paper_bgcolor: C(BG), plot_bgcolor: C(BG), showlegend: false,
      font: { family: 'Inter, system-ui, sans-serif', color: C('#8b9ab4'), size: 11 },
      hoverlabel: { bgcolor: C('#0b1222'), bordercolor: C('#334155'), font: { color: C('#e2e8f0'), family: 'Inter' } },
    };
    const xr = [surface.xlo, surface.xhi], yr = [surface.ylo, surface.yhi];
    if (view.mode === '3d') {
      return { ...base, margin: { l: 0, r: 0, t: 0, b: 0 }, uirevision: K + '-3d',
        scene: {
          xaxis: { ...axis('log₁₀ C'), range: xr },
          yaxis: { ...axis('log₁₀ γ (SVM)'), range: yr },
          zaxis: { ...axis('CV error (%)') },
          aspectmode: 'manual', aspectratio: { x: 1, y: 1, z: 0.62 },
          camera: { eye: { x: -1.25, y: -1.25, z: 0.85 }, center: { x: 0, y: 0, z: -0.12 } },
        } };
    }
    return { ...base, margin: { l: 56, r: 18, t: 18, b: 46 }, uirevision: K + '-2d', hovermode: 'closest',
      xaxis: { ...axis('log₁₀ C'), range: xr, zeroline: false, constrain: 'domain' },
      yaxis: { ...axis('log₁₀ γ (SVM)'), range: yr, zeroline: false, scaleanchor: 'x', scaleratio: 1, constrain: 'domain' } };
  }

  const PLOT_CONFIG = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['toImage', 'resetCameraLastSave3d'] };

  function renderPlot(now) {
    if (glide.active) plotDirty = true;          // keep animating while fireflies glide
    if (!hasPlotly || !shown || !plotDirty || plotBusy) return;
    if (runner.state === 'running' && now - lastPlot < 40) return;   // ~25 fps cap while running
    plotDirty = false; plotBusy = true; lastPlot = now;
    let p;
    if (plotMode !== view.mode) {
      Plotly.purge(plotDiv);
      p = Plotly.newPlot(plotDiv, buildTraces(now), buildLayout(), PLOT_CONFIG);
      plotMode = view.mode;
    } else {
      p = Plotly.react(plotDiv, buildTraces(now), buildLayout(), PLOT_CONFIG);
    }
    Promise.resolve(p).catch(err => console.error(err)).finally(() => { plotBusy = false; });
  }

  function updateUI() {
    if (!uiDirty) return;
    uiDirty = false;
    const it = swarm.iter, acc = 1 - swarm.bestErr, n = swarm.x.length;
    const [bx, by] = swarm.bestPos;
    $k('s-iter').textContent = it;
    $k('s-mean').textContent = it ? hist.mean[it - 1].toFixed(2) + ' %' : '—';
    $k('s-alpha').textContent = swarm.ctl.toFixed(4);
    const gap = Math.max(0, GRID.accuracy - acc);
    const gapEl = $k('s-gap');
    gapEl.textContent = gap * 100 < 0.005 ? '0.00 %' : '−' + (gap * 100).toFixed(2) + ' %';
    gapEl.style.color = gap <= REACH_TOL ? '#86efac' : '';
    const accEl = $k('s-acc'), txt = pct(acc);
    if (txt !== accEl.textContent) {
      accEl.textContent = txt;
      if (lastBestShown !== null) { accEl.classList.remove('flash'); void accEl.offsetWidth; accEl.classList.add('flash'); }
      lastBestShown = txt;
    }
    // Best hyperparameters found by the swarm
    $k('h-c').textContent = fmtSci(10 ** bx);
    $k('h-g').textContent = fmtSci(10 ** by);
    $k('h-lc').textContent = bx.toFixed(3);
    $k('h-lg').textContent = by.toFixed(3);
    $k('h-acc').textContent = txt;
    // Cost comparison
    $k('c-evals').textContent = swarm.evals.toLocaleString();
    $k('c-formula').textContent = cfg.formula ? cfg.formula(swarm, n, it) : `(${n} ${cfg.agents} × ${it + 1} = initial + ${it} iterations)`;
    const ratio = swarm.evals / GRID_EVALS;
    $k('c-bar-ff').style.width = Math.min(100, ratio * 100) + '%';
    $k('c-pct').textContent = (ratio * 100).toFixed(ratio < 0.1 ? 1 : 0) + ' %';
    const reachEl = $k('c-reach');
    reachEl.classList.toggle('ok', !!reached);
    reachEl.textContent = reached
      ? `✓ Within 0.2 % of the grid optimum at iteration ${reached.iter}, after only ${reached.evals.toLocaleString()} evaluations — ${(reached.evals / GRID_EVALS * 100).toFixed(1)} % of grid search's cost.`
      : 'Not yet within 0.2 % of the grid-search optimum.';
    $k('hud').innerHTML = `<b>${n}</b> ${cfg.agents} · iteration <b>${it}</b> · <b>${swarm.evals.toLocaleString()}</b> evaluations`;
  }

  if (!hasPlotly) {
    plotDiv.innerHTML = '<div class="plot-fallback">Plotly.js could not be loaded (are you offline?).<br>The algorithm, stats and convergence chart still work.</div>';
  }

  rebuild();

  return {
    params,
    runner,
    step: () => runner.step(),
    reset,
    onShow() {
      shown = true; plotDirty = true;
      chart.resize();
      if (hasPlotly && plotMode) Plotly.Plots.resize(plotDiv);
    },
    onTheme() { chart.retheme(); plotDirty = true; },
    frame(now) { renderPlot(now); updateUI(); chart.draw(); },
  };
}

const svmApp = makeSvmApp({
  key: 'svm', file: 'firefly', Name: 'Firefly', Agent: 'Firefly', agents: 'fireflies', Swarm: SvmFireflySwarm,
  params: { alpha: 0.1, beta0: 1, gammaFF: 0.5, n: 20, damp: false },
  color: '#38bdf8', fill: 'rgba(56,189,248,.14)', scale: 'firefly', halo3d: '#fef9c3', halo2d: 'rgba(254,249,195,0.28)',
  sliders: (host, params, { setCtl, setN }) => ({
    alpha: makeSlider(host, { sym: 'α', label: 'Randomness', min: 0, max: 0.5, step: 0.01, value: params.alpha,
      tip: 'α — random step size as a fraction of each axis range (6 decades). Keeps exploration alive; 0 = pure attraction.', fmt: v => v.toFixed(2) },
      v => { params.alpha = v; setCtl(v); }),
    beta0: makeSlider(host, { sym: 'β₀', label: 'Attractiveness', min: 0, max: 2, step: 0.05, value: params.beta0,
      tip: 'β₀ — attraction at distance 0: the fraction of the gap a firefly closes toward a better one when they are close.', fmt: v => v.toFixed(2) },
      v => { params.beta0 = v; }),
    gammaFF: makeSlider(host, { sym: 'γ<sub>ff</sub>', label: 'Light absorption', min: 0.01, max: 3, step: 0.01, value: params.gammaFF,
      tip: 'γ_ff — firefly light absorption (NOT the SVM γ). β = β₀·e^(−γ_ff·r²) with r in log-parameter space. Large γ_ff ⇒ sub-swarms around different good regions.', fmt: v => v.toFixed(2) },
      v => { params.gammaFF = v; }),
    n: makeSlider(host, { sym: 'n', label: 'Number of fireflies', min: 5, max: 60, step: 1, value: params.n,
      tip: 'n — swarm size. Applies immediately, even mid-run: extra fireflies are removed, new ones appear at random spots.' }, setN),
  }),
});

const svmpApp = makeSvmApp({
  key: 'svmp', file: 'pso', Name: 'PSO', Agent: 'Particle', agents: 'particles', Swarm: SvmParticleSwarm,
  params: { w: 0.9, c1: 1.5, c2: 1.5, n: 20, damp: true },
  color: '#fb7185', fill: 'rgba(251,113,133,.14)', scale: 'particle', halo3d: '#fecdd3', halo2d: 'rgba(254,205,211,0.28)',
  sliders: (host, params, { setCtl, setN }) => ({
    w: makeSlider(host, { sym: 'w', label: 'Inertia weight', min: 0, max: 1.2, step: 0.01, value: params.w,
      tip: 'w — share of its previous velocity a particle keeps. Large w ⇒ wide exploration of (C, γ); small w ⇒ the swarm settles quickly. w > 1 makes it diverge.', fmt: v => v.toFixed(2) },
      v => { params.w = v; setCtl(v); }),
    c1: makeSlider(host, { sym: 'c₁', label: 'Cognitive pull', min: 0, max: 3, step: 0.05, value: params.c1,
      tip: 'c₁ — pull toward the particle’s OWN best (C, γ). High c₁ ⇒ independent explorers.', fmt: v => v.toFixed(2) },
      v => { params.c1 = v; }),
    c2: makeSlider(host, { sym: 'c₂', label: 'Social pull', min: 0, max: 3, step: 0.05, value: params.c2,
      tip: 'c₂ — pull toward the best (C, γ) the whole swarm has found. High c₂ ⇒ fast collapse onto it.', fmt: v => v.toFixed(2) },
      v => { params.c2 = v; }),
    n: makeSlider(host, { sym: 'n', label: 'Number of particles', min: 5, max: 60, step: 1, value: params.n,
      tip: 'n — swarm size. Applies immediately, even mid-run: extra particles are removed, new ones appear at random spots.' }, setN),
  }),
});

const svmsApp = makeSvmApp({
  key: 'svms', file: 'social-spider', Name: 'Social Spider', Agent: 'Spider', agents: 'spiders', Swarm: SvmSocialSpider,
  params: { pf: 0.7, delta: 1, n: 20, damp: false },
  color: '#f59e0b', fill: 'rgba(245,158,11,.14)', scale: 'spider', halo3d: '#fde68a', halo2d: 'rgba(253,230,138,0.28)',
  formula: (s, n, it) => `(${n} spiders × ${it + 1} = initial + ${it} iterations, + ${s.offspring} offspring from mating)`,
  sliders: (host, params, { setCtl, setN }) => ({
    pf: makeSlider(host, { sym: 'PF', label: 'Attraction probability', min: 0, max: 1, step: 0.05, value: params.pf,
      tip: 'PF — chance that a female moves TOWARD the vibrations of better spiders; otherwise she is pushed away (repulsion keeps the colony exploring).', fmt: v => v.toFixed(2) },
      v => { params.pf = v; }),
    delta: makeSlider(host, { sym: 'δ', label: 'Random step', min: 0, max: 2, step: 0.05, value: params.delta,
      tip: 'δ — size of the random step added to every female and dominant male, in decades of C and γ (each step is δ·rand·(rand − ½)). 0 = no random walk.', fmt: v => v.toFixed(2) },
      v => { params.delta = v; setCtl(v); }),
    n: makeSlider(host, { sym: 'n', label: 'Number of spiders', min: 5, max: 60, step: 1, value: params.n,
      tip: 'n — colony size (65–90 % females). Applies immediately, even mid-run: extra spiders are removed, new ones appear at random spots.' }, setN),
  }),
});

/* =========================================================================
   8a. SVM 3-D: FIREFLY + SOCIAL SPIDER on one surface, live, same start, equal evaluations
   Each tick advances whichever swarm has used fewer CV evaluations (both when tied), so the two
   stay within one iteration of each other in cost even though Social Spider's offspring make its
   iterations uneven. Both stop at the evaluation budget (Social Spider exactly, Firefly in steps of n).
   ========================================================================= */
function makeSvmDuoApp() {
  const K = 'svm3d';
  const $k = id => $('#' + K + '-' + id);
  if (!SVM_SURF) {
    $('#panel-' + K).innerHTML = '<div class="card data-missing"><h2>svm_surface.json was not found</h2><p>Run <code>python precompute_svm_surface.py</code>, copy the JSON into <code>src/data/</code> and reload.</p></div>';
    return { runner: { state: 'ready', tick() {}, pause() {}, toggle() {} }, step() {}, reset() {}, onShow() {}, frame() {} };
  }
  const surface = SVM_SURF, GRID = SVM_DATA.best, GRID_EVALS = SVM_DATA.n_evaluations || surface.nx * surface.ny;
  const REACH_TOL = 0.002, BG = '#060a14';
  const plotDiv = $k('plot');
  const hasPlotly = typeof window.Plotly !== 'undefined';
  const pct = v => (v * 100).toFixed(2) + ' %';
  const fmtSci = v => (v >= 0.01 && v < 1e4) ? String(+v.toPrecision(4)) : v.toExponential(2).replace('e+', 'e');

  const A = {
    ff: { name: 'Firefly', agent: 'Firefly', Swarm: SvmFireflySwarm, color: '#38bdf8', trail: 'rgba(56,189,248,0.55)', link: 'rgba(56,189,248,0.3)',
          symbol: 'circle', emoji: '🪲', params: { alpha: 0.1, beta0: 1, gammaFF: 0.5, damp: false } },
    sso: { name: 'Social Spider', agent: 'Spider', Swarm: SvmSocialSpider, color: '#f59e0b', trail: 'rgba(245,158,11,0.55)', link: 'rgba(245,158,11,0.3)',
           symbol: 'diamond', emoji: '🕷️', params: { pf: 0.7, delta: 1, damp: false } },
  };
  const KEYS = ['ff', 'sso'];
  const run = { n: 20, budget: 620 };
  const view = { mode: '3d', links: false, trails: true, show: { ff: true, sso: true } };
  const randomUnit = n => Array.from({ length: n }, () => [Math.random(), Math.random()]);
  let unitInit = randomUnit(run.n);
  const S = {};                                   // live swarms
  const glide = { ff: null, sso: null };
  const hist = { ff: [], sso: [], grid: [] }, xEvals = [];
  const reached = { ff: null, sso: null };
  let plotDirty = true, plotBusy = false, lastPlot = 0, plotMode = null, shown = false, uiDirty = true, finished = false;

  const Zerr = surface.A.map(row => row.map(a => (1 - a) * 100));
  let zmin = Infinity, zmax = -Infinity;
  for (const row of Zerr) for (const v of row) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  const surfHover = 'log₁₀C = %{x:.2f}<br>log₁₀γ = %{y:.2f}<br>CV error = %{z:.2f} %<extra></extra>';

  const chart = new LineChart($k('chart'), $k('chart-legend'), [
    { key: 'ff', label: 'Firefly', color: A.ff.color, width: 2.4 },
    { key: 'sso', label: 'Social Spider', color: A.sso.color, width: 2.4 },
    { key: 'grid', label: 'Grid-search optimum', color: '#f472b6', width: 1.6, dash: [7, 5] },
  ], { xName: 'Evaluations', xVal: i => xEvals[i] ?? (xEvals.length ? xEvals[xEvals.length - 1] : run.n) + (i - xEvals.length + 1) * run.n, emptyText: 'Press Play or Step — both swarms are plotted against CV evaluations used' });

  const runner = new Runner(stepOnce, state => { playback.setRunning(state === 'running'); setStatusPill($k('status'), state); });
  const glideMs = () => (runner.state === 'running' ? runner.interval * 0.85 : FF_STEP_GLIDE_MS);
  for (const k of KEYS) glide[k] = new Glide(glideMs);

  function stepOnce() {
    if (finished) return 'finished';
    const now = performance.now();
    const ef = S.ff.evals, es = S.sso.evals;
    const go = { ff: ef <= es && ef < run.budget, sso: es <= ef && es < run.budget };
    if (!go.ff && !go.sso) go[ef < run.budget ? 'ff' : 'sso'] = true;      // the other one is already at the budget
    for (const k of KEYS) {
      if (!go[k] || S[k].evals >= run.budget) continue;
      glide[k].begin(S[k].x, now);
      S[k].step(A[k].params, run.budget);
      if (!reached[k] && GRID.accuracy - (1 - S[k].bestErr) <= REACH_TOL) {
        reached[k] = S[k].evals;
        toast(`${A[k].name} within 0.2 %`, `${A[k].name} reached ${pct(1 - S[k].bestErr)} CV accuracy after ${S[k].evals} evaluations.`, A[k].color);
      }
    }
    hist.ff.push((1 - S.ff.bestErr) * 100); hist.sso.push((1 - S.sso.bestErr) * 100); hist.grid.push(GRID.accuracy * 100);
    xEvals.push(Math.max(S.ff.evals, S.sso.evals));
    chart.invalidate();
    plotDirty = uiDirty = true;
    if (S.ff.evals >= run.budget && S.sso.evals >= run.budget) {
      finished = true;
      const d = (S.sso.bestErr - S.ff.bestErr) * 100;
      const msg = Math.abs(d) < 1e-6 ? `Tie at ${pct(1 - S.ff.bestErr)}.`
        : `${d < 0 ? 'Social Spider' : 'Firefly'} ahead by ${Math.abs(d).toFixed(3)} pp (${pct(1 - S.ff.bestErr)} vs ${pct(1 - S.sso.bestErr)}, Firefly vs Social Spider).`;
      toast(`Budget of ${run.budget} evaluations used`, msg, '#f472b6');
      return 'finished';
    }
  }

  function rebuild() {
    for (const k of KEYS) { S[k] = new A[k].Swarm(unitInit, surface, A[k].params); glide[k].clear(); reached[k] = null; }
    for (const k in hist) hist[k].length = 0;
    xEvals.length = 0;
    finished = false;
    runner.reset();
    chart.setData(hist);
    plotDirty = uiDirty = true;
  }
  function reset() {
    if (unitInit.length !== run.n) { unitInit = unitInit.slice(0, run.n); while (unitInit.length < run.n) unitInit.push([Math.random(), Math.random()]); }
    rebuild();
  }

  // ---- Controls
  const playback = mountPlayback($k('playback'), {
    speed: 2, newLabel: 'New instance (random shared start)',
    onToggle: () => { if (finished) rebuild(); runner.toggle(); },
    onStep: () => runner.step(),
    onReset: () => reset(),
    onNew: () => { unitInit = randomUnit(run.n); rebuild(); },
    onSpeed: v => { runner.speed = v; },
  });
  runner.speed = 2;
  const fp = A.ff.params, sp = A.sso.params;
  const ffHost = $k('ff-params'), ssoHost = $k('sso-params'), runHost = $k('run-params');
  makeSlider(ffHost, { sym: 'α', label: 'Randomness', min: 0, max: 0.5, step: 0.01, value: fp.alpha, fmt: v => v.toFixed(2),
    tip: 'α — Firefly random step as a fraction of each axis range.' }, v => { fp.alpha = v; S.ff.ctl = v; });
  makeSlider(ffHost, { sym: 'β₀', label: 'Attractiveness', min: 0, max: 2, step: 0.05, value: fp.beta0, fmt: v => v.toFixed(2),
    tip: 'β₀ — attraction at distance 0.' }, v => { fp.beta0 = v; });
  makeSlider(ffHost, { sym: 'γ<sub>ff</sub>', label: 'Light absorption', min: 0.01, max: 3, step: 0.01, value: fp.gammaFF, fmt: v => v.toFixed(2),
    tip: 'γ_ff — how fast firefly attraction fades with distance (not the SVM γ).' }, v => { fp.gammaFF = v; });
  makeSlider(ssoHost, { sym: 'PF', label: 'Attraction probability', min: 0, max: 1, step: 0.05, value: sp.pf, fmt: v => v.toFixed(2),
    tip: 'PF — chance a female moves toward better spiders instead of away.' }, v => { sp.pf = v; });
  makeSlider(ssoHost, { sym: 'δ', label: 'Random step', min: 0, max: 2, step: 0.05, value: sp.delta, fmt: v => v.toFixed(2),
    tip: 'δ — Social Spider random step, in decades of C and γ.' }, v => { sp.delta = v; S.sso.ctl = v; });
  const nSl = makeSlider(runHost, { sym: 'n', label: 'Agents per swarm', min: 5, max: 60, step: 1, value: run.n,
    tip: 'n — fireflies and spiders in each swarm (both start from the same n points). Applies on Reset.' }, v => { run.n = v; nSl.setPending(v !== S.ff.x.length); });
  makeSlider(runHost, { sym: 'B', label: 'Evaluation budget', min: 100, max: 2000, step: 20, value: run.budget,
    tip: 'Both swarms stop after this many CV evaluations (Social Spider’s offspring included).' },
    v => { run.budget = v; if (finished && (S.ff.evals < v || S.sso.evals < v)) { finished = false; runner.reset(); } uiDirty = true; });
  $k('damp-ff').addEventListener('change', e => { fp.damp = e.target.checked; });
  $k('damp-sso').addEventListener('change', e => { sp.damp = e.target.checked; });
  $k('links').addEventListener('change', e => { view.links = e.target.checked; plotDirty = true; });
  $k('trails').addEventListener('change', e => { view.trails = e.target.checked; plotDirty = true; });
  $k('show-ff').addEventListener('change', e => { view.show.ff = e.target.checked; plotDirty = true; });
  $k('show-sso').addEventListener('change', e => { view.show.sso = e.target.checked; plotDirty = true; });
  $k('mode').addEventListener('click', e => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === view.mode) return;
    view.mode = b.dataset.mode;
    $k('mode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    $k('sub').textContent = view.mode === '3d' ? 'Drag to rotate, scroll to zoom — even while running.' : 'Drag to zoom into a region, double-click to zoom out.';
    plotDirty = true;
  });
  $k('png').addEventListener('click', () => {
    if (hasPlotly) Plotly.downloadImage(plotDiv, { format: 'png', filename: 'svm-firefly-vs-social-spider-' + view.mode, width: plotDiv.clientWidth * 2, height: plotDiv.clientHeight * 2 });
  });
  $k('csv').addEventListener('click', () => {
    if (!hist.ff.length) return toast('Nothing to export yet', 'Run at least one step first.', A.sso.color);
    downloadCSV('svm-firefly-vs-social-spider-race.csv', ['step', 'evaluations', 'firefly_best_pct', 'social_spider_best_pct', 'grid_optimum_pct'],
      hist.ff.map((v, i) => [i + 1, xEvals[i], v.toFixed(4), hist.sso[i].toFixed(4), hist.grid[i].toFixed(4)]));
  });
  $k('g-c').textContent = fmtSci(GRID.C); $k('g-g').textContent = fmtSci(GRID.gamma); $k('g-acc').textContent = pct(GRID.accuracy);

  // ---- Plot
  function segs(pairsFn, zFn) {
    const x = [], y = [], z = [];
    pairsFn((a, b) => { x.push(a[0], b[0], null); y.push(a[1], b[1], null); if (zFn) z.push(zFn(a), zFn(b), null); });
    return { x, y, z };
  }
  // ---- Emoji overlay for the 3-D view: one absolutely positioned <span> per agent, re-projected every frame.
  const EMOJI_FONT = 'Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif';
  let emojiPts = [];                               // [x, y, z, emoji] in data units, filled by buildTraces
  const overlay = document.createElement('div');
  overlay.className = 'emoji-layer';
  $k('wrap').appendChild(overlay);
  const spans = [];
  function drawEmojiOverlay() {
    const sc = view.mode === '3d' && plotDiv._fullLayout?.scene?._scene;
    const cp = sc?.glplot?.cameraParams;
    if (!cp || !emojiPts.length) { overlay.style.display = 'none'; return; }
    overlay.style.display = '';
    const ds = sc.dataScale, W = plotDiv.clientWidth, H = plotDiv.clientHeight;
    const mul = (m, v) => [0, 1, 2, 3].map(r => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3]);  // column-major 4×4
    while (spans.length < emojiPts.length) { const e = document.createElement('span'); overlay.appendChild(e); spans.push(e); }
    spans.forEach((e, i) => {
      const q = emojiPts[i];
      if (!q) { e.style.display = 'none'; return; }
      const c = mul(cp.projection, mul(cp.view, mul(cp.model, [q[0] * ds[0], q[1] * ds[1], q[2] * ds[2], 1])));
      if (c[3] <= 0) { e.style.display = 'none'; return; }
      const px = (c[0] / c[3] + 1) / 2 * W, py = (1 - c[1] / c[3]) / 2 * H;
      e.style.display = px < -20 || py < -20 || px > W + 20 || py > H + 20 ? 'none' : '';
      e.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;
      if (e.textContent !== q[3]) e.textContent = q[3];
    });
  }

  function buildTraces(now) {
    const traces = [], is3d = view.mode === '3d';
    emojiPts = [];
    const zOff = (zmax - zmin) * 0.045, zOf = p => surface.error(p[0], p[1]) * 100 + zOff;
    if (is3d) traces.push({ type: 'surface', uid: 'surf', x: surface.xs, y: surface.ys, z: Zerr, colorscale: cscale('surface'), showscale: false, opacity: 0.82,
      lighting: { ambient: 0.65, diffuse: 0.55, specular: 0.25, roughness: 0.55, fresnel: 0.2 }, contours: { z: { show: false } }, hovertemplate: surfHover });
    else traces.push({ type: 'contour', uid: 'surf2d', x: surface.xs, y: surface.ys, z: Zerr, colorscale: cscale('surface'), showscale: false,
      contours: { coloring: 'heatmap' }, ncontours: 24, line: { width: 0.6, color: C('rgba(255,255,255,0.15)') }, hovertemplate: surfHover });
    const T = is3d ? 'scatter3d' : 'scatter';
    for (const k of KEYS) {
      if (!view.show[k]) continue;
      const s = S[k], a = A[k], X = glide[k].positions(s.x, now), E = s.err;
      const xs = X.map(p => p[0]), ys = X.map(p => p[1]), zs = is3d ? X.map(zOf) : undefined;
      const z3 = zFn => (is3d ? zFn : undefined);
      if (view.trails) traces.push({ type: T, uid: k + '-trail', mode: 'lines', hoverinfo: 'skip', line: { color: a.trail, width: is3d ? 3 : 1.5 },
        ...segs(cb => s.trails.forEach((tr, i) => { for (let j = 1; j < tr.length; j++) cb(tr[j - 1], j === tr.length - 1 ? X[i] : tr[j]); }), z3(zOf)) });
      if (view.links) traces.push({ type: T, uid: k + '-link', mode: 'lines', hoverinfo: 'skip', line: { color: a.link, width: is3d ? 2 : 1 },
        ...segs(cb => s.forEachSegment(X, cb), z3(zOf)) });
      const custom = X.map((p, i) => [10 ** p[0], 10 ** p[1], (1 - E[i]) * 100, i + 1]);
      // Each agent is its emoji on a soft disc in the algorithm's colour (the disc keeps the dark 🕷️ visible on the dark theme).
      // 2-D: Plotly draws the emoji as SVG text. 3-D: WebGL text cannot draw colour emoji, so the disc is the trace and the emoji
      // is an HTML overlay projected through the scene camera (see drawEmojiOverlay).
      if (is3d) X.forEach((p, i) => emojiPts.push([p[0], p[1], zs[i], a.emoji]));
      traces.push({ type: T, uid: k + '-pts', mode: is3d ? 'markers' : 'markers+text', x: xs, y: ys, ...(is3d ? { z: zs } : {}), customdata: custom,
        ...(is3d ? {} : { text: X.map(() => a.emoji), textposition: 'middle center', textfont: { size: 20, family: EMOJI_FONT } }),
        hovertemplate: `${a.agent} #%{customdata[3]}<br>C = %{customdata[0]:.4g}, γ = %{customdata[1]:.4g}<br>CV accuracy = %{customdata[2]:.2f} %<extra>${a.name}</extra>`,
        marker: { symbol: 'circle', size: is3d ? 15 : 26, color: C(a.color), opacity: 0.45, line: { width: 0 } } });
      const [bx, by] = s.bestPos;
      traces.push({ type: T, uid: k + '-best', mode: 'markers', x: [bx], y: [by], ...(is3d ? { z: [zOf(s.bestPos) + zOff] } : {}),
        hovertemplate: `${a.name} best so far<br>C = ${fmtSci(10 ** bx)}, γ = ${fmtSci(10 ** by)}<br>CV accuracy = ${pct(1 - s.bestErr)}<extra></extra>`,
        marker: { symbol: is3d ? (k === 'ff' ? 'circle-open' : 'diamond-open') : (k === 'ff' ? 'circle-open' : 'diamond-open'), size: is3d ? 14 : 22, color: C(a.color), line: { color: C(a.color), width: 3 } } });
    }
    const star = `Grid-search best (${GRID_EVALS} evaluations)<br>C = ${fmtSci(GRID.C)}, γ = ${fmtSci(GRID.gamma)}<br>CV accuracy = ${pct(GRID.accuracy)}<extra></extra>`;
    if (is3d) traces.push({ type: 'scatter3d', uid: 'opt', mode: 'markers+text', x: [GRID.log_c], y: [GRID.log_gamma], z: [(1 - GRID.accuracy) * 100 + zOff * 2.5],
      text: ['★ grid-search best'], textposition: 'top center', textfont: { color: C('#fbcfe8'), size: 12 },
      marker: { symbol: 'cross', size: 6, color: C('#f472b6') }, hovertemplate: star });
    else traces.push({ type: 'scatter', uid: 'opt', mode: 'markers', x: [GRID.log_c], y: [GRID.log_gamma],
      marker: { symbol: 'star', size: 20, color: C('#f472b6'), line: { color: '#fff', width: 1.2 } }, hovertemplate: star });
    return traces;
  }
  function buildLayout() {
    const axis = title => ({ title: { text: title }, color: C('#8b9ab4'), gridcolor: C('rgba(148,163,184,0.14)'), zerolinecolor: C('rgba(148,163,184,0.25)'),
      backgroundcolor: C(BG), showbackground: true, showspikes: false });
    const base = { paper_bgcolor: C(BG), plot_bgcolor: C(BG), showlegend: false, font: { family: 'Inter, system-ui, sans-serif', color: C('#8b9ab4'), size: 11 },
      hoverlabel: { bgcolor: C('#0b1222'), bordercolor: C('#334155'), font: { color: C('#e2e8f0'), family: 'Inter' } } };
    const xr = [surface.xlo, surface.xhi], yr = [surface.ylo, surface.yhi];
    if (view.mode === '3d') return { ...base, margin: { l: 0, r: 0, t: 0, b: 0 }, uirevision: K + '-3d',
      scene: { xaxis: { ...axis('log₁₀ C'), range: xr }, yaxis: { ...axis('log₁₀ γ (SVM)'), range: yr }, zaxis: axis('CV error (%)'),
        aspectmode: 'manual', aspectratio: { x: 1, y: 1, z: 0.62 }, camera: { eye: { x: -1.25, y: -1.25, z: 0.85 }, center: { x: 0, y: 0, z: -0.12 } } } };
    return { ...base, margin: { l: 56, r: 18, t: 18, b: 46 }, uirevision: K + '-2d', hovermode: 'closest',
      xaxis: { ...axis('log₁₀ C'), range: xr, zeroline: false, constrain: 'domain' },
      yaxis: { ...axis('log₁₀ γ (SVM)'), range: yr, zeroline: false, scaleanchor: 'x', scaleratio: 1, constrain: 'domain' } };
  }
  const PLOT_CONFIG = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['toImage', 'resetCameraLastSave3d'] };
  function renderPlot(now) {
    if (glide.ff.active || glide.sso.active) plotDirty = true;
    if (!hasPlotly || !shown || !plotDirty || plotBusy) return;
    if (runner.state === 'running' && now - lastPlot < 40) return;
    plotDirty = false; plotBusy = true; lastPlot = now;
    let p;
    if (plotMode !== view.mode) { Plotly.purge(plotDiv); p = Plotly.newPlot(plotDiv, buildTraces(now), buildLayout(), PLOT_CONFIG); plotMode = view.mode; }
    else p = Plotly.react(plotDiv, buildTraces(now), buildLayout(), PLOT_CONFIG);
    Promise.resolve(p).catch(err => console.error(err)).finally(() => { plotBusy = false; });
  }

  // ---- Stats
  const spread = X => { const n = X.length, cx = X.reduce((a, p) => a + p[0], 0) / n, cy = X.reduce((a, p) => a + p[1], 0) / n;
    return X.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cy), 0) / n; };
  function updateUI() {
    if (!uiDirty) return;
    uiDirty = false;
    for (const k of KEYS) {
      const s = S[k], acc = 1 - s.bestErr, gap = Math.max(0, GRID.accuracy - acc), [bx, by] = s.bestPos;
      $k(k + '-acc').textContent = pct(acc);
      $k(k + '-evals').textContent = `${s.evals} / ${run.budget}`;
      $k(k + '-iter').textContent = s.iter;
      const g = $k(k + '-gap'); g.textContent = gap * 100 < 0.005 ? '0.00 %' : '−' + (gap * 100).toFixed(2) + ' %'; g.style.color = gap <= REACH_TOL ? '#86efac' : '';
      $k(k + '-spread').textContent = spread(s.x).toFixed(2);
      $k(k + '-reach').textContent = reached[k] ? reached[k] + ' evals' : '—';
      $k(k + '-bar').style.width = Math.min(100, s.evals / run.budget * 100) + '%';
      $k('h-' + k + '-c').textContent = fmtSci(10 ** bx); $k('h-' + k + '-g').textContent = fmtSci(10 ** by); $k('h-' + k + '-acc').textContent = pct(acc);
    }
    $k('sso-off').textContent = S.sso.offspring;
    const d = (S.ff.bestErr - S.sso.bestErr) * 100, lead = $k('lead');
    lead.className = 'duo-lead ' + (Math.abs(d) < 1e-6 ? 'tie' : d > 0 ? 'sso' : 'ff');
    lead.innerHTML = !hist.ff.length ? 'Both swarms start from the same points. Press <b>Play</b>.'
      : Math.abs(d) < 1e-6 ? `<b>Level</b> at ${pct(1 - S.ff.bestErr)}`
      : `<b>${d > 0 ? 'Social Spider' : 'Firefly'}</b> ahead by ${Math.abs(d).toFixed(3)} pp` + (finished ? ' — budget used' : '');
    $k('hud').innerHTML = `${A.ff.emoji} Firefly <b>${S.ff.evals}</b> · ${A.sso.emoji} Social Spider <b>${S.sso.evals}</b> evaluations of ${run.budget}`;
  }

  if (!hasPlotly) plotDiv.innerHTML = '<div class="plot-fallback">Plotly.js could not be loaded.</div>';
  rebuild();
  return {
    runner,
    step: () => { if (finished) rebuild(); runner.step(); },
    reset,
    onShow() { shown = true; plotDirty = true; chart.resize(); if (hasPlotly && plotMode) Plotly.Plots.resize(plotDiv); },
    onTheme() { chart.retheme(); plotDirty = uiDirty = true; },
    frame(now) { renderPlot(now); drawEmojiOverlay(); updateUI(); chart.draw(); },
  };
}
const svmDuoApp = makeSvmDuoApp();

/* =========================================================================
   8b. SVM TUNING: FIREFLY vs PSO / FIREFLY vs SOCIAL SPIDER — paired batch benchmark on the CV surface
   ========================================================================= */
/** Wilcoxon signed-rank test for paired samples (two-sided, normal approximation, zero differences dropped, tie-corrected). */
function signedRank(a, b) {
  const d = a.map((v, i) => v - b[i]).filter(v => Math.abs(v) > 1e-12);
  const n = d.length;
  if (!n) return { W: 0, z: 0, p: 1, n };
  const s = d.map(v => [Math.abs(v), v > 0]).sort((p, q) => p[0] - q[0]);
  let W = 0, tie = 0;
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && Math.abs(s[j + 1][0] - s[i][0]) < 1e-12) j++;
    const r = (i + j) / 2 + 1, t = j - i + 1;
    for (let k = i; k <= j; k++) if (s[k][1]) W += r;
    tie += t * t * t - t;
    i = j + 1;
  }
  const mu = n * (n + 1) / 4, sd = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24 - tie / 48);
  if (!(sd > 0)) return { W, z: 0, p: 1, n };
  const z = (W - mu) / sd;
  return { W, z, p: Math.min(1, 2 * (1 - normCdf(Math.abs(z)))), n };
}
const fmtP = p => (p < 1e-4 ? 'p < 0.0001' : 'p = ' + p.toFixed(4));

/** Paired batch benchmark "Firefly vs <B>" on the CV surface. cfg = { key, b: { k, name, Swarm, app, color, fill, symbol, desc, damp } }.
 *  Used twice: SVM: Firefly vs PSO (key svmcmp) and SVM: Firefly vs Social Spider (key svmsso). */
function makeSvmCmpApp(cfg) {
  const K = cfg.key, Bc = cfg.b, bk = Bc.k;
  const $k = id => $('#' + K + '-' + id);
  if (!SVM_SURF) {
    $('#panel-' + K).innerHTML = '<div class="card data-missing"><h2>svm_surface.json was not found</h2><p>Run <code>python precompute_svm_surface.py</code>, copy the JSON into <code>src/data/</code> and reload.</p></div>';
    return { runner: { state: 'ready', tick() {}, pause() {}, toggle() {} }, step() {}, reset() {}, onShow() {}, frame() {} };
  }
  const surface = SVM_SURF, GRID = SVM_DATA.best, GRID_EVALS = SVM_DATA.n_evaluations || surface.nx * surface.ny;
  const TOL = 0.002, STRICT = 0.0005, CP = 50;
  const hasPlotly = typeof window.Plotly !== 'undefined';
  const BG = '#060a14';
  const name = { ff: 'Firefly', [bk]: Bc.name };
  const params = { runs: 50, budget: 620 };
  const emptyNote = `<div class="empty-note">Press <b>Run benchmark</b> to tune the SVM with Firefly and ${Bc.name} side by side.</div>`;
  let results = null, running = false, runToken = 0, shown = false, plotDirty = true;
  const curves = { ffMean: [], ffMed: [], bMean: [], bMed: [], grid: [] };
  const budgetOf = () => (results ? results.budget : params.budget);

  const chart = new LineChart($k('chart'), $k('chart-legend'), [
    { key: 'ffMean', label: 'Firefly mean', color: '#a3e635', width: 2.4, fill: 'rgba(163,230,53,.10)' },
    { key: 'ffMed', label: 'Firefly median', color: '#a3e635', width: 1.4, dash: [4, 4], hidden: true },
    { key: 'bMean', label: `${Bc.name} mean`, color: Bc.color, width: 2.4, fill: Bc.fill },
    { key: 'bMed', label: `${Bc.name} median`, color: Bc.color, width: 1.4, dash: [4, 4], hidden: true },
    { key: 'grid', label: 'Grid-search optimum', color: '#f472b6', width: 1.6, dash: [7, 5] },
  ], { xName: 'Evaluations', xVal: i => Math.round((i + 1) * budgetOf() / CP),
       emptyText: 'Press Run benchmark — mean best CV accuracy of both algorithms will be plotted here' });
  chart.setData(curves);

  const host = $k('params');
  makeSlider(host, { label: 'Independent runs', min: 10, max: 200, step: 10, value: params.runs,
    tip: `How many paired runs: in each, Firefly and ${Bc.name} start from the same random (C, γ) positions.` },
    v => { params.runs = v; });
  makeSlider(host, { label: 'Evaluation budget per run', min: 100, max: 3000, step: 20, value: params.budget,
    tip: 'CV evaluations each algorithm may use per run (one evaluation = one 5-fold CV = 5 SVM fits). Grid search used 3,600.',
    fmt: v => v.toLocaleString() }, v => { params.budget = v; renderSettings(); });

  function renderSettings() {
    const f = svmApp.params, p = Bc.app.params;
    const its = q => `${Math.max(0, Math.floor((params.budget - q.n) / q.n))} iterations`;
    $k('settings').innerHTML = `
      <span class="h ff">Firefly</span><span>n = ${f.n} · ${its(f)}</span>
      <span></span><span>α = ${f.alpha}, β₀ = ${f.beta0}, γ<sub>ff</sub> = ${f.gammaFF}${f.damp ? ', α damped' : ''}</span>
      <span class="h ${bk}">${Bc.name}</span><span>n = ${p.n} · ${Bc.Swarm.exactBudget ? 'stops at the budget' : its(p)}</span>
      <span></span><span>${Bc.desc(p)}</span>`;
  }

  /** One complete run of one algorithm under the evaluation budget. */
  function runOne(Swarm, unit, p, budget) {
    const t0 = performance.now();
    const s = new Swarm(unit, surface, p), n = s.x.length, curve = [];
    let next = 1, reach = null, reachStrict = null;
    const check = () => {
      const acc = 1 - s.bestErr;
      if (reach == null && GRID.accuracy - acc <= TOL) reach = s.evals;
      if (reachStrict == null && GRID.accuracy - acc <= STRICT) reachStrict = s.evals;
      while (next <= CP && s.evals >= next * budget / CP) { curve.push(acc * 100); next++; }
    };
    check();
    if (Swarm.exactBudget) while (s.evals < budget) { s.step(p, budget); check(); }
    else while (s.evals + n <= budget) { s.step(p); check(); }
    while (curve.length < CP) curve.push((1 - s.bestErr) * 100);
    const [bx, by] = s.bestPos;
    const spread = s.x.reduce((a, q) => a + Math.hypot(q[0] - bx, q[1] - by), 0) / n;
    return { acc: 1 - s.bestErr, gap: Math.max(0, GRID.accuracy - (1 - s.bestErr)), pos: s.bestPos, reach, reachStrict,
      iters: s.iter, evals: s.evals, spread, ms: performance.now() - t0, curve };
  }

  function start() {
    if (running) return;
    running = true;
    const token = ++runToken, runs = params.runs, budget = params.budget;
    const pf = { ...svmApp.params }, pp = { ...Bc.app.params };   // snapshot: sliders moved mid-run do not change the experiment
    results = { runs, budget, pf, pp, ff: [], [bk]: [] };
    renderSettings();
    $k('run').disabled = true;
    setStatusPill($k('status'), 'running');
    let r = 0;
    const tick = () => {
      if (token !== runToken) return;
      const t0 = performance.now();
      while (r < runs && performance.now() - t0 < 30) {
        const unit = Array.from({ length: Math.max(pf.n, pp.n) }, () => [Math.random(), Math.random()]);  // same start for both
        results.ff.push(runOne(SvmFireflySwarm, unit.slice(0, pf.n), pf, budget));
        results[bk].push(runOne(Bc.Swarm, unit.slice(0, pp.n), pp, budget));
        r++;
      }
      $k('progress').style.width = (100 * r / runs) + '%';
      $k('progress-text').textContent = `Run ${r} / ${runs} · ${budget.toLocaleString()} CV evaluations per run per algorithm`;
      updateCurves();
      plotDirty = true;
      if (r < runs) return setTimeout(tick, 0);
      running = false;
      $k('run').disabled = false;
      setStatusPill($k('status'), 'finished');
      renderResults();
      toast('SVM benchmark finished', `${runs} paired runs of Firefly and ${Bc.name} tuning C and γ. See the verdict for accuracy and speed.`, '#38bdf8');
    };
    tick();
  }

  function updateCurves() {
    for (const [alg, mk, dk] of [['ff', 'ffMean', 'ffMed'], [bk, 'bMean', 'bMed']]) {
      const rs = results[alg];
      curves[mk] = []; curves[dk] = [];
      if (!rs.length) continue;
      for (let k = 0; k < CP; k++) {
        const col = rs.map(x => x.curve[k]);
        curves[mk].push(mean(col)); curves[dk].push(median(col));
      }
    }
    curves.grid = curves.ffMean.length ? curves.ffMean.map(() => GRID.accuracy * 100) : [];
    chart.setData(curves);
  }

  function renderResults() {
    const R = results, A = R.ff, B = R[bk], N = R.runs, BN = Bc.name;
    const col = (rs, k) => rs.map(x => x[k]);
    const rate = (rs, k) => rs.filter(x => x[k] != null).length / rs.length;
    const reached = (rs, k) => rs.filter(x => x[k] != null).map(x => x[k]);
    const medOr = a => (a.length ? median(a) : Infinity);
    // Accuracy: paired test on the best CV accuracy of each run
    const accA = col(A, 'acc'), accB = col(B, 'acc');
    const tAcc = signedRank(accB, accA);
    const better = accB.filter((v, i) => v > accA[i] + 1e-12).length, worse = accB.filter((v, i) => v < accA[i] - 1e-12).length;
    const diffs = accB.map((v, i) => (v - accA[i]) * 100);              // B − Firefly, in pp
    // Winner = direction of the paired test (robust to a single outlier run), falling back to the median difference
    const accWin = tAcc.z > 0 ? bk : tAcc.z < 0 ? 'ff' : median(diffs) > 0 ? bk : median(diffs) < 0 ? 'ff' : null;
    const wins = accWin === bk ? better : worse;
    const medGain = Math.abs(median(diffs));
    // Speed: evaluations to get within 0.2 pp; runs that never got there count as budget + n (censored)
    const cens = (rs, p) => rs.map(x => x.reach ?? R.budget + p.n);
    const spA = cens(A, R.pf), spB = cens(B, R.pp);
    const tSp = signedRank(spB, spA);                                     // z > 0 ⇒ B needed more evaluations
    const mA = medOr(reached(A, 'reach')), mB = medOr(reached(B, 'reach'));
    const spWin = tSp.z < 0 ? bk : tSp.z > 0 ? 'ff' : mA < mB ? 'ff' : mB < mA ? bk : null;
    const sigA = tAcc.p < 0.05, sigS = tSp.p < 0.05;
    const mW = spWin === 'ff' ? mA : mB, mL = spWin === 'ff' ? mB : mA;
    const evTxt = v => (isFinite(v) ? v : 'never');
    const accLine = !accWin ? 'Both algorithms found equally good hyperparameters in every run.'
      : sigA ? `<b class="${accWin}">${name[accWin]}</b> finds slightly better hyperparameters: better in ${wins} of ${N} runs (significant), but the median gain is only ${medGain.toFixed(3)} percentage points of CV accuracy.`
             : `<b class="${accWin}">${name[accWin]}</b> was better in ${wins} of ${N} runs, but the difference is <b>not</b> significant.`;
    const spLine = !spWin ? `<b>Neither is faster</b>: both got within 0.2 pp of the grid optimum after a median of ${evTxt(mA)} evaluations.`
      : sigS ? `<b class="${spWin}">${name[spWin]}</b> is significantly faster: median ${evTxt(mW)} vs ${evTxt(mL)} evaluations to get within 0.2 pp of the grid optimum.`
             : `<b>Neither is significantly faster</b>: median ${evTxt(mA)} (Firefly) vs ${evTxt(mB)} (${BN}) evaluations to get within 0.2 pp of the grid optimum.`;
    $k('verdict').innerHTML = `<div class="verdict"><span class="vl"><span class="vk">Accuracy</span>${accLine}</span><span class="vl"><span class="vk">Speed</span>${spLine}</span>
      <small>Paired Wilcoxon signed-rank tests over ${N} runs with shared starting positions. Accuracy: ${BN} better in ${better}, worse in ${worse}, tied in ${N - better - worse} runs (${fmtP(tAcc.p)}); the means in the table can disagree when one run gets stuck. Speed: ${fmtP(tSp.p)}. p &lt; 0.05 ⇒ significant. The grid optimum is ${(GRID.accuracy * 100).toFixed(2)} % after ${GRID_EVALS.toLocaleString()} evaluations.</small></div>`;

    const pctF = v => (v * 100).toFixed(3) + ' %', ppF = v => (v * 100).toFixed(3) + ' pp', rateF = v => (100 * v).toFixed(0) + ' %';
    const evF = v => (isFinite(v) ? Math.round(v).toLocaleString() : 'never');
    const rows = [
      ['sec', 'Accuracy (best 5-fold CV accuracy found)'],
      ['Mean best CV accuracy', 'higher is better', mean(accA), mean(accB), pctF, 'high', [std(accA), std(accB)]],
      ['Median', '', median(accA), median(accB), pctF, 'high'],
      ['Best run', '', Math.max(...accA), Math.max(...accB), pctF, 'high'],
      ['Worst run', 'stuck on a secondary ridge?', Math.min(...accA), Math.min(...accB), pctF, 'high'],
      ['Mean gap to grid optimum', `grid: ${pctF(GRID.accuracy)}`, mean(col(A, 'gap')), mean(col(B, 'gap')), ppF, 'low'],
      ['sec', 'Reliability & speed'],
      ['Runs within 0.2 pp', 'of the grid optimum', rate(A, 'reach'), rate(B, 'reach'), rateF, 'high'],
      ['Runs within 0.05 pp', '', rate(A, 'reachStrict'), rate(B, 'reachStrict'), rateF, 'high'],
      ['Median evals to 0.2 pp', 'runs that got there', mA, mB, evF, 'low'],
      ['Median evals to 0.05 pp', 'runs that got there', medOr(reached(A, 'reachStrict')), medOr(reached(B, 'reachStrict')), evF, 'low'],
      ['Cost vs grid search', 'median evals to 0.2 pp / 3,600', mA / GRID_EVALS, mB / GRID_EVALS, v => (isFinite(v) ? (100 * v).toFixed(1) + ' %' : '—'), 'low'],
      ['Final swarm spread', 'mean distance to best, in decades', mean(col(A, 'spread')), mean(col(B, 'spread')), v => v.toFixed(3), null],
      ['CPU time per run', 'ms, in this browser (surface lookups)', mean(col(A, 'ms')), mean(col(B, 'ms')), v => v.toFixed(2) + ' ms', 'low'],
      ['sec', 'Hyperparameters found (median over runs)'],
      ['log₁₀ C', `grid: ${GRID.log_c.toFixed(2)}`, median(A.map(x => x.pos[0])), median(B.map(x => x.pos[0])), v => v.toFixed(2), null],
      ['log₁₀ γ', `grid: ${GRID.log_gamma.toFixed(2)}`, median(A.map(x => x.pos[1])), median(B.map(x => x.pos[1])), v => v.toFixed(2), null],
      ['sec', 'Experiment'],
      ['CV evaluations / run', '', mean(col(A, 'evals')), mean(col(B, 'evals')), v => Math.round(v).toLocaleString(), null],
      ['Iterations / run', '', mean(col(A, 'iters')), mean(col(B, 'iters')), v => Math.round(v).toLocaleString(), null],
      ['Swarm size n', '', R.pf.n, R.pp.n, v => v, null],
    ];
    let html = `<table class="cmp-table"><thead><tr><th style="text-align:left">${N} paired runs · ${R.budget.toLocaleString()} evals</th><th class="ff">Firefly</th><th class="${bk}">${BN}</th><th style="text-align:center">Better</th></tr></thead><tbody>`;
    for (const row of rows) {
      if (row[0] === 'sec') { html += `<tr class="sec"><th colspan="4">${row[1]}</th></tr>`; continue; }
      const [label, sub, a, b, fmt, dir, sds] = row;
      let w = null;
      if (dir && Math.abs(a - b) > 1e-12 && !(a === Infinity && b === Infinity)) w = (dir === 'low' ? a < b : a > b) ? 'ff' : bk;
      const cell = (v, k, i) => `<td class="${w === k ? 'win ' + k : ''}">${fmt(v)}${sds ? ` <small style="color:var(--faint)">± ${(sds[i] * 100).toFixed(3)}</small>` : ''}</td>`;
      html += `<tr><th>${label}${sub ? `<small>${sub}</small>` : ''}</th>${cell(a, 'ff', 0)}${cell(b, bk, 1)}<td class="tag">${w ? name[w] : dir ? 'tie' : ''}</td></tr>`;
    }
    html += '</tbody></table>';
    html += `<div class="route-meta" style="margin-top:10px">Firefly: α = ${R.pf.alpha}, β₀ = ${R.pf.beta0}, γ<sub>ff</sub> = ${R.pf.gammaFF}${R.pf.damp ? ' (α damped)' : ''}. ${BN}: ${Bc.desc(R.pp)}. Both read CV accuracy from the precomputed 60 × 60 surface (bilinear interpolation).</div>`;
    $k('results').innerHTML = html;
  }

  // ---- Plot: where each run's best (C, γ) ended, over the CV-error map
  const plotDiv = $k('plot');
  const Zerr = surface.A.map(row => row.map(a => (1 - a) * 100));
  function renderPlot() {
    if (!hasPlotly || !shown || !plotDirty) return;
    plotDirty = false;
    const pts = alg => (results ? results[alg] : []);
    const dot = (alg, color, symbol) => {
      const rs = pts(alg);
      return { type: 'scatter', mode: 'markers', name: name[alg], x: rs.map(r => r.pos[0]), y: rs.map(r => r.pos[1]),
        customdata: rs.map((r, i) => [i + 1, r.acc * 100, 10 ** r.pos[0], 10 ** r.pos[1]]),
        hovertemplate: `${name[alg]} run %{customdata[0]}<br>C = %{customdata[2]:.4g}, γ = %{customdata[3]:.4g}<br>CV accuracy = %{customdata[1]:.2f} %<extra></extra>`,
        marker: { size: 9, color: C(color), symbol, opacity: 0.85, line: { width: 1, color: C('#0a0f1c') } } };
    };
    const traces = [
      { type: 'contour', x: surface.xs, y: surface.ys, z: Zerr, colorscale: cscale('surface'), showscale: false,
        contours: { coloring: 'heatmap' }, ncontours: 24, line: { width: 0.6, color: C('rgba(255,255,255,0.15)') },
        hovertemplate: 'log₁₀C = %{x:.2f}<br>log₁₀γ = %{y:.2f}<br>CV error = %{z:.2f} %<extra></extra>' },
      dot('ff', '#a3e635', 'circle'), dot(bk, Bc.color, Bc.symbol),
      { type: 'scatter', mode: 'markers', name: 'Grid optimum', x: [GRID.log_c], y: [GRID.log_gamma],
        marker: { symbol: 'star', size: 20, color: C('#f472b6'), line: { color: '#fff', width: 1.2 } },
        hovertemplate: `Grid-search best (${GRID_EVALS} evaluations)<br>CV accuracy = ${(GRID.accuracy * 100).toFixed(2)} %<extra></extra>` },
    ];
    const axis = t => ({ title: { text: t }, color: C('#8b9ab4'), gridcolor: C('rgba(148,163,184,0.14)'), zeroline: false });
    const layout = { paper_bgcolor: C(BG), plot_bgcolor: C(BG), margin: { l: 56, r: 18, t: 18, b: 46 }, uirevision: K,
      font: { family: 'Inter, system-ui, sans-serif', color: C('#8b9ab4'), size: 11 }, hovermode: 'closest',
      hoverlabel: { bgcolor: C('#0b1222'), bordercolor: C('#334155'), font: { color: C('#e2e8f0'), family: 'Inter' } },
      showlegend: true, legend: { x: 0.01, y: 0.01, bgcolor: 'rgba(0,0,0,0)', font: { color: C('#cbd5e1') } },
      xaxis: { ...axis('log₁₀ C'), range: [surface.xlo, surface.xhi] }, yaxis: { ...axis('log₁₀ γ (SVM)'), range: [surface.ylo, surface.yhi] } };
    Plotly.react(plotDiv, traces, layout, { responsive: true, displaylogo: false });
  }

  $k('run').addEventListener('click', start);
  $k('csv').addEventListener('click', () => {
    if (!results || !results.ff.length) return toast('Nothing to export yet', 'Run the benchmark first.', '#38bdf8');
    const rows = [];
    for (const alg of ['ff', bk]) results[alg].forEach((x, i) => rows.push([alg === 'ff' ? 'firefly' : Bc.file, i + 1, x.acc.toFixed(6), x.pos[0].toFixed(4), x.pos[1].toFixed(4), x.gap.toFixed(6), x.reach ?? '', x.reachStrict ?? '', x.iters, x.evals, x.spread.toFixed(4), x.ms.toFixed(3)]));
    downloadCSV(`svm-firefly-vs-${Bc.file}.csv`, ['algorithm', 'run', 'best_cv_accuracy', 'log10_C', 'log10_gamma', 'gap_to_grid', 'evals_to_0.2pp', 'evals_to_0.05pp', 'iterations', 'evaluations', 'final_spread', 'cpu_ms'], rows);
  });

  const runner = { get state() { return running ? 'running' : 'ready'; }, pause() {}, toggle: start, tick() {} };
  function reset() {
    runToken++; running = false; results = null;
    for (const k in curves) curves[k] = [];
    chart.setData(curves);
    plotDirty = true;
    $k('run').disabled = false;
    $k('progress').style.width = '0';
    $k('verdict').innerHTML = '';
    $k('results').innerHTML = emptyNote;
    setStatusPill($k('status'), 'ready');
  }
  if (!hasPlotly) plotDiv.innerHTML = '<div class="plot-fallback">Plotly.js could not be loaded (are you offline?).</div>';
  renderSettings();
  return {
    runner, step: start, reset,
    onShow() { shown = true; plotDirty = true; renderSettings(); chart.resize(); if (hasPlotly && plotDiv.data) Plotly.Plots.resize(plotDiv); },
    onTheme() { chart.retheme(); plotDirty = true; },
    frame() { renderPlot(); chart.draw(); },
  };
}

const svmCmpApp = makeSvmCmpApp({ key: 'svmcmp', b: { k: 'pso', name: 'PSO', file: 'pso', Swarm: SvmParticleSwarm, app: svmpApp,
  color: '#fb7185', fill: 'rgba(251,113,133,.10)', symbol: 'diamond',
  desc: p => `w = ${p.w}, c₁ = ${p.c1}, c₂ = ${p.c2}${p.damp ? ' (w × 0.97 per iteration, floor 0.4)' : ''}` } });

const svmSsoCmpApp = makeSvmCmpApp({ key: 'svmsso', b: { k: 'sso', name: 'Social Spider', file: 'social-spider', Swarm: SvmSocialSpider, app: svmsApp,
  color: '#f59e0b', fill: 'rgba(245,158,11,.10)', symbol: 'square',
  desc: p => `PF = ${p.pf}, random step δ = ${p.delta}${p.damp ? ' (δ × 0.97 per iteration)' : ''}, mating radius 3 decades, offspring counted in the budget` } });

/* =========================================================================
   9. APP SHELL: tabs, keyboard shortcuts, main animation loop
   ========================================================================= */
const apps = { ff: ffApp, pso: psoApp, cmp: cmpApp, svm: svmApp, svmp: svmpApp, svmcmp: svmCmpApp, svms: svmsApp, svmsso: svmSsoCmpApp, svm3d: svmDuoApp };
let activeTab = 'ff';

function switchTab(key) {
  if (key === activeTab) return;
  apps[activeTab].runner.pause();          // switching tabs pauses the current run (state is kept)
  activeTab = key;
  // [react] tab / panel classes are rendered by React; the engine only pauses and re-measures.
  requestAnimationFrame(() => apps[key].onShow());
}

// Keyboard: Space = play/pause, N = step, R = reset (on the visible tab)
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof Element && e.target.closest('select, textarea, input[type="text"], input[type="number"]')) return;
  const app = apps[activeTab];
  if (e.code === 'Space') {
    e.preventDefault();                     // also stops a focused button from "clicking" twice
    if (!e.repeat) app.runner.toggle();
  } else if (e.key === 'n' || e.key === 'N') {
    e.preventDefault(); app.step();
  } else if ((e.key === 'r' || e.key === 'R') && !e.repeat) {
    e.preventDefault(); app.reset();
  }
});
window.addEventListener('keyup', e => { if (e.code === 'Space') e.preventDefault(); });

// Main loop: one requestAnimationFrame drives both the scheduler and drawing.
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(250, now - lastTime);   // clamp so a background tab does not cause a burst
  lastTime = now;
  for (const k in apps) apps[k].runner.tick(dt);
  apps[activeTab].frame(now);
  requestAnimationFrame(frame);
}
ffApp.onShow();
requestAnimationFrame(frame);

/** [react] Called by the theme toggle: recolour every chart and plot. */
function setTheme(t) {
  THEME = t === 'light' ? 'light' : 'dark';
  for (const k in apps) apps[k].onTheme?.();
}

started = { switchTab, setTheme };
return started;
}
