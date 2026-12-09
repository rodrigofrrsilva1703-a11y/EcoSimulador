import React from 'react';
import { Globe, Sparkles } from 'lucide-react';
import { DiplomacyEvent, DiplomacyOption, DiplomacyState } from '../types/economy';

interface DiplomacyEventModalProps {
  event: DiplomacyEvent | null;
  diplomacy: DiplomacyState;
  dateLabel: string;
  onChoose: (option: DiplomacyOption) => void;
}

export const DiplomacyEventModal: React.FC<DiplomacyEventModalProps> = ({
  event,
  diplomacy,
  dateLabel,
  onChoose,
}) => {
  if (!event) return null;
  const power = diplomacy.powers[event.powerId];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diplomacy-event-title"
    >
      <div className="w-[min(94vw,680px)] max-h-[88dvh] rounded-2xl bg-slate-950 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col">
        {/* Fixed Header */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-zinc-900/75 space-y-1 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: power.accentColor }}
              />
              <span className="text-slate-200">{power.name}</span>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300">{event.badge}</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {dateLabel}
            </span>
          </div>
          <h2 id="diplomacy-event-title" className="text-sm sm:text-base font-bold text-white">
            {event.title}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">{event.summary}</p>
        </div>

        {/* Scrollable Options */}
        <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-2.5 overflow-y-auto">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            <span>Escolha a resposta diplomática da sua cidade:</span>
          </div>

          {event.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChoose(opt)}
              className="w-full text-left rounded-xl p-3.5 bg-slate-900/85 hover:bg-slate-800/95 border border-slate-700/85 hover:border-sky-400/75 transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-white">{opt.title}</span>
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{opt.description}</p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {opt.previewTags.map((tag, idx) => {
                  const isNegative =
                    tag.startsWith('-') ||
                    tag.includes('Sanção') ||
                    tag.includes('Desigualdade') ||
                    tag.includes('Dívida');
                  return (
                    <span
                      key={idx}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        isNegative
                          ? 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                          : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                      }`}
                    >
                      {tag}
                    </span>
                  );
                })}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
