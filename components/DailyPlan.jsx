'use client';
import { useMemo, useState } from 'react';
import { GROUPS } from '../lib/skillPlan';

// local-date helpers (no toISOString, avoids the IST shift bug)
const addDays = (n) => {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
};
const fmt = (d) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

function buildTasks(state, withProj) {
  const tasks = [];
  for (const g of GROUPS) {
    for (const c of g.courses) {
      const [id, title, , h, , m, lvl, ph] = c;
      const s = state[id] || {};
      const base = { id, title, group: g.title };
      if (h > 0 && (s.l || 0) < 2)
        tasks.push({ ...base, k: 'l', label: 'Lectures', hrs: h * ((s.l || 0) === 1 ? 0.5 : 1) });
      if (m > 0 && (s.e || 0) < 2)
        tasks.push({ ...base, k: 'e', label: 'Exam', hrs: Math.max(m / 60, 0.25) });
      if (withProj && ph > 0 && (s.p || 0) < 2)
        tasks.push({ ...base, k: 'p', label: `Project (${lvl})`, hrs: ph });
    }
  }
  return tasks;
}

function schedule(tasks, perDay) {
  const days = [];
  let cur = { items: [], used: 0 };
  for (const t of tasks) {
    let left = t.hrs;
    while (left > 0.001) {
      const take = Math.min(perDay - cur.used, left);
      left -= take;
      cur.items.push({ ...t, take, last: left <= 0.001 });
      cur.used += take;
      if (perDay - cur.used < 0.001) {
        days.push(cur);
        cur = { items: [], used: 0 };
      }
    }
  }
  if (cur.items.length) days.push(cur);
  return days;
}

export default function DailyPlan({ state, setState, withProj }) {
  const [showAll, setShowAll] = useState(false);
  const perDay = Math.max(1, Number(state._hpd) || 5);

  const { days, total } = useMemo(() => {
    const tasks = buildTasks(state, withProj);
    return { days: schedule(tasks, perDay), total: tasks.reduce((a, t) => a + t.hrs, 0) };
  }, [state, withProj, perDay]);

  const mark = (it) =>
    setState((s) => ({ ...s, [it.id]: { ...(s[it.id] || {}), [it.k]: it.last ? 2 : 1 } }));

  const visible = showAll ? days : days.slice(0, 14);

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-line bg-white text-navy p-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          Hours/day
          <input type="number" min="1" max="16" step="0.5" value={perDay}
            onChange={(e) => setState((s) => ({ ...s, _hpd: Number(e.target.value) }))}
            className="w-16 border border-line rounded px-2 py-1 bg-white text-navy" />
        </label>
        <span>{Math.round(total)} hrs left</span>
        <span>{days.length} days</span>
        {days.length > 0 && <span>Finish: <b>{fmt(addDays(days.length - 1))}</b></span>}
      </div>

      {days.length === 0 && <p className="text-sm text-white">Everything is done. 🎉</p>}

      {visible.map((d, i) => (
        <div key={i} className={`rounded-xl border bg-white text-navy ${i === 0 ? 'border-emerald-500 ring-2 ring-emerald-300' : 'border-line'}`}>
          <div className="flex justify-between px-3 py-2 text-sm font-semibold border-b">
            <span>{i === 0 ? 'Today' : `Day ${i + 1}`} · {fmt(addDays(i))}</span>
            <span className="text-xs font-normal text-slate-500">{d.used.toFixed(1)}h</span>
          </div>
          <ul className="divide-y">
            {d.items.map((it, j) => (
              <li key={j} className="flex items-center justify-between gap-2 px-3 py-2">
                <div>
                  <div className="text-sm font-medium">{it.title}</div>
                  <div className="text-xs text-slate-500">
                    {it.label} · {it.take.toFixed(1)}h{it.last ? ' · finishes it' : ' · continues'} · {it.group}
                  </div>
                </div>
                {i === 0 && (
                  <button onClick={() => mark(it)}
                    className="text-xs px-2 py-1 rounded-md border hover:bg-emerald-100 shrink-0">
                    {it.last ? '✓ Done' : '◐ Started'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {days.length > 14 && (
        <button onClick={() => setShowAll((v) => !v)} className="text-sm underline text-white">
          {showAll ? 'Show fewer days' : `Show all ${days.length} days`}
        </button>
      )}
    </div>
  );
}