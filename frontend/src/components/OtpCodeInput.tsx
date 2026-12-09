'use client';

import React, { useEffect, useRef } from 'react';

interface OtpCodeInputProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
  autoFocus?: boolean;
}

/**
 * Interactive 6-box verification code input with auto-advance,
 * full paste support, keyboard navigation, and smooth focus halos.
 */
export function OtpCodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  hasError = false,
  autoFocus = true,
}: OtpCodeInputProps) {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  useEffect(() => {
    if (autoFocus) {
      inputsRef.current[0]?.focus();
    }
  }, [autoFocus]);

  const emit = (nextChars: string[]) => {
    const joined = nextChars.join('').slice(0, length);
    onChange(joined);
    if (joined.length === length && onComplete) {
      onComplete(joined);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      emit(next);
      return;
    }

    // Handle multi-char paste or autocomplete
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && index + i < length; i++) {
        next[index + i] = cleaned[i];
      }
      const focusTarget = Math.min(length - 1, index + cleaned.length);
      inputsRef.current[focusTarget]?.focus();
      emit(next);
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    emit(next);
    if (index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    const next = Array.from({ length }, (_, i) => pasted[i] || '');
    const focusIdx = Math.min(length - 1, pasted.length);
    inputsRef.current[focusIdx]?.focus();
    emit(next);
  };

  return (
    <div className={`grid grid-cols-6 gap-2 sm:gap-2.5 ${hasError ? 'animate-shake' : ''}`}>
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          disabled={disabled}
          value={digit}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          aria-label={`Digit verifikasi ke-${idx + 1}`}
          className={`h-12 sm:h-14 w-full text-center font-mono text-lg sm:text-xl font-bold rounded-xl border transition-all duration-200 focus:outline-none ${
            hasError
              ? 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 focus:ring-4 focus:ring-rose-500/15'
              : digit
                ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/50 text-[#0B1F3B] dark:text-white shadow-sm focus:ring-4 focus:ring-indigo-500/20'
                : 'border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0D1730] text-[#0B1F3B] dark:text-white focus:border-indigo-500 focus:bg-white dark:focus:bg-[#0F1C3A] focus:ring-4 focus:ring-indigo-500/15'
          }`}
        />
      ))}
    </div>
  );
}
