'use client';

import React from 'react';

interface SeaqilLogoProps {
  variant?: 'default' | 'light' | 'compact';
  className?: string;
}

export function SeaqilLogo({ variant = 'default', className = '' }: SeaqilLogoProps) {
  const isLight = variant === 'light';

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div className="relative flex-shrink-0">
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="seaqilGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={isLight ? '#2563EB' : '#0B1F3B'} />
              <stop offset="55%" stopColor={isLight ? '#4F46E5' : '#1E3A8A'} />
              <stop offset="100%" stopColor={isLight ? '#38BDF8' : '#4F46E5'} />
            </linearGradient>
          </defs>
          <rect width="48" height="48" rx="13" fill="url(#seaqilGrad)" />
          {/* Architectural linguistic folio + meridian wave */}
          <path
            d="M12 17.5C17 14.5 21.5 15 24 18.5C26.5 15 31 14.5 36 17.5V33.5C31 30.5 26.5 31 24 34.5C21.5 31 17 30.5 12 33.5V17.5Z"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M24 18.5V34.5" stroke="#93C5FD" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 22.5H20.5M27.5 22.5H32" stroke="#DBEAFE" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="24" cy="11.5" r="2.2" fill="#38BDF8" />
        </svg>
      </div>

      {variant !== 'compact' && (
        <div className="leading-tight">
          <div className={`text-[18px] font-bold tracking-tight ${isLight ? 'text-white' : 'text-[#0B1F3B] dark:text-white'}`}>
            SEAQIL
          </div>
          <div className={`text-[10.5px] font-medium tracking-[0.06em] uppercase ${isLight ? 'text-blue-200/90' : 'text-slate-500 dark:text-slate-400'}`}>
            SEAMEO QITEP in Language
          </div>
        </div>
      )}
    </div>
  );
}
