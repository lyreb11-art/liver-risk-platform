// src/pages/DynamicImageUpload.jsx
// Full rewrite — PDF support, improved OCR, confidence scoring, all fixes applied

import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import Tesseract from 'tesseract.js';
import toast from 'react-hot-toast';
import {
  Camera, ArrowRight, ArrowLeft,
  CheckCircle, AlertCircle, ChevronDown, Edit3, Info,
  RefreshCw, Lightbulb, X, AlertTriangle,
  RotateCcw, Eye, EyeOff, Wand2, FileImage, ClipboardList,
  FileText
} from 'lucide-react';
import { usePatientData } from '../context/PatientDataContext';
import { RISK_FACTORS } from '../data/staticData';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

// ─── OCR Steps ────────────────────────────────────────────────────────────────
const OCR_STEPS = [
  { id: 'load',       label: 'Loading image…',       icon: '📂' },
  { id: 'pdf',        label: 'Converting PDF…',       icon: '📄' },
  { id: 'preprocess', label: 'Preprocessing image…',  icon: '🔧' },
  { id: 'ocr',        label: 'Extracting text…',      icon: '🔍' },
  { id: 'parse',      label: 'Parsing values…',       icon: '📊' },
];

// ─── Regex Patterns ───────────────────────────────────────────────────────────
const PATTERNS = {
  age: {
    patterns: [
      /age\s*[:\-]?\s*(\d{1,3})\s*(?:years?|yrs?)?/i,
      /years?\s*[:\-]?\s*(\d{1,3})/i,
      /(?:patient\s+)?age\s*[:\-/]?\s*(\d{1,3})/i,
      /(\d{1,3})\s*(?:years?|yrs?)\s*(?:old|\/)/i,
      /age\s*\(yrs?\)\s*[:\-]?\s*(\d{1,3})/i,
    ],
    label: 'Age', unit: 'years',
    normalize: v => parseInt(v, 10),
    validate: v => v >= 1 && v <= 120,
  },
  gender: {
    patterns: [
      /(?:gender|sex)\s*[:\-]?\s*(male|female)/i,
      /(?:gender|sex)\s*[:\-]?\s*([MF])\b/i,
      /\b(male|female)\b/i,
      /sex\s*[:\-]?\s*(m|f)\b/i,
    ],
    label: 'Gender', unit: '',
    normalize: v => {
      const l = v.toLowerCase();
      if (l === 'm' || l === 'male')   return 'Male';
      if (l === 'f' || l === 'female') return 'Female';
      return v;
    },
    validate: () => true,
  },
  bilirubin: {
    patterns: [
      /(?:total\s*)?bilirubin\s*[:\-]?\s*(\d+\.?\d*)/i,
      /TBIL\s*[:\-]?\s*(\d+\.?\d*)/i,
      /t\.?\s*bil(?:irubin)?\s*[:\-]?\s*(\d+\.?\d*)/i,
      /serum\s+bilirubin\s*[:\-]?\s*(\d+\.?\d*)/i,
      /bilirubin,?\s*total\s*[:\-]?\s*(\d+\.?\d*)/i,
      /bilirubin[^:\-]*[:\-]\s*(\d+\.?\d*)\s*(?:mg\/dL)?/i,
    ],
    label: 'Total Bilirubin', unit: 'mg/dL',
    normalize: v => parseFloat(v),
    validate: v => v >= 0.1 && v <= 20,
  },
  alt: {
    patterns: [
      /(?:sgpt|alt|alanine\s*aminotransferase|alanine\s*transaminase)\s*[:\-]?\s*(\d{1,4})/i,
      /\balt\s*\(sgpt\)\s*[:\-]?\s*(\d+\.?\d*)/i,
      /\bsgpt\s*\(alt\)\s*[:\-]?\s*(\d+\.?\d*)/i,
      /alanine\s+aminotransferase\s*[:\-]?\s*(\d+\.?\d*)/i,
      /\balt\b\s*[:\-]?\s*(\d+\.?\d*)\s*(?:U\/L|IU\/L)?/i,
      /sgpt\s*[:\-]?\s*(\d{1,4})\s*(?:U\/L|IU\/L)?/i,
      /(?:alt|sgpt)[^\d]*(\d{1,4})\s*(?:U\/L|IU\/L)/i,
    ],
    label: 'ALT / SGPT', unit: 'U/L',
    normalize: v => parseFloat(v),
    validate: v => v >= 1 && v <= 5000,
  },
  ast: {
    patterns: [
      /(?:sgot|ast|aspartate\s*aminotransferase|aspartate\s*transaminase)\s*[:\-]?\s*(\d{1,4})/i,
      /\bast\s*\(sgot\)\s*[:\-]?\s*(\d+\.?\d*)/i,
      /\bsgot\s*\(ast\)\s*[:\-]?\s*(\d+\.?\d*)/i,
      /aspartate\s+aminotransferase\s*[:\-]?\s*(\d+\.?\d*)/i,
      /\bast\b\s*[:\-]?\s*(\d+\.?\d*)\s*(?:U\/L|IU\/L)?/i,
      /sgot\s*[:\-]?\s*(\d{1,4})\s*(?:U\/L|IU\/L)?/i,
      /(?:ast|sgot)[^\d]*(\d{1,4})\s*(?:U\/L|IU\/L)/i,
    ],
    label: 'AST / SGOT', unit: 'U/L',
    normalize: v => parseFloat(v),
    validate: v => v >= 1 && v <= 5000,
  },
  platelets: {
    patterns: [
      /(?:platelet|plt|thrombocyte|blood\s*platelet)\s*[:\-]?\s*(\d{1,4})/i,
      /platelet(?:s)?\s*(?:count)?\s*[:\-]?\s*(\d+\.?\d*)/i,
      /\bplt\b\s*[:\-]?\s*(\d+\.?\d*)/i,
      /thrombocyte(?:s)?\s*[:\-]?\s*(\d+\.?\d*)/i,
      /platelet\s+count\s*[:\-]?\s*(\d+\.?\d*)/i,
      /(?:platelet|plt)[^\d]*(\d{1,4})\s*(?:x10|lakh|L)?/i,
    ],
    label: 'Platelets', unit: '×10³/μL',
    normalize: v => parseFloat(v),
    validate: v => v >= 10 && v <= 1500,
  },
};

