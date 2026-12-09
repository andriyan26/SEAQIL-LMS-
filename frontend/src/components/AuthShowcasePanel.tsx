'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, Lock, BookOpen } from 'lucide-react';
import { SeaqilLogo } from './SeaqilLogo';

const LANGUAGES = [
  { code: 'ID', label: 'Bahasa Indonesia', short: 'Indonesia', tag: 'BIPA' },
  { code: 'EN', label: 'English', short: 'English', tag: 'CEFR' },
  { code: 'JP', label: '日本語', short: '日本語', tag: 'JF Standard' },
  { code: 'DE', label: 'Deutsch', short: 'Deutsch', tag: 'A1–B2' },
  { code: 'FR', label: 'Français', short: 'Français', tag: 'DELF' },
  { code: 'AR', label: 'العربية', short: 'العربية', tag: 'Akademik' },
  { code: 'ZH', label: '中文', short: '中文', tag: 'HSK' },
];

/** Hitung titik di ujung busur (SVG circle dimulai dari arah jam 3, searah jarum jam). */
function arcHead(r: number, fraction: number, c = 200) {
  const a = fraction * 2 * Math.PI;
  return {
    x: Number((c + r * Math.cos(a)).toFixed(2)),
    y: Number((c + r * Math.sin(a)).toFixed(2)),
  };
}

/**
 * Visual cincin orbit beranimasi: beberapa lapis cincin berputar dengan arah & kecepatan berbeda,
 * titik cahaya yang mengelilingi orbit miring, serta label bahasa yang mengorbit sambil tetap tegak.
 */
