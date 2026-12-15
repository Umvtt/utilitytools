/**
 * Pure TypeScript 4-corner perspective straightening (homography) and
 * document scan cleanup filters for "Scan to PDF".
 * Zero external dependencies.
 */

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface QuadCorners {
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

export type ScanFilterMode = 'clean' | 'bw' | 'grayscale' | 'original';

export function defaultQuad(): QuadCorners {
  return {
    tl: { x: 0.05, y: 0.05 },
    tr: { x: 0.95, y: 0.05 },
    br: { x: 0.95, y: 0.95 },
    bl: { x: 0.05, y: 0.95 },
  };
}

/**
 * Solves an 8x8 linear system via Gaussian elimination with partial pivoting
 * to find the projective homography H mapping dst (u,v) -> src (x,y).
 */
export function solveHomography(
  dst: [number, number][],
  src: [number, number][]
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [u, v] = dst[i]!;
    const [x, y] = src[i]!;
    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
    b.push(y);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row]![col]!) > Math.abs(A[pivot]![col]!)) {
        pivot = row;
      }
    }
    const tmpRow = A[col]!;
    A[col] = A[pivot]!;
    A[pivot] = tmpRow;
    const tmpB = b[col]!;
    b[col] = b[pivot]!;
    b[pivot] = tmpB;

    const diag = A[col]![col]! || 1e-12;
    for (let j = col; j < n; j++) A[col]![j] = A[col]![j]! / diag;
    b[col] = b[col]! / diag;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row]![col]!;
      for (let j = col; j < n; j++) A[row]![j] = A[row]![j]! - factor * A[col]![j]!;
      b[row] = b[row]! - factor * b[col]!;
    }
  }

  return [b[0]!, b[1]!, b[2]!, b[3]!, b[4]!, b[5]!, b[6]!, b[7]!, 1];
}

/**
 * Estimates a clean rectified output width & height from the 4 quad corners.
 */
export function estimateRectifiedSize(
  quad: QuadCorners,
  srcW: number,
  srcH: number,
  maxDim = 2000
): { width: number; height: number } {
  const dist = (a: Point2D, b: Point2D) =>
    Math.hypot((a.x - b.x) * srcW, (a.y - b.y) * srcH);

  let w = Math.max(dist(quad.tl, quad.tr), dist(quad.bl, quad.br));
  let h = Math.max(dist(quad.tl, quad.bl), dist(quad.tr, quad.br));

  w = Math.max(64, Math.round(w));
  h = Math.max(64, Math.round(h));

  const scale = Math.min(1, maxDim / Math.max(w, h));
  return {
    width: Math.max(64, Math.round(w * scale)),
    height: Math.max(64, Math.round(h * scale)),
  };
}

/**
 * Warps a 4-corner quadrilateral from `srcData` into a straight rectangle
 * using bilinear interpolation, then applies the chosen document cleanup filter.
 */
export function warpAndEnhanceScan(
  srcData: ImageData,
  quad: QuadCorners,
  filter: ScanFilterMode,
  maxDim = 1800
): ImageData {
  const sw = srcData.width;
  const sh = srcData.height;
  const { width: dw, height: dh } = estimateRectifiedSize(quad, sw, sh, maxDim);

  const dstPts: [number, number][] = [
    [0, 0],
    [dw - 1, 0],
    [dw - 1, dh - 1],
    [0, dh - 1],
  ];
  const srcPts: [number, number][] = [
    [quad.tl.x * (sw - 1), quad.tl.y * (sh - 1)],
    [quad.tr.x * (sw - 1), quad.tr.y * (sh - 1)],
    [quad.br.x * (sw - 1), quad.br.y * (sh - 1)],
    [quad.bl.x * (sw - 1), quad.bl.y * (sh - 1)],
  ];

  const H = solveHomography(dstPts, srcPts);
  const out = new Uint8ClampedArray(dw * dh * 4);
  const src = srcData.data;

  for (let v = 0; v < dh; v++) {
    for (let u = 0; u < dw; u++) {
      const wVal = H[6]! * u + H[7]! * v + H[8]!;
      const sx = (H[0]! * u + H[1]! * v + H[2]!) / wVal;
      const sy = (H[3]! * u + H[4]! * v + H[5]!) / wVal;

      const di = (v * dw + u) * 4;
      if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) {
        out[di] = 255;
        out[di + 1] = 255;
        out[di + 2] = 255;
        out[di + 3] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      out[di] = src[i00]! * w00 + src[i10]! * w10 + src[i01]! * w01 + src[i11]! * w11;
      out[di + 1] =
        src[i00 + 1]! * w00 + src[i10 + 1]! * w10 + src[i01 + 1]! * w01 + src[i11 + 1]! * w11;
      out[di + 2] =
        src[i00 + 2]! * w00 + src[i10 + 2]! * w10 + src[i01 + 2]! * w01 + src[i11 + 2]! * w11;
      out[di + 3] = 255;
    }
  }

  applyScanFilterInPlace(out, filter);
  return new ImageData(out, dw, dh);
}

/**
 * Applies a document cleanup filter to RGBA pixels in place.
 */
export function applyScanFilterInPlace(
  pixels: Uint8ClampedArray,
  filter: ScanFilterMode
): void {
  if (filter === 'original') return;

  // Estimate 90th-percentile luminance as paper white point
  const hist = new Uint32Array(256);
  const totalPx = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const luma = Math.round(0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!);
    hist[luma] = hist[luma]! + 1;
  }

  let acc = 0;
  let whitePt = 230;
  let blackPt = 25;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= totalPx * 0.03 && blackPt === 25) blackPt = v;
    if (acc >= totalPx * 0.85) {
      whitePt = Math.max(120, v);
      break;
    }
  }
  const range = Math.max(30, whitePt - blackPt);

  if (filter === 'clean') {
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        let v = ((pixels[i + c]! - blackPt) / range) * 255;
        // Slight S-curve to whiten paper background while keeping ink dark
        v = v > 210 ? 255 : Math.max(0, Math.min(255, v * 1.05));
        pixels[i + c] = v;
      }
    }
  } else if (filter === 'grayscale') {
    for (let i = 0; i < pixels.length; i += 4) {
      const luma = 0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
      const norm = Math.max(0, Math.min(255, ((luma - blackPt) / range) * 255));
      pixels[i] = norm;
      pixels[i + 1] = norm;
      pixels[i + 2] = norm;
    }
  } else if (filter === 'bw') {
    const threshold = blackPt + range * 0.58;
    for (let i = 0; i < pixels.length; i += 4) {
      const luma = 0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
      const v = luma >= threshold ? 255 : 0;
      pixels[i] = v;
      pixels[i + 1] = v;
      pixels[i + 2] = v;
    }
  }
}
