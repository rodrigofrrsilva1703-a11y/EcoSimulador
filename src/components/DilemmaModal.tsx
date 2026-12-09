import React from 'react';
import { Scale, ArrowRight } from 'lucide-react';
import { CountryConfig, DilemmaCard, DilemmaOption } from '../types/economy';

interface DilemmaModalProps {
  dilemma: DilemmaCard | null;
  config: CountryConfig;
  currentMonth: number;
  dateLabel: string;
  politicalCapital: number;
  onChoose: (option: DilemmaOption) => void;
}

export const DilemmaModal: React.FC<DilemmaModalProps> = ({
  dilemma,
  config,
  currentMonth,
  dateLabel,
  politicalCapital,
  onChoose,
}) => {
  if (!dilemma) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dilemma-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-xl bg-slate-950 border border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-zinc-900/75 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium text-amber-300">Carta de Dilema · {dilemma.category}</span>
            </div>
            <div className="font-mono tabular-nums text-slate-400">
              Mês {currentMonth} ({dateLabel}) · CP: <strong className="text-sky-300">{Math.round(politicalCapital)}</strong>
            </div>
          </div>
          <h2 id="dilemma-modal-title" className="text-lg font-semibold text-white">
            {dilemma.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {dilemma.context}
          </p>
        </div>

        {/* 3 Trade-off Options */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          <div className="text-xs text-slate-400">
            Simulação pausada em <strong className="text-slate-200">{config.name}</strong>. Escolha sua resposta estratégica (todas as opções envolvem trade-offs):
          </div>

          <div className="space-y-3">
            {dilemma.options.map((opt, idx) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChoose(opt)}
                className="w-full text-left rounded-xl p-4 bg-zinc-900/65 hover:bg-zinc-900 border border-slate-800 hover:border-sky-500/50 transition-colors cursor-pointer group space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-100 group-hover:text-sky-300 transition-colors">
                      {idx + 1}. {opt.title}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{opt.description}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
                </div>

                {/* Clean unboxed impact indicators */}
                <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                  {opt.impactTags.map((tag, tIdx) => (
                    <span
                      key={tIdx}
                      className={
                        tag.tone === 'positive'
                          ? 'text-emerald-400'
                          : tag.tone === 'negative'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                      }
                    >
                      {tag.label}
                      {tIdx < opt.impactTags.length - 1 ? ' ·' : ''}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
