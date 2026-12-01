import React from 'react';

export interface RingSegment {
  value: number;
  color: string;
  label?: string;
}

interface SegmentedRingProps {
  /** Percentage 0-100 when showing single progress, or auto-computed from segments */
  percentage?: number;
  /** Optional multi-color segments (like Documents / Images / Video / Others) */
  segments?: RingSegment[];
  size?: number;
  dotCount?: number;
  centerLabel: string;
  centerSublabel?: string;
}

/**
 * Segmented circular dot-ring gauge inspired by modern storage/transfer dashboards.
 */
export const SegmentedRing: React.FC<SegmentedRingProps> = ({
  percentage = 0,
  segments,
  size = 176,
  dotCount = 32,
  centerLabel,
  centerSublabel,
}) => {
  const center = size / 2;
  const radius = size * 0.4;
  const dotRadius = Math.max(3.2, size * 0.026);

  // Build color assignment for each dot around the circle
  const dotColors: string[] = [];
  if (segments && segments.length > 0) {
    const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
    if (total <= 0) {
      for (let i = 0; i < dotCount; i++) dotColors.push('rgba(148, 163, 184, 0.22)');
    } else {
      let cursor = 0;
      for (const seg of segments) {
        const count = Math.round((seg.value / total) * dotCount);
        for (let j = 0; j < count && cursor < dotCount; j++) {
          dotColors.push(seg.color);
          cursor++;
        }
      }
      while (dotColors.length < dotCount) {
        dotColors.push(segments[segments.length - 1]?.color || 'rgb(var(--brand-primary-rgb))');
      }
    }
  } else {
    const activeDots = Math.round((Math.min(100, Math.max(0, percentage)) / 100) * dotCount);
    for (let i = 0; i < dotCount; i++) {
      if (i < activeDots) {
        const ratio = i / Math.max(1, activeDots);
        dotColors.push(
          ratio < 0.5
            ? 'rgb(var(--brand-primary-rgb))'
            : ratio < 0.85
            ? 'rgb(var(--brand-secondary-rgb))'
            : 'rgb(var(--brand-accent-rgb))'
        );
      } else {
        dotColors.push('rgba(148, 163, 184, 0.22)');
      }
    }
  }

  return (
    <div
      className="relative inline-flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {dotColors.map((color, idx) => {
          const angle = (idx / dotCount) * Math.PI * 2 - Math.PI / 2;
          const x = center + radius * Math.cos(angle);
          const y = center + radius * Math.sin(angle);
          return (
            <circle
              key={idx}
              cx={x}
              cy={y}
              r={dotRadius}
              fill={color}
              className="transition-colors duration-300"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="font-display font-bold text-2xl sm:text-3xl text-ink-primary leading-none">
          {centerLabel}
        </span>
        {centerSublabel && (
          <span className="text-[11px] font-medium text-ink-muted mt-1.5 leading-tight">
            {centerSublabel}
          </span>
        )}
      </div>
    </div>
  );
};
