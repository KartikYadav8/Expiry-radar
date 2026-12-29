/**
 * On-Device OCR Pipeline — Figure 3.3:
 * 1. Capture photo of date
 * 2. Crop and improve contrast (canvas preprocessing, 100% in browser)
 * 3. Run Tesseract.js OCR (with multi-pass fallback for glare, shadows, light-on-dark, and dot-matrix text)
 * 4. Extract date patterns via dateParser.js
 *
 * Images never leave the user's device.
 */
import { extractDatesFromText } from './dateParser.js';

/** Load a File/Blob or dataURL into an HTMLImageElement. */
export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

/**
 * Apply a fast 3x3 box blur on grayscale pixel intensities (stored in R/G/B)
 * to help join individual ink dots in dot-matrix expiry dates.
 */
function applyBoxBlur3x3(data, width, height) {
  const src = new Uint8ClampedArray(width * height);
  for (let i = 0; i < width * height; i++) {
    src[i] = data[i * 4];
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const sum =
        src[idx - width - 1] + src[idx - width] + src[idx - width + 1] +
        src[idx - 1] + src[idx] + src[idx + 1] +
        src[idx + width - 1] + src[idx + width] + src[idx + width + 1];
      const v = Math.round(sum / 9);
      const o = idx * 4;
      data[o] = data[o + 1] = data[o + 2] = v;
    }
  }
}

/**
 * Morphological dilation of dark ink (3x3 min filter on grayscale/binary pixels).
 * Expands thin 1-2px dot-matrix dots so neighboring dots fuse into solid strokes
 * that Tesseract.js can recognize reliably.
 */
function applyDilateDark3x3(data, width, height, iterations = 1) {
  let src = new Uint8ClampedArray(width * height);
  for (let i = 0; i < width * height; i++) src[i] = data[i * 4];

  for (let iter = 0; iter < iterations; iter++) {
    const dst = new Uint8ClampedArray(src);
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        let m = src[idx];
        const n1 = src[idx - width - 1]; if (n1 < m) m = n1;
        const n2 = src[idx - width]; if (n2 < m) m = n2;
        const n3 = src[idx - width + 1]; if (n3 < m) m = n3;
        const n4 = src[idx - 1]; if (n4 < m) m = n4;
        const n5 = src[idx + 1]; if (n5 < m) m = n5;
        const n6 = src[idx + width - 1]; if (n6 < m) m = n6;
        const n7 = src[idx + width]; if (n7 < m) m = n7;
        const n8 = src[idx + width + 1]; if (n8 < m) m = n8;
        dst[idx] = m;
      }
    }
    src = dst;
  }

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    data[o] = data[o + 1] = data[o + 2] = src[i];
  }
}

/**
 * Morphological erosion of dark ink (3x3 max filter on grayscale/binary pixels).
 * Paired after dilation (morphological closing) to join dot-matrix gaps while
 * restoring original stroke thickness so digits don't blob together.
 */
function applyErodeDark3x3(data, width, height, iterations = 1) {
  let src = new Uint8ClampedArray(width * height);
  for (let i = 0; i < width * height; i++) src[i] = data[i * 4];

  for (let iter = 0; iter < iterations; iter++) {
    const dst = new Uint8ClampedArray(src);
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        let m = src[idx];
        const n1 = src[idx - width - 1]; if (n1 > m) m = n1;
        const n2 = src[idx - width]; if (n2 > m) m = n2;
        const n3 = src[idx - width + 1]; if (n3 > m) m = n3;
        const n4 = src[idx - 1]; if (n4 > m) m = n4;
        const n5 = src[idx + 1]; if (n5 > m) m = n5;
        const n6 = src[idx + width - 1]; if (n6 > m) m = n6;
        const n7 = src[idx + width]; if (n7 > m) m = n7;
        const n8 = src[idx + width + 1]; if (n8 > m) m = n8;
        dst[idx] = m;
      }
    }
    src = dst;
  }

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    data[o] = data[o + 1] = data[o + 2] = src[i];
  }
}

/**
 * Fast local-mean adaptive binarization using an integral image.
 * Works much better than a single global threshold on shadowed, curved, or glossy packs.
 */
function applyAdaptiveThreshold(data, width, height, radius = 15, cOffset = 9) {
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOff = (y + 1) * stride;
    const prevOff = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += data[(y * width + x) * 4];
      integral[rowOff + x + 1] = integral[prevOff + x + 1] + rowSum;
    }
  }

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      const mean = sum / count;
      const o = (y * width + x) * 4;
      const bin = data[o] < mean - cOffset ? 0 : 255;
      data[o] = data[o + 1] = data[o + 2] = bin;
    }
  }
}

