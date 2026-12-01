import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface StrokeTextProps {
  text: string;
  className?: string;
}

/**
 * Animated Stroke-to-Fill text effect inspired by React Bits Stroke Text.
 * Outlines draw dynamically and then smoothly flood with the active theme gradient.
 */
export const StrokeText: React.FC<StrokeTextProps> = ({ text, className = '' }) => {
  const gradId = useId().replace(/:/g, '');
  const textRef = useRef<SVGTextElement | null>(null);
  const [box, setBox] = useState({ x: 0, y: -48, width: 470, height: 64 });
  const [replayKey, setReplayKey] = useState(0);

  useEffect(() => {
    const measure = () => {
      if (!textRef.current) return;
      try {
        const bbox = textRef.current.getBBox();
        if (bbox.width > 0 && bbox.height > 0) {
          setBox({
            x: bbox.x - 4,
            y: bbox.y - 4,
            width: bbox.width + 8,
            height: bbox.height + 8,
          });
        }
      } catch {
        // Ignore measurement errors before SVG mount
      }
    };

    measure();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measure);
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text]);

  return (
    <span
      className={`inline-block align-baseline max-w-full cursor-pointer select-none ${className}`}
      onMouseEnter={() => setReplayKey((k) => k + 1)}
      title={text}
    >
      <svg
        key={replayKey}
        viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
        className="w-full h-[1.15em] overflow-visible inline-block align-middle"
        role="img"
        aria-label={text}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgb(var(--brand-primary-rgb))" />
            <stop offset="55%" stopColor="rgb(var(--brand-secondary-rgb))" />
            <stop offset="100%" stopColor="rgb(var(--brand-accent-rgb))" />
          </linearGradient>
        </defs>

        {/* Animated Stroke Outline Draw + Gradient Fill Flood */}
        <motion.text
          ref={textRef}
          x="0"
          y="0"
          dominantBaseline="alphabetic"
          className="font-display font-bold"
          style={{
            fontSize: '56px',
            letterSpacing: '-0.025em',
            fontFamily: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif',
          }}
          fill={`url(#${gradId})`}
          stroke={`url(#${gradId})`}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="650"
          initial={{
            strokeDashoffset: 650,
            fillOpacity: 0,
            strokeOpacity: 1,
          }}
          animate={{
            strokeDashoffset: 0,
            fillOpacity: 1,
            strokeOpacity: 0.25,
          }}
          transition={{
            strokeDashoffset: { duration: 1.25, ease: 'easeInOut' },
            fillOpacity: { duration: 0.65, delay: 0.85, ease: 'easeOut' },
            strokeOpacity: { duration: 0.5, delay: 1.0, ease: 'easeOut' },
          }}
        >
          {text}
        </motion.text>
      </svg>
    </span>
  );
};