function OrbitRings({
  activeIdx,
  onSelect,
}: {
  activeIdx: number;
  onSelect: (i: number) => void;
}) {
  const rB = 158;
  const rC = 120;
  const circB = 2 * Math.PI * rB;
  const circC = 2 * Math.PI * rC;
  const headB = arcHead(rB, 0.34);
  const headC = arcHead(rC, 0.24);

  return (
    <div className="group relative mx-auto aspect-square w-[min(40vh,320px)] min-w-[220px] select-none">
      {/* Lapisan 1 — cincin luar putus-putus (sangat lambat) */}
      <svg viewBox="0 0 400 400" className="absolute inset-0 w-full h-full animate-orbit-slow group-hover:[animation-play-state:paused]" aria-hidden="true">
        <circle cx="200" cy="200" r="192" fill="none" stroke="rgba(147,197,253,0.28)" strokeWidth="1" strokeDasharray="2 7" />
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i / 24) * 2 * Math.PI;
          const x1 = (200 + 182 * Math.cos(a)).toFixed(2);
          const y1 = (200 + 182 * Math.sin(a)).toFixed(2);
          const x2 = (200 + (i % 6 === 0 ? 172 : 177) * Math.cos(a)).toFixed(2);
          const y2 = (200 + (i % 6 === 0 ? 172 : 177) * Math.sin(a)).toFixed(2);
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={i % 6 === 0 ? 'rgba(125,211,252,0.55)' : 'rgba(147,197,253,0.18)'}
              strokeWidth={i % 6 === 0 ? 1.6 : 1}
              strokeLinecap="round"
            />
          );
        })}
      </svg>

      {/* Lapisan 2 — busur gradien indigo/sky (berlawanan arah jarum jam) */}
      <svg viewBox="0 0 400 400" className="absolute inset-0 w-full h-full animate-orbit-mid-rev group-hover:[animation-play-state:paused]" aria-hidden="true">
        <defs>
          <linearGradient id="seaqilArcB" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
            <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="1" />
          </linearGradient>
          <filter id="seaqilGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="200" cy="200" r={rB} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1.5" />
        <circle
          cx="200"
          cy="200"
          r={rB}
          fill="none"
          stroke="url(#seaqilArcB)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${circB * 0.34} ${circB}`}
        />
        <circle cx={headB.x} cy={headB.y} r="5" fill="#C7D2FE" filter="url(#seaqilGlow)" />
      </svg>

      {/* Lapisan 3 — busur emerald/sky (searah jarum jam, lebih cepat) */}
      <svg viewBox="0 0 400 400" className="absolute inset-0 w-full h-full animate-orbit-fast group-hover:[animation-play-state:paused]" aria-hidden="true">
        <defs>
          <linearGradient id="seaqilArcC" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.95" />
          </linearGradient>
          <filter id="seaqilGlowC" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="200" cy="200" r={rC} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="1 5" />
        <circle
          cx="200"
          cy="200"
          r={rC}
          fill="none"
          stroke="url(#seaqilArcC)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={`${(circC * 0.24).toFixed(2)} ${circC.toFixed(2)}`}
        />
        <circle cx={headC.x} cy={headC.y} r="4" fill="#6EE7B7" filter="url(#seaqilGlowC)" />
      </svg>

      {/* Lapisan 4 — orbit miring dengan titik cahaya yang bergerak */}
      <svg viewBox="0 0 400 400" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <filter id="seaqilGlowD" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {[
          { rot: -26, dur: '11s', color: '#7DD3FC', begin: '0s' },
          { rot: 26, dur: '14s', color: '#A5B4FC', begin: '-4s' },
        ].map((o) => {
          const path = 'M 25 200 a 175 60 0 1 0 350 0 a 175 60 0 1 0 -350 0';
          return (
            <g key={o.rot} transform={`rotate(${o.rot} 200 200)`}>
              <ellipse cx="200" cy="200" rx="175" ry="60" fill="none" stroke="rgba(165,180,252,0.16)" strokeWidth="1" />
              <circle r="3.6" fill={o.color} filter="url(#seaqilGlowD)">
                <animateMotion dur={o.dur} begin={o.begin} repeatCount="indefinite" path={path} />
              </circle>
            </g>
          );
        })}
      </svg>

      {/* Lapisan 5 — cincin dalam berdenyut + riak cahaya */}
      <div className="absolute inset-[29%] rounded-full border border-sky-300/25 animate-ring-pulse" />
      <div className="absolute inset-[35%] rounded-full bg-sky-400/20 animate-ripple" />
      <div className="absolute inset-[35%] rounded-full bg-indigo-400/20 animate-ripple" style={{ animationDelay: '-1.6s' }} />

      {/* Inti emblem SEAQIL */}
      <div className="absolute inset-[36%] rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-[#312E81] p-[2px] shadow-[0_0_40px_-4px_rgba(56,189,248,0.65)]">
        <div className="w-full h-full rounded-full bg-[#0A1A3F]/90 backdrop-blur flex flex-col items-center justify-center text-center">
          <BookOpen className="w-[30%] h-[30%] text-sky-300" strokeWidth={1.8} />
          <span className="mt-0.5 text-[9.5px] xl:text-[10.5px] font-extrabold tracking-[0.2em] text-white">SEAQIL</span>
        </div>
      </div>

      {/* Lapisan 6 — label bahasa yang mengorbit (tetap tegak) */}
      <div className="absolute inset-0 animate-orbit-chips group-hover:[animation-play-state:paused]">
        {LANGUAGES.map((lang, i) => {
          const angle = (i / LANGUAGES.length) * 2 * Math.PI - Math.PI / 2;
          const left = (50 + 44 * Math.cos(angle)).toFixed(2);
          const top = (50 + 44 * Math.sin(angle)).toFixed(2);
          const isActive = i === activeIdx;
          return (
            <div
              key={lang.code}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${left}%`, top: `${top}%` }}
            >
              <div className="animate-orbit-chips-rev group-hover:[animation-play-state:paused]">
                <button
                  type="button"
                  onClick={() => onSelect(i)}
                  className={`whitespace-nowrap px-2.5 py-1 rounded-full text-[10.5px] font-semibold border backdrop-blur-md transition-all duration-500 ${
                    isActive
                      ? 'bg-white text-[#0B1F3B] border-white shadow-[0_0_22px_rgba(125,211,252,0.6)] scale-110'
                      : 'bg-white/[0.07] text-blue-100/85 border-white/15 hover:bg-white/15'
                  }`}
                >
                  {lang.short}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Versi mini cincin orbit untuk strip hero di layar ponsel. */
export function OrbitRingsMini() {
  return (
    <span className="relative shrink-0 w-11 h-11" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="absolute inset-0 w-full h-full animate-orbit-mid-rev">
        <circle cx="22" cy="22" r="20" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
        <circle cx="22" cy="22" r="20" fill="none" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" strokeDasharray="38 126" />
      </svg>
      <svg viewBox="0 0 44 44" className="absolute inset-0 w-full h-full animate-orbit-fast">
        <circle cx="22" cy="22" r="14" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="22" cy="22" r="14" fill="none" stroke="#34D399" strokeWidth="2" strokeLinecap="round" strokeDasharray="20 88" />
      </svg>
      <span className="absolute inset-[34%] rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 shadow-[0_0_14px_rgba(56,189,248,0.8)] animate-ring-pulse" />
    </span>
  );
}

/**
 * Panel showcase autentikasi SEAQIL: identitas, cincin orbit beranimasi, dan headline ringkas.
 * Ukuran cincin mengikuti tinggi viewport sehingga tetap utuh pada layar 1366x768.
 */
export function AuthShowcasePanel() {
  const [activeLangIdx, setActiveLangIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveLangIdx((prev) => (prev + 1) % LANGUAGES.length);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  const activeLang = LANGUAGES[activeLangIdx];

  return (
    <div className="relative h-full w-full rounded-[26px] overflow-hidden bg-gradient-to-br from-[#061229] via-[#0D214D] to-[#1D3580] text-white flex flex-col justify-between p-7 xl:p-9 shadow-elevated border border-white/10">
      {/* Grid arsitektural & aurora lembut */}
      <div className="absolute inset-0 seaqil-grid-bg opacity-60 pointer-events-none" />
      <div className="absolute -top-24 -right-24 w-[380px] h-[380px] rounded-full bg-indigo-500/25 blur-3xl animate-aurora pointer-events-none" />
      <div
        className="absolute -bottom-28 -left-24 w-[360px] h-[360px] rounded-full bg-sky-500/20 blur-3xl animate-aurora pointer-events-none"
        style={{ animationDelay: '-5s' }}
      />

      {/* TOP BAR */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <SeaqilLogo variant="light" />
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] border border-white/15 px-3 py-1 text-[11px] font-medium text-blue-100 backdrop-blur-md">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Portal Terpadu
        </span>
      </div>

      {/* CENTER: Cincin orbit + headline */}
      <div className="relative z-10 my-auto flex flex-col items-center gap-4 xl:gap-5 py-3">
        <OrbitRings activeIdx={activeLangIdx} onSelect={setActiveLangIdx} />

        <span
          key={activeLangIdx}
          className="animate-fade-swap inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md text-[11px] font-semibold"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
          {activeLang.label}
          <span className="text-sky-300 font-mono text-[10px]">• {activeLang.tag}</span>
        </span>

        <div className="text-center space-y-1.5 max-w-[470px]">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-sky-300">
            Empowering Language Learning Through Technology.
          </p>
          <h1 className="text-[22px] xl:text-[28px] font-bold tracking-tight leading-[1.22] text-white">
            Satu Ruang Cerdas untuk Pembelajaran &amp; Asesmen Bahasa.
          </h1>
          <p className="text-xs xl:text-[13px] text-blue-100/75 leading-relaxed">
            LMS, ujian digital, asesmen asesor, dan SEAQIL AI — dalam satu platform resmi.
          </p>
        </div>
      </div>

      {/* BOTTOM BAR */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-white/10 text-[11px] text-blue-200/85">
        <div className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Enkripsi Sesi HttpOnly</span>
        </div>
        <div className="inline-flex items-center gap-3 text-blue-200/75">
          <span className="inline-flex items-center gap-1">
            <Lock className="w-3 h-3 text-sky-300" /> 2FA &amp; OTP
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-sky-300" /> Audit Trail
          </span>
        </div>
      </div>
    </div>
  );
}