/**
 * Solve a 3x3 linear system Ax = b via Gaussian elimination with partial pivoting.
 * Returns [x0, x1, x2] or null if singular.
 */
function solve3x3(A, b) {
  const m = [
    [A[0][0], A[0][1], A[0][2], b[0]],
    [A[1][0], A[1][1], A[1][2], b[1]],
    [A[2][0], A[2][1], A[2][2], b[2]],
  ];
  for (let i = 0; i < 3; i++) {
    let pivot = i;
    for (let r = i + 1; r < 3; r++) {
      if (Math.abs(m[r][i]) > Math.abs(m[pivot][i])) pivot = r;
    }
    if (Math.abs(m[pivot][i]) < 1e-9) return null;
    if (pivot !== i) [m[i], m[pivot]] = [m[pivot], m[i]];
    const div = m[i][i];
    for (let c = i; c < 4; c++) m[i][c] /= div;
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const factor = m[r][i];
      for (let c = i; c < 4; c++) m[r][c] -= factor * m[i][c];
    }
  }
  return [m[0][3], m[1][3], m[2][3]];
}

/**
 * Straighten curved text baselines (common on cylindrical bottles/jars).
 * Fits a smooth quadratic curve through the vertical center-of-mass of dark ink
 * across vertical strips, then shifts each column so the baseline becomes flat.
 */
