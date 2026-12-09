import React, { useMemo } from 'react';
import { X, Download, Award, FileSpreadsheet, FileJson } from 'lucide-react';
import {
  CountryConfig,
  EconomicSystemId,
  MonthlySnapshot,
} from '../types/economy';
import { SYSTEM_METADATA } from '../engine/presets';
import { formatCurrencyBR, formatNumberBR, formatPercentBR } from '../engine/mathUtils';

interface FinalReportModalProps {
  isOpen: boolean;
  config: CountryConfig;
  activeSystemIds: EconomicSystemId[];
  histories: Record<EconomicSystemId, MonthlySnapshot[]>;
  onClose: () => void;
}

interface SystemSummaryRow {
  systemId: EconomicSystemId;
  start: MonthlySnapshot;
  end: MonthlySnapshot;
  gdpChangePct: number;
  medianChangePct: number;
  povertyDeltaPp: number;
  giniDelta: number;
  balancedScore: number;
  diagnosis: string;
}

function buildDiagnosis(row: Omit<SystemSummaryRow, 'diagnosis'>): string {
  const { end, gdpChangePct, povertyDeltaPp, giniDelta } = row;
  const parts: string[] = [];

  if (gdpChangePct >= 12) {
    parts.push(`Forte expansão produtiva (+${formatPercentBR(gdpChangePct, 1)} no PIB/cap)`);
  } else if (gdpChangePct >= 2) {
    parts.push(`Crescimento moderado (+${formatPercentBR(gdpChangePct, 1)} no PIB/cap)`);
  } else if (gdpChangePct >= -3) {
    parts.push(`Estagnação do produto per capita (${formatPercentBR(gdpChangePct, 1)})`);
  } else {
    parts.push(`Contração relevante da produção (${formatPercentBR(gdpChangePct, 1)})`);
  }

  if (povertyDeltaPp <= -3) {
    parts.push(`com queda expressiva da pobreza (${formatNumberBR(povertyDeltaPp, 1)} p.p.)`);
  } else if (povertyDeltaPp >= 3) {
    parts.push(`acompanhada de avanço da pobreza (+${formatNumberBR(povertyDeltaPp, 1)} p.p.)`);
  }

  if (giniDelta >= 0.03) {
    parts.push('e concentração de renda acentuada.');
  } else if (giniDelta <= -0.04) {
    parts.push('e redução consistente da desigualdade.');
  } else {
    parts.push('com distribuição de renda relativamente estável.');
  }

  if (end.supplyIndex < 68) {
    parts.push(`Gargalos de coordenação reduziram o abastecimento para ${Math.round(end.supplyIndex)}%.`);
  } else if (end.monopolyIndex > 55) {
    parts.push('O poder de monopólio pressionou a renda mediana e a estabilidade social.');
  } else if (end.debtToGdpPct !== null && end.debtToGdpPct > 105) {
    parts.push(`A dívida líquida atingiu ${formatPercentBR(end.debtToGdpPct, 1)} do PIB, elevando o risco fiscal.`);
  } else if (end.socialStability >= 70) {
    parts.push('Manteve alto grau de coesão social e abastecimento regular.');
  }

  return parts.join(' ');
}

