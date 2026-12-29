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
 * Draw image onto a canvas applying rotation, normalized crop box, grayscale,
 * contrast boost, optional inversion, smoothing, and global or adaptive thresholding.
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
    invert = false,
    smooth = false,
    maxWidth = 1400,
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

  // Scale down overly large photos or slightly upscale tiny date crops
  let scale = 1;
  if (sw > maxWidth) scale = maxWidth / sw;
  else if (sw < 600) scale = Math.min(2.5, 800 / sw);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(sw * scale));
  outCanvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);

  if (grayscale || contrast !== 1 || threshold > 0 || adaptiveThreshold || invert || smooth) {
    const imgData = ctx.getImageData(0, 0, outCanvas.width, outCanvas.height);
    const data = imgData.data;
    const factor = (259 * (contrast * 100 - 100 + 255)) / (255 * (259 - (contrast * 100 - 100)));

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      if (grayscale || threshold > 0 || adaptiveThreshold || smooth) {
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
      const radius = Math.max(10, Math.min(24, Math.round(Math.min(outCanvas.width, outCanvas.height) / 36)));
      applyAdaptiveThreshold(data, outCanvas.width, outCanvas.height, radius, 9);
    } else if (threshold > 0) {
      for (let i = 0; i < data.length; i += 4) {
        const bin = data[i] >= threshold ? 255 : 0;
        data[i] = data[i + 1] = data[i + 2] = bin;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  return outCanvas;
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
    order = 'DMY',
    onProgress = () => {},
  } = {}
) {
  onProgress({ status: 'Loading OCR engine…', progress: 0.08 });
  const Tesseract = await loadTesseract();
  const PSM = Tesseract.PSM ?? { AUTO: '3', SINGLE_BLOCK: '6', SPARSE_TEXT: '11' };

  const passes = [
    {
      label: 'Standard contrast',
      status: 'Reading printed date…',
      psm: PSM.AUTO,
      opts: { rotation, crop, grayscale: true, contrast, threshold, invert, maxWidth: 1600 },
    },
    {
      label: 'Adaptive lighting',
      status: 'Retrying with shadow & glare cleanup…',
      psm: PSM.SPARSE_TEXT,
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: Math.max(contrast, 1.35),
        threshold: 0,
        adaptiveThreshold: true,
        invert,
        maxWidth: 1600,
      },
    },
    {
      label: 'Light-on-dark invert',
      status: 'Retrying for light text on dark background…',
      psm: PSM.SPARSE_TEXT,
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: 1.45,
        threshold: 0,
        adaptiveThreshold: true,
        invert: !invert,
        maxWidth: 1600,
      },
    },
    {
      label: 'Dot-matrix smoothing',
      status: 'Retrying with dot-matrix enhancement…',
      psm: PSM.SINGLE_BLOCK,
      opts: {
        rotation,
        crop,
        grayscale: true,
        contrast: 1.55,
        threshold: 0,
        adaptiveThreshold: true,
        invert,
        smooth: true,
        maxWidth: 1600,
      },
    },
  ];

  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m && m.status && m.status !== 'recognizing text') {
        onProgress({
          status: m.status.charAt(0).toUpperCase() + m.status.slice(1) + '…',
          progress: Math.min(0.3, (m.progress || 0.2) * 0.3),
        });
      }
    },
  });

  let bestText = '';
  let bestConfidence = 0;

  try {
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i];
      onProgress({
        status: `${pass.status} (${i + 1}/${passes.length})`,
        progress: 0.3 + (i / passes.length) * 0.65,
      });

      const canvas = preprocessImageToCanvas(imageEl, pass.opts);
      await worker.setParameters({ tessedit_pageseg_mode: String(pass.psm) });
      const result = await worker.recognize(canvas);

      const text = result?.data?.text ?? '';
      const confidence = result?.data?.confidence ?? 0;
      const cleanedLen = text.replace(/\s+/g, '').length;
      if (cleanedLen > 0 && (bestText.replace(/\s+/g, '').length === 0 || confidence > bestConfidence)) {
        bestText = text;
        bestConfidence = confidence;
      }

      const candidates = extractDatesFromText(text, order);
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