function dewarpCurvedCanvas(srcCanvas) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const srcData = sctx.getImageData(0, 0, w, h).data;

  const numStrips = Math.min(28, Math.max(10, Math.round(w / 32)));
  const stripW = w / numStrips;
  const pts = [];

  for (let s = 0; s < numStrips; s++) {
    const x0 = Math.floor(s * stripW);
    const x1 = Math.min(w, Math.floor((s + 1) * stripW));
    let sumY = 0;
    let count = 0;
    for (let y = 0; y < h; y++) {
      for (let x = x0; x < x1; x++) {
        if (srcData[(y * w + x) * 4] < 128) {
          sumY += y;
          count++;
        }
      }
    }
    if (count >= 20) {
      const cx = (x0 + x1) / 2;
      const u = (cx / w) * 2 - 1; // normalize [-1, 1]
      pts.push({ u, y: sumY / count });
    }
  }

  if (pts.length < 6) return srcCanvas;

  // Normal equations for y(u) = a*u^2 + b*u + c
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  let sy0 = 0, sy1 = 0, sy2 = 0;
  for (const p of pts) {
    const u2 = p.u * p.u;
    s0 += 1;
    s1 += p.u;
    s2 += u2;
    s3 += u2 * p.u;
    s4 += u2 * u2;
    sy0 += p.y;
    sy1 += p.u * p.y;
    sy2 += u2 * p.y;
  }

  const coef = solve3x3(
    [
      [s4, s3, s2],
      [s3, s2, s1],
      [s2, s1, s0],
    ],
    [sy2, sy1, sy0]
  );
  if (!coef) return srcCanvas;

  const [a, b, c] = coef;
  const shifts = new Int32Array(w);
  let yMin = Infinity;
  let yMax = -Infinity;
  const yCurve = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    const u = (x / w) * 2 - 1;
    const yv = a * u * u + b * u + c;
    yCurve[x] = yv;
    if (yv < yMin) yMin = yv;
    if (yv > yMax) yMax = yv;
  }

  const bend = yMax - yMin;
  // Skip if already nearly flat or unrealistically extreme
  if (bend < 6 || bend > h * 0.45) return srcCanvas;

  const targetY = (yMin + yMax) / 2;
  let minShift = 0;
  let maxShift = 0;
  for (let x = 0; x < w; x++) {
    const sh = Math.round(targetY - yCurve[x]);
    shifts[x] = sh;
    if (sh < minShift) minShift = sh;
    if (sh > maxShift) maxShift = sh;
  }

  const pad = 20;
  const outH = h + (maxShift - minShift) + pad * 2;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w + pad * 2;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d');
  octx.fillStyle = '#fff';
  octx.fillRect(0, 0, outCanvas.width, outCanvas.height);

  const outImg = octx.getImageData(0, 0, outCanvas.width, outCanvas.height);
  const dstData = outImg.data;
  const baseOffsetY = pad - minShift;

  for (let x = 0; x < w; x++) {
    const dy = baseOffsetY + shifts[x];
    const ox = x + pad;
    for (let y = 0; y < h; y++) {
      const oy = y + dy;
      if (oy < 0 || oy >= outH) continue;
      const si = (y * w + x) * 4;
      const di = (oy * outCanvas.width + ox) * 4;
      dstData[di] = srcData[si];
      dstData[di + 1] = srcData[si + 1];
      dstData[di + 2] = srcData[si + 2];
      dstData[di + 3] = 255;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Add a clean white border margin around a preprocessed canvas (helps Tesseract LSTM layout detection).
 */
function addWhitePadding(srcCanvas, pad = 24) {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = srcCanvas.width + pad * 2;
  outCanvas.height = srcCanvas.height + pad * 2;
  const ctx = outCanvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  ctx.drawImage(srcCanvas, pad, pad);
  return outCanvas;
}

/**
 * Draw image onto a canvas applying rotation, normalized crop box, grayscale,
 * contrast boost, optional inversion, smoothing, adaptive/global thresholding,
 * morphological dot-matrix closing (dilate + erode dark pixels), and curved-baseline dewarp.
 */
export function preprocessImageToCanvas(
  img,
  {
    rotation = 0,
    crop = { x: 0, y: 0, w: 1, h: 1 },
    grayscale = true,
    contrast = 1.45,
    threshold = 0, // 0 disables hard thresholding; 1..255 applies binary threshold
    adaptiveThreshold = false,
    adaptiveOffset = 9,
    invert = false,
    smooth = false,
    dilate = 0,
    erode = 0,
    dewarp = false,
    pad = 0,
    maxWidth = 1400,
    minWidth = 800,
    maxUpscale = 3.0,
  } = {}
) {
  // First rotate full image onto an intermediate canvas if needed
  const normRot = ((rotation % 360) + 360) % 360;
  const swap = normRot === 90 || normRot === 270;
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = swap ? img.naturalHeight || img.height : img.naturalWidth || img.width;
  rotCanvas.height = swap ? img.naturalWidth || img.width : img.naturalHeight || img.height;
  const rctx = rotCanvas.getContext('2d');
  rctx.save();
  rctx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
  rctx.rotate((normRot * Math.PI) / 180);
  rctx.drawImage(
    img,
    -(img.naturalWidth || img.width) / 2,
    -(img.naturalHeight || img.height) / 2
  );
  rctx.restore();

  // Apply crop box (normalized 0..1)
  const sx = Math.max(0, Math.round(crop.x * rotCanvas.width));
  const sy = Math.max(0, Math.round(crop.y * rotCanvas.height));
  const sw = Math.max(1, Math.round(crop.w * rotCanvas.width));
  const sh = Math.max(1, Math.round(crop.h * rotCanvas.height));

  // Scale down overly large photos or upscale small/low-res date crops for Tesseract LSTM
  let scale = 1;
  if (sw > maxWidth) scale = maxWidth / sw;
  else if (sw < minWidth) scale = Math.min(maxUpscale, minWidth / sw);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(sw * scale));
  outCanvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);

  if (
    grayscale ||
    contrast !== 1 ||
    threshold > 0 ||
    adaptiveThreshold ||
    invert ||
    smooth ||
    dilate > 0 ||
    erode > 0
  ) {
    const imgData = ctx.getImageData(0, 0, outCanvas.width, outCanvas.height);
    const data = imgData.data;
    const factor = (259 * (contrast * 100 - 100 + 255)) / (255 * (259 - (contrast * 100 - 100)));

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      if (grayscale || threshold > 0 || adaptiveThreshold || smooth || dilate > 0 || erode > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = lum;
      }
      r = Math.min(255, Math.max(0, factor * (r - 128) + 128));
      g = Math.min(255, Math.max(0, factor * (g - 128) + 128));
      b = Math.min(255, Math.max(0, factor * (b - 128) + 128));
      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }

    if (smooth) {
      applyBoxBlur3x3(data, outCanvas.width, outCanvas.height);
    }

    if (adaptiveThreshold) {
      const radius = Math.max(12, Math.min(34, Math.round(Math.min(outCanvas.width, outCanvas.height) / 28)));
      applyAdaptiveThreshold(data, outCanvas.width, outCanvas.height, radius, adaptiveOffset);
    } else if (threshold > 0) {
      for (let i = 0; i < data.length; i += 4) {
        const bin = data[i] >= threshold ? 255 : 0;
        data[i] = data[i + 1] = data[i + 2] = bin;
      }
    }

    if (dilate > 0) {
      applyDilateDark3x3(data, outCanvas.width, outCanvas.height, dilate);
    }
    if (erode > 0) {
      applyErodeDark3x3(data, outCanvas.width, outCanvas.height, erode);
    }
    if (dilate > 0) {
      // Light post-blur turns jagged 1-bit pixel corners into smooth anti-aliased strokes for Tesseract LSTM
      applyBoxBlur3x3(data, outCanvas.width, outCanvas.height);
    }

    ctx.putImageData(imgData, 0, 0);
  }

  let finalCanvas = outCanvas;
  if (dewarp) {
    finalCanvas = dewarpCurvedCanvas(finalCanvas);
  }
  if (pad > 0 && !dewarp) {
    finalCanvas = addWhitePadding(finalCanvas, pad);
  }
  return finalCanvas;
}