const MANUAL_RANGES = {
  bilirubin: { min: 0.1, max: 20,  step: '0.01', placeholder: '0.1–20.0 mg/dL',   label: 'Total Bilirubin', unit: 'mg/dL'   },
  alt:       { min: 5,   max: 500, step: '1',    placeholder: '5–500 U/L',         label: 'ALT / SGPT',     unit: 'U/L'     },
  ast:       { min: 5,   max: 500, step: '1',    placeholder: '5–500 U/L',         label: 'AST / SGOT',     unit: 'U/L'     },
  platelets: { min: 50,  max: 500, step: '1',    placeholder: '50–500 ×10³/μL',    label: 'Platelets',      unit: '×10³/μL' },
};

// ─── PDF → Image conversion using pdf.js ──────────────────────────────────────
async function pdfToImage(file) {
  // Dynamically import pdfjs-dist to avoid blocking initial load
  let pdfjsLib;
  try {
    pdfjsLib = await import('pdfjs-dist');
    // Configure worker — use CDN fallback so it always works without extra setup
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
    }
  } catch {
    throw new Error('pdfjs-dist not installed. Run: npm install pdfjs-dist');
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1); // first page only

  const viewport = page.getViewport({ scale: 2.5 }); // 2.5× for better OCR
  const canvas = document.createElement('canvas');
  canvas.width  = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL('image/png');
}

