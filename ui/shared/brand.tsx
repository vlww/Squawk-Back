/** Squawk Back brand marks: original low-poly eagle artwork, inline SVG (no external assets). */
import React from 'react';

type P = { size?: number; className?: string; title?: string };

const a11y = (title?: string) => (title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true as const });

/** The faceted eagle head, facing left. */
export function EagleHead({ size = 48, className, title }: P) {
  return (
    <svg viewBox="96 132 360 300" width={size} height={size} className={className} {...a11y(title)}>
      <polygon points="205,168 268,148 250,205" fill="#FFFFFF" />
      <polygon points="268,148 342,150 250,205" fill="#F4ECFF" />
      <polygon points="342,150 300,220 250,205" fill="#E6D9FA" />
      <polygon points="342,150 430,182 376,204 300,220" fill="#D9C6F7" />
      <polygon points="376,204 440,262 372,250 300,220" fill="#C8AEF1" />
      <polygon points="372,250 392,338 330,282" fill="#B795EB" />
      <polygon points="300,220 372,250 330,282 270,270" fill="#DDCBF8" />
      <polygon points="205,168 250,205 270,270 214,282 204,224" fill="#F8F3FF" />
      <polygon points="270,270 330,282 304,410 284,320" fill="#CBB3F3" />
      <polygon points="214,282 270,270 278,322 252,420 244,318" fill="#E2D3FA" />
      <polygon points="204,226 214,282 236,320 198,402 192,320" fill="#F1E8FE" />
      <polygon points="205,168 150,176 112,206 110,244 128,224 162,214 204,226" fill="#FFB703" />
      <polygon points="205,168 150,176 172,198" fill="#FFD166" />
      <polygon points="162,214 204,226 198,240 152,232" fill="#E08E00" />
      <polygon points="226,198 282,182 262,206" fill="#2A1052" />
      <circle cx="254" cy="197" r="5.5" fill="#FFB703" />
    </svg>
  );
}

/** App icon: the head on its purple chiclet. */
export function AppMark({ size = 40, className }: P) {
  return (
    <span className={`sb-appmark ${className ?? ''}`} style={{ width: size, height: size, borderRadius: size * 0.22 }}>
      <EagleHead size={size * 0.86} />
    </span>
  );
}

/** Spread wings, used large and faint as a watermark. */
export function Wings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 420" className={className} aria-hidden>
      {[
        ['292,170 40,40 84,120', 1], ['292,170 84,120 70,160', 0.9], ['292,184 70,160 112,200', 0.8],
        ['292,196 112,200 96,232', 0.7], ['292,206 96,232 146,258', 0.6], ['292,216 146,258 136,288', 0.5],
        ['292,226 136,288 196,296', 0.42], ['348,170 600,40 556,120', 1], ['348,170 556,120 570,160', 0.9],
        ['348,184 570,160 528,200', 0.8], ['348,196 528,200 544,232', 0.7], ['348,206 544,232 494,258', 0.6],
        ['348,216 494,258 504,288', 0.5], ['348,226 504,288 444,296', 0.42], ['286,166 354,166 366,262 320,250', 0.8],
        ['286,166 320,250 274,262', 0.95], ['274,262 320,250 366,262 320,380', 0.6], ['296,120 340,112 354,166 286,166', 1],
      ].map(([pts, o], i) => (
        <polygon key={i} points={pts as string} fill="currentColor" opacity={o as number} />
      ))}
    </svg>
  );
}

/** Talon: the chronic-defect mark. */
export function Talon({ size = 14, className }: P) {
  return (
    <svg viewBox="20 14 92 100" width={size} height={size} className={className} aria-hidden>
      <polygon points="26,34 62,20 66,50 40,56" fill="currentColor" />
      <polygon points="62,20 92,40 66,50" fill="currentColor" opacity=".85" />
      <polygon points="66,50 92,40 104,76 80,72" fill="currentColor" />
      <polygon points="80,72 104,76 96,108" fill="currentColor" opacity=".8" />
      <polygon points="80,72 96,108 84,92" fill="currentColor" opacity=".65" />
    </svg>
  );
}

/** Feather: the write-up (Squawk) mark. */
export function Feather({ size = 14, className }: P) {
  return (
    <svg viewBox="28 12 76 100" width={size} height={size} className={className} aria-hidden>
      <polygon points="98,18 64,40 46,78 60,70" fill="currentColor" />
      <polygon points="98,18 60,70 74,74 90,52" fill="currentColor" opacity=".8" />
      <polygon points="46,78 60,70 74,74 54,92" fill="currentColor" opacity=".65" />
      <path d="M98 18 L36 106" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

/** A deterministic field of low-poly triangles, for backgrounds. */
export function PolyField({ className, cols = 14, rows = 5, seed = 7 }: { className?: string; cols?: number; rows?: number; seed?: number }) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const w = 100 / cols;
  const h = 100 / rows;
  const pts: Array<Array<[number, number]>> = [];
  for (let r = 0; r <= rows; r++) {
    pts.push([]);
    for (let c = 0; c <= cols; c++) {
      const jx = c === 0 || c === cols ? 0 : (rnd() - 0.5) * w * 0.7;
      const jy = r === 0 || r === rows ? 0 : (rnd() - 0.5) * h * 0.7;
      pts[r].push([c * w + jx, r * h + jy]);
    }
  }
  const tris: Array<{ d: string; o: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [a, b, cc, d] = [pts[r][c], pts[r][c + 1], pts[r + 1][c + 1], pts[r + 1][c]];
      const flip = (r + c) % 2 === 0;
      const t1 = flip ? [a, b, cc] : [a, b, d];
      const t2 = flip ? [a, cc, d] : [b, cc, d];
      for (const t of [t1, t2]) tris.push({ d: t.map((p) => p.join(',')).join(' '), o: rnd() });
    }
  }
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={className} aria-hidden>
      {tris.map((t, i) => (
        <polygon key={i} points={t.d} fill="currentColor" opacity={(t.o * 0.9 + 0.1).toFixed(2)} />
      ))}
    </svg>
  );
}

export function TalonBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="sb-badge sb-badge--chronic">
      <Talon size={12} />
      {children}
    </span>
  );
}
