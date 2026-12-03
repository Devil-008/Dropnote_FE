export type BoardTool =
  | 'select'
  | 'pan'
  | 'pencil'
  | 'arrow'
  | 'line'
  | 'rect'
  | 'circle'
  | 'diamond'
  | 'sticky'
  | 'text'
  | 'eraser';

export interface BoardPoint {
  x: number;
  y: number;
}

export interface BoardElement {
  id: string;
  type: 'pencil' | 'arrow' | 'line' | 'rect' | 'circle' | 'diamond' | 'sticky' | 'text';
  color: string;
  strokeWidth: number;
  points?: BoardPoint[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  text?: string;
  fontSize?: number;
}

export function buildSmoothPath(points: BoardPoint[]): string {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.5} ${points[0].y + 0.5}`;
  }
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function getElementBounds(el: BoardElement): { x: number; y: number; width: number; height: number } {
  if (el.type === 'pencil' && el.points && el.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of el.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = Math.max(6, el.strokeWidth * 2);
    return {
      x: minX - pad,
      y: minY - pad,
      width: Math.max(12, maxX - minX + pad * 2),
      height: Math.max(12, maxY - minY + pad * 2),
    };
  }

  if (el.type === 'line' || el.type === 'arrow') {
    const x1 = el.x1 ?? 0;
    const y1 = el.y1 ?? 0;
    const x2 = el.x2 ?? 0;
    const y2 = el.y2 ?? 0;
    const pad = 10;
    const minX = Math.min(x1, x2) - pad;
    const minY = Math.min(y1, y2) - pad;
    return {
      x: minX,
      y: minY,
      width: Math.max(20, Math.abs(x2 - x1) + pad * 2),
      height: Math.max(20, Math.abs(y2 - y1) + pad * 2),
    };
  }

  if (el.type === 'text') {
    const lines = (el.text || 'Text').split('\n');
    const fs = el.fontSize || 20;
    const maxLen = Math.max(...lines.map((l) => l.length), 4);
    return {
      x: el.x ?? 0,
      y: el.y ?? 0,
      width: el.width ?? Math.max(90, maxLen * fs * 0.62 + 16),
      height: el.height ?? Math.max(32, lines.length * fs * 1.35 + 8),
    };
  }

  return {
    x: el.x ?? 0,
    y: el.y ?? 0,
    width: Math.max(16, el.width ?? 160),
    height: Math.max(16, el.height ?? 140),
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const result: string[] = [];
  for (const paragraph of (text || '').split('\n')) {
    if (!paragraph) {
      result.push('');
      continue;
    }
    const words = paragraph.split(' ');
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length <= maxCharsPerLine) {
        current = (current + ' ' + word).trim();
      } else {
        if (current) result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result.length > 0 ? result : [''];
}

export function buildBoardSvgString(elements: BoardElement[], backgroundColor = '#ffffff'): string {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    const b = getElementBounds(el);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }

  const padding = 64;
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 1200;
    maxY = 760;
  } else {
    minX -= padding;
    minY -= padding;
    maxX += padding;
    maxY += padding;
  }

  const width = Math.max(600, Math.round(maxX - minX));
  const height = Math.max(400, Math.round(maxY - minY));

  const bodyParts: string[] = [
    `<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${escapeXml(backgroundColor)}" />`,
  ];

  for (const el of elements) {
    const sw = el.strokeWidth || 3;
    const color = escapeXml(el.color || '#6366f1');

    if (el.type === 'pencil' && el.points && el.points.length > 0) {
      const d = buildSmoothPath(el.points);
      bodyParts.push(
        `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`
      );
    } else if (el.type === 'line') {
      bodyParts.push(
        `<line x1="${el.x1 ?? 0}" y1="${el.y1 ?? 0}" x2="${el.x2 ?? 0}" y2="${el.y2 ?? 0}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />`
      );
    } else if (el.type === 'arrow') {
      const x1 = el.x1 ?? 0;
      const y1 = el.y1 ?? 0;
      const x2 = el.x2 ?? 0;
      const y2 = el.y2 ?? 0;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.max(12, sw * 4);
      const p1x = x2 - head * Math.cos(angle - Math.PI / 6);
      const p1y = y2 - head * Math.sin(angle - Math.PI / 6);
      const p2x = x2 - head * Math.cos(angle + Math.PI / 6);
      const p2y = y2 - head * Math.sin(angle + Math.PI / 6);
      bodyParts.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />` +
          `<polygon points="${x2},${y2} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${color}" />`
      );
    } else if (el.type === 'rect') {
      bodyParts.push(
        `<rect x="${el.x ?? 0}" y="${el.y ?? 0}" width="${el.width ?? 100}" height="${el.height ?? 80}" rx="10" fill="none" stroke="${color}" stroke-width="${sw}" />`
      );
    } else if (el.type === 'circle') {
      const w = el.width ?? 100;
      const h = el.height ?? 100;
      const cx = (el.x ?? 0) + w / 2;
      const cy = (el.y ?? 0) + h / 2;
      bodyParts.push(
        `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" fill="none" stroke="${color}" stroke-width="${sw}" />`
      );
    } else if (el.type === 'diamond') {
      const x = el.x ?? 0;
      const y = el.y ?? 0;
      const w = el.width ?? 120;
      const h = el.height ?? 90;
      const pts = `${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`;
      bodyParts.push(
        `<polygon points="${pts}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round" />`
      );
    } else if (el.type === 'sticky') {
      const x = el.x ?? 0;
      const y = el.y ?? 0;
      const w = el.width ?? 210;
      const h = el.height ?? 175;
      const fs = el.fontSize || 15;
      const lineStep = Math.round(fs * 1.35);
      const charsPerLine = Math.max(10, Math.floor((w - 28) / (fs * 0.58)));
      const lines = wrapTextLines(el.text || '', charsPerLine);
      const maxLines = Math.max(1, Math.floor((h - 24) / lineStep));
      const tspans = lines
        .slice(0, maxLines)
        .map(
          (line, i) =>
            `<tspan x="${x + 16}" dy="${i === 0 ? 0 : lineStep}">${escapeXml(line)}</tspan>`
        )
        .join('');
      bodyParts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${color}" stroke="rgba(15,23,42,0.12)" stroke-width="1.5" />` +
          `<text x="${x + 16}" y="${y + 16 + fs}" fill="#0f172a" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="${fs}" font-weight="600">${tspans}</text>`
      );
    } else if (el.type === 'text') {
      const x = el.x ?? 0;
      const y = el.y ?? 0;
      const fs = el.fontSize || 20;
      const lines = (el.text || '').split('\n');
      const tspans = lines
        .map(
          (line, i) =>
            `<tspan x="${x}" dy="${i === 0 ? 0 : Math.round(fs * 1.35)}">${escapeXml(line)}</tspan>`
        )
        .join('');
      bodyParts.push(
        `<text x="${x}" y="${y + fs}" fill="${color}" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="${fs}" font-weight="600">${tspans}</text>`
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">${bodyParts.join('')}</svg>`;
}

export function exportBoardAsSvg(
  elements: BoardElement[],
  filename: string,
  backgroundColor = '#ffffff'
) {
  const svgString = buildBoardSvgString(elements, backgroundColor);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBoardAsPng(
  elements: BoardElement[],
  filename: string,
  backgroundColor = '#ffffff'
): Promise<void> {
  return new Promise((resolve, reject) => {
    const svgString = buildBoardSvgString(elements, backgroundColor);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      try {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);

        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('PNG generation failed'));
            return;
          }
          const dlUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = dlUrl;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
          resolve();
        }, 'image/png');
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };

    img.src = url;
  });
}
