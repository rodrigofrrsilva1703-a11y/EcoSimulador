import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  Factory,
  RefreshCw,
  Scale,
  Users,
  X,
} from 'lucide-react';
import { ComparativeSystemId, EconomicSystemId } from '../types/economy';
import {
  REGIME_ONBOARDING_OPTIONS,
  getRegimeTransitionProfile,
} from '../engine/regimeTransitions';
import { SYSTEM_METADATA } from '../engine/presets';

interface RegimeSwitchModalProps {
  isOpen: boolean;
  currentRegime: EconomicSystemId;
  cityName: string;
  onConfirmSwitch: (target: ComparativeSystemId) => void;
  onClose: () => void;
}

function getIcon(id: ComparativeSystemId) {
  switch (id) {
    case 'capitalism':
      return <Coins className="w-4 h-4 text-emerald-400" />;
    case 'socialism':
      return <Factory className="w-4 h-4 text-amber-400" />;
    case 'communism':
      return <Users className="w-4 h-4 text-rose-400" />;
    default:
      return <Scale className="w-4 h-4 text-sky-400" />;
  }
}

export const RegimeSwitchModal: React.FC<RegimeSwitchModalProps> = ({
  isOpen,
  currentRegime,
  cityName,
  onConfirmSwitch,
  onClose,
}) => {
  const defaultTarget =
    REGIME_ONBOARDING_OPTIONS.find((o) => o.id !== currentRegime)?.id ?? 'mixed';
  const [target, setTarget] = useState<ComparativeSystemId>(defaultTarget);

  useEffect(() => {
    if (!isOpen) return;
    const nextDefault =
      REGIME_ONBOARDING_OPTIONS.find((o) => o.id !== currentRegime)?.id ?? 'mixed';
    setTarget(nextDefault);
  }, [isOpen, currentRegime]);

  if (!isOpen) return null;

  const isSame = target === currentRegime;
  const profile = !isSame ? getRegimeTransitionProfile(currentRegime, target) : null;
  const currentMeta = SYSTEM_METADATA[currentRegime];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-regime-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-slate-950 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-zinc-900/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RefreshCw className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="switch-regime-title" className="text-base font-bold text-white truncate">
                Mudar Sistema Econômico — {cityName}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Sistema atual:{' '}
                <strong style={{ color: currentMeta.color }}>{currentMeta.name}</strong> · Seus
                prédios na ilha são preservados.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de troca de sistema"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Selector Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {REGIME_ONBOARDING_OPTIONS.map((opt) => {
              const isCurrent = opt.id === currentRegime;
              const isPicked = opt.id === target;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => setTarget(opt.id)}
                  className={`rounded-xl p-3 border text-left transition-all flex flex-col gap-1.5 ${
                    isCurrent
                      ? 'bg-slate-900/40 border-slate-800 opacity-50 cursor-not-allowed'
                      : isPicked
                        ? 'bg-slate-900 border-sky-400 ring-1 ring-sky-400/35 cursor-pointer'
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-600 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    {getIcon(opt.id)}
                    {isCurrent && (
                      <span className="text-[10px] font-semibold text-slate-400">Atual</span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-white">{opt.name}</div>
                  <div className="text-[10px] text-slate-400 leading-tight">{opt.tagline}</div>
                </button>
              );
            })}
          </div>

          {/* Transition Risk & Impact Preview */}
          {profile && (
            <div className="rounded-xl bg-zinc-900/80 border border-slate-800 p-4 space-y-3.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">{profile.title}</h3>
                  <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300 font-semibold">
                    Adaptação: {profile.durationMonths} meses
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{profile.summary}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Risks */}
                <div className="rounded-xl bg-rose-950/30 border border-rose-500/30 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Riscos nos próximos 6 meses</span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-rose-100/90 leading-snug">
                    {profile.risks.map((risk, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-rose-400 font-bold mt-0.5">•</span>
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Benefits */}
                <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/30 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>O que você ganha</span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-emerald-100/90 leading-snug">
                    {profile.benefits.map((ben, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-emerald-400 font-bold mt-0.5">•</span>
                        <span>{ben}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-zinc-900/50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isSame}
            onClick={() => {
              if (!isSame) {
                onConfirmSwitch(target);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
          >
            <span>Confirmar Transição</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
