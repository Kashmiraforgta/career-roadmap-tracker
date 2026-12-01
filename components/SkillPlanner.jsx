'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GROUPS, SEED } from '../lib/skillPlan';
import DailyPlan from './DailyPlan';

const KEY = 'skillplan_v1';
const LABEL = ['To do', 'In progress', 'Done'];
const COLOR = [
  'bg-slate-100 text-slate-600 border-slate-300',
  'bg-amber-100 text-amber-800 border-amber-300',
  'bg-emerald-100 text-emerald-800 border-emerald-300',
];

const hrsLeft = (c, s, withProj) => {
  const [, , , h, , m, , ph] = c;
  const l = s.l || 0, e = s.e || 0, p = s.p || 0;
  let t = 0;
  if (l < 2) t += h * (l === 1 ? 0.5 : 1);
  if (e < 2) t += m / 60;
  if (withProj && ph && p < 2) t += ph;
  return t;
};
const isDone = (c, s, withProj) =>
  (c[3] === 0 || (s.l || 0) === 2) &&
  (c[5] === 0 || (s.e || 0) === 2) &&
  (!withProj || !c[7] || (s.p || 0) === 2);

function Chip({ label, v, onClick }) {
  return (
    <button onClick={onClick}
      className={`text-xs px-2 py-1 rounded-md border transition hover:scale-105 ${COLOR[v]}`}
      title="Click to cycle: To do → In progress → Done">
      {label}: {LABEL[v]}
    </button>
  );
}

export default function SkillPlanner() {
  const [state, setState] = useState({});
  const [ready, setReady] = useState(false);
  const [withProj, setWithProj] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [open, setOpen] = useState({ tableau: true });
  const [tab, setTab] = useState('plan');
  const [pass, setPass] = useState(null); // memory only, never stored
  const [status, setStatus] = useState('local only');
  const timer = useRef(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      setState(raw ? JSON.parse(raw) : SEED);
    } catch { setState(SEED); }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    if (!pass) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setStatus('saving…');
      try {
        const r = await fetch('/api/skills', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-passphrase': pass },
          body: JSON.stringify({ data: state }),
        });
        setStatus(r.ok ? 'synced' : 'sync failed');
      } catch { setStatus('sync failed'); }
    }, 800);
  }, [state, ready, pass]);

  async function unlock() {
    const p = window.prompt('Passphrase');
    if (!p) return;
    try {
      const r = await fetch('/api/skills', { headers: { 'x-passphrase': p } });
      if (!r.ok) return setStatus('wrong passphrase');
      const { data } = await r.json();
      setPass(p);
      if (data && Object.keys(data).length) setState(data);
      setStatus('synced');
    } catch { setStatus('sync failed'); }
  }

  const cycle = (id, k) =>
    setState((s) => ({ ...s, [id]: { ...(s[id] || {}), [k]: (((s[id] || {})[k] || 0) + 1) % 3 } }));

  const stats = useMemo(() => {
    let total = 0, done = 0, hrs = 0;
    const per = {};
    for (const g of GROUPS) {
      let gt = 0, gd = 0, gh = 0;
      for (const c of g.courses) {
        const s = state[c[0]] || {};
        gt++; gh += hrsLeft(c, s, withProj);
        if (isDone(c, s, withProj)) gd++;
      }
      per[g.id] = { t: gt, d: gd, h: gh };
      total += gt; done += gd; hrs += gh;
    }
    return { total, done, hrs, per };
  }, [state, withProj]);

  if (!ready) return null;
  const pct = Math.round((stats.done / stats.total) * 100);

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="rounded-xl border border-line bg-white text-navy p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">Skill Planner · 365 Data Science</h1>
          <button onClick={unlock} className="text-xs px-3 py-1 rounded-md border hover:bg-slate-100">
            {pass ? `☁ ${status}` : `Unlock & sync (${status})`}
          </button>
        </div>
        <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="text-sm flex flex-wrap gap-x-6 gap-y-1">
          <span>{stats.done}/{stats.total} courses ({pct}%)</span>
          <span>~{Math.round(stats.hrs)} hrs left</span>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={withProj} onChange={(e) => setWithProj(e.target.checked)} />
            count projects
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
            hide completed
          </label>
        </div>
      </div>

      <div className="flex gap-2">
        {['plan', 'courses'].map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-1 rounded-md border text-sm ${tab === t ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-line'}`}>
            {t === 'plan' ? 'Daily Plan' : 'All Courses'}
          </button>
        ))}
      </div>

      {tab === 'plan' && <DailyPlan state={state} setState={setState} withProj={withProj} />}

      {tab === 'courses' && GROUPS.map((g) => {
        const p = stats.per[g.id];
        const isOpen = !!open[g.id];
        return (
          <div key={g.id} className="rounded-xl border border-line bg-white text-navy">
            <button className="w-full flex items-center justify-between p-3 text-left"
              onClick={() => setOpen((o) => ({ ...o, [g.id]: !o[g.id] }))}>
              <span className="font-semibold">{g.title}</span>
              <span className="text-xs text-slate-500">
                {p.d}/{p.t} · ~{Math.round(p.h)}h left {isOpen ? '▲' : '▼'}
              </span>
            </button>
            {isOpen && (
              <ul className="divide-y">
                {g.courses
                  .filter((c) => !(hideDone && isDone(c, state[c[0]] || {}, withProj)))
                  .map((c) => {
                    const [id, title, lec, h, q, m, lvl, ph] = c;
                    const s = state[id] || {};
                    const done = isDone(c, s, withProj);
                    return (
                      <li key={id} className="p-3 space-y-2">
                        <div className="flex flex-wrap justify-between gap-1">
                          <span className={`font-medium ${done ? 'line-through text-slate-400' : ''}`}>{title}</span>
                          <span className="text-xs text-slate-500">
                            {lec ? `${lec} lec · ${h}h` : ''}{q ? ` · ${q}q/${m}m` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {h > 0 && <Chip label="Lectures" v={s.l || 0} onClick={() => cycle(id, 'l')} />}
                          {q > 0 && <Chip label="Exam" v={s.e || 0} onClick={() => cycle(id, 'e')} />}
                          {ph > 0 && <Chip label={`Project (${lvl}, ${ph}h)`} v={s.p || 0} onClick={() => cycle(id, 'p')} />}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}