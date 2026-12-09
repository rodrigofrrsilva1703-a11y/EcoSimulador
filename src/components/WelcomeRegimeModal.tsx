import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Coins,
  Factory,
  Play,
  Scale,
  Users,
} from 'lucide-react';
import { ComparativeSystemId } from '../types/economy';
import { REGIME_ONBOARDING_OPTIONS } from '../engine/regimeTransitions';
import { SavedGameSummary } from '../engine/localSave';
import { formatNumberBR } from '../engine/mathUtils';

interface WelcomeRegimeModalProps {
  initialCityName: string;
  initialRegime: ComparativeSystemId;
  savedSummary?: SavedGameSummary | null;
  onContinueSavedCity?: () => void;
  onStartCity: (cityName: string, regime: ComparativeSystemId) => void;
}

function getRegimeIcon(id: ComparativeSystemId) {
  switch (id) {
    case 'capitalism':
      return <Coins className="w-5 h-5 text-emerald-400" />;
    case 'socialism':
      return <Factory className="w-5 h-5 text-amber-400" />;
    case 'communism':
      return <Users className="w-5 h-5 text-rose-400" />;
    default:
      return <Scale className="w-5 h-5 text-sky-400" />;
  }
}

export const WelcomeRegimeModal: React.FC<WelcomeRegimeModalProps> = ({
  initialCityName,
  initialRegime,
  savedSummary,
  onContinueSavedCity,
  onStartCity,
}) => {
  const [cityName, setCityName] = useState(initialCityName || 'Nova Esperança');
  const [selected, setSelected] = useState<ComparativeSystemId>(initialRegime);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = cityName.trim() || 'Nova Esperança';
    onStartCity(cleanName, selected);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="landscape-modal-shell w-full max-w-2xl rounded-2xl bg-slate-950/98 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        {/* Header */}
        <div className="landscape-modal-header px-6 pt-5 pb-4 border-b border-slate-800/90 bg-zinc-900/60 shrink-0">
          <div className="flex items-center gap-2.5 text-sky-400 text-xs font-semibold uppercase tracking-wider">
            <Building2 className="w-4 h-4" />
            <span>EconLab 3D · Construa sua Cidade</span>
          </div>
          <h1
            id="welcome-modal-title"
            className="text-lg sm:text-xl font-bold text-white mt-0.5 tracking-tight"
          >
            Escolha o nome e o sistema econômico da sua cidade
          </h1>
          <p className="text-xs text-slate-400 mt-0.5 hidden sm:block">
            A ilha começa pausada para você construir no seu ritmo. Você pode mudar de sistema a qualquer momento durante o jogo.
          </p>
        </div>

        {/* Body */}
        <div className="landscape-modal-body p-6 overflow-y-auto space-y-4">
          {/* Resume Auto-Saved City Banner (when a localStorage save exists) */}
          {savedSummary && onContinueSavedCity && (
            <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/45 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: savedSummary.regimeColor }}
                  />
                  <span className="truncate">Cidade salva: {savedSummary.cityName}</span>
                </div>
                <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                  {savedSummary.regimeName} · {savedSummary.stageName} ·{' '}
                  {formatNumberBR(savedSummary.population, 0)} hab. · Mês {savedSummary.currentMonth}
                </div>
              </div>
              <button
                type="button"
                onClick={onContinueSavedCity}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-md"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Continuar Cidade Salva</span>
              </button>
            </div>
          )}

          {/* City Name Input */}
          <div>
            <label
              htmlFor="city-name-input"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              {savedSummary ? 'Ou crie uma nova cidade:' : 'Nome da Cidade'}
            </label>
            <input
              id="city-name-input"
              type="text"
              maxLength={32}
              value={cityName}
              onChange={(e) => setCityName(e.target.value)}
              placeholder="Ex.: Nova Esperança, Brasil 2026..."
              className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-slate-500"
            />
          </div>

          {/* 4 Regime Cards */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              Como você quer administrar a cidade?
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {REGIME_ONBOARDING_OPTIONS.map((opt) => {
                const isSelected = selected === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelected(opt.id)}
                    className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer flex flex-col gap-2 ${
                      isSelected
                        ? 'bg-slate-900 border-sky-400 ring-1 ring-sky-400/40 shadow-lg'
                        : `bg-slate-900/55 ${opt.borderClass}`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                          {getRegimeIcon(opt.id)}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white leading-tight">
                            {opt.name}
                          </div>
                          <div className="text-[11px] text-slate-400">{opt.tagline}</div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-sky-400 border-sky-300 text-slate-950'
                            : 'border-slate-700 bg-slate-950'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed">{opt.howYouPlay}</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{opt.economyFocus}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer (Always accessible in landscape) */}
        <div className="landscape-modal-footer px-6 py-4 border-t border-slate-800 bg-zinc-900/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            Dica: comece traçando estradas e construindo água, energia e moradia.
          </span>
          <button
            type="submit"
            className="ml-auto inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer shadow-lg"
          >
            <span>{savedSummary ? 'Começar Nova Cidade' : 'Começar a Construir'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
