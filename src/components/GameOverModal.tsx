import React from 'react';
import { AlertOctagon, Eye, RotateCcw } from 'lucide-react';
import { CountryConfig, GameOverInfo } from '../types/economy';
import { formatNumberBR, formatPercentBR } from '../engine/mathUtils';

interface GameOverModalProps {
  gameOver: GameOverInfo | null;
  observerMode: boolean;
  config: CountryConfig;
  onContinueObserver: () => void;
  onRestart: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  gameOver,
  observerMode,
  config,
  onContinueObserver,
  onRestart,
}) => {
  if (!gameOver || observerMode) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="w-[min(94vw,680px)] max-h-[88dvh] flex flex-col rounded-2xl bg-slate-950 border border-rose-500/45 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-rose-500/25 bg-rose-950/30 flex items-center gap-3 shrink-0">
          <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0" />
          <div>
            <div className="text-xs font-mono text-rose-300">
              Fim de Mandato · Mês {gameOver.month} ({gameOver.dateLabel})
            </div>
            <h2 id="gameover-title" className="text-base sm:text-lg font-bold text-white">
              {gameOver.title}
            </h2>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          <p className="text-sm text-slate-300 leading-relaxed">{gameOver.diagnosis}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg bg-zinc-900/70 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Estabilidade</div>
              <div className="text-sm font-mono tabular-nums font-semibold text-rose-400 mt-0.5">
                {Math.round(gameOver.metricsAtCollapse.stability)}/100
              </div>
            </div>
            <div className="rounded-lg bg-zinc-900/70 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Pobreza</div>
              <div className="text-sm font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                {formatPercentBR(gameOver.metricsAtCollapse.povertyRatePct, 1)}
              </div>
            </div>
            <div className="rounded-lg bg-zinc-900/70 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Inflação</div>
              <div className="text-sm font-mono tabular-nums font-semibold text-amber-300 mt-0.5">
                {gameOver.metricsAtCollapse.inflationAnnualPct !== null
                  ? formatPercentBR(gameOver.metricsAtCollapse.inflationAnnualPct, 1)
                  : 'PPC'}
              </div>
            </div>
            <div className="rounded-lg bg-zinc-900/70 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Dívida / PIB</div>
              <div className="text-sm font-mono tabular-nums font-semibold text-rose-300 mt-0.5">
                {gameOver.metricsAtCollapse.debtToGdpPct !== null
                  ? formatPercentBR(gameOver.metricsAtCollapse.debtToGdpPct, 0)
                  : 'N/A'}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            País: <strong className="text-slate-200">{config.name}</strong> · Gini no colapso:{' '}
            <span className="font-mono tabular-nums text-slate-200">
              {formatNumberBR(gameOver.metricsAtCollapse.gini, 3)}
            </span>
            . Você pode continuar acompanhando a simulação sem intervenções ou reiniciar o mandato.
          </p>
        </div>

        <div className="px-4 py-3 sm:px-5 border-t border-slate-800 bg-zinc-900/70 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onContinueObserver}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Continuar no Modo Observador</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar Mandato</span>
          </button>
        </div>
      </div>
    </div>
  );
};
