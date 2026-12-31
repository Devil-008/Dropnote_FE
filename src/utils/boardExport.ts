export type BoardShapeTool =
  | 'rect'
  | 'roundRect'
  | 'circle'
  | 'triangle'
  | 'rightTriangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'parallelogram'
  | 'trapezoid'
  | 'star'
  | 'heart'
  | 'plus'
  | 'cloud'
  | 'callout'
  | 'blockArrowRight';

export type BoardTool =
  | 'select'
  | 'pan'
  | 'pencil'
  | 'arrow'
  | 'doubleArrow'
  | 'line'
  | 'sticky'
  | 'text'
  | 'eraser'
  | BoardShapeTool;

export type BoardFontFamily = 'sans' | 'serif' | 'mono' | 'hand';

export interface BoardPoint {
  x: number;
  y: number;
}

export interface BoardElement {
  id: string;
  type: Exclude<BoardTool, 'select' | 'pan' | 'eraser'>;
  color: string;
  fillColor?: string;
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
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  fontFamily?: BoardFontFamily;
}

export function getFontFamilyCss(family?: BoardFontFamily): string {
  switch (family) {
    case 'serif':
      return 'Georgia, Cambria, "Times New Roman", serif';
    case 'mono':
      return '"JetBrains Mono", "Fira Code", monospace';
    case 'hand':
      return '"Segoe Script", "Comic Sans MS", cursive';
    case 'sans':
    default:
      return '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
  }
}

export const LINE_TOOLS: ReadonlyArray<BoardElement['type']> = ['line', 'arrow', 'doubleArrow'];

export function isLineElement(type: BoardTool): boolean {
  return type === 'line' || type === 'arrow' || type === 'doubleArrow';
}

