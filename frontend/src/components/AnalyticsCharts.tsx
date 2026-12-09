'use client';

import React, { useState } from 'react';

export function ActivityAreaChart({
  data,
}: {
  data: { date: string; logins: number; actions: number }[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data || data.length === 0) {
    return <div className="text-xs text-slate-400 py-8 text-center">Belum ada data aktivitas.</div>;
  }

  const width = 460;
  const height = 175;
  const padX = 24;
  const padY = 18;
  const maxVal = Math.max(4, ...data.map((d) => Math.max(d.logins, d.actions)));

  const xFor = (i: number) =>
    data.length === 1 ? width / 2 : padX + (i / (data.length - 1)) * (width - padX * 2);
  const yFor = (v: number) => height - padY - (v / maxVal) * (height - padY * 2);

  const actionsPts = data.map((d, i) => `${xFor(i)},${yFor(d.actions)}`).join(' ');
  const loginsPts = data.map((d, i) => `${xFor(i)},${yFor(d.logins)}`).join(' ');
  const areaPath = `M ${xFor(0)},${height - padY} L ${data
    .map((d, i) => `${xFor(i)},${yFor(d.actions)}`)
    .join(' L ')} L ${xFor(data.length - 1)},${height - padY} Z`;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
        <defs>
          <linearGradient id="seaqilArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((r) => {
          const y = padY + r * (height - padY * 2);
          return (
            <line
              key={r}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              className="text-slate-200/80 dark:text-slate-800"
              strokeDasharray="3 4"
            />
          );
        })}
        <path d={areaPath} fill="url(#seaqilArea)" />
        <polyline fill="none" stroke="#4F46E5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={actionsPts} />
        <polyline fill="none" stroke="#0EA5E9" strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" points={loginsPts} />

        {data.map((d, i) => (
          <g key={d.date} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)} className="cursor-pointer">
            <circle cx={xFor(i)} cy={yFor(d.actions)} r={hoverIdx === i ? 5.5 : 3.2} fill="#4F46E5" className="transition-all" />
            <circle cx={xFor(i)} cy={yFor(d.logins)} r={hoverIdx === i ? 4.5 : 2.8} fill="#0EA5E9" className="transition-all" />
            <text x={xFor(i)} y={height - 1} textAnchor="middle" className="fill-slate-400 text-[10px] font-medium">
              {d.date}
            </text>
          </g>
        ))}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 text-[11.5px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> Aktivitas Sistem
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Login Berhasil
          </span>
        </div>
        {hoverIdx !== null && data[hoverIdx] && (
          <span className="font-semibold text-[#0B1F3B] dark:text-white tabular-nums">
            {data[hoverIdx].date}: {data[hoverIdx].actions} aksi • {data[hoverIdx].logins} login
          </span>
        )}
      </div>
    </div>
  );
}

export function LearningProgressBars({
  data,
}: {
  data: { label: string; title: string; enrollments: number; avg_progress: number }[];
}) {
  if (!data || data.length === 0) {
    return <div className="text-xs text-slate-400 py-8 text-center">Belum ada program terdaftar.</div>;
  }

  return (
    <div className="space-y-4">
      {data.map((item) => (
        <div key={item.label} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="truncate font-semibold text-[#0B1F3B] dark:text-slate-100">
              <span className="inline-block px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-sky-300 mr-2 font-mono text-[10px]">
                {item.label}
              </span>
              {item.title}
            </div>
            <div className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
              <strong className="text-[#0B1F3B] dark:text-white">{item.avg_progress}%</strong>
              <span className="ml-1 text-[11px]">({item.enrollments})</span>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0B1F3B] via-indigo-600 to-sky-500 transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(4, item.avg_progress))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ExamScoreChart({
  data,
}: {
  data: { label: string; title: string; avg_score: number; passing_grade: number; participants: number }[];
}) {
  if (!data || data.length === 0) {
    return <div className="text-xs text-slate-400 py-8 text-center">Belum ada data ujian.</div>;
  }

  return (
    <div className="space-y-4">
      {data.map((item) => {
        const hasResults = item.participants > 0;
        const passed = item.avg_score >= item.passing_grade;
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <div className="truncate font-semibold text-[#0B1F3B] dark:text-slate-100">{item.title}</div>
              {hasResults ? (
                <div className="shrink-0 tabular-nums font-semibold">
                  <span className={passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
                    {item.avg_score}
                  </span>
                  <span className="text-slate-400 font-normal"> / KKM {item.passing_grade}</span>
                </div>
              ) : (
                <span className="shrink-0 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-sky-300">
                  Berlangsung • KKM {item.passing_grade}
                </span>
              )}
            </div>
            <div className="relative h-2.5 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
              {hasResults ? (
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    passed ? 'bg-gradient-to-r from-indigo-600 to-emerald-500' : 'bg-gradient-to-r from-amber-500 to-orange-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, item.avg_score))}%` }}
                />
              ) : (
                <div className="h-full w-1/4 rounded-full bg-blue-300/60 dark:bg-blue-700/50 animate-pulse" />
              )}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#0B1F3B] dark:bg-white/80"
                style={{ left: `${Math.min(100, item.passing_grade)}%` }}
                title={`Ambang kelulusan (KKM): ${item.passing_grade}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ValidationDonutChart({
  data,
}: {
  data: { status: string; key: string; count: number }[];
}) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const colors: Record<string, string> = {
    approved: '#10B981',
    pending: '#F59E0B',
    in_review: '#4F46E5',
    revision_required: '#F97316',
    rejected: '#EF4444',
  };

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-32 h-32 shrink-0">
        <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
          <circle cx="66" cy="66" r={radius} fill="none" stroke="currentColor" strokeWidth="14" className="text-slate-100 dark:text-slate-800" />
          {total > 0 &&
            data.map((d) => {
              const frac = d.count / total;
              const dash = frac * circumference;
              const seg = (
                <circle
                  key={d.key}
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke={colors[d.key] || '#2563EB'}
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return seg;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold tabular-nums text-[#0B1F3B] dark:text-white leading-none">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mt-1">Total</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {data.map((d) => (
          <div key={d.key} className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: colors[d.key] || '#2563EB' }} />
              {d.status}
            </span>
            <span className="font-bold tabular-nums text-[#0B1F3B] dark:text-white">{d.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
