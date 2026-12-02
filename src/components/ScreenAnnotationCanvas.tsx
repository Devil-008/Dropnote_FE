import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  MousePointer2,
  Pencil,
  Highlighter,
  ArrowUpRight,
  Square,
  Type,
  Sparkles,
  Undo2,
  Trash2,
} from 'lucide-react';

export type AnnotationTool =
  | 'pointer'
  | 'pencil'
  | 'highlighter'
  | 'arrow'
  | 'rect'
  | 'text'
  | 'laser';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface AnnotationItem {
  id: string;
  type: 'pencil' | 'highlighter' | 'arrow' | 'rect' | 'text';
  color: string;
  size: number;
  points?: NormalizedPoint[];
  start?: NormalizedPoint;
  end?: NormalizedPoint;
  pos?: NormalizedPoint;
  text?: string;
}

export interface LaserDot {
  x: number;
  y: number;
  color: string;
  expiresAt: number;
}

export const ANNOTATION_COLORS = [
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Indigo', hex: '#6366f1' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'White', hex: '#ffffff' },
];

interface ScreenAnnotationCanvasProps {
  canDraw: boolean;
  tool: AnnotationTool;
  color: string;
  brushSize: number;
  annotations: AnnotationItem[];
  remoteLaser: LaserDot | null;
  onAddAnnotation: (item: AnnotationItem) => void;
  onLaserMove: (dot: { x: number; y: number; color: string }) => void;
}

export function renderAnnotationsToCanvas(
  ctx: CanvasRenderingContext2D,
  items: AnnotationItem[],
  w: number,
  h: number
) {
  for (const item of items) {
    drawItem(ctx, item, w, h);
  }
}

