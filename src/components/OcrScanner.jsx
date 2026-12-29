import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  RotateCw,
  ScanText,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
  Edit3,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { loadImageElement, preprocessImageToCanvas, scanImageMultiPass } from '../lib/ocr.js';
import { extractDatesFromText } from '../lib/dateParser.js';
import { formatDisplayDate } from '../lib/expiry.js';

export default function OcrScanner({ onConfirmDate, onFallbackManual, onLogScanResult }) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const streamRef = useRef(null);

  const [imageEl, setImageEl] = useState(null);
  const [liveCamera, setLiveCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const [rotation, setRotation] = useState(0);
  const [contrast, setContrast] = useState(1.45);
  const [threshold, setThreshold] = useState(0);
  const [stripCrop, setStripCrop] = useState(false);
  const [invertColors, setInvertColors] = useState(false);
  const [dateOrder, setDateOrder] = useState('DMY');

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ status: '', progress: 0 });
  const [scanResult, setScanResult] = useState(null); // { text, confidence, candidates, error }
  const [selectedIso, setSelectedIso] = useState('');
  const [monthRule, setMonthRule] = useState('last'); // 'last' | 'first'
  const [loggedOutcome, setLoggedOutcome] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLiveCamera(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  // Re-render preprocessed preview whenever image or controls change
  useEffect(() => {
    if (!imageEl || !previewCanvasRef.current) return;
    const crop = stripCrop ? { x: 0.06, y: 0.28, w: 0.88, h: 0.44 } : { x: 0, y: 0, w: 1, h: 1 };
    const processed = preprocessImageToCanvas(imageEl, {
      rotation,
      crop,
      grayscale: true,
      contrast,
      threshold,
      invert: invertColors,
      maxWidth: 1100,
    });
    const target = previewCanvasRef.current;
    target.width = processed.width;
    target.height = processed.height;
    const ctx = target.getContext('2d');
    ctx.drawImage(processed, 0, 0);
  }, [imageEl, rotation, contrast, threshold, stripCrop, invertColors]);

  // Re-parse candidates when date order changes after a scan
  useEffect(() => {
    if (!scanResult?.text) return;
    const updated = extractDatesFromText(scanResult.text, dateOrder);
    setScanResult((prev) => ({ ...prev, candidates: updated }));
    if (updated.length > 0) {
      setSelectedIso(applyMonthRule(updated[0], monthRule));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateOrder]);

  function applyMonthRule(candidate, rule) {
    if (!candidate) return '';
    if (!candidate.monthOnly) return candidate.iso;
    return rule === 'first' ? `${candidate.iso.slice(0, 7)}-01` : candidate.iso;
  }

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setCameraError('');
    setScanResult(null);
    setSelectedIso('');
    setLoggedOutcome(false);

    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url);
      setImageEl(img);
      setRotation(0);
    } catch {
      setScanResult({
        text: '',
        candidates: [],
        error: 'This photo could not be read. Please try another photo or enter the date manually.',
      });
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  };

  const handleStartLiveCamera = async () => {
    setCameraError('');
    setScanResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCamera(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Camera access was blocked or unavailable. Use Upload photo or enter the date manually.');
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const snap = document.createElement('canvas');
    snap.width = video.videoWidth;
    snap.height = video.videoHeight;
    snap.getContext('2d').drawImage(video, 0, 0);
    const dataUrl = snap.toDataURL('image/png');
    stopCamera();
    try {
      const img = await loadImageElement(dataUrl);
      setImageEl(img);
      setRotation(0);
      setScanResult(null);
      setSelectedIso('');
      setLoggedOutcome(false);
    } catch {
      setScanResult({
        text: '',
        candidates: [],
        error: 'Could not capture frame. Try uploading a photo instead.',
      });
    }
  };

  const handleRunScan = async () => {
    if (!imageEl || scanning) return;
    setScanning(true);
    setScanResult(null);
    setSelectedIso('');
    setLoggedOutcome(false);
    setProgress({ status: 'Preparing image…', progress: 0.05 });

    const crop = stripCrop ? { x: 0.06, y: 0.28, w: 0.88, h: 0.44 } : { x: 0, y: 0, w: 1, h: 1 };

    try {
      const result = await scanImageMultiPass(imageEl, {
        rotation,
        crop,
        contrast,
        threshold,
        invert: invertColors,
        order: dateOrder,
        onProgress: setProgress,
      });
      setScanResult(result);
      if (result.candidates.length > 0) {
        setSelectedIso(applyMonthRule(result.candidates[0], monthRule));
      }
    } catch {
      setScanResult({
        text: '',
        candidates: [],
        error:
          'OCR could not run right now (you may be offline on first use). Please enter the date manually.',
      });
    } finally {
      setScanning(false);
    }
  };

  const activeCandidate = scanResult?.candidates?.find(
    (c) => applyMonthRule(c, monthRule) === selectedIso || c.iso === selectedIso
  );

  const handleMonthRuleChange = (nextRule) => {
    setMonthRule(nextRule);
    if (activeCandidate && activeCandidate.monthOnly) {
      setSelectedIso(applyMonthRule(activeCandidate, nextRule));
    }
  };

  const handleLog = (wasCorrect) => {
    if (!scanResult || loggedOutcome) return;
    onLogScanResult?.({
      id: `scan-${Date.now()}`,
      timestamp: new Date().toISOString(),
      rawPreview: (scanResult.text || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      detectedIso: selectedIso || null,
      correct: wasCorrect,
    });
    setLoggedOutcome(true);
  };

  return (
    <div className="panel">
      <h2 className="section-heading">Scan expiry date</h2>
      <p className="section-desc">
        Take a clear, close-up photo of the printed date. Images stay on your device and are
        never saved automatically — you always confirm the date first.
      </p>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        hidden
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        hidden
      />

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button type="button" className="btn btn-primary" onClick={handleStartLiveCamera}>
          <Camera size={17} /> Open camera
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={17} /> Upload photo
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => onFallbackManual()}
        >
          <Edit3 size={17} /> Type manually
        </button>
      </div>

      {cameraError && (
        <div className="alert-banner" style={{ marginBottom: 12 }}>
          <div className="alert-body">
            <AlertCircle size={18} className="alert-icon" />
            <p className="alert-text" style={{ margin: 0 }}>{cameraError}</p>
          </div>
        </div>
      )}

      {liveCamera && (
        <div>
          <div className="ocr-preview-wrap">
            <video ref={videoRef} playsInline muted autoPlay />
            <div className="crop-guide" aria-hidden="true" />
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button type="button" className="btn btn-primary btn-block" onClick={handleCaptureFrame}>
              Capture date photo
            </button>
            <button type="button" className="btn" onClick={stopCamera}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {imageEl && !liveCamera && (
        <div>
          <div className="ocr-preview-wrap">
            <canvas ref={previewCanvasRef} aria-label="Preprocessed date image preview" />
          </div>

          <div className="controls-box">
            <div className="control-line">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                <SlidersHorizontal size={14} /> Contrast
              </span>
              <input
                type="range"
                min="1"
                max="2.5"
                step="0.05"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                aria-label="Image contrast"
              />
              <span>{Math.round(contrast * 100)}%</span>
            </div>

            <div className="control-line">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={stripCrop}
                  onChange={(e) => setStripCrop(e.target.checked)}
                />
                Focus center strip
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={threshold > 0}
                  onChange={(e) => setThreshold(e.target.checked ? 140 : 0)}
                />
                High-contrast B&amp;W
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={invertColors}
                  onChange={(e) => setInvertColors(e.target.checked)}
                />
                Invert (light text)
              </label>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setRotation((r) => (r + 90) % 360)}
              >
                <RotateCw size={14} /> Rotate
              </button>
            </div>

            <div className="control-line">
              <span style={{ fontWeight: 600 }}>Date order:</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`chip ${dateOrder === 'DMY' ? 'active' : ''}`}
                  style={{ minHeight: 30, fontSize: '0.76rem' }}
                  onClick={() => setDateOrder('DMY')}
                >
                  DD/MM/YYYY (India)
                </button>
                <button
                  type="button"
                  className={`chip ${dateOrder === 'MDY' ? 'active' : ''}`}
                  style={{ minHeight: 30, fontSize: '0.76rem' }}
                  onClick={() => setDateOrder('MDY')}
                >
                  MM/DD/YYYY
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={handleRunScan}
            disabled={scanning}
          >
            <ScanText size={19} />
            {scanning ? 'Scanning…' : 'Read date from photo'}
          </button>

          {scanning && (
            <div style={{ marginTop: 10 }}>
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.max(8, Math.round(progress.progress * 100))}%` }}
                />
              </div>
              <p className="field-hint" style={{ textAlign: 'center' }}>{progress.status}</p>
            </div>
          )}
        </div>
      )}

      {scanResult && (
        <div style={{ marginTop: 14 }}>
          {scanResult.error ? (
            <div className="alert-banner danger">
              <div className="alert-body">
                <AlertCircle size={18} className="alert-icon" />
                <div>
                  <p className="alert-title">Could not read photo</p>
                  <p className="alert-text">{scanResult.error}</p>
                  <div className="alert-actions">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => onFallbackManual()}>
                      Enter date manually
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : scanResult.candidates.length === 0 ? (
            <div className="alert-banner">
              <div className="alert-body">
                <AlertCircle size={18} className="alert-icon" />
                <div>
                  <p className="alert-title">No valid date found</p>
                  <p className="alert-text">
                    {scanResult.text.trim()
                      ? 'Text was read, but no clear expiry date matched. Try cropping tightly around the date, rotating if sideways, or type it manually.'
                      : 'No readable text was detected even after glare, light-on-dark, and dot-matrix cleanup. Take a closer, well-lit photo focused just on the printed date, or type it manually.'}
                  </p>
                  {scanResult.text.trim() && (
                    <p className="field-hint" style={{ marginTop: 6 }}>
                      OCR saw: <code>{scanResult.text.replace(/\s+/g, ' ').trim().slice(0, 180)}</code>
                    </p>
                  )}
                  <div className="alert-actions">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => onFallbackManual()}>
                      Type date manually
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="detected-card">
                <div className="stripe ok" aria-hidden="true" />
                <div className="card-content">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={18} color="#1b8a5a" />
                    <strong style={{ fontSize: '1.02rem' }}>
                      Detected: {formatDisplayDate(selectedIso)}
                    </strong>
                  </div>
                  <p className="card-subtitle">
                    Tap confirm below to review or edit before saving.
                    {scanResult.usedFallbackPass && scanResult.passUsed
                      ? ` (Enhanced with ${scanResult.passUsed})`
                      : ''}
                  </p>

                  {activeCandidate?.monthOnly && (
                    <div className="card-meta">
                      <span className="badge info">Month-only date</span>
                      <button
                        type="button"
                        className={`chip ${monthRule === 'last' ? 'active' : ''}`}
                        style={{ minHeight: 28, fontSize: '0.72rem' }}
                        onClick={() => handleMonthRuleChange('last')}
                      >
                        Last day of month
                      </button>
                      <button
                        type="button"
                        className={`chip ${monthRule === 'first' ? 'active' : ''}`}
                        style={{ minHeight: 28, fontSize: '0.72rem' }}
                        onClick={() => handleMonthRuleChange('first')}
                      >
                        1st of month
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {scanResult.candidates.length > 1 && (
                <div style={{ marginBottom: 12 }}>
                  <p className="field-hint" style={{ marginBottom: 6, fontWeight: 600 }}>
                    Other dates found on the pack:
                  </p>
                  <div className="chips-row" style={{ marginBottom: 0 }}>
                    {scanResult.candidates.map((c) => {
                      const val = applyMonthRule(c, monthRule);
                      return (
                        <button
                          key={c.iso + c.raw}
                          type="button"
                          className={`chip ${selectedIso === val ? 'active' : ''}`}
                          onClick={() => setSelectedIso(val)}
                        >
                          {formatDisplayDate(val)}
                          {c.label === 'expiry' ? ' (EXP)' : c.label === 'mfg' ? ' (MFG)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={() =>
                    onConfirmDate(selectedIso, {
                      monthOnly: Boolean(activeCandidate?.monthOnly),
                      raw: activeCandidate?.raw || '',
                    })
                  }
                >
                  Confirm &amp; continue
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onFallbackManual(selectedIso)}
                >
                  Edit date
                </button>
              </div>

              {!loggedOutcome ? (
                <div className="note-box" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Did the scan read your pack accurately? (Logs accuracy locally)</span>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button type="button" className="btn btn-sm" onClick={() => handleLog(true)}>
                      <ThumbsUp size={13} /> Yes
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => handleLog(false)}>
                      <ThumbsDown size={13} /> No
                    </button>
                  </div>
                </div>
              ) : (
                <p className="field-hint">Accuracy result saved in Settings → Scan Accuracy Log.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