async function loadTesseract() {
  const mod = await import('tesseract.js');
  return mod.default && typeof mod.default.createWorker === 'function' ? mod.default : mod;
}

/**
 * Run Tesseract.js lazily on a single preprocessed canvas.
 * Returns raw OCR text, confidence, and parsed date candidates.
 */
export async function scanCanvasForDates(
  canvas,
  { order = 'DMY', onProgress = () => {} } = {}
) {
  onProgress({ status: 'Loading OCR engine…', progress: 0.08 });
  const Tesseract = await loadTesseract();
  const result = await Tesseract.recognize(canvas, 'eng', {
    logger: (m) => {
      if (m && typeof m.status === 'string') {
        onProgress({
          status:
            m.status === 'recognizing text'
              ? 'Reading printed date…'
              : m.status.charAt(0).toUpperCase() + m.status.slice(1) + '…',
          progress: typeof m.progress === 'number' ? m.progress : 0.2,
        });
      }
    },
  });

  const text = result?.data?.text ?? '';
  const confidence = result?.data?.confidence ?? 0;
  const candidates = extractDatesFromText(text, order);
  return { text, confidence, candidates };
}

/**
 * Run multi-pass on-device OCR using a single reusable Tesseract.js worker.
 * Starts with the user's current preview settings, and if no date is found,
 * automatically retries with adaptive B&W (shadows/glare), inverted (light ink on dark pack),
 * and dot-matrix smoothing passes.
 */
