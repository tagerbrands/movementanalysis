/**
 * Single source of truth for the app's brand cyclone logo (🌀) styled in the
 * exact palette (#663366 primary plum, #E5007D magenta, #0076E0 / #0099CC blue-cyan).
 */

export type BrandLogoVariant = 'onDark' | 'onLight' | 'badge';

interface LogoPalette {
  bg?: string;
  ring: string;
  armA: string;
  armB: string;
  dot: string;
}

const PALETTES: Record<BrandLogoVariant, LogoPalette> = {
  onDark: {
    ring: '#FFFFFF',
    armA: '#E5007D',
    armB: '#38B6FF',
    dot: '#FFFFFF',
  },
  onLight: {
    ring: '#663366',
    armA: '#E5007D',
    armB: '#0076E0',
    dot: '#663366',
  },
  badge: {
    bg: '#663366',
    ring: '#FFFFFF',
    armA: '#E5007D',
    armB: '#38B6FF',
    dot: '#FFFFFF',
  },
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Generates a smooth closed SVG path for one gracefully tapered cyclone spiral arm.
 */
function computeTaperedArmPoints(
  cx: number,
  cy: number,
  startDeg: number,
  sweepDeg: number,
  rStart: number,
  rEnd: number,
  wStart: number,
  wEnd: number,
  steps = 32
): Array<[number, number]> {
  const outer: Array<[number, number]> = [];
  const inner: Array<[number, number]> = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ease = t * (1.15 - 0.15 * t);
    const angle = degToRad(startDeg + sweepDeg * t);
    const r = rStart + (rEnd - rStart) * ease;
    const halfW = (wStart + (wEnd - wStart) * Math.pow(t, 0.85)) * 0.5;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    outer.push([cx + (r + halfW) * cos, cy + (r + halfW) * sin]);
    inner.push([cx + (r - halfW) * cos, cy + (r - halfW) * sin]);
  }

  return [...outer, ...inner.reverse()];
}

function pointsToSvgPath(pts: Array<[number, number]>): string {
  if (pts.length === 0) return '';
  const fmt = (n: number) => n.toFixed(2);
  let d = `M ${fmt(pts[0][0])} ${fmt(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${fmt(pts[i][0])} ${fmt(pts[i][1])}`;
  }
  return `${d} Z`;
}

// Precomputed spiral geometry in 64x64 coordinate space (centered at 32, 32)
const ARM_A_POINTS = computeTaperedArmPoints(32, 32, 118, 225, 10.6, 26.2, 6.2, 1.5, 36);
const ARM_B_POINTS = computeTaperedArmPoints(32, 32, 298, 225, 10.6, 26.2, 6.2, 1.5, 36);

export const BRAND_LOGO_ARM_A_PATH = pointsToSvgPath(ARM_A_POINTS);
export const BRAND_LOGO_ARM_B_PATH = pointsToSvgPath(ARM_B_POINTS);

export function getBrandLogoPalette(variant: BrandLogoVariant): LogoPalette {
  return PALETTES[variant];
}

/**
 * Draws the brand cyclone logo directly onto a 2D canvas context at (x, y) with width/height = size.
 */
export function drawBrandLogoOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  variant: BrandLogoVariant = 'onLight'
): void {
  const palette = PALETTES[variant];
  const scale = size / 64;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (palette.bg) {
    ctx.fillStyle = palette.bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, 64, 64, 14);
    ctx.fill();
  }

  // Sweeping tapered outer spiral arms
  const drawPoly = (pts: Array<[number, number]>, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    ctx.fill();
  };

  drawPoly(ARM_A_POINTS, palette.armA);
  drawPoly(ARM_B_POINTS, palette.armB);

  // Crisp inner vortex ring
  ctx.strokeStyle = palette.ring;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(32, 32, 9.8, 0, Math.PI * 2);
  ctx.stroke();

  // Solid center eye dot
  ctx.fillStyle = palette.dot;
  ctx.beginPath();
  ctx.arc(32, 32, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Renders the brand cyclone logo to a crisp transparent PNG data URL (for jsPDF & ExcelJS).
 */
export function renderBrandLogoPngDataUrl(
  variant: BrandLogoVariant = 'onDark',
  pixelSize = 128
): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawBrandLogoOnCanvas(ctx, 0, 0, pixelSize, variant);
  return canvas.toDataURL('image/png');
}
