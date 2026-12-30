/**
 * Vercel Serverless Function: POST /api/scan-date
 * Uses Gemini Vision API with server-side process.env.GEMINI_API_KEY
 * to extract expiry / manufacturing dates from difficult packaging photos
 * (curved dot-matrix bottles, shiny metal can lids, shadows, low-res prints).
 *
 * Environment variables (set in Vercel Project Settings -> Environment Variables):
 * - GEMINI_API_KEY (required) — NEVER hardcode or expose with a VITE_ prefix
 * - GEMINI_MODEL   (optional, default: gemini-flash-lite-latest)
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 5_500_000; // ~4 MB decoded image
const PER_MODEL_TIMEOUT_MS = 8500;
const FALLBACK_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

function isValidIsoDate(iso) {
  if (typeof iso !== 'string' || !ISO_DATE_RE.test(iso)) return false;
  const parsed = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === iso;
}

function lastDayOfMonthIso(year, month1to12) {
  const lastDay = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  return `${year}-${String(month1to12).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function sanitizeCandidates(parsedDates) {
  if (!Array.isArray(parsedDates)) return [];
  const labelRank = { expiry: 3, unknown: 2, mfg: 1 };
  const bestByIso = new Map();

  for (const item of parsedDates) {
    if (!item || typeof item !== 'object') continue;
    let iso = typeof item.iso === 'string' ? item.iso.trim() : '';
    const monthOnly = Boolean(item.monthOnly);
    const label = ['expiry', 'mfg', 'unknown'].includes(item.label) ? item.label : 'unknown';
    const raw = typeof item.raw === 'string' ? item.raw.trim().slice(0, 60) : iso;

    if (!isValidIsoDate(iso)) continue;
    if (monthOnly) {
      const [y, m] = iso.split('-').map(Number);
      if (y < 2000 || y > 2100 || m < 1 || m > 12) continue;
      iso = lastDayOfMonthIso(y, m);
    }

    const score = (labelRank[label] || 2) * 10 + (monthOnly ? 6 : 9);
    const prev = bestByIso.get(iso);
    if (!prev || score > prev.score) {
      bestByIso.set(iso, { iso, raw, monthOnly, label, score });
    }
  }

  return Array.from(bestByIso.values()).sort(
    (a, b) => b.score - a.score || b.iso.localeCompare(a.iso)
  );
}

function extractJsonObject(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'AI scan is not configured yet. Add GEMINI_API_KEY in Vercel Environment Variables.',
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
  }

  const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
  const dateOrder = body?.dateOrder === 'MDY' ? 'MDY' : 'DMY';

  if (!imageBase64) {
    return res.status(400).json({ error: 'Missing imageBase64 field.' });
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: 'Unsupported image mimeType. Use jpeg, png, or webp.' });
  }
  if (imageBase64.length > MAX_BASE64_LENGTH) {
    return res.status(413).json({ error: 'Image is too large. Please upload a smaller or cropped photo.' });
  }

  const preferredModel = (process.env.GEMINI_MODEL || 'gemini-flash-lite-latest').trim();
  const modelQueue = Array.from(new Set([preferredModel, ...FALLBACK_MODELS]));

  const prompt = [
    'You are an OCR specialist for grocery and medicine packaging expiry dates.',
    `Assume ${dateOrder === 'MDY' ? 'US (MM/DD/YYYY)' : 'Indian/international (DD/MM/YYYY)'} date order when ambiguous.`,
    'Read ALL printed expiry, best-before, use-by, and manufacturing/production dates from the image.',
    'Handle curved bottles, dot-matrix inkjet dots, metallic can lids, shadows, rotated text, and compact 8-digit dates like 28012018 (DDMMYYYY).',
    'Rules:',
    '- Ignore barcodes, batch/lot numbers, MRP/prices, weights, and clock timestamps like 06:33.',
    '- Label each date as "expiry" (EXP, BB, Best Before, Use By), "mfg" (MFG, MFD, PKD, PROD, Packed), or "unknown".',
    '- If two unlabeled dates appear (e.g. "24.06.25" and "12.07.25"), return both; label the later one "expiry" and the earlier one "mfg".',
    '- If a date is month-only (e.g. "01/2027" or "DEC 2026"), set monthOnly: true and iso to the LAST day of that month.',
    '- Only return dates you can actually read; if no date is visible, return an empty dates array.',
    'Respond strictly with valid JSON matching:',
    '{"rawText":"short transcription of relevant date lines","dates":[{"iso":"YYYY-MM-DD","raw":"exact printed text","monthOnly":false,"label":"expiry"}]}',
  ].join('\n');

  const requestBody = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
    },
  });

  let lastError = 'Failed to contact AI vision service.';
  let lastStatus = 502;

  for (const model of modelQueue) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PER_MODEL_TIMEOUT_MS);

    try {
      const apiResp = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: requestBody,
      });

      const payload = await apiResp.json().catch(() => null);
      if (!apiResp.ok) {
        lastError = payload?.error?.message || `Gemini API returned HTTP ${apiResp.status}.`;
        lastStatus = apiResp.status >= 500 ? 502 : apiResp.status;
        // Retry next lightweight model on transient overload/rate-limit/unavailable errors
        if ([429, 500, 502, 503, 504, 404].includes(apiResp.status)) {
          continue;
        }
        return res.status(lastStatus).json({ error: lastError });
      }

      const parts = payload?.candidates?.[0]?.content?.parts || [];
      const modelText = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('\n').trim();
      const parsed = extractJsonObject(modelText);

      if (!parsed) {
        lastError = 'AI response could not be parsed. Please try again or enter the date manually.';
        lastStatus = 502;
        continue;
      }

      const candidates = sanitizeCandidates(parsed.dates);
      const rawText = typeof parsed.rawText === 'string' ? parsed.rawText.trim().slice(0, 240) : '';

      return res.status(200).json({
        text: rawText,
        confidence: candidates.length > 0 ? 95 : 0,
        candidates,
        source: 'gemini',
        model,
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        lastError = `AI scan timed out on ${model}.`;
        lastStatus = 504;
        continue;
      }
      lastError = err?.message || 'Failed to contact AI vision service.';
      lastStatus = 502;
    } finally {
      clearTimeout(timer);
    }
  }

  return res.status(lastStatus).json({ error: lastError });
}
