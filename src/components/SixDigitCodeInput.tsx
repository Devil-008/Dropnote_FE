import React, { useRef } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { useToastStore } from './Toast';

interface SixDigitCodeInputProps {
  value: string;
  onChange: (nextCode: string) => void;
  size?: 'md' | 'lg';
}

function extractSixDigits(raw: string): string {
  const match = raw.match(/(\d{6})/);
  if (match) return match[1];
  return raw.replace(/\D/g, '').slice(0, 6);
}

/**
 * Shared 6-box interactive code input with auto-advance, backspace/arrow navigation,
 * smart paste (handles raw 6-digit codes or full share URLs), and Paste/Clear buttons.
 */
export const SixDigitCodeInput: React.FC<SixDigitCodeInputProps> = ({
  value,
  onChange,
  size = 'lg',
}) => {
  const showToast = useToastStore((s) => s.showToast);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    if (cleaned.length > 1) {
      const pasted = extractSixDigits(rawValue);
      onChange(pasted);
      const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    onChange(next.join(''));
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text');
    const extracted = extractSixDigits(text);
    if (extracted) {
      onChange(extracted);
      const focusIdx = Math.min(5, extracted.length - 1);
      inputRefs.current[focusIdx]?.focus();
    }
  };

  const handlePasteButton = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const extracted = extractSixDigits(text);
      if (extracted.length > 0) {
        onChange(extracted);
        const focusIdx = Math.min(5, extracted.length - 1);
        inputRefs.current[focusIdx]?.focus();
        showToast('Code pasted!');
      } else {
        showToast('No 6-digit code found in clipboard.', 'info');
      }
    } catch {
      showToast('Clipboard access unavailable.', 'error');
    }
  };

  const boxHeight =
    size === 'md'
      ? 'h-12 sm:h-14 text-xl sm:text-2xl'
      : 'h-14 sm:h-16 text-2xl sm:text-3xl';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={digit}
            onChange={(e) => handleDigitChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            aria-label={`Code digit ${idx + 1}`}
            placeholder="•"
            className={`w-full ${boxHeight} text-center font-mono font-bold bg-glass-black border-2 border-glass-border rounded-2xl focus:outline-none focus:border-brand-primary text-ink-primary placeholder:text-ink-muted/35 transition-all`}
          />
        ))}
      </div>

      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={handlePasteButton}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface-muted border border-glass-border text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
        >
          <ClipboardPaste className="w-3.5 h-3.5" /> Paste Code
        </button>
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              inputRefs.current[0]?.focus();
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-ink-muted hover:text-rose-500 transition-colors cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};
