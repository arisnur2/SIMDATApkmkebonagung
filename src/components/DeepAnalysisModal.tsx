import { useState, type FormEvent } from 'react';
import { AlertCircle, BrainCircuit, Loader2, Send, X } from 'lucide-react';
import { PUSKESMAS_UNITS, type UnitId } from '../types.ts';
import { runDeepAnalysis } from '../lib/api.ts';

interface DeepAnalysisModalProps {
  token: string;
  initialScope: UnitId | 'all';
  onClose: () => void;
}

const PRESET_PROMPTS = [
  'Analisis kesenjangan capaian program terhadap target dan susun prioritas tindak lanjut operasional triwulan berikutnya.',
  'Evaluasi keselarasan antara serapan anggaran BOK, kegiatan UKM, dan capaian indikator Kluster ILP 1–5.',
  'Identifikasi dokumen bukti dukung yang perlu diperkuat untuk kesiapan Zona Integritas (WBK) dan kepatuhan standar pelayanan Ombudsman.',
];

export function DeepAnalysisModal({
  token,
  initialScope,
  onClose,
}: DeepAnalysisModalProps) {
  const [scope, setScope] = useState<UnitId | 'all'>(initialScope);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  async function handleAnalyze(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await runDeepAnalysis(token, {
        unitId: scope,
        question: question.trim(),
      });
      setResult(res.analysis);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan analisis mendalam.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/45 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-2xl h-full bg-white border-l border-[#E2E8F0] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F0FDFA] border border-[#99F6E4] flex items-center justify-center">
              <BrainCircuit className="w-4 h-4 text-[#0F766E]" />
            </div>
            <div>
              <h2
                id="ai-modal-title"
                className="font-display text-base font-bold text-[#0F172A]"
              >
                Analisis Strategis Database Puskesmas
              </h2>
              <p className="text-xs text-[#64748B]">
                Penalaran mendalam berbasis data langsung dari database SIMDATA
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel analisis"
            className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <form onSubmit={handleAnalyze} className="space-y-4">
            <div>
              <label
                htmlFor="ai-scope"
                className="block text-xs font-semibold text-[#334155] mb-1.5"
              >
                Cakupan Data yang Dianalisis
              </label>
              <select
                id="ai-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as UnitId | 'all')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
              >
                <option value="all">
                  Seluruh Unit Puskesmas Kebonagung (Lintas Program)
                </option>
                {PUSKESMAS_UNITS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.groupLabel} — {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#334155] mb-2">
                Pertanyaan Cepat
              </p>
              <div className="space-y-2">
                {PRESET_PROMPTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuestion(preset)}
                    className="w-full text-left p-2.5 text-xs text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-question"
                className="block text-xs font-semibold text-[#334155] mb-1.5"
              >
                Pertanyaan atau Fokus Evaluasi Kompleks
              </label>
              <textarea
                id="ai-question"
                rows={4}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Tuliskan pertanyaan analisis, misalnya evaluasi kesenjangan capaian SPM, strategi BOK, atau persiapan audit mutu..."
                className="w-full px-3.5 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="w-full py-2.5 px-4 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyusun Analisis Mendalam...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Jalankan Analisis Mendalam
                </>
              )}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="pt-5 border-t border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#0F172A]">
                  Hasil Analisis &amp; Rekomendasi
                </h3>
                <span className="text-xs text-[#64748B]">
                  Mode Penalaran Tinggi
                </span>
              </div>
              <div className="p-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-3 text-sm text-[#1E293B] leading-relaxed">
                {result.split('\n\n').map((block, idx) => (
                  <p key={idx} className="whitespace-pre-wrap">
                    {block}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
