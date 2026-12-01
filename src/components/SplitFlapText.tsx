import React, { useEffect, useRef, useState, useCallback } from 'react';

const FLAP_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789•-';

interface SplitFlapTextProps {
  text: string;
  icon?: React.ReactNode;
  className?: string;
}

/**
 * Mechanical airport-board style Split-Flap text animation inspired by React Bits.
 * Each character cycles through alphanumeric flaps with a split-hinge tile and 3D flip.
 */
export const SplitFlapText: React.FC<SplitFlapTextProps> = ({
  text,
  icon,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [displayChars, setDisplayChars] = useState<string[]>(() => text.split(''));
  const [flippingMask, setFlippingMask] = useState<boolean[]>(() =>
    text.split('').map(() => false)
  );
  const hasAnimatedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const runFlapAnimation = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const target = text.split('');
    let step = 0;
    const baseSteps = 5;
    const stagger = 0.65;

    timerRef.current = setInterval(() => {
      step += 1;
      let allSettled = true;
      const nextChars: string[] = [];
      const nextMask: boolean[] = [];

      for (let i = 0; i < target.length; i++) {
        const ch = target[i];
        if (ch === ' ') {
          nextChars.push(' ');
          nextMask.push(false);
          continue;
        }
        const settleAt = Math.round(baseSteps + i * stagger);
        if (step >= settleAt) {
          nextChars.push(ch);
          nextMask.push(false);
        } else {
          allSettled = false;
          const randChar = FLAP_CHARS[Math.floor(Math.random() * FLAP_CHARS.length)];
          nextChars.push(randChar);
          nextMask.push(true);
        }
      }

      setDisplayChars(nextChars);
      setFlippingMask(nextMask);

      if (allSettled && timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }, 45);
  }, [text]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !hasAnimatedRef.current) {
          hasAnimatedRef.current = true;
          runFlapAnimation();
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [runFlapAnimation]);

  // Group characters into words so mobile wrapping never splits a word mid-way
  const words: Array<{ startIdx: number; chars: string[] }> = [];
  let cursor = 0;
  text.split(' ').forEach((word) => {
    words.push({ startIdx: cursor, chars: word.split('') });
    cursor += word.length + 1;
  });

  return (
    <div
      ref={containerRef}
      onMouseEnter={runFlapAnimation}
      aria-label={text}
      className={`inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 px-3 py-1.5 rounded-2xl border border-glass-border shadow-xs cursor-default select-none ${className}`}
      style={{ backgroundColor: 'rgba(var(--bg-muted-rgb), 0.72)' }}
    >
      {icon && (
        <span className="text-brand-primary flex items-center justify-center mr-0.5">
          {icon}
        </span>
      )}

      <div
        aria-hidden="true"
        className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
      >
        {words.map((word, wIdx) => (
          <span key={wIdx} className="inline-flex items-center gap-[2px]">
            {word.chars.map((_, cOffset) => {
              const idx = word.startIdx + cOffset;
              const char = displayChars[idx] ?? text[idx];
              const isFlipping = flippingMask[idx];
              return (
                <span
                  key={idx}
                  className="relative inline-flex items-center justify-center min-w-[1.25em] h-[1.55em] px-[3px] rounded-[4px] font-mono text-[11px] sm:text-xs font-bold uppercase tracking-normal border border-glass-border shadow-[0_1px_2px_rgba(0,0,0,0.12)] overflow-hidden transition-transform duration-75"
                  style={{
                    backgroundColor: 'rgb(var(--bg-card-rgb))',
                    color: 'rgb(var(--brand-primary-rgb))',
                    transform: isFlipping ? 'perspective(180px) rotateX(-24deg)' : 'perspective(180px) rotateX(0deg)',
                  }}
                >
                  {/* Subtle top-half shading */}
                  <span
                    className="absolute inset-x-0 top-0 h-1/2 pointer-events-none"
                    style={{ backgroundColor: 'rgba(var(--brand-primary-rgb), 0.05)' }}
                  />
                  {/* Center split-flap hinge line */}
                  <span
                    className="absolute inset-x-0 top-1/2 h-px pointer-events-none"
                    style={{ backgroundColor: 'var(--border-glass)' }}
                  />
                  <span className="relative z-10 leading-none">{char}</span>
                </span>
              );
            })}
          </span>
        ))}
      </div>
    </div>
  );
};