// ─── Image preprocessing (grayscale + contrast + denoise) ─────────────────────
async function preprocessImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const MAX_DIM = 2400;
      let { width, height } = img;
      if (width > MAX_DIM || height > MAX_DIM) {
        const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
        width  = Math.round(width  * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      // Pass 1: grayscale + contrast enhancement
      for (let i = 0; i < data.length; i += 4) {
        const gray     = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const contrast = 1.6;
        const factor   = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
        const enhanced = Math.min(255, Math.max(0, factor * (gray - 128) + 128));
        // Slight binarization push to make text crisper
        const final    = enhanced > 128 ? Math.min(255, enhanced + 20) : Math.max(0, enhanced - 20);
        data[i] = data[i + 1] = data[i + 2] = final;
        // alpha stays unchanged
      }

      // Pass 2: simple 3×3 median-like denoise (average of neighbours)
      // We do a lightweight box blur only on very dark (noise) pixels
      const denoised = new Uint8ClampedArray(data);
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const idx = (y * width + x) * 4;
          const v   = data[idx];
          if (v < 40) { // likely noise pixel
            const neighbours = [
              data[((y-1)*width + (x-1)) * 4],
              data[((y-1)*width +  x   ) * 4],
              data[((y-1)*width + (x+1)) * 4],
              data[( y   *width + (x-1)) * 4],
              data[( y   *width + (x+1)) * 4],
              data[((y+1)*width + (x-1)) * 4],
              data[((y+1)*width +  x   ) * 4],
              data[((y+1)*width + (x+1)) * 4],
            ];
            const avg = neighbours.reduce((a, b) => a + b, 0) / 8;
            if (avg > 100) { // surrounded by light pixels → noise
              denoised[idx] = denoised[idx+1] = denoised[idx+2] = 255;
            }
          }
        }
      }

      ctx.putImageData(new ImageData(denoised, width, height), 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

// ─── Value extraction ─────────────────────────────────────────────────────────
function extractValues(rawText) {
  const text = rawText
    .replace(/[|l](?=\d)/g, '1')
    .replace(/O(?=\d)/g,    '0')
    .replace(/\s{2,}/g,     ' ')
    .replace(/,(\d{3})/g,   '$1');

  const extracted = {};
  for (const [key, def] of Object.entries(PATTERNS)) {
    let bestMatch = null, bestScore = 0;
    for (let pi = 0; pi < def.patterns.length; pi++) {
      const m = text.match(def.patterns[pi]);
      if (!m) continue;
      const rawVal = m[1] || m[2];
      if (!rawVal) continue;
      const normalised = def.normalize(rawVal);
      if (!def.validate(normalised)) continue;
      const patternScore = Math.max(10, 100 - pi * 12);
      if (patternScore > bestScore) { bestScore = patternScore; bestMatch = { raw: rawVal, value: normalised }; }
    }
    if (bestMatch) {
      const rf = RISK_FACTORS[key];
      let confidence = bestScore;
      if (rf && typeof bestMatch.value === 'number') {
        if (bestMatch.value >= rf.min * 0.3 && bestMatch.value <= rf.max * 5)
          confidence = Math.min(98, confidence + 8);
      }
      extracted[key] = { ...bestMatch, confidence };
    }
  }
  return extracted;
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function ConfidenceBadge({ score }) {
  const cls = score >= 85 ? 'bg-green-100 text-green-700 border-green-200'
    : score >= 70 ? 'bg-yellow-100 text-yellow-700 border-yellow-200'
    : 'bg-red-100 text-red-700 border-red-200';
  return (
    <span className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded border ${cls}`}>
      {score}%
    </span>
  );
}

function OCRTipsPanel({ onClose }) {
  const tips = [
    { icon: '💡', text: 'Use daylight or a bright lamp — avoid harsh shadows' },
    { icon: '📐', text: 'Hold the report flat and parallel to the camera lens' },
    { icon: '🔍', text: 'Ensure all text is in frame and not cut off at edges' },
    { icon: '🚫', text: 'Avoid glare from laminated or glossy paper' },
    { icon: '✍️', text: 'Printed reports work best — handwritten values may fail' },
    { icon: '📱', text: 'Hold your phone steady or rest it on a flat surface' },
  ];
  return (
    <div className="card mb-6 border border-amber-200 bg-amber-50">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-500" />
          <span className="font-semibold text-amber-800 text-sm">Tips for best OCR results</span>
        </div>
        {onClose && <button onClick={onClose} className="text-amber-400 hover:text-amber-600"><X className="w-4 h-4" /></button>}
      </div>
      <ul className="grid sm:grid-cols-2 gap-1.5">
        {tips.map((t, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-amber-700">
            <span>{t.icon}</span><span>{t.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FieldRow({ label, unit, type, placeholder, step, value, extracted, onChange, onAutoDetect, showAutoDetect, abnormal, normalLabel }) {
  const lowConf = extracted && extracted.confidence < 70;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-semibold text-slate-500 uppercase">
          {label}{unit ? <span className="text-slate-400 normal-case font-normal"> ({unit})</span> : null}
        </label>
        {extracted && <ConfidenceBadge score={extracted.confidence} />}
      </div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type={type} step={step} value={value}
            onChange={e => onChange(e.target.value)}
            className={`input-field w-full ${abnormal ? 'border-red-300 bg-red-50' : lowConf ? 'border-yellow-300 bg-yellow-50' : extracted ? 'border-green-300 bg-green-50' : ''}`}
            placeholder={placeholder}
          />
          {extracted && !lowConf && <CheckCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500 pointer-events-none" />}
          {lowConf && <AlertTriangle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-yellow-500 pointer-events-none" />}
        </div>
        {showAutoDetect && (
          <button onClick={onAutoDetect} className="p-2 rounded-lg border border-slate-200 hover:bg-liver-50 hover:border-liver-300 text-slate-400 hover:text-liver-600 transition-colors shrink-0" title={`Auto-detect ${label}`}>
            <Wand2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3">
        {abnormal && <p className="text-xs text-red-500 font-medium">⚠ Outside normal range</p>}
        {normalLabel && !abnormal && <p className="text-xs text-slate-400">{normalLabel}</p>}
        {extracted && <p className={`text-xs ${lowConf ? 'text-yellow-600 font-medium' : 'text-green-600'}`}>{lowConf ? '⚠ Low confidence — please verify manually' : `✓ Detected (raw: ${extracted.raw})`}</p>}
        {!extracted && !value && <p className="text-xs text-red-400">Not detected — please enter manually</p>}
      </div>
    </div>
  );
}

function ManualEntryForm({ values, onChange, onSubmit, onBack }) {
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!values.age || values.age < 18 || values.age > 100) e.age = 'Age must be 18–100';
    if (!values.gender) e.gender = 'Please select a gender';
    if (!values.bilirubin || values.bilirubin < 0.1 || values.bilirubin > 20) e.bilirubin = 'Must be 0.1–20.0 mg/dL';
    if (!values.alt || values.alt < 5 || values.alt > 500) e.alt = 'Must be 5–500 U/L';
    if (!values.ast || values.ast < 5 || values.ast > 500) e.ast = 'Must be 5–500 U/L';
    if (!values.platelets || values.platelets < 50 || values.platelets > 500) e.platelets = 'Must be 50–500 ×10³/μL';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  return (
    <div className="card mb-6">
      <div className="flex items-center gap-2 mb-1">
        <ClipboardList className="w-5 h-5 text-liver-600" />
        <h2 className="font-semibold text-slate-700 text-lg">Manual Entry</h2>
      </div>
      <p className="text-xs text-slate-400 mb-5">Enter all values from your blood report. All fields are required.</p>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Age <span className="text-slate-400 normal-case font-normal">(years)</span></label>
          <input type="number" min="18" max="100" step="1" value={values.age ?? ''} onChange={e => onChange('age', e.target.value)} placeholder="e.g. 45"
            className={`input-field w-full ${errors.age ? 'border-red-300 bg-red-50' : ''}`} />
          {errors.age && <p className="text-xs text-red-500 mt-1">{errors.age}</p>}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Gender</label>
          <select value={values.gender ?? ''} onChange={e => onChange('gender', e.target.value)}
            className={`input-field w-full ${errors.gender ? 'border-red-300 bg-red-50' : ''}`}>
            <option value="">Select…</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
          {errors.gender && <p className="text-xs text-red-500 mt-1">{errors.gender}</p>}
        </div>

        {Object.entries(MANUAL_RANGES).map(([key, cfg]) => {
          const rf  = RISK_FACTORS[key];
          const val = parseFloat(values[key]);
          const abn = !isNaN(val) && rf && (val < rf.min || val > rf.max);
          return (
            <div key={key}>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
                {cfg.label} <span className="text-slate-400 normal-case font-normal">({cfg.unit})</span>
              </label>
              <input type="number" min={cfg.min} max={cfg.max} step={cfg.step} value={values[key] ?? ''} onChange={e => onChange(key, e.target.value)} placeholder={cfg.placeholder}
                className={`input-field w-full ${errors[key] ? 'border-red-300 bg-red-50' : abn ? 'border-orange-300 bg-orange-50' : ''}`} />
              {errors[key] && <p className="text-xs text-red-500 mt-1">{errors[key]}</p>}
              {!errors[key] && rf && <p className={`text-xs mt-1 ${abn ? 'text-orange-500 font-medium' : 'text-slate-400'}`}>
                {abn ? '⚠ Outside normal · ' : ''}Normal: {rf.min}–{rf.max} {rf.unit}
              </p>}
            </div>
          );
        })}
      </div>

      <div className="flex gap-3 mt-6">
        <button onClick={() => { if (validate()) onSubmit(); }} className="btn-primary flex items-center gap-2">
          Confirm & Continue <ArrowRight className="w-4 h-4" />
        </button>
        <button onClick={onBack} className="btn-secondary flex items-center gap-2 text-sm">
          <ArrowLeft className="w-4 h-4" /> Back to Upload
        </button>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function DynamicImageUpload() {
  const navigate             = useNavigate();
  const { setExtractedData } = usePatientData();
  const videoRef             = useRef(null);
  const canvasRef            = useRef(null);
  const streamRef            = useRef(null);

  const [image,           setImage]          = useState(null);
  const [processedImg,    setProcessedImg]   = useState(null);
  const [isPdf,           setIsPdf]          = useState(false);
  const [ocrText,         setOcrText]        = useState('');
  const [ocrStep,         setOcrStep]        = useState(null);
  const [ocrProgress,     setProgress]       = useState(0);
  const [ocrRunning,      setRunning]        = useState(false);
  const [ocrFailed,       setOcrFailed]      = useState(false);
  const [ocrFailMsg,      setOcrFailMsg]     = useState('');
  const [extracted,       setExtracted]      = useState({});
  const [formValues,      setFormValues]     = useState({});
  const [showRaw,         setShowRaw]        = useState(false);
  const [showTips,        setShowTips]       = useState(false);
  const [cameraActive,    setCamera]         = useState(false);
  const [cameraError,     setCameraError]    = useState(null);
  const [showPreview,     setShowPreview]    = useState(false);
  const [manualMode,      setManualMode]     = useState(false);
  const [pdfConverting,   setPdfConverting]  = useState(false);

  useEffect(() => () => streamRef.current?.getTracks().forEach(t => t.stop()), []);

  const runOCR = useCallback(async (src) => {
    setRunning(true); setProgress(0); setOcrFailed(false); setOcrFailMsg(''); setOcrText(''); setManualMode(false);
    try {
      setOcrStep('load'); await new Promise(r => setTimeout(r, 200));
      setOcrStep('preprocess'); setProgress(10);
      const processed = await preprocessImage(src);
      setProcessedImg(processed); setProgress(30);
      setOcrStep('ocr');
      const result = await Tesseract.recognize(processed, 'eng', {
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;/-()% ',
        preserve_interword_spaces: '1',
        logger: m => { if (m.status === 'recognizing text') setProgress(30 + Math.round(m.progress * 55)); },
      });
      setOcrStep('parse'); setProgress(90);
      const text = result.data.text;
      setOcrText(text);
      const vals = extractValues(text);
      setExtracted(vals);
      const form = {};
      for (const [k, v] of Object.entries(vals)) form[k] = v.value;
      setFormValues(form);
      setProgress(100);
      const count    = Object.keys(vals).length;
      const lowConf  = Object.values(vals).filter(v => v.confidence < 70).length;
      if (count === 0) {
        toast.error('No values detected. Fill manually or try a clearer photo.');
        setManualMode(true);
      } else {
        toast.success(`Extracted ${count} value${count !== 1 ? 's' : ''}${lowConf ? ` · ${lowConf} low-confidence field${lowConf !== 1 ? 's' : ''} flagged` : ''}`);
      }
    } catch (e) {
      console.error('OCR error:', e);
      const msg = e.message?.includes('pdfjs') ? e.message : 'OCR failed — please fill values manually or retry with a better photo.';
      setOcrFailed(true); setOcrFailMsg(msg); setManualMode(true);
      toast.error(msg);
    }
    setOcrStep(null); setRunning(false);
  }, []);

  const handleFile = useCallback(async (file) => {
    setExtracted({}); setFormValues({}); setIsPdf(false);

    if (file.type === 'application/pdf') {
      // PDF path: convert first page → image, then OCR
      setIsPdf(true);
      setPdfConverting(true);
      setOcrStep('pdf');
      setProgress(5);
      let imgDataUrl;
      try {
        imgDataUrl = await pdfToImage(file);
      } catch (err) {
        setPdfConverting(false);
        setOcrStep(null);
        const errMsg = err.message || 'PDF conversion failed.';
        toast.error(errMsg + ' Please install pdfjs-dist (npm install pdfjs-dist) or upload a JPG/PNG instead.');
        setOcrFailed(true);
        setOcrFailMsg(errMsg + '\n\nFix: run  npm install pdfjs-dist  then restart the app.');
        setManualMode(true);
        return;
      }
      setPdfConverting(false);
      setImage(imgDataUrl);
      await runOCR(imgDataUrl);
    } else {
      // Image path
      const url = URL.createObjectURL(file);
      setImage(url);
      await runOCR(url);
    }
  }, [runOCR]);

  const onDrop = useCallback(async (accepted, rejected) => {
    if (rejected.length > 0) { toast.error('Invalid file or exceeds 10 MB'); return; }
    if (!accepted[0]) return;
    await handleFile(accepted[0]);
  }, [handleFile]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'application/pdf': ['.pdf'] },
    maxSize: 10 * 1024 * 1024,
    multiple: false,
  });

  const resetImage = () => {
    setImage(null); setProcessedImg(null); setOcrText('');
    setExtracted({}); setFormValues({}); setOcrFailed(false);
    setOcrFailMsg(''); setManualMode(false); setIsPdf(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; setCamera(true); }
    } catch (err) {
      const msg = err.name === 'NotAllowedError' ? 'Camera permission denied. Please allow camera access in your browser settings.'
        : err.name === 'NotFoundError'   ? 'No camera found on this device. Please upload a photo instead.'
        : err.name === 'NotReadableError'? 'Camera is already in use by another app. Close other apps and try again.'
        : 'Camera unavailable: ' + err.message;
      setCameraError(msg); toast.error(msg);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null; setCamera(false);
  };

  const capture = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    canvasRef.current.width  = videoRef.current.videoWidth;
    canvasRef.current.height = videoRef.current.videoHeight;
    ctx.drawImage(videoRef.current, 0, 0);
    const url = canvasRef.current.toDataURL('image/jpeg', 0.95);
    stopCamera(); setImage(url); setExtracted({}); setFormValues({});
    await runOCR(url);
  };

  const update = (key, val) => setFormValues(p => ({ ...p, [key]: val }));

  const autoDetectField = async (key) => {
    if (!ocrText) { toast('Upload an image first'); return; }
    const def = PATTERNS[key];
    for (const re of def.patterns) {
      const m = ocrText.match(re);
      if (m) {
        const val = def.normalize(m[1] || m[2]);
        if (def.validate(val)) { update(key, val); toast.success(`${def.label} detected: ${val}`); return; }
      }
    }
    toast.error(`Could not auto-detect ${def.label}`);
  };

  const handleContinue = () => {
    if (!formValues.age && !formValues.bilirubin && !formValues.alt) {
      toast.error('Provide at least age and one biomarker to continue.'); return;
    }
    setExtractedData(formValues); navigate('/dynamic/survey');
  };

  const detectedCount  = Object.keys(extracted).length;
  const totalFields    = Object.keys(PATTERNS).length;
  const missingCount   = totalFields - detectedCount;
  const lowConfCount   = Object.values(extracted).filter(v => v.confidence < 70).length;
  const hasEnough      = formValues.age || formValues.bilirubin || formValues.alt;
  const currentStepIdx = OCR_STEPS.findIndex(s => s.id === ocrStep);
  const showOCRForm    = !manualMode && (detectedCount > 0 || (!image && !ocrRunning));

  const visibleSteps = isPdf ? OCR_STEPS : OCR_STEPS.filter(s => s.id !== 'pdf');

  const StepIndicator = () => (
    <div className="flex items-center gap-2 mb-8">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 bg-liver-600 text-white rounded-full flex items-center justify-center text-sm font-bold">1</div>
        <span className="font-medium text-slate-700 text-sm">{manualMode ? 'Enter Blood Values' : 'Upload Blood Report'}</span>
      </div>
      <div className="flex-1 h-0.5 bg-slate-200 mx-2" />
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 bg-slate-200 text-slate-400 rounded-full flex items-center justify-center text-sm font-bold">2</div>
        <span className="text-slate-400 text-sm">Lifestyle Survey</span>
      </div>
    </div>
  );

  // ── Manual Mode ──────────────────────────────────────────────────────────────
  if (manualMode) {
    return (
      <div className="max-w-3xl mx-auto animate-slide-up pb-12">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-6 transition-colors text-sm">
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </button>
        <StepIndicator />
        <h1 className="text-2xl font-display font-bold text-slate-800 mb-1">Enter Your Blood Values</h1>
        <p className="text-slate-500 text-sm mb-6">Fill in all fields from your blood report. These values are used to calculate your liver cancer risk.</p>

        {ocrFailed && (
          <div className="mb-5 p-3 bg-amber-50 border border-amber-200 rounded-xl flex gap-2 text-xs text-amber-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <div>
              OCR could not read your image. Enter the values manually, or{' '}
              <button onClick={resetImage} className="underline font-medium hover:text-amber-900">try another photo</button>.
              {ocrFailMsg && ocrFailMsg.includes('pdfjs') && (
                <p className="mt-1 font-mono text-[10px] bg-amber-100 rounded p-1">{ocrFailMsg}</p>
              )}
            </div>
          </div>
        )}
        <ManualEntryForm
          values={formValues}
          onChange={update}
          onSubmit={() => { setExtractedData(formValues); navigate('/dynamic/survey'); }}
          onBack={() => { setManualMode(false); resetImage(); }}
        />
      </div>
    );
  }

  // ── Upload / OCR Mode ────────────────────────────────────────────────────────
  return (
    <div className="max-w-3xl mx-auto animate-slide-up pb-12">
      <button onClick={() => navigate('/')} className="flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-6 transition-colors text-sm">
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </button>
      <StepIndicator />
      <h1 className="text-2xl font-display font-bold text-slate-800 mb-1">Upload Your Blood Report</h1>
      <p className="text-slate-500 text-sm mb-3">Our OCR engine auto-extracts biomarker values from Indian lab reports. You can always correct them manually.</p>

      <button onClick={() => setShowTips(p => !p)} className="flex items-center gap-1.5 text-xs text-amber-600 hover:text-amber-800 font-medium mb-5">
        <Lightbulb className="w-3.5 h-3.5" />{showTips ? 'Hide tips' : 'Photo tips for better OCR'}
      </button>
      {showTips && <OCRTipsPanel onClose={() => setShowTips(false)} />}

      {/* Camera view */}
      {cameraActive ? (
        <div className="card mb-6">
          <div className="relative mb-3">
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl" />
            <div className="absolute inset-4 border-2 border-white/60 rounded-xl pointer-events-none flex items-end justify-center pb-3">
              <span className="text-white/90 text-xs font-medium bg-black/40 px-3 py-1 rounded-full">
                Position report within frame · keep edges visible
              </span>
            </div>
          </div>
          <canvas ref={canvasRef} className="hidden" />
          <div className="flex gap-3">
            <button onClick={capture} className="btn-primary flex-1 flex items-center justify-center gap-2">
              <Camera className="w-4 h-4" /> Capture Photo
            </button>
            <button onClick={stopCamera} className="btn-secondary flex items-center gap-2 px-4">
              <X className="w-4 h-4" /> Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="card mb-6">
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
              isDragActive ? 'border-liver-400 bg-liver-50' : 'border-slate-200 hover:border-liver-300 hover:bg-slate-50'
            }`}
          >
            <input {...getInputProps()} />
            {image ? (
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  <img
                    src={showPreview && processedImg ? processedImg : image}
                    alt="Uploaded report"
                    className="max-h-48 rounded-lg shadow-md object-contain"
                  />
                  {isPdf && (
                    <span className="absolute top-2 left-2 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                      PDF
                    </span>
                  )}
                  {processedImg && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setShowPreview(p => !p); }}
                      className="absolute top-2 right-2 bg-black/50 hover:bg-black/70 text-white rounded-full p-1.5 transition-colors"
                    >
                      {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
                {processedImg && (
                  <p className="text-[11px] text-slate-400">
                    {showPreview ? 'Showing preprocessed (OCR) view' : 'Click 👁 to see OCR preprocessing'}
                  </p>
                )}
                <p className="text-sm text-slate-400">Click or drag to replace image</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                {pdfConverting
                  ? <FileText className="w-10 h-10 text-red-400 animate-pulse" />
                  : <FileImage className={`w-10 h-10 ${isDragActive ? 'text-liver-500' : 'text-slate-300'}`} />
                }
                <div>
                  <p className="font-semibold text-slate-600">
                    {isDragActive ? 'Drop it!' : pdfConverting ? 'Converting PDF…' : 'Drag & drop your lab report'}
                  </p>
                  <p className="text-sm text-slate-400 mt-0.5">JPG, PNG, or PDF · Max 10 MB</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 text-xs text-slate-400">
                  <span className="px-2 py-1 bg-slate-100 rounded-full">NABL reports</span>
                  <span className="px-2 py-1 bg-slate-100 rounded-full">Hospital pathology</span>
                  <span className="px-2 py-1 bg-slate-100 rounded-full">Printed lab printouts</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 mt-4">
            <button onClick={startCamera} className="btn-secondary flex-1 flex items-center justify-center gap-2 text-sm py-2">
              <Camera className="w-4 h-4" /> Use Camera
            </button>
            {image && !ocrRunning && (
              <button
                onClick={resetImage}
                className="flex items-center gap-1.5 px-4 text-sm text-slate-500 hover:text-red-600 border border-slate-200 rounded-xl hover:border-red-200 hover:bg-red-50 transition-colors font-medium"
              >
                <RotateCcw className="w-4 h-4" /> Retry
              </button>
            )}
            <button
              onClick={() => setManualMode(true)}
              className="flex-1 flex items-center justify-center gap-1.5 text-sm text-slate-500 hover:text-liver-700 font-medium py-2 border border-slate-200 rounded-xl hover:bg-liver-50 hover:border-liver-300 transition-colors"
            >
              <ClipboardList className="w-4 h-4" /> Enter Values Manually
            </button>
          </div>

          {cameraError && (
            <p className="mt-3 text-xs text-red-600 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {cameraError}
            </p>
          )}
        </div>
      )}

      {/* OCR progress */}
      {(ocrRunning || pdfConverting) && (
        <div className="card mb-6">
          <div className="flex items-center gap-1 mb-4 overflow-x-auto pb-1">
            {visibleSteps.map((step, i) => {
              const done    = currentStepIdx > visibleSteps.indexOf(step);
              const current = ocrStep === step.id;
              return (
                <div key={step.id} className="flex items-center gap-1 min-w-0">
                  <div className={`flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-full whitespace-nowrap transition-colors ${
                    done ? 'bg-green-100 text-green-700' : current ? 'bg-liver-100 text-liver-700 animate-pulse' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <span>{step.icon}</span>
                    <span className="hidden sm:inline">{step.label.replace('…', '')}</span>
                  </div>
                  {i < visibleSteps.length - 1 && <div className={`w-4 h-0.5 shrink-0 ${done ? 'bg-green-300' : 'bg-slate-200'}`} />}
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3 mb-2">
            <LoadingSpinner size="sm" />
            <span className="font-medium text-slate-700 text-sm">
              {OCR_STEPS.find(s => s.id === ocrStep)?.label ?? 'Processing…'}
            </span>
            <span className="ml-auto text-sm font-semibold text-liver-600">{ocrProgress}%</span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-liver-500 rounded-full transition-all duration-500" style={{ width: ocrProgress + '%' }} />
          </div>
        </div>
      )}

      {/* OCR failed banner */}
      {ocrFailed && !ocrRunning && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex gap-3">
          <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-red-700 text-sm">OCR could not read the image</p>
            <p className="text-xs text-red-600 mt-1">
              Common causes: poor lighting, blurry photo, scanned PDF, or an unusual report format.
            </p>
            {ocrFailMsg && ocrFailMsg.includes('pdfjs') && (
              <p className="text-xs text-red-700 mt-1 font-mono bg-red-100 rounded p-1">
                {ocrFailMsg}
              </p>
            )}
            <div className="flex gap-2 mt-3">
              <button onClick={resetImage} className="flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-900 bg-red-100 hover:bg-red-200 px-3 py-1.5 rounded-lg transition-colors">
                <RefreshCw className="w-3.5 h-3.5" /> Try another photo
              </button>
              <button onClick={() => setManualMode(true)} className="text-xs font-medium text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg transition-colors">
                Enter manually
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detection summary banner */}
      {!ocrRunning && !ocrFailed && detectedCount > 0 && (
        <div className={`mb-4 p-3 rounded-xl border flex items-start gap-2 text-xs ${
          missingCount === 0 ? 'bg-green-50 border-green-200 text-green-700' : 'bg-amber-50 border-amber-200 text-amber-700'
        }`}>
          {missingCount === 0
            ? <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
            : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>
            {missingCount === 0
              ? 'All fields extracted successfully.'
              : `${detectedCount} of ${totalFields} fields detected. ${missingCount} missing — please fill manually below.`}
            {lowConfCount > 0 && <> &nbsp;·&nbsp; <strong>{lowConfCount} low-confidence</strong> value{lowConfCount !== 1 ? 's' : ''} flagged.</>}
          </span>
        </div>
      )}

      {/* Raw OCR debug */}
      {ocrText && !ocrRunning && (
        <div className="mb-5">
          <button onClick={() => setShowRaw(p => !p)} className="flex items-center gap-2 text-xs text-slate-500 hover:text-slate-700">
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showRaw ? 'rotate-180' : ''}`} />
            {showRaw ? 'Hide' : 'Show'} raw OCR text (debug)
          </button>
          {showRaw && (
            <div className="mt-2 bg-slate-800 text-slate-200 text-xs rounded-xl p-4 max-h-44 overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed">
              {ocrText}
            </div>
          )}
        </div>
      )}

      {/* Editable extracted values form */}
      {showOCRForm && (
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-liver-600" />
              <h2 className="font-semibold text-slate-700">
                {detectedCount === 0 ? 'Enter Values' : 'Review & Edit Extracted Values'}
              </h2>
            </div>
            {detectedCount > 0 && <span className="text-xs text-slate-400">{detectedCount}/{totalFields} auto-detected</span>}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <FieldRow
              label="Age" unit="years" type="number" placeholder="e.g. 45" step="1"
              value={formValues.age ?? ''} extracted={extracted.age}
              onChange={v => update('age', v)}
              onAutoDetect={() => autoDetectField('age')}
              showAutoDetect={!!ocrText} abnormal={false} normalLabel=""
            />
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Gender</label>
              <div className="flex gap-2">
                <select
                  value={formValues.gender ?? ''}
                  onChange={e => update('gender', e.target.value)}
                  className="input-field flex-1"
                >
                  <option value="">Select…</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
                {ocrText && (
                  <button
                    onClick={() => autoDetectField('gender')}
                    className="p-2 rounded-lg border border-slate-200 hover:bg-liver-50 hover:border-liver-300 text-slate-400 hover:text-liver-600 transition-colors"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {extracted.gender
                ? <p className="text-xs text-green-600 mt-1">✓ Detected: {extracted.gender.raw}</p>
                : <p className="text-xs text-red-400 mt-1">Not detected — please select manually</p>}
            </div>

            {[{ key: 'bilirubin', step: '0.01' }, { key: 'alt', step: '1' }, { key: 'ast', step: '1' }, { key: 'platelets', step: '1' }].map(({ key, step }) => {
              const rf      = RISK_FACTORS[key];
              const val     = parseFloat(formValues[key]);
              const abnormal = !isNaN(val) && (val < rf.min || val > rf.max);
              return (
                <FieldRow
                  key={key}
                  label={rf.label} unit={rf.unit} type="number"
                  placeholder={`${rf.min}–${rf.max}`} step={step}
                  value={formValues[key] ?? ''} extracted={extracted[key]}
                  onChange={v => update(key, v)}
                  onAutoDetect={() => autoDetectField(key)}
                  showAutoDetect={!!ocrText}
                  abnormal={abnormal}
                  normalLabel={`Normal: ${rf.min}–${rf.max} ${rf.unit}`}
                />
              );
            })}
          </div>

          <div className="mt-5 bg-blue-50 border border-blue-100 rounded-xl p-3 flex gap-2">
            <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-700">
              <strong>Low confidence badge?</strong> The value was detected but may be inaccurate.
              Always verify against your original report before continuing.
            </p>
          </div>
        </div>
      )}

      {/* Continue / re-run buttons */}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={handleContinue}
          disabled={!hasEnough || ocrRunning}
          className="btn-primary flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Continue to Survey <ArrowRight className="w-4 h-4" />
        </button>
        {image && !ocrRunning && (
          <button onClick={() => runOCR(image)} className="btn-secondary flex items-center gap-2 text-sm">
            <RefreshCw className="w-4 h-4" /> Re-run OCR
          </button>
        )}
      </div>

      {!hasEnough && !ocrRunning && (
        <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
          <AlertCircle className="w-3 h-3" /> Provide at least age and one biomarker to continue.
        </p>
      )}
    </div>
  );
}