function drawItem(
  ctx: CanvasRenderingContext2D,
  item: AnnotationItem,
  w: number,
  h: number
) {
  const scale = Math.max(0.6, w / 1100);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item.type === 'pencil' && item.points && item.points.length > 0) {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = item.size * scale;
    ctx.beginPath();
    ctx.moveTo(item.points[0].x * w, item.points[0].y * h);
    for (let i = 1; i < item.points.length; i++) {
      ctx.lineTo(item.points[i].x * w, item.points[i].y * h);
    }
    if (item.points.length === 1) {
      ctx.lineTo(item.points[0].x * w + 0.5, item.points[0].y * h + 0.5);
    }
    ctx.stroke();
  } else if (item.type === 'highlighter' && item.points && item.points.length > 0) {
    ctx.strokeStyle = item.color;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = item.size * 3.8 * scale;
    ctx.beginPath();
    ctx.moveTo(item.points[0].x * w, item.points[0].y * h);
    for (let i = 1; i < item.points.length; i++) {
      ctx.lineTo(item.points[i].x * w, item.points[i].y * h);
    }
    ctx.stroke();
  } else if (item.type === 'rect' && item.start && item.end) {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = item.size * scale;
    const x = item.start.x * w;
    const y = item.start.y * h;
    const rw = (item.end.x - item.start.x) * w;
    const rh = (item.end.y - item.start.y) * h;
    ctx.strokeRect(x, y, rw, rh);
  } else if (item.type === 'arrow' && item.start && item.end) {
    ctx.strokeStyle = item.color;
    ctx.fillStyle = item.color;
    ctx.lineWidth = item.size * scale;
    const x1 = item.start.x * w;
    const y1 = item.start.y * h;
    const x2 = item.end.x * w;
    const y2 = item.end.y * h;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = Math.max(10, item.size * 3.6 * scale);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle - Math.PI / 6),
      y2 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      x2 - headLen * Math.cos(angle + Math.PI / 6),
      y2 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  } else if (item.type === 'text' && item.pos && item.text) {
    const fontSize = Math.max(14, Math.round(item.size * 4.8 * scale));
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Inter, sans-serif`;
    ctx.textBaseline = 'top';
    const px = item.pos.x * w;
    const py = item.pos.y * h;
    const metrics = ctx.measureText(item.text);
    const padX = 8 * scale;
    const padY = 4 * scale;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.roundRect(
      px - padX,
      py - padY,
      metrics.width + padX * 2,
      fontSize + padY * 2,
      8 * scale
    );
    ctx.fill();

    ctx.fillStyle = item.color;
    ctx.fillText(item.text, px, py);
  }

  ctx.restore();
}

export const ScreenAnnotationOverlay: React.FC<ScreenAnnotationCanvasProps> = ({
  canDraw,
  tool,
  color,
  brushSize,
  annotations,
  remoteLaser,
  onAddAnnotation,
  onLaserMove,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [draftItem, setDraftItem] = useState<AnnotationItem | null>(null);
  const [textInput, setTextInput] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);
  const [localLaser, setLocalLaser] = useState<LaserDot | null>(null);
  const lastLaserEmitRef = useRef<number>(0);

  // Redraw canvas whenever annotations, draft, laser, or dimensions change
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    for (const item of annotations) {
      drawItem(ctx, item, rect.width, rect.height);
    }
    if (draftItem) {
      drawItem(ctx, draftItem, rect.width, rect.height);
    }

    const now = Date.now();
    const activeLasers = [localLaser, remoteLaser].filter(
      (dot): dot is LaserDot => Boolean(dot && dot.expiresAt > now)
    );
    for (const dot of activeLasers) {
      const lx = dot.x * rect.width;
      const ly = dot.y * rect.height;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, 14, 0, Math.PI * 2);
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.28;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.95;
      ctx.fill();
      ctx.restore();
    }
  }, [annotations, draftItem, localLaser, remoteLaser]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => renderCanvas());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [renderCanvas]);

  // Clear expired laser dots smoothly
  useEffect(() => {
    if (!localLaser && !remoteLaser) return;
    const timer = setInterval(() => {
      const now = Date.now();
      if (localLaser && localLaser.expiresAt <= now) {
        setLocalLaser(null);
      }
      renderCanvas();
    }, 120);
    return () => clearInterval(timer);
  }, [localLaser, remoteLaser, renderCanvas]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || tool === 'pointer') return;
    const pt = getNormalizedPoint(e);

    if (tool === 'text') {
      setTextInput({ x: pt.x, y: pt.y, value: '' });
      return;
    }

    if (tool === 'laser') {
      const dot = { x: pt.x, y: pt.y, color, expiresAt: Date.now() + 1200 };
      setLocalLaser(dot);
      onLaserMove({ x: pt.x, y: pt.y, color });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (tool === 'pencil' || tool === 'highlighter') {
      setDraftItem({
        id,
        type: tool,
        color,
        size: brushSize,
        points: [pt],
      });
    } else if (tool === 'arrow' || tool === 'rect') {
      setDraftItem({
        id,
        type: tool,
        color,
        size: brushSize,
        start: pt,
        end: pt,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;

    if (tool === 'laser' && (e.buttons === 1 || e.pointerType === 'mouse')) {
      const pt = getNormalizedPoint(e);
      setLocalLaser({ x: pt.x, y: pt.y, color, expiresAt: Date.now() + 900 });
      const now = Date.now();
      if (now - lastLaserEmitRef.current > 45) {
        lastLaserEmitRef.current = now;
        onLaserMove({ x: pt.x, y: pt.y, color });
      }
      return;
    }

    if (!draftItem) return;
    const pt = getNormalizedPoint(e);

    if (draftItem.type === 'pencil' || draftItem.type === 'highlighter') {
      setDraftItem((prev) =>
        prev ? { ...prev, points: [...(prev.points || []), pt] } : null
      );
    } else if (draftItem.type === 'arrow' || draftItem.type === 'rect') {
      setDraftItem((prev) => (prev ? { ...prev, end: pt } : null));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draftItem) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }
    onAddAnnotation(draftItem);
    setDraftItem(null);
  };

  const commitText = () => {
    if (!textInput) return;
    const trimmed = textInput.value.trim();
    if (trimmed) {
      onAddAnnotation({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'text',
        color,
        size: brushSize,
        pos: { x: textInput.x, y: textInput.y },
        text: trimmed,
      });
    }
    setTextInput(null);
  };

  const isInteractiveCanvas = canDraw && tool !== 'pointer';

  return (
    <>
      {/* Transparent Drawing Canvas Layer */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`absolute inset-0 w-full h-full z-20 ${
          isInteractiveCanvas
            ? tool === 'text'
              ? 'cursor-text touch-none'
              : 'cursor-crosshair touch-none'
            : 'pointer-events-none'
        }`}
      />

      {/* Floating Inline Text Input when Text Tool is clicked */}
      {canDraw && textInput && (
        <div
          className="absolute z-30"
          style={{
            left: `${Math.min(78, textInput.x * 100)}%`,
            top: `${Math.min(84, textInput.y * 100)}%`,
          }}
        >
          <input
            autoFocus
            type="text"
            value={textInput.value}
            onChange={(e) => setTextInput({ ...textInput, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitText();
              } else if (e.key === 'Escape') {
                setTextInput(null);
              }
            }}
            onBlur={commitText}
            placeholder="Type & press Enter..."
            className="px-3 py-1.5 rounded-xl bg-slate-900/90 border-2 text-sm font-bold shadow-xl focus:outline-none min-w-[170px]"
            style={{ color, borderColor: color }}
          />
        </div>
      )}
    </>
  );
};

interface ScreenAnnotationToolbarProps {
  tool: AnnotationTool;
  setTool: (t: AnnotationTool) => void;
  color: string;
  setColor: (c: string) => void;
  brushSize: number;
  setBrushSize: (s: number) => void;
  canUndo: boolean;
  onUndo: () => void;
  onClear: () => void;
}

export const ScreenAnnotationToolbar: React.FC<ScreenAnnotationToolbarProps> = ({
  tool,
  setTool,
  color,
  setColor,
  brushSize,
  setBrushSize,
  canUndo,
  onUndo,
  onClear,
}) => {
  const tools: Array<{ id: AnnotationTool; label: string; icon: React.ComponentType<any> }> = [
    { id: 'pointer', label: 'Pointer', icon: MousePointer2 },
    { id: 'pencil', label: 'Pencil', icon: Pencil },
    { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
    { id: 'rect', label: 'Box', icon: Square },
    { id: 'text', label: 'Write Text', icon: Type },
    { id: 'laser', label: 'Laser', icon: Sparkles },
  ];

  return (
    <div
      className="w-full mt-3 p-2.5 sm:p-3 rounded-2xl border border-glass-border flex flex-wrap items-center justify-between gap-2.5 shadow-sm"
      style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
    >
      <div className="flex flex-wrap items-center gap-1">
        {tools.map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              title={t.label}
              className={`px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'text-[var(--pill-active-text)] shadow-sm'
                  : 'text-ink-secondary hover:bg-glass-white hover:text-ink-primary'
              }`}
              style={active ? { backgroundColor: 'rgb(var(--bg-pill-rgb))' } : undefined}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-surface-muted/70 border border-glass-border">
          {ANNOTATION_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(c.hex)}
              title={c.name}
              aria-label={`Color ${c.name}`}
              className={`w-5 h-5 rounded-full transition-transform cursor-pointer border ${
                color === c.hex
                  ? 'scale-125 ring-2 ring-brand-primary border-white'
                  : 'border-slate-400/40 hover:scale-110'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-surface-muted/70 border border-glass-border">
          {[2, 4, 7].map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setBrushSize(sz)}
              title={`Size ${sz}`}
              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                brushSize === sz ? 'bg-brand-primary/20' : 'hover:bg-glass-white'
              }`}
            >
              <span
                className="rounded-full bg-ink-primary"
                style={{ width: sz + 4, height: sz + 4 }}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo last stroke"
            className="p-2 rounded-xl bg-surface-muted/70 border border-glass-border text-ink-primary hover:bg-glass-white disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={!canUndo}
            title="Clear all drawings"
            className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 hover:bg-rose-500/20 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
