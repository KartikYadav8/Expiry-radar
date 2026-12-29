/**
 * On-Device OCR Pipeline — Figure 3.3:
 * 1. Capture photo of date
 * 2. Crop and improve contrast (canvas preprocessing, 100% in browser)
 * 3. Run Tesseract.js OCR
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
 * Draw image onto a canvas applying rotation, normalized crop box, grayscale,
 * contrast boost, and optional binarization threshold to make dot-matrix / small
 * expiry dates easier for Tesseract.js to read.
 */
export function preprocessImageToCanvas(
  img,
  {
    rotation = 0,
    crop = { x: 0, y: 0, w: 1, h: 1 },
    grayscale = true,
    contrast = 1.45,
    threshold = 0, // 0 disables hard thresholding; 1..255 applies binary threshold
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
  else if (sw < 480) scale = Math.min(2.2, 640 / sw);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(sw * scale));
  outCanvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);

  if (grayscale || contrast !== 1 || threshold > 0) {
    const imgData = ctx.getImageData(0, 0, outCanvas.width, outCanvas.height);
    const data = imgData.data;
    const factor = (259 * (contrast * 100 - 100 + 255)) / (255 * (259 - (contrast * 100 - 100)));

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      if (grayscale || threshold > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = lum;
      }
      r = Math.min(255, Math.max(0, factor * (r - 128) + 128));
      g = Math.min(255, Math.max(0, factor * (g - 128) + 128));
      b = Math.min(255, Math.max(0, factor * (b - 128) + 128));
      if (threshold > 0) {
        const bin = r >= threshold ? 255 : 0;
        r = g = b = bin;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return outCanvas;
}

/**
 * Run Tesseract.js lazily on the preprocessed canvas.
 * Returns raw OCR text, confidence, and parsed date candidates.
 */
export async function scanCanvasForDates(
  canvas,
  { order = 'DMY', onProgress = () => {} } = {}
) {
  onProgress({ status: 'Loading OCR engine…', progress: 0.08 });
  const Tesseract = await import('tesseract.js');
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
