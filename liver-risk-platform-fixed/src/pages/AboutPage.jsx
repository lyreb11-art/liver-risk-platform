// src/pages/AboutPage.jsx
import { useState } from 'react';
import { BookOpen, FlaskConical, ChevronDown, Shield, HelpCircle, Users } from 'lucide-react';
import { TECHNIQUES, PAPERS, RISK_FACTORS } from '../data/staticData';

function AccordionItem({ question, answer }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-100 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(p => !p)}
        className="w-full flex items-center justify-between p-4 text-left hover:bg-slate-50 transition-colors"
      >
        <span className="font-medium text-slate-700">{question}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-4 pb-4 text-sm text-slate-500 leading-relaxed">{answer}</div>}
    </div>
  );
}

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto animate-slide-up space-y-12">

      {/* Overview */}
      <section>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-medical-100 rounded-xl flex items-center justify-center">
            <FlaskConical className="w-5 h-5 text-medical-600" />
          </div>
          <h1 className="text-3xl font-display font-bold text-slate-800">About the Platform</h1>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mb-8">
          {[
            { icon: '🎯', title: 'Early Detection', desc: 'Liver cancer survival rates improve dramatically with early-stage diagnosis. This platform provides statistical risk screening.' },
            { icon: '📊', title: 'Two Modules', desc: 'Static module for population-level dataset analysis; Dynamic module for individual personalized assessments from lab reports.' },
            { icon: '🔬', title: 'Statistical AI', desc: 'Unlike black-box ML, our 9 statistical techniques are fully interpretable, directly derived from epidemiological research.' },
          ].map(c => (
            <div key={c.title} className="card text-center">
              <div className="text-3xl mb-3">{c.icon}</div>
              <h3 className="font-semibold text-slate-700 mb-2">{c.title}</h3>
              <p className="text-slate-500 text-sm">{c.desc}</p>
            </div>
          ))}
        </div>

        <div className="bg-medical-50 border border-medical-100 rounded-2xl p-6">
          <h2 className="font-semibold text-medical-800 mb-2">What is Liver Cancer?</h2>
          <p className="text-medical-700 text-sm leading-relaxed">
            Hepatocellular carcinoma (HCC) is the most common form of primary liver cancer, accounting for
            approximately 75–85% of all cases. Risk factors include chronic hepatitis B/C infection, alcohol
            consumption, non-alcoholic fatty liver disease (NAFLD), diabetes, and cirrhosis. The 5-year
            survival rate is over 70% when detected at an early stage, dropping to under 5% at advanced stages —
            making accurate risk screening critically important.
          </p>
        </div>
      </section>

      {/* Methodology */}
      <section>
        <div className="flex items-center gap-3 mb-6">
          <FlaskConical className="w-6 h-6 text-liver-600" />
          <h2 className="text-2xl font-display font-bold text-slate-800">9 Statistical Techniques</h2>
        </div>
        <div className="space-y-4">
          {TECHNIQUES.map(t => (
            <div key={t.id} className="card hover:shadow-md transition-shadow">
              <div className="flex items-start gap-4">
                <span className="text-2xl mt-1">{t.icon}</span>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-semibold text-slate-800">{t.name}</h3>
                    <span className="badge bg-medical-100 text-medical-700 text-xs">{t.category}</span>
                    <span className="badge bg-green-100 text-green-700 text-xs">{t.accuracy}% accuracy</span>
                    <span className="badge bg-purple-100 text-purple-700 text-xs">Interpretability {t.interpretability_score}/10</span>
                  </div>
                  <code className="text-sm bg-slate-800 text-green-400 rounded-lg px-3 py-1.5 block mb-2 font-mono">
                    {t.formula}
                  </code>
                  <p className="text-slate-500 text-sm">{t.description}</p>
                  <p className="text-xs text-slate-400 mt-1">Source: {t.paper}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-6">
          <h3 className="font-semibold text-slate-700 mb-2">Why Statistical Methods Instead of ML?</h3>
          <p className="text-slate-500 text-sm leading-relaxed">
            Machine learning models are often "black boxes" — their decisions are difficult to interpret
            clinically. Statistical methods like Bayes Theorem and Logistic Regression provide explicit,
            auditable formulas with known coefficients, enabling clinicians to understand and validate
            each risk contribution. All 9 techniques here are traceable to the exact IEEE research papers
            that validated them.
          </p>
        </div>
      </section>

      {/* Risk Factors Reference */}
      <section>
        <div className="flex items-center gap-3 mb-6">
          <Users className="w-6 h-6 text-medical-600" />
          <h2 className="text-2xl font-display font-bold text-slate-800">Risk Factor Reference</h2>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm text-left min-w-max">
            <thead>
              <tr className="border-b border-slate-100">
                {['Biomarker', 'Normal Range', 'Unit', 'Clinical Significance'].map(h => (
                  <th key={h} className="py-3 px-4 font-semibold text-slate-500 text-xs uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { key: 'bilirubin', sig: 'Elevated levels indicate impaired liver excretion, possible bile duct obstruction' },
                { key: 'alt',       sig: 'Primary liver enzyme; elevated in hepatitis, fatty liver, and liver cell damage' },
                { key: 'ast',       sig: 'Liver and heart enzyme; ratio with ALT (De Ritis ratio) useful in diagnosis' },
                { key: 'platelets', sig: 'Low counts (thrombocytopenia) indicate liver cirrhosis or portal hypertension' },
                { key: 'bmi',       sig: 'Obesity (BMI>30) strongly associated with NAFLD and increased HCC risk' },
              ].map(row => {
                const rf = RISK_FACTORS[row.key];
                return (
                  <tr key={row.key} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-700 capitalize">{rf.label}</td>
                    <td className="py-3 px-4 text-medical-600 font-semibold">{rf.min}–{rf.max}</td>
                    <td className="py-3 px-4 text-slate-500">{rf.unit}</td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs">{row.sig}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Research Papers */}
      <section>
        <div className="flex items-center gap-3 mb-6">
          <BookOpen className="w-6 h-6 text-liver-600" />
          <h2 className="text-2xl font-display font-bold text-slate-800">10 IEEE Research Papers</h2>
        </div>
        <div className="space-y-3">
          {PAPERS.map(p => (
            <div key={p.id} className="card flex gap-4 hover:shadow-md transition-shadow">
              <div className="w-8 h-8 bg-medical-100 rounded-lg flex items-center justify-center text-medical-700 font-bold text-sm shrink-0">
                {p.id}
              </div>
              <div>
                <p className="font-medium text-slate-700 text-sm leading-snug">{p.title}</p>
                <p className="text-slate-500 text-xs mt-1">{p.authors} · <em>{p.venue}</em></p>
                <span className="badge bg-liver-100 text-liver-700 text-xs mt-1.5 inline-flex">{p.technique}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section>
        <div className="flex items-center gap-3 mb-6">
          <HelpCircle className="w-6 h-6 text-medical-600" />
          <h2 className="text-2xl font-display font-bold text-slate-800">Frequently Asked Questions</h2>
        </div>
        <div className="space-y-3">
          {[
            { q: 'How accurate is this platform?', a: 'Our best-performing technique (Bayes Theorem) achieves 98.71% accuracy validated against the ICCCCT 2025 paper by Thomas & Mahesh. Other techniques range from 84–92%. These are derived from peer-reviewed clinical datasets, but individual results will vary.' },
            { q: 'Can this replace a doctor?', a: 'Absolutely not. This platform is a screening and educational tool only. All results should be interpreted by a qualified hepatologist or gastroenterologist. A high-risk score is a signal to seek medical evaluation, not a diagnosis.' },
            { q: 'What do the risk categories mean?', a: 'Low (0–20%): unlikely risk, maintain healthy habits. Moderate (21–40%): some elevated factors, consult a doctor. High (41–60%): multiple risk factors, seek medical evaluation promptly. Very High (61%+): significant risk, urgent hepatology consultation recommended.' },
            { q: 'How often should I assess my risk?', a: 'For individuals with known risk factors (hepatitis, diabetes, heavy alcohol use), annual screening is recommended. For low-risk individuals, every 2–3 years is a reasonable interval for lifestyle re-assessment.' },
            { q: 'Is my data stored anywhere?', a: 'All data processing happens locally in your browser. No patient data is sent to external servers. Your data is temporarily saved in your browser\'s localStorage for session continuity and cleared when you use the "New Assessment" button.' },
          ].map(({ q, a }) => (
            <AccordionItem key={q} question={q} answer={a} />
          ))}
        </div>
      </section>

      {/* Disclaimer */}
      <section className="bg-red-50 border border-red-200 rounded-2xl p-6">
        <div className="flex gap-3">
          <Shield className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-red-700 mb-2">Clinical Disclaimer</h3>
            <p className="text-red-600 text-sm leading-relaxed">
              The Liver Cancer Risk Assessment Platform is intended for educational, research, and informational
              purposes only. It does not constitute medical advice, diagnosis, or treatment recommendations.
              The statistical models used are derived from published research and may not account for all
              individual clinical factors. Always consult a qualified and licensed medical professional before
              making any health-related decisions. The creators of this platform accept no liability for
              clinical decisions made based on these risk scores.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