export async function scanImageMultiPass(
  imageEl,
  {
    rotation = 0,
    crop = { x: 0, y: 0, w: 1, h: 1 },
    contrast = 1.45,
    threshold = 0,
    invert = false,
    dotMatrix = false,
    order = 'DMY',
    onProgress = () => {},
  } = {}
) {
  onProgress({ status: 'Loading OCR engine…', progress: 0.08 });
  const Tesseract = await loadTesseract();
  const PSM = Tesseract.PSM ?? {
    AUTO: '3',
    SINGLE_BLOCK: '6',
    SINGLE_LINE: '7',
    SPARSE_TEXT: '11',
  };

  const isFullFrame = crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
  const centerCrop = isFullFrame ? { x: 0.14, y: 0.24, w: 0.72, h: 0.52 } : crop;
  const basePad = isFullFrame ? 0 : 32;

  const passes = [
    {
      label: dotMatrix ? 'Dot-matrix boost' : 'Standard contrast',
      status: dotMatrix ? 'Reading dot-matrix date…' : 'Reading printed date…',
      psm: dotMatrix ? PSM.SPARSE_TEXT : PSM.AUTO,
      whitelist: '',
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast,
        threshold: dotMatrix ? 0 : threshold,
        adaptiveThreshold: dotMatrix,
        adaptiveOffset: 15,
        invert,
        dilate: dotMatrix ? 2 : 0,
        erode: dotMatrix ? 1 : 0,
        dewarp: dotMatrix,
        pad: dotMatrix ? 28 : basePad,
        maxWidth: 1600,
        minWidth: 900,
      },
    },
    {
      label: 'Clean single-line',
      status: 'Retrying crisp single-line date scan…',
      psm: isFullFrame ? PSM.SPARSE_TEXT : PSM.SINGLE_LINE,
      whitelist: '0123456789./- ',
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: 1.5,
        threshold: 0,
        adaptiveThreshold: false,
        invert,
        pad: 32,
        maxWidth: 1400,
        minWidth: 800,
      },
    },
    {
      label: 'Metal shadow cleanup',
      status: 'Retrying high-threshold shadow cleanup…',
      psm: isFullFrame ? PSM.SPARSE_TEXT : PSM.SINGLE_LINE,
      whitelist: '0123456789./- ',
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: 1.55,
        threshold: 108,
        adaptiveThreshold: false,
        invert,
        pad: 32,
        maxWidth: 1400,
        minWidth: 800,
      },
    },
    {
      label: 'Clean adaptive B&W',
      status: 'Retrying with shadow & glare cleanup…',
      psm: PSM.SPARSE_TEXT,
      whitelist: '',
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: Math.max(contrast, 1.45),
        threshold: 0,
        adaptiveThreshold: true,
        adaptiveOffset: 16,
        invert,
        smooth: true,
        pad: 24,
        maxWidth: 1600,
        minWidth: 1200,
      },
    },
    {
      label: 'Light-on-dark invert',
      status: 'Retrying for light text on dark background…',
      psm: PSM.SPARSE_TEXT,
      whitelist: '',
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: 1.5,
        threshold: 0,
        adaptiveThreshold: true,
        adaptiveOffset: 16,
        invert: !invert,
        smooth: true,
        pad: 24,
        maxWidth: 1600,
        minWidth: 1200,
      },
    },
    {
      label: 'Curved dot-matrix repair',
      status: 'Retrying straightened dot-matrix date…',
      psm: PSM.SINGLE_BLOCK,
      whitelist: '0123456789./- ',
      opts: {
        rotation,
        crop: centerCrop,
        grayscale: true,
        contrast: 1.65,
        threshold: 0,
        adaptiveThreshold: true,
        adaptiveOffset: 14,
        invert,
        dilate: 2,
        erode: 1,
        dewarp: true,
        pad: 28,
        maxWidth: 1200,
        minWidth: 900,
        maxUpscale: 2.5,
      },
    },
  ];

  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m && m.status && m.status !== 'recognizing text') {
        onProgress({
          status: m.status.charAt(0).toUpperCase() + m.status.slice(1) + '…',
          progress: Math.min(0.28, (m.progress || 0.2) * 0.28),
        });
      }
    },
  });

  let bestText = '';
  let bestConfidence = 0;
  let bestRank = -1;

  const rankDiagnostic = (txt, conf) => {
    const cleaned = txt.replace(/\s+/g, '');
    if (!cleaned.length) return -1;
    const digitHits = (cleaned.match(/[0-9]/g) || []).length;
    const sepHits = (cleaned.match(/[./-]/g) || []).length;
    // Prefer candidates rich in digits and date separators over noisy gibberish
    return digitHits * 4 + sepHits * 6 + Math.min(40, conf * 0.4);
  };

  try {
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i];
      onProgress({
        status: `${pass.status} (${i + 1}/${passes.length})`,
        progress: 0.28 + (i / passes.length) * 0.68,
      });

      const canvas = preprocessImageToCanvas(imageEl, pass.opts);
      await worker.setParameters({
        tessedit_pageseg_mode: String(pass.psm),
        tessedit_char_whitelist: pass.whitelist,
      });
      const result = await worker.recognize(canvas);

      const text = result?.data?.text ?? '';
      const confidence = result?.data?.confidence ?? 0;
      const rank = rankDiagnostic(text, confidence);
      if (rank > bestRank) {
        bestRank = rank;
        bestText = text;
        bestConfidence = confidence;
      }

      const allCandidates = extractDatesFromText(text, order);
      // Guard against fallback passes hallucinating fake month-only dates from noisy metal/curved images
      const candidates =
        i === 0
          ? allCandidates
          : allCandidates.filter((c) => {
              if (!c.monthOnly) return confidence >= 35;
              return confidence >= 55 && c.label !== 'unknown';
            });
      if (candidates.length > 0) {
        onProgress({ status: 'Date found!', progress: 1 });
        return {
          text,
          confidence,
          candidates,
          passUsed: pass.label,
          usedFallbackPass: i > 0,
        };
      }
    }

    onProgress({ status: 'Scan finished', progress: 1 });
    return {
      text: bestText,
      confidence: bestConfidence,
      candidates: [],
      passUsed: null,
      usedFallbackPass: false,
    };
  } finally {
    await worker.terminate();
  }
}
