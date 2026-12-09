import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CountryConfig,
  EconomicSystemId,
  MonthlySnapshot,
} from '../types/economy';
import { SYSTEM_METADATA } from '../engine/presets';
import { formatCurrencyBR, formatNumberBR, formatPercentBR } from '../engine/mathUtils';

type ChartMetricId =
  | 'gdpPerCapitaAnnual'
  | 'medianMonthlyIncome'
  | 'gini'
  | 'povertyRatePct'
  | 'supplyIndex'
  | 'socialStability'
  | 'inflationAnnualPct'
  | 'interestRateAnnualPct'
  | 'debtToGdpPct';

interface MetricDefinition {
  id: ChartMetricId;
  label: string;
  shortLabel: string;
  formatTick: (val: number, symbol: string) => string;
  formatTooltip: (val: number, symbol: string, isPpc: boolean) => string;
  domain?: [number | 'auto', number | 'auto'];
}

const METRICS: MetricDefinition[] = [
  {
    id: 'gdpPerCapitaAnnual',
    label: 'PIB per capita anual',
    shortLabel: 'PIB per capita',
    formatTick: (v, sym) => `${sym} ${(v / 1000).toFixed(0)}k`,
    formatTooltip: (v, sym, ppc) => `${formatCurrencyBR(v, sym, ppc)}/ano`,
  },
  {
    id: 'medianMonthlyIncome',
    label: 'Renda mediana mensal',
    shortLabel: 'Renda Mediana',
    formatTick: (v, sym) => `${sym} ${Math.round(v).toLocaleString('pt-BR')}`,
    formatTooltip: (v, sym, ppc) => `${formatCurrencyBR(v, sym, ppc)}/mês`,
  },
  {
    id: 'gini',
    label: 'Índice de Gini (desigualdade)',
    shortLabel: 'Gini',
    formatTick: (v) => v.toFixed(2),
    formatTooltip: (v) => formatNumberBR(v, 3),
    domain: [0.1, 0.8],
  },
  {
    id: 'povertyRatePct',
    label: 'Taxa de pobreza (%)',
    shortLabel: 'Pobreza',
    formatTick: (v) => `${v.toFixed(0)}%`,
    formatTooltip: (v) => formatPercentBR(v, 1),
    domain: [0, 'auto'],
  },
  {
    id: 'supplyIndex',
    label: 'Índice de abastecimento (0–100%)',
    shortLabel: 'Abastecimento',
    formatTick: (v) => `${v.toFixed(0)}%`,
    formatTooltip: (v) => formatPercentBR(v, 1),
    domain: [0, 100],
  },
  {
    id: 'socialStability',
    label: 'Estabilidade social / humor (0–100)',
    shortLabel: 'Estabilidade',
    formatTick: (v) => `${v.toFixed(0)}`,
    formatTooltip: (v) => `${formatNumberBR(v, 1)} / 100`,
    domain: [0, 100],
  },
  {
    id: 'inflationAnnualPct',
    label: 'Inflação anualizada (IPCA %)',
    shortLabel: 'Inflação',
    formatTick: (v) => `${v.toFixed(0)}%`,
    formatTooltip: (v) => `${formatPercentBR(v, 2)} a.a.`,
  },
  {
    id: 'interestRateAnnualPct',
    label: 'Taxa de juros básica (Selic %)',
    shortLabel: 'Juros',
    formatTick: (v) => `${v.toFixed(0)}%`,
    formatTooltip: (v) => `${formatPercentBR(v, 2)} a.a.`,
  },
  {
    id: 'debtToGdpPct',
    label: 'Dívida líquida / PIB (%)',
    shortLabel: 'Dívida/PIB',
    formatTick: (v) => `${v.toFixed(0)}%`,
    formatTooltip: (v) => `${formatPercentBR(v, 1)} do PIB`,
  },
];