export const FinalReportModal: React.FC<FinalReportModalProps> = ({
  isOpen,
  config,
  activeSystemIds,
  histories,
  onClose,
}) => {
  const rows = useMemo<SystemSummaryRow[]>(() => {
    const raw = activeSystemIds
      .map((sysId) => {
        const hist = histories[sysId];
        if (!hist || hist.length === 0) return null;
        const start = hist[0];
        const end = hist[hist.length - 1];
        const gdpChangePct = ((end.gdpPerCapitaAnnual / Math.max(1, start.gdpPerCapitaAnnual)) - 1) * 100;
        const medianChangePct = ((end.medianMonthlyIncome / Math.max(1, start.medianMonthlyIncome)) - 1) * 100;
        const povertyDeltaPp = end.povertyRatePct - start.povertyRatePct;
        const giniDelta = end.gini - start.gini;

        // Score de equilíbrio geral (0–100): combina renda mediana, baixa pobreza, abastecimento e estabilidade
        const medianNorm = Math.min(100, Math.max(0, 50 + medianChangePct * 1.4));
        const povertyScore = Math.max(0, 100 - end.povertyRatePct * 2.1);
        const equalityScore = Math.max(0, (1 - end.gini) * 100);
        const balancedScore =
          medianNorm * 0.32 +
          povertyScore * 0.24 +
          end.supplyIndex * 0.2 +
          end.socialStability * 0.16 +
          equalityScore * 0.08;

        const base = {
          systemId: sysId,
          start,
          end,
          gdpChangePct,
          medianChangePct,
          povertyDeltaPp,
          giniDelta,
          balancedScore,
        };
        return {
          ...base,
          diagnosis: buildDiagnosis(base),
        };
      })
      .filter((r): r is SystemSummaryRow => r !== null);

    return raw;
  }, [activeSystemIds, histories]);

  if (!isOpen || rows.length === 0) return null;

  const richest = [...rows].sort((a, b) => b.end.gdpPerCapitaAnnual - a.end.gdpPerCapitaAnnual)[0];
  const lowestPoverty = [...rows].sort((a, b) => a.end.povertyRatePct - b.end.povertyRatePct)[0];
  const mostEqual = [...rows].sort((a, b) => a.end.gini - b.end.gini)[0];
  const bestBalanced = [...rows].sort((a, b) => b.balancedScore - a.balancedScore)[0];

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      'mes',
      'data',
      'sistema',
      'pib_total_bilhoes',
      'pib_per_capita_anual',
      'renda_media_mensal',
      'renda_mediana_mensal',
      'gini',
      'pobreza_pct',
      'abastecimento_pct',
      'inovacao_indice',
      'estabilidade_social',
      'inflacao_anual_pct',
      'juros_anual_pct',
      'cambio',
      'divida_pib_pct',
      'equivalencia_ppc',
    ];
    const lines = [headers.join(',')];
    for (const sysId of activeSystemIds) {
      const hist = histories[sysId] ?? [];
      for (const s of hist) {
        lines.push(
          [
            s.month,
            s.dateLabel,
            SYSTEM_METADATA[sysId].name,
            s.gdpTotalBillions.toFixed(2),
            s.gdpPerCapitaAnnual.toFixed(2),
            s.meanMonthlyIncome.toFixed(2),
            s.medianMonthlyIncome.toFixed(2),
            s.gini.toFixed(4),
            s.povertyRatePct.toFixed(2),
            s.supplyIndex.toFixed(1),
            s.innovationIndex.toFixed(1),
            s.socialStability.toFixed(1),
            s.inflationAnnualPct !== null ? s.inflationAnnualPct.toFixed(2) : '',
            s.interestRateAnnualPct !== null ? s.interestRateAnnualPct.toFixed(2) : '',
            s.exchangeRate !== null ? s.exchangeRate.toFixed(2) : '',
            s.debtToGdpPct !== null ? s.debtToGdpPct.toFixed(2) : '',
            s.isPpcEquivalent ? 'sim' : 'nao',
          ].join(',')
        );
      }
    }
    const slug = config.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(`econlab3d-${slug}.csv`, lines.join('\n'), 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const payload = {
      pais: config,
      exportadoEm: new Date().toISOString(),
      sistemas: Object.fromEntries(activeSystemIds.map((id) => [id, histories[id]])),
    };
    const slug = config.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(
      `econlab3d-${slug}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
  };

  const currentMonth = rows[0].end.month;
  const endDate = rows[0].end.dateLabel;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="final-report-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-[min(94vw,900px)] max-h-[88dvh] flex flex-col rounded-2xl bg-slate-950 border border-slate-700/90 shadow-2xl overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-zinc-900/75 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="final-report-title" className="text-sm sm:text-base font-bold text-slate-100 truncate">
                Boletim Macroeconômico — {config.name}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Resultado consolidado até o Mês {currentMonth} ({endDate}) · Moeda: {config.currencyName} ({config.currencySymbol})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar boletim"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Winners Grid (Comparative Mode) */}
          {rows.length > 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <WinnerCard
                criterion="Maior Riqueza"
                systemId={richest.systemId}
                metric={formatCurrencyBR(
                  richest.end.gdpPerCapitaAnnual,
                  config.currencySymbol,
                  richest.end.isPpcEquivalent
                )}
                detail={`${richest.gdpChangePct >= 0 ? '+' : ''}${formatPercentBR(richest.gdpChangePct, 1)} vs início`}
              />
              <WinnerCard
                criterion="Menor Pobreza"
                systemId={lowestPoverty.systemId}
                metric={formatPercentBR(lowestPoverty.end.povertyRatePct, 1)}
                detail={`${lowestPoverty.povertyDeltaPp >= 0 ? '+' : ''}${formatNumberBR(lowestPoverty.povertyDeltaPp, 1)} p.p.`}
              />
              <WinnerCard
                criterion="Maior Igualdade"
                systemId={mostEqual.systemId}
                metric={`Gini ${formatNumberBR(mostEqual.end.gini, 3)}`}
                detail={`${mostEqual.giniDelta >= 0 ? '+' : ''}${formatNumberBR(mostEqual.giniDelta, 3)} vs início`}
              />
              <WinnerCard
                criterion="Melhor Equilíbrio Geral"
                systemId={bestBalanced.systemId}
                metric={`${formatNumberBR(bestBalanced.balancedScore, 1)} pts`}
                detail={`Abast. ${Math.round(bestBalanced.end.supplyIndex)}% · Estab. ${Math.round(bestBalanced.end.socialStability)}`}
              />
            </div>
          )}

          {/* Comparison Table */}
          <div className="rounded-xl border border-slate-800 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-zinc-900/80 text-slate-400 border-b border-slate-800">
                  <th className="py-2.5 px-3 font-medium">Sistema</th>
                  <th className="py-2.5 px-3 font-medium text-right">PIB/cap anual</th>
                  <th className="py-2.5 px-3 font-medium text-right">Renda Mediana</th>
                  <th className="py-2.5 px-3 font-medium text-right">Gini</th>
                  <th className="py-2.5 px-3 font-medium text-right">Pobreza</th>
                  <th className="py-2.5 px-3 font-medium text-right">Abastecimento</th>
                  <th className="py-2.5 px-3 font-medium text-right">Estabilidade</th>
                  <th className="py-2.5 px-3 font-medium text-right">IPCA / Dívida</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rows.map((r) => {
                  const meta = SYSTEM_METADATA[r.systemId];
                  return (
                    <tr key={r.systemId} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-3 font-medium text-slate-100 whitespace-nowrap">
                        <span
                          className="inline-block w-2 h-2 rounded-xs mr-2 align-middle"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.name}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-100 whitespace-nowrap">
                        {formatCurrencyBR(r.end.gdpPerCapitaAnnual, config.currencySymbol, r.end.isPpcEquivalent)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                        {formatCurrencyBR(r.end.medianMonthlyIncome, config.currencySymbol, r.end.isPpcEquivalent)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {formatNumberBR(r.end.gini, 3)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {formatPercentBR(r.end.povertyRatePct, 1)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {formatPercentBR(r.end.supplyIndex, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {Math.round(r.end.socialStability)}/100
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {r.end.hasCurrency && r.end.inflationAnnualPct !== null && r.end.debtToGdpPct !== null
                          ? `${formatPercentBR(r.end.inflationAnnualPct, 1)} · ${formatPercentBR(r.end.debtToGdpPct, 0)}`
                          : 'Sem moeda (PPC)'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Automatic Diagnosis per System */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-100">Diagnóstico Automático por Sistema</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rows.map((r) => {
                const meta = SYSTEM_METADATA[r.systemId];
                return (
                  <div
                    key={r.systemId}
                    className="rounded-xl bg-zinc-900/50 border border-slate-800 p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100 flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.name}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        Inovação: {Math.round(r.end.innovationIndex)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{r.diagnosis}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Footer with CSV & JSON Export */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3 border-t border-slate-800 bg-zinc-900/70 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Exportar CSV completo</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-sky-400" />
              <span>Exportar JSON</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 hidden" />
            <span>Fechar Boletim</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface WinnerCardProps {
  criterion: string;
  systemId: EconomicSystemId;
  metric: string;
  detail: string;
}

const WinnerCard: React.FC<WinnerCardProps> = ({ criterion, systemId, metric, detail }) => {
  const meta = SYSTEM_METADATA[systemId];
  return (
    <div className="rounded-xl bg-zinc-900/60 border border-slate-800 p-3.5 space-y-1">
      <div className="text-[11px] font-medium text-slate-400">{criterion}</div>
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: meta.color }} />
        <span className="text-sm font-semibold text-slate-100 truncate">{meta.shortName}</span>
      </div>
      <div className="text-sm font-mono tabular-nums font-semibold text-sky-300 pt-0.5">{metric}</div>
      <div className="text-[11px] text-slate-500 font-mono tabular-nums">{detail}</div>
    </div>
  );
};
