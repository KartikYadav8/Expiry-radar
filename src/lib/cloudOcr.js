/**
 * Client helper for the Vercel Serverless Function: POST /api/scan-date.
 * Compresses the rotated/cropped color image into a small JPEG so AI vision models
 * can accurately read curved dot-matrix bottles, metal can lids, and shadowed text.
 */

export function prepareImageBase64(
  img,
  {
    rotation = 0,
    crop = { x: 0, y: 0, w: 1, h: 1 },
    maxWidth = 800,
    quality = 0.78,
  } = {}
) {
  const normRot = ((rotation % 360) + 360) % 360;
  const swap = normRot === 90 || normRot === 270;
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = swap ? naturalH : naturalW;
  rotCanvas.height = swap ? naturalW : naturalH;
  const rctx = rotCanvas.getContext('2d');
  rctx.save();
  rctx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
  rctx.rotate((normRot * Math.PI) / 180);
  rctx.drawImage(img, -naturalW / 2, -naturalH / 2);
  rctx.restore();

  const sx = Math.max(0, Math.round(crop.x * rotCanvas.width));
  const sy = Math.max(0, Math.round(crop.y * rotCanvas.height));
  const sw = Math.max(1, Math.round(crop.w * rotCanvas.width));
  const sh = Math.max(1, Math.round(crop.h * rotCanvas.height));

  const scale = sw > maxWidth ? maxWidth / sw : 1;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(sw * scale));
  outCanvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = outCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);

  const dataUrl = outCanvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  return {
    mimeType: 'image/jpeg',
    imageBase64: commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl,
  };
}

/**
 * Send a resized copy of the image to /api/scan-date (Gemini Vision).
 */
export async function scanImageWithCloudOcr(
  imageEl,
  { rotation = 0, crop = { x: 0, y: 0, w: 1, h: 1 }, order = 'DMY' } = {}
) {
  const { imageBase64, mimeType } = prepareImageBase64(imageEl, { rotation, crop });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);

  let resp;
  try {
    resp = await fetch('/api/scan-date', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType, dateOrder: order }),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('AI scan timed out after 18 seconds. Please try again or enter the date manually.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(
      data?.error ||
        `AI scan failed (HTTP ${resp.status}). Make sure /api/scan-date is deployed with GEMINI_API_KEY.`
    );
  }

  return {
    text: data?.text || '',
    confidence: typeof data?.confidence === 'number' ? data.confidence : 95,
    candidates: Array.isArray(data?.candidates) ? data.candidates : [],
    passUsed: data?.model ? `Gemini AI (${data.model})` : 'Gemini Vision AI',
    usedFallbackPass: true,
    source: 'gemini',
  };
}
