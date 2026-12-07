import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck, Copy } from 'lucide-react';

interface QrShareCardProps {
  /** Text/URL encoded locally via `qrcode` (never sent to the server). */
  value?: string;
  /** Optional server-rendered QR image URL if `value` is omitted or fails locally. */
  fallbackSrc?: string;
  title: string;
  description: string;
  icon?: React.ReactNode;
  qrAlt?: string;
  qrWidth?: number;
  qrClassName?: string;
  onCopyLink?: () => void;
  copyLabel?: string;
  className?: string;
}

export const QrShareCard: React.FC<QrShareCardProps> = ({
  value,
  fallbackSrc,
  title,
  description,
  icon,
  qrAlt = 'QR Code',
  qrWidth = 240,
  qrClassName = 'w-24 h-24 object-contain',
  onCopyLink,
  copyLabel = 'Copy Link',
  className = '',
}) => {
  const [localDataUrl, setLocalDataUrl] = useState<string>('');
  const [imgHidden, setImgHidden] = useState(false);

  useEffect(() => {
    let active = true;
    setImgHidden(false);

    if (!value) {
      setLocalDataUrl('');
      return () => {
        active = false;
      };
    }

    QRCode.toDataURL(value, { width: qrWidth, margin: 2 })
      .then((url) => {
        if (active) {
          setLocalDataUrl(url);
        }
      })
      .catch(() => {
        if (active) {
          setLocalDataUrl('');
        }
      });

    return () => {
      active = false;
    };
  }, [value, qrWidth]);

  const resolvedSrc = localDataUrl || fallbackSrc || '';

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-3xl bg-surface-muted/45 border border-glass-border ${className}`}
    >
      <div className="text-center sm:text-left min-w-0">
        <h4 className="font-display font-bold text-ink-primary mb-1 flex items-center justify-center sm:justify-start gap-2">
          {icon ?? <ShieldCheck className="w-5 h-5 text-emerald-500 flex-shrink-0" />}
          <span>{title}</span>
        </h4>
        <p className="text-sm text-ink-muted">{description}</p>
        {onCopyLink && (
          <button
            type="button"
            onClick={onCopyLink}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary hover:underline cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copyLabel}</span>
          </button>
        )}
      </div>

      {resolvedSrc && !imgHidden && (
        <div className="bg-white p-2.5 rounded-2xl flex-shrink-0 shadow-sm border border-slate-200">
          <img
            src={resolvedSrc}
            alt={qrAlt}
            className={qrClassName}
            onError={() => setImgHidden(true)}
          />
        </div>
      )}
    </div>
  );
};