interface DashboardChartsProps {
  config: CountryConfig;
  activeSystemIds: EconomicSystemId[];
  histories: Record<EconomicSystemId, MonthlySnapshot[]>;
}

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  config,
  activeSystemIds,
  histories,
}) => {
  const [selectedMetric, setSelectedMetric] = useState<ChartMetricId>('gdpPerCapitaAnnual');
  const metricDef = METRICS.find((m) => m.id === selectedMetric) ?? METRICS[0];

  const chartData = useMemo(() => {
    const baseHistory = histories[activeSystemIds[0]] ?? [];
    return baseHistory.map((baseSnap, idx) => {
      const row: Record<string, string | number | null> = {
        month: baseSnap.month,
        dateLabel: baseSnap.dateLabel,
      };
      for (const sysId of activeSystemIds) {
        const snap = histories[sysId]?.[idx];
        if (!snap) {
          row[sysId] = null;
        } else {
          const val = snap[selectedMetric];
          row[sysId] = typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(3)) : null;
        }
      }
      return row;
    });
  }, [activeSystemIds, histories, selectedMetric]);

  const hasMonetaryData = useMemo(() => {
    if (
      selectedMetric !== 'inflationAnnualPct' &&
      selectedMetric !== 'interestRateAnnualPct' &&
      selectedMetric !== 'debtToGdpPct'
    ) {
      return true;
    }
    return activeSystemIds.some((id) => {
      const last = histories[id]?.[histories[id].length - 1];
      return last && last[selectedMetric] !== null;
    });
  }, [activeSystemIds, histories, selectedMetric]);

  return (
    <div className="space-y-4">
      {/* Metric Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Selecionar métrica do gráfico">
        {METRICS.map((m) => {
          const active = m.id === selectedMetric;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedMetric(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {m.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Chart Area */}
      <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-slate-100">{metricDef.label}</h3>
          <span className="text-xs text-slate-400">
            {selectedMetric === 'inflationAnnualPct' ||
            selectedMetric === 'interestRateAnnualPct' ||
            selectedMetric === 'debtToGdpPct'
              ? 'Exibido apenas para sistemas com moeda/Estado'
              : `Moeda base: ${config.currencyName} (${config.currencySymbol}) · Comunismo em equivalência PPC`}
          </span>
        </div>

        {!hasMonetaryData ? (
          <div className="h-[280px] flex items-center justify-center text-sm text-slate-400">
            Este indicador monetário/fiscal não se aplica ao regime sem moeda configurado.
          </div>
        ) : (
          <div className="w-full h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  minTickGap={28}
                />
                <YAxis
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  width={68}
                  domain={metricDef.domain ?? ['auto', 'auto']}
                  tickFormatter={(v) => metricDef.formatTick(Number(v), config.currencySymbol)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090d16',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                  labelStyle={{ color: '#e2e8f0', fontWeight: 600, marginBottom: '4px' }}
                  formatter={(value: unknown, name: unknown) => {
                    const sysId = String(name) as EconomicSystemId;
                    const meta = SYSTEM_METADATA[sysId];
                    const num = typeof value === 'number' ? value : Number(value);
                    const last = histories[sysId]?.[0];
                    const isPpc = Boolean(last?.isPpcEquivalent);
                    return [
                      metricDef.formatTooltip(num, config.currencySymbol, isPpc),
                      meta ? meta.name : sysId,
                    ];
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  formatter={(value) => {
                    const meta = SYSTEM_METADATA[value as EconomicSystemId];
                    return <span className="text-slate-300">{meta ? meta.name : value}</span>;
                  }}
                />
                {activeSystemIds.map((sysId) => {
                  const meta = SYSTEM_METADATA[sysId];
                  return (
                    <Line
                      key={sysId}
                      type="monotone"
                      dataKey={sysId}
                      name={sysId}
                      stroke={meta.color}
                      strokeWidth={2.25}
                      dot={false}
                      activeDot={{ r: 4, strokeWidth: 0 }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
