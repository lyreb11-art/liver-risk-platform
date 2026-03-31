// src/pages/DynamicLifestyleSurvey.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { usePatientData } from '../context/PatientDataContext';

const QUESTIONS = [
  {
    key: 'alcohol', icon: '🍷', label: 'Alcohol Consumption',
    options: ['Never', 'Occasionally', 'Regularly', 'Daily'],
  },
  {
    key: 'smoking', icon: '🚬', label: 'Smoking Status',
    options: ['Never', 'Former', 'Current'],
  },
  {
    key: 'hepatitis', icon: '🩺', label: 'Hepatitis Status',
    options: ['No', 'Hepatitis B', 'Hepatitis C', 'Both', 'Unknown'],
  },
  {
    key: 'diabetes', icon: '💉', label: 'Diabetes',
    options: ['No', 'Type 1', 'Type 2', 'Pre-diabetic', 'Unknown'],
  },
];

export default function DynamicLifestyleSurvey() {
  const navigate = useNavigate();
  const { state, setLifestyleData } = usePatientData();
  const extracted = state.extractedData || {};

  const [answers, setAnswers] = useState({
    alcohol: '', smoking: '', hepatitis: '', diabetes: '', bmi: '',
  });
  const [bmiUnknown, setBmiUnknown] = useState(false);
  const [loading, setLoading]       = useState(false);

  const answered = Object.values(answers).filter(Boolean).length + (bmiUnknown ? 1 : 0);
  const total    = 5;

  const set = (key, val) => setAnswers(p => ({ ...p, [key]: val }));

  const handleCalculate = () => {
    setLoading(true);
    setLifestyleData({
      ...answers,
      bmi:     bmiUnknown ? null : answers.bmi,
      hbv:     ['Hepatitis B', 'Both'].includes(answers.hepatitis),
      hcv:     ['Hepatitis C', 'Both'].includes(answers.hepatitis),
    });
    setTimeout(() => navigate('/dynamic/results'), 600);
  };

  return (
    <div className="max-w-2xl mx-auto animate-slide-up">
      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-slate-200 text-slate-400 rounded-full flex items-center justify-center text-sm font-bold">1</div>
          <span className="text-slate-400 text-sm">Upload Report</span>
        </div>
        <div className="flex-1 h-0.5 bg-liver-400 mx-2" />
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-liver-600 text-white rounded-full flex items-center justify-center text-sm font-bold">2</div>
          <span className="font-medium text-slate-700 text-sm">Lifestyle Survey</span>
        </div>
      </div>

      {/* Summary of extracted data */}
      {Object.keys(extracted).length > 0 && (
        <div className="bg-liver-50 border border-liver-200 rounded-2xl p-4 mb-6">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle className="w-4 h-4 text-liver-600" />
            <p className="text-liver-700 font-semibold text-sm">Data from your blood report</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(extracted).map(([k, v]) => (
              <span key={k} className="badge bg-liver-100 text-liver-700 capitalize">
                {k}: {v}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-display font-bold text-slate-800">Lifestyle Questions</h1>
        <span className="text-sm text-slate-500">{answered}/{total} answered</span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-slate-100 rounded-full mb-8 overflow-hidden">
        <div className="h-full bg-liver-500 rounded-full transition-all duration-500"
             style={{ width: `${(answered / total) * 100}%` }} />
      </div>

      <div className="space-y-6">
        {/* MCQ questions */}
        {QUESTIONS.map(q => (
          <div key={q.key} className="card">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-2xl">{q.icon}</span>
              <div>
                <h3 className="font-semibold text-slate-700">{q.label}</h3>
                <p className="text-xs text-slate-400">Select one · skip to leave as Unknown</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {q.options.map(opt => (
                <button
                  key={opt}
                  onClick={() => set(q.key, answers[q.key] === opt ? '' : opt)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition-all ${
                    answers[q.key] === opt
                      ? 'bg-liver-600 border-liver-600 text-white shadow-md'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-liver-300 hover:bg-liver-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ))}

        {/* BMI question */}
        <div className="card">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-2xl">⚖️</span>
            <div>
              <h3 className="font-semibold text-slate-700">BMI (Body Mass Index)</h3>
              <p className="text-xs text-slate-400">Normal range: 18.5–24.9 kg/m²</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="number" step="0.1" min="10" max="70"
              value={answers.bmi}
              onChange={e => { set('bmi', e.target.value); setBmiUnknown(false); }}
              disabled={bmiUnknown}
              className="input-field max-w-xs"
              placeholder="e.g. 22.5"
            />
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bmiUnknown}
                onChange={e => { setBmiUnknown(e.target.checked); if (e.target.checked) set('bmi', ''); }}
                className="w-4 h-4 rounded accent-liver-600"
              />
              <span className="text-sm text-slate-500">I don't know</span>
            </label>
          </div>
          {answers.bmi && !bmiUnknown && (
            <p className={`text-xs mt-2 font-medium ${
              parseFloat(answers.bmi) < 18.5 ? 'text-blue-500' :
              parseFloat(answers.bmi) > 24.9 ? 'text-red-500' : 'text-green-600'
            }`}>
              {parseFloat(answers.bmi) < 18.5 ? '↓ Underweight' :
               parseFloat(answers.bmi) > 24.9 ? '↑ Above normal range' : '✓ Normal range'}
            </p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 mt-8">
        <button onClick={() => navigate('/dynamic')} className="btn-secondary flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <button
          onClick={handleCalculate}
          className="btn-primary flex items-center gap-2 flex-1 justify-center"
          disabled={loading}
        >
          {loading ? 'Calculating…' : 'Calculate My Risk'} <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