export function getShapeSvgPath(
  type: BoardShapeTool,
  x: number,
  y: number,
  w: number,
  h: number
): string {
  const f = (n: number) => n.toFixed(1);
  switch (type) {
    case 'rect':
      return `M ${f(x)} ${f(y)} H ${f(x + w)} V ${f(y + h)} H ${f(x)} Z`;
    case 'roundRect': {
      const r = Math.min(20, w * 0.18, h * 0.18);
      return `M ${f(x + r)} ${f(y)} H ${f(x + w - r)} Q ${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)} V ${f(y + h - r)} Q ${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)} H ${f(x + r)} Q ${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)} V ${f(y + r)} Q ${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`;
    }
    case 'circle': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = Math.max(0.5, w / 2);
      const ry = Math.max(0.5, h / 2);
      return `M ${f(cx - rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)} Z`;
    }
    case 'triangle':
      return `M ${f(x + w / 2)} ${f(y)} L ${f(x + w)} ${f(y + h)} L ${f(x)} ${f(y + h)} Z`;
    case 'rightTriangle':
      return `M ${f(x)} ${f(y)} L ${f(x + w)} ${f(y + h)} L ${f(x)} ${f(y + h)} Z`;
    case 'diamond':
      return `M ${f(x + w / 2)} ${f(y)} L ${f(x + w)} ${f(y + h / 2)} L ${f(x + w / 2)} ${f(y + h)} L ${f(x)} ${f(y + h / 2)} Z`;
    case 'pentagon':
      return `M ${f(x + w * 0.5)} ${f(y)} L ${f(x + w)} ${f(y + h * 0.38)} L ${f(x + w * 0.81)} ${f(y + h)} L ${f(x + w * 0.19)} ${f(y + h)} L ${f(x)} ${f(y + h * 0.38)} Z`;
    case 'hexagon':
      return `M ${f(x + w * 0.25)} ${f(y)} L ${f(x + w * 0.75)} ${f(y)} L ${f(x + w)} ${f(y + h * 0.5)} L ${f(x + w * 0.75)} ${f(y + h)} L ${f(x + w * 0.25)} ${f(y + h)} L ${f(x)} ${f(y + h * 0.5)} Z`;
    case 'parallelogram':
      return `M ${f(x + w * 0.2)} ${f(y)} L ${f(x + w)} ${f(y)} L ${f(x + w * 0.8)} ${f(y + h)} L ${f(x)} ${f(y + h)} Z`;
    case 'trapezoid':
      return `M ${f(x + w * 0.2)} ${f(y)} L ${f(x + w * 0.8)} ${f(y)} L ${f(x + w)} ${f(y + h)} L ${f(x)} ${f(y + h)} Z`;
    case 'star': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      const irx = rx * 0.4;
      const iry = ry * 0.4;
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const rX = i % 2 === 0 ? rx : irx;
        const rY = i % 2 === 0 ? ry : iry;
        pts.push(`${i === 0 ? 'M' : 'L'} ${f(cx + rX * Math.cos(angle))} ${f(cy + rY * Math.sin(angle))}`);
      }
      return `${pts.join(' ')} Z`;
    }
    case 'plus': {
      const x1 = x + w * 0.33;
      const x2 = x + w * 0.67;
      const y1 = y + h * 0.33;
      const y2 = y + h * 0.67;
      return `M ${f(x1)} ${f(y)} H ${f(x2)} V ${f(y1)} H ${f(x + w)} V ${f(y2)} H ${f(x2)} V ${f(y + h)} H ${f(x1)} V ${f(y2)} H ${f(x)} V ${f(y1)} H ${f(x1)} Z`;
    }
    case 'blockArrowRight': {
      const headX = x + w * 0.6;
      const yTop = y + h * 0.25;
      const yBot = y + h * 0.75;
      return `M ${f(x)} ${f(yTop)} H ${f(headX)} V ${f(y)} L ${f(x + w)} ${f(y + h * 0.5)} L ${f(headX)} ${f(y + h)} V ${f(yBot)} H ${f(x)} Z`;
    }
    case 'callout': {
      const bodyH = h * 0.78;
      const r = Math.min(14, w * 0.14, bodyH * 0.2);
      return `M ${f(x + r)} ${f(y)} H ${f(x + w - r)} Q ${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)} V ${f(y + bodyH - r)} Q ${f(x + w)} ${f(y + bodyH)} ${f(x + w - r)} ${f(y + bodyH)} H ${f(x + w * 0.38)} L ${f(x + w * 0.18)} ${f(y + h)} L ${f(x + w * 0.22)} ${f(y + bodyH)} H ${f(x + r)} Q ${f(x)} ${f(y + bodyH)} ${f(x)} ${f(y + bodyH - r)} V ${f(y + r)} Q ${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`;
    }
    case 'heart': {
      const sx = (v: number) => f(x + v * w);
      const sy = (v: number) => f(y + v * h);
      return `M ${sx(0.5)} ${sy(0.92)} C ${sx(0.18)} ${sy(0.7)} ${sx(0.02)} ${sy(0.46)} ${sx(0.02)} ${sy(0.28)} C ${sx(0.02)} ${sy(0.1)} ${sx(0.16)} ${sy(0.02)} ${sx(0.31)} ${sy(0.02)} C ${sx(0.41)} ${sy(0.02)} ${sx(0.47)} ${sy(0.09)} ${sx(0.5)} ${sy(0.16)} C ${sx(0.53)} ${sy(0.09)} ${sx(0.59)} ${sy(0.02)} ${sx(0.69)} ${sy(0.02)} C ${sx(0.84)} ${sy(0.02)} ${sx(0.98)} ${sy(0.1)} ${sx(0.98)} ${sy(0.28)} C ${sx(0.98)} ${sy(0.46)} ${sx(0.82)} ${sy(0.7)} ${sx(0.5)} ${sy(0.92)} Z`;
    }
    case 'cloud': {
      const sx = (v: number) => f(x + v * w);
      const sy = (v: number) => f(y + v * h);
      return `M ${sx(0.25)} ${sy(0.82)} H ${sx(0.78)} C ${sx(0.91)} ${sy(0.82)} ${sx(0.98)} ${sy(0.71)} ${sx(0.98)} ${sy(0.58)} C ${sx(0.98)} ${sy(0.46)} ${sx(0.9)} ${sy(0.37)} ${sx(0.79)} ${sy(0.36)} C ${sx(0.76)} ${sy(0.18)} ${sx(0.61)} ${sy(0.06)} ${sx(0.44)} ${sy(0.08)} C ${sx(0.3)} ${sy(0.09)} ${sx(0.2)} ${sy(0.2)} ${sx(0.18)} ${sy(0.34)} C ${sx(0.07)} ${sy(0.37)} ${sx(0.02)} ${sy(0.48)} ${sx(0.02)} ${sy(0.59)} C ${sx(0.02)} ${sy(0.72)} ${sx(0.12)} ${sy(0.82)} ${sx(0.25)} ${sy(0.82)} Z`;
    }
  }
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

  if (isLineElement(el.type)) {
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
    const fillColor = el.fillColor && el.fillColor !== 'transparent' ? escapeXml(el.fillColor) : 'none';

    if (el.type === 'pencil' && el.points && el.points.length > 0) {
      const d = buildSmoothPath(el.points);
      bodyParts.push(
        `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`
      );
    } else if (el.type === 'line') {
      bodyParts.push(
        `<line x1="${el.x1 ?? 0}" y1="${el.y1 ?? 0}" x2="${el.x2 ?? 0}" y2="${el.y2 ?? 0}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />`
      );
    } else if (el.type === 'arrow' || el.type === 'doubleArrow') {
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
      let arrowSvg =
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" />` +
        `<polygon points="${x2},${y2} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${color}" />`;
      if (el.type === 'doubleArrow') {
        const revAngle = angle + Math.PI;
        const q1x = x1 - head * Math.cos(revAngle - Math.PI / 6);
        const q1y = y1 - head * Math.sin(revAngle - Math.PI / 6);
        const q2x = x1 - head * Math.cos(revAngle + Math.PI / 6);
        const q2y = y1 - head * Math.sin(revAngle + Math.PI / 6);
        arrowSvg += `<polygon points="${x1},${y1} ${q1x.toFixed(1)},${q1y.toFixed(1)} ${q2x.toFixed(1)},${q2y.toFixed(1)}" fill="${color}" />`;
      }
      bodyParts.push(arrowSvg);
    } else if (el.type === 'sticky') {
      const x = el.x ?? 0;
      const y = el.y ?? 0;
      const w = el.width ?? 210;
      const h = el.height ?? 175;
      const fs = el.fontSize || 15;
      const fw = el.fontWeight || 'bold';
      const fstyle = el.fontStyle || 'normal';
      const tdec = el.textDecoration || 'none';
      const ffamily = escapeXml(getFontFamilyCss(el.fontFamily));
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
          `<text x="${x + 16}" y="${y + 16 + fs}" fill="#0f172a" font-family="${ffamily}" font-size="${fs}" font-weight="${fw}" font-style="${fstyle}" text-decoration="${tdec}">${tspans}</text>`
      );
    } else if (el.type === 'text') {
      const x = el.x ?? 0;
      const y = el.y ?? 0;
      const fs = el.fontSize || 20;
      const fw = el.fontWeight || 'bold';
      const fstyle = el.fontStyle || 'normal';
      const tdec = el.textDecoration || 'none';
      const ffamily = escapeXml(getFontFamilyCss(el.fontFamily));
      const lines = (el.text || '').split('\n');
      const tspans = lines
        .map(
          (line, i) =>
            `<tspan x="${x}" dy="${i === 0 ? 0 : Math.round(fs * 1.35)}">${escapeXml(line)}</tspan>`
        )
        .join('');
      bodyParts.push(
        `<text x="${x}" y="${y + fs}" fill="${color}" font-family="${ffamily}" font-size="${fs}" font-weight="${fw}" font-style="${fstyle}" text-decoration="${tdec}">${tspans}</text>`
      );
    } else {
      const d = getShapeSvgPath(
        el.type as BoardShapeTool,
        el.x ?? 0,
        el.y ?? 0,
        el.width ?? 100,
        el.height ?? 80
      );
      bodyParts.push(
        `<path d="${d}" fill="${fillColor}" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" />`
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
