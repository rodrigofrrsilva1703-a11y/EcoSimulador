import React from 'react';
import {
  AlertCircle,
  BookOpen,
  CloudFog,
  Droplets,
  GraduationCap,
  HeartHandshake,
  Home,
  Lightbulb,
  PlaneTakeoff,
  Shield,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  Wheat,
  X,
} from 'lucide-react';
import {
  CityEconomyState,
  CityProgressionState,
  CountryConfig,
  DemographicsState,
  EconomicSystemId,
  MonthlySnapshot,
  UrbanSideEffectsState,
} from '../types/economy';
import {
  clamp,
  formatCurrencyBR,
  formatNumberBR,
  formatPercentBR,
  normCDF,
  normInv,
} from '../engine/mathUtils';
import { HelpTooltip, HelpTermKey } from './HelpTooltip';

export interface MoodInfo {
  emoji: string;
  label: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
}

export function getPopulationMoodInfo(stability: number): MoodInfo {
  if (stability >= 80) {
    return {
      emoji: '😄',
      label: 'Radiante',
      colorClass: 'text-emerald-300',
      bgClass: 'bg-emerald-500/15',
      borderClass: 'border-emerald-500/40',
    };
  }
  if (stability >= 64) {
    return {
      emoji: '🙂',
      label: 'Feliz',
      colorClass: 'text-sky-300',
      bgClass: 'bg-sky-500/15',
      borderClass: 'border-sky-500/40',
    };
  }
  if (stability >= 46) {
    return {
      emoji: '😟',
      label: 'Preocupado',
      colorClass: 'text-amber-300',
      bgClass: 'bg-amber-500/15',
      borderClass: 'border-amber-500/40',
    };
  }
  if (stability >= 28) {
    return {
      emoji: '😠',
      label: 'Insatisfeito',
      colorClass: 'text-orange-300',
      bgClass: 'bg-orange-500/15',
      borderClass: 'border-orange-500/40',
    };
  }
  return {
    emoji: '🤬',
    label: 'Revoltado',
    colorClass: 'text-rose-300',
    bgClass: 'bg-rose-500/20',
    borderClass: 'border-rose-500/50',
  };
}

export interface BasicNeedsMetrics {
  foodPct: number;
  waterPct: number;
  housingPct: number;
  securityPct: number;
  affordabilityPct: number;
  employmentPct: number;
  hasHunger: boolean;
  hasThirst: boolean;
  hasHomelessness: boolean;
  hasLowSecurity: boolean;
  hasRentCrisis: boolean;
  hasAnyCriticalAlert: boolean;
  alertSummary: string | null;
}

export function computePopulationNeeds(
  city: CityEconomyState,
  snapshot: MonthlySnapshot,
  demographics?: DemographicsState,
  urbanEffects?: UrbanSideEffectsState
): BasicNeedsMetrics {
  const m = city.metrics;
  const foodPct = clamp(
    Math.round((m.foodGenerated / Math.max(1, m.foodConsumed)) * 100),
    0,
    100
  );
  const waterPct = clamp(
    Math.round((m.waterGenerated / Math.max(1, m.waterConsumed)) * 100),
    0,
    100
  );
  const housingPct = demographics
    ? clamp(
        Math.round(
          (demographics.housingCapacityPeople / Math.max(1, demographics.totalPopulation)) * 100
        ),
        0,
        100
      )
    : clamp(Math.round((m.housingCapacity / Math.max(1, m.populationUnits)) * 100), 0, 100);

  const securityPct = urbanEffects ? clamp(Math.round(urbanEffects.securityScore), 0, 100) : 78;
  const rentIndex = urbanEffects ? urbanEffects.rentIndex : 100;
  // Affordability score: 100 when rentIndex <= 105, falls smoothly as rentIndex climbs toward 190+
  const affordabilityPct = clamp(Math.round(100 - Math.max(0, rentIndex - 100) * 0.9), 12, 100);
  const unempRate = demographics ? demographics.unemploymentRatePct : snapshot.unemploymentPct;
  const employmentPct = clamp(Math.round(100 - unempRate), 0, 100);

  const hasHunger = foodPct < 75;
  const hasThirst = waterPct < 75;
  const hasHomelessness = housingPct < 75 || m.shantyCount > 0;
  const hasLowSecurity = securityPct < 55;
  const hasRentCrisis = rentIndex >= 135;
  const hasAnyCriticalAlert = hasHunger || hasThirst || hasHomelessness || hasLowSecurity;

  const issues: string[] = [];
  if (hasThirst) issues.push('Sede');
  if (hasHunger) issues.push('Fome');
  if (hasHomelessness) issues.push('Moradia');
  if (hasLowSecurity && issues.length < 2) issues.push('Segurança');

  return {
    foodPct,
    waterPct,
    housingPct,
    securityPct,
    affordabilityPct,
    employmentPct,
    hasHunger,
    hasThirst,
    hasHomelessness,
    hasLowSecurity,
    hasRentCrisis,
    hasAnyCriticalAlert,
    alertSummary: issues.length > 0 ? issues.join(' · ') : null,
  };
}

/**
 * Exact Log-Normal 3-segment income split (Pobreza / Classe Média / Alta Renda)
 * directly derived from the engine's real Gini & Poverty calculations (zero approximation).
 */
export function computeIncomeClassBreakdown(snapshot: MonthlySnapshot): {
  povertyPct: number;
  middlePct: number;
  wealthPct: number;
} {
  const g = clamp(snapshot.gini, 0.05, 0.92);
  const sigma = Math.max(1e-5, Math.SQRT2 * normInv((1 + g) / 2));
  const povertyPct = clamp(snapshot.povertyRatePct, 0, 100);

  // High-income threshold = 3.5x median monthly income -> P(Y > 3.5 * median) = 1 - Phi(ln(3.5) / sigma)
  const rawWealthPct = clamp((1 - normCDF(Math.log(3.5) / sigma)) * 100, 0, 100 - povertyPct);
  const wealthPct = Number(rawWealthPct.toFixed(1));
  const pRound = Number(povertyPct.toFixed(1));
  const middlePct = Number(Math.max(0, 100 - pRound - wealthPct).toFixed(1));

  return {
    povertyPct: pRound,
    middlePct,
    wealthPct,
  };
}

function getForeignBlocDisplayName(powerId: string | null): string {
  switch (powerId) {
    case 'atlantic_fed':
      return 'Federação Atlântica';
    case 'eastern_union':
      return 'União Oriental';
    case 'southern_league':
      return 'Liga Comercial do Sul';
    case 'global_fund':
      return 'Fundo Monetário Global';
    default:
      return 'o exterior';
  }
}

interface PopulationPulsePanelProps {
  city: CityEconomyState;
  config: CountryConfig;
  snapshot: MonthlySnapshot;
  prevSnapshot: MonthlySnapshot | null;
  demographics: DemographicsState;
  urbanEffects: UrbanSideEffectsState;
  progression: CityProgressionState;
  governedSystemId: EconomicSystemId;
  onClose: () => void;
}

export const PopulationPulsePanel: React.FC<PopulationPulsePanelProps> = ({
  city,
  config,
  snapshot,
  prevSnapshot,
  demographics,
  urbanEffects,
  progression,
  governedSystemId,
  onClose,
}) => {
  const mood = getPopulationMoodInfo(snapshot.socialStability);
  const needs = computePopulationNeeds(city, snapshot, demographics, urbanEffects);
  const classes = computeIncomeClassBreakdown(snapshot);

  const stabilityDelta = prevSnapshot
    ? Math.round(snapshot.socialStability - prevSnapshot.socialStability)
    : 0;

  const totalPop = Math.max(1, demographics.totalPopulation);
  const studentsPct = (demographics.students / totalPop) * 100;
  const employedPctBar = (demographics.employed / totalPop) * 100;
  const unemployedPctBar = (demographics.unemployed / totalPop) * 100;
  const retireesPct = (demographics.retirees / totalPop) * 100;

  const totalWorkforce = Math.max(1, demographics.employed);
  const skilledWorkSharePct = (demographics.employedSkilled / totalWorkforce) * 100;
  const basicWorkSharePct = Math.max(0, 100 - skilledWorkSharePct);

  const flow = demographics.lastFlow;
  const netDelta = flow.netDelta;

  const needRows: Array<{
    id: string;
    label: string;
    helpTerm: HelpTermKey;
    icon: React.ReactNode;
    pct: number;
    statusText: string;
    detailText: string;
    tip: string;
    forceTip?: boolean;
  }> = [
    {
      id: 'food',
      label: 'Alimentação / Fome',
      helpTerm: 'food',
      icon: <Wheat className="w-3.5 h-3.5 text-lime-400" />,
      pct: needs.foodPct,
      statusText:
        needs.foodPct >= 85
          ? 'Mesa cheia'
          : needs.foodPct >= 75
            ? 'Suficiente'
            : needs.foodPct >= 50
              ? 'Alerta de fome'
              : 'Fome severa',
      detailText: `${city.metrics.foodGenerated} / ${city.metrics.foodConsumed} t`,
      tip: 'Construa uma Fazenda ou Cooperativa Agrícola para abastecer os mercados.',
    },
    {
      id: 'water',
      label: 'Água Potável / Sede',
      helpTerm: 'water',
      icon: <Droplets className="w-3.5 h-3.5 text-sky-400" />,
      pct: needs.waterPct,
      statusText:
        needs.waterPct >= 85
          ? 'Hidratada'
          : needs.waterPct >= 75
            ? 'Adequada'
            : needs.waterPct >= 50
              ? 'Racionamento'
              : 'Sede crítica',
      detailText: `${city.metrics.waterGenerated} / ${city.metrics.waterConsumed} m³`,
      tip: 'Construa uma Estação de Água na aba Água, Energia & Comida.',
    },
    {
      id: 'housing',
      label: 'Moradia / Ocupação',
      helpTerm: 'housing',
      icon: <Home className="w-3.5 h-3.5 text-emerald-400" />,
      pct: needs.housingPct,
      statusText:
        needs.housingPct >= 90 && city.metrics.shantyCount === 0
          ? 'Todos com lar'
          : needs.housingPct >= 75 && city.metrics.shantyCount === 0
            ? 'Ajustada'
            : city.metrics.shantyCount > 0
              ? `${city.metrics.shantyCount} área(s) precária(s)`
              : 'Falta moradia',
      detailText: `${formatNumberBR(demographics.housingCapacityPeople, 0)} vagas · ${formatNumberBR(demographics.totalPopulation, 0)} hab.`,
      tip: 'Construa mais bairros residenciais ou habitação pública para conter assentamentos.',
      forceTip: city.metrics.shantyCount > 0,
    },
    {
      id: 'security',
      label: 'Segurança Pública',
      helpTerm: 'security',
      icon: <Shield className="w-3.5 h-3.5 text-sky-300" />,
      pct: needs.securityPct,
      statusText:
        needs.securityPct >= 78
          ? 'Ruas tranquilas'
          : needs.securityPct >= 58
            ? 'Atenção moderada'
            : 'Insegurança alta',
      detailText: `Índice ${needs.securityPct}/100`,
      tip: 'Gere empregos e construa Escola ou Delegacia & Tribunal para restaurar a segurança.',
      forceTip: needs.securityPct < 60,
    },
    {
      id: 'costOfLiving',
      label: 'Custo de Vida / Aluguel',
      helpTerm: 'costOfLiving',
      icon: <Wallet className="w-3.5 h-3.5 text-amber-400" />,
      pct: needs.affordabilityPct,
      statusText:
        urbanEffects.rentIndex <= 112
          ? 'Acessível'
          : urbanEffects.rentIndex <= 134
            ? 'Em alta'
            : 'Aluguel caro',
      detailText: `Aluguel ${Math.round(urbanEffects.rentIndex)} · Ocupação ${formatPercentBR(demographics.housingOccupancyPct, 0)}`,
      tip: 'Construa mais moradias ou Transporte Público para aliviar o preço dos aluguéis.',
      forceTip: urbanEffects.rentIndex >= 132,
    },
  ];

  const barColor = (pct: number) =>
    pct >= 75 ? 'bg-emerald-400' : pct >= 52 ? 'bg-amber-400' : 'bg-rose-500';

  const statusTextColor = (pct: number) =>
    pct >= 75 ? 'text-emerald-300' : pct >= 52 ? 'text-amber-300' : 'text-rose-400';

  const pensionBadge = (() => {
    switch (demographics.pensionStatus) {
      case 'surplus':
        return {
          label: 'Superávit',
          cls: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
        };
      case 'warning':
        return {
          label: 'Alerta',
          cls: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
        };
      case 'deficit':
        return {
          label: 'Déficit',
          cls: 'bg-rose-500/20 border-rose-500/50 text-rose-300',
        };
      case 'private':
        return {
          label: 'Privada',
          cls: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
        };
      case 'resource_load':
        return {
          label: 'Carga Física',
          cls: 'bg-rose-500/15 border-rose-500/40 text-rose-200',
        };
    }
  })();

  const isCommunism =
    governedSystemId === 'communism' ||
    (governedSystemId === 'sandbox' && !snapshot.hasCurrency);

  return (
    <div className="h-full max-h-[88dvh] flex flex-col bg-slate-950 overflow-hidden">
      {/* Fixed Header */}
      <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-zinc-900/75 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-lg leading-none" aria-hidden="true">
            {mood.emoji}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
              <span className="truncate">Pulso da População</span>
              <HelpTooltip term="happiness" align="left" />
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {config.name} · {progression.stageName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar Pulso da População"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Scrollable 3-Block Content (2 compact columns on landscape & wider screens) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        {/* ================================================================= */}
        {/* BLOCO 1: EMOÇÃO & NECESSIDADES                                    */}
        {/* ================================================================= */}
        <section className="space-y-2.5">
          {/* Overall Emotional State */}
          <div
            className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 ${mood.bgClass} ${mood.borderClass}`}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-center text-2xl leading-none shrink-0">
                {mood.emoji}
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide text-slate-300 font-medium">
                  Humor Geral
                </div>
                <div className={`text-base font-bold leading-tight ${mood.colorClass}`}>
                  {mood.label}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5 flex items-center gap-1.5">
                  <span className="font-mono tabular-nums font-semibold">
                    {Math.round(snapshot.socialStability)}/100
                  </span>
                  {prevSnapshot && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-mono tabular-nums text-[10px] font-semibold ${
                        stabilityDelta > 0
                          ? 'text-emerald-300'
                          : stabilityDelta < 0
                            ? 'text-rose-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {stabilityDelta > 0 ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : stabilityDelta < 0 ? (
                        <TrendingDown className="w-3 h-3" />
                      ) : null}
                      {stabilityDelta > 0 ? `+${stabilityDelta}` : stabilityDelta}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {needs.hasAnyCriticalAlert && (
              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-950/90 border border-rose-500/50 text-[10px] font-semibold text-rose-200">
                  <AlertCircle className="w-3 h-3 text-rose-400" />
                  {needs.alertSummary}
                </span>
              </div>
            )}
          </div>

          {/* Needs & Urban Side-Effects Bars */}
          <div className="rounded-xl bg-zinc-900/70 border border-slate-800 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
                Necessidades &amp; Qualidade Urbana
              </h3>
              <span className="text-[10px] text-slate-400">Meta: ≥ 75%</span>
            </div>

            <div className="space-y-2.5">
              {needRows.map((row) => {
                const showTip = row.pct < 75 || row.forceTip;
                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-100 min-w-0">
                        {row.icon}
                        <span className="truncate">{row.label}</span>
                        <HelpTooltip term={row.helpTerm} align="left" />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[10px] font-semibold ${statusTextColor(row.pct)}`}>
                          {row.statusText}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] font-bold text-white w-8 text-right">
                          {row.pct}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${barColor(row.pct)}`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>

                    <div className="text-[10px] font-mono tabular-nums text-slate-400">
                      {row.detailText}
                    </div>

                    {showTip && (
                      <div className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2 py-1 text-[10px] text-amber-200 leading-snug">
                        <Lightbulb className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                        <span>{row.tip}</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Proximity Factory Pollution Alert */}
              {urbanEffects.pollutedResidentialCount > 0 && (
                <div className="flex items-start gap-2 rounded-lg bg-slate-800/80 border border-amber-500/35 px-2.5 py-1.5 text-[10px] text-amber-200 leading-snug">
                  <CloudFog className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>{urbanEffects.pollutedResidentialCount} bairro(s)</strong> sofrem
                    poluição de fábricas vizinhas (-{Math.round(urbanEffects.pollutionHappinessPenalty)}{' '}
                    felicidade). Coloque um <strong>Parque</strong> ao lado para filtrar o ar!
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* BLOCO 2: POVO, TRABALHO & PREVIDÊNCIA                             */}
        {/* ================================================================= */}
        <section className="rounded-xl bg-zinc-900/70 border border-slate-800 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-400" />
              <span>Povo, Trabalho &amp; Previdência</span>
            </h3>
            <span className="text-[11px] font-mono tabular-nums font-bold text-white">
              {formatNumberBR(demographics.totalPopulation, 0)} hab.
            </span>
          </div>

          {/* 4-Group Exact Population Composition Bar */}
          <div className="space-y-1.5">
            <div className="w-full h-3.5 rounded-lg overflow-hidden flex bg-slate-800 border border-slate-700/70">
              <div
                style={{ width: `${studentsPct}%` }}
                title={`Estudantes: ${formatNumberBR(demographics.students, 0)} (${formatPercentBR(studentsPct, 1)})`}
                className="bg-sky-400 transition-all duration-300"
              />
              <div
                style={{ width: `${employedPctBar}%` }}
                title={`Empregados: ${formatNumberBR(demographics.employed, 0)} (${formatPercentBR(employedPctBar, 1)})`}
                className="bg-emerald-400 transition-all duration-300"
              />
              <div
                style={{ width: `${unemployedPctBar}%` }}
                title={`Desempregados: ${formatNumberBR(demographics.unemployed, 0)} (${formatPercentBR(unemployedPctBar, 1)})`}
                className="bg-rose-500 transition-all duration-300"
              />
              <div
                style={{ width: `${retireesPct}%` }}
                title={`Aposentados: ${formatNumberBR(demographics.retirees, 0)} (${formatPercentBR(retireesPct, 1)})`}
                className="bg-amber-400 transition-all duration-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="flex items-center justify-between rounded-md bg-slate-950/70 border border-sky-500/20 px-2 py-1">
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <span className="w-2 h-2 rounded-xs bg-sky-400" />
                  Estudantes
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-100">
                  {formatNumberBR(demographics.students, 0)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md bg-slate-950/70 border border-emerald-500/20 px-2 py-1">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <span className="w-2 h-2 rounded-xs bg-emerald-400" />
                  Empregados
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-100">
                  {formatNumberBR(demographics.employed, 0)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md bg-slate-950/70 border border-rose-500/20 px-2 py-1">
                <span className="inline-flex items-center gap-1 text-rose-300">
                  <span className="w-2 h-2 rounded-xs bg-rose-500" />
                  Desempregados
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-100">
                  {formatNumberBR(demographics.unemployed, 0)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md bg-slate-950/70 border border-amber-500/20 px-2 py-1">
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <span className="w-2 h-2 rounded-xs bg-amber-400" />
                  Aposentados
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-100">
                  {formatNumberBR(demographics.retirees, 0)}
                </span>
              </div>
            </div>
          </div>

          {/* PEA Unemployment & Readable Monthly Flow */}
          <div className="rounded-lg bg-slate-950/75 border border-slate-800 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300 font-medium inline-flex items-center gap-1">
                <span>Desemprego (sobre PEA)</span>
                <HelpTooltip term="unemploymentPea" align="left" />
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  demographics.unemploymentRatePct >= 14
                    ? 'text-rose-400'
                    : demographics.unemploymentRatePct >= 8
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                {formatPercentBR(demographics.unemploymentRatePct, 1)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono tabular-nums">
              <span>PEA: {formatNumberBR(demographics.pea, 0)} ativos</span>
              <span>
                Vagas: {formatNumberBR(demographics.basicJobsAvailable + demographics.skilledJobsAvailable, 0)}
              </span>
            </div>

            {/* Monthly Demographic Flow Sentence */}
            <div className="pt-1.5 border-t border-slate-800/80 text-[10px] leading-relaxed">
              <span
                className={`font-mono tabular-nums font-bold ${
                  netDelta > 0
                    ? 'text-emerald-300'
                    : netDelta < 0
                      ? 'text-rose-300'
                      : 'text-slate-300'
                }`}
              >
                {netDelta >= 0 ? `+${formatNumberBR(netDelta, 0)}` : formatNumberBR(netDelta, 0)} hab.
                este mês:
              </span>{' '}
              <span className="text-slate-300">
                +{formatNumberBR(flow.immigration, 0)} chegaram, +{formatNumberBR(flow.births, 0)}{' '}
                nasceram, -{formatNumberBR(flow.emigration, 0)} saíram, -
                {formatNumberBR(flow.deaths, 0)} óbitos.
              </span>
            </div>

            {/* Brain Drain Warning */}
            {flow.brainDrain > 0 && (
              <div className="flex items-start gap-1.5 rounded-md bg-rose-500/12 border border-rose-500/35 px-2 py-1 text-[10px] text-rose-200 leading-snug">
                <PlaneTakeoff className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Fuga de Cérebros</strong>{' '}
                  <HelpTooltip term="brainDrain" align="left" />:{' '}
                  <strong>{formatNumberBR(flow.brainDrain, 0)}</strong> qualificados migraram para{' '}
                  {demographics.brainDrainTargetName ??
                    getForeignBlocDisplayName(demographics.brainDrainTargetId)}.
                </span>
              </div>
            )}
          </div>

          {/* Qualification (Basic vs Skilled) + Schooling */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-200 font-semibold inline-flex items-center gap-1">
                <GraduationCap className="w-3.5 h-3.5 text-indigo-400" />
                <span>Qualificação &amp; Escolaridade</span>
                <HelpTooltip term="qualification" align="left" />
              </span>
              <span className="text-[10px] font-mono tabular-nums text-indigo-300 font-semibold inline-flex items-center gap-1">
                <BookOpen className="w-3 h-3" />
                {Math.round(demographics.schoolingPct)}% escolaridade
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-800">
              <div
                style={{ width: `${basicWorkSharePct}%` }}
                title={`Mão de Obra Básica: ${formatNumberBR(demographics.employedBasic, 0)}`}
                className="bg-slate-400 transition-all duration-300"
              />
              <div
                style={{ width: `${skilledWorkSharePct}%` }}
                title={`Mão de Obra Qualificada: ${formatNumberBR(demographics.employedSkilled, 0)}`}
                className="bg-indigo-400 transition-all duration-300"
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
              <span>Básica: {formatNumberBR(demographics.employedBasic, 0)}</span>
              <span className="text-indigo-300">
                Qualificada: {formatNumberBR(demographics.employedSkilled, 0)} (
                {formatPercentBR(skilledWorkSharePct, 0)})
              </span>
            </div>

            {demographics.skilledShortageCount > 35 && (
              <div className="flex items-start gap-1.5 rounded-lg bg-indigo-500/12 border border-indigo-500/35 px-2 py-1 text-[10px] text-indigo-200 leading-snug">
                <Lightbulb className="w-3 h-3 text-indigo-300 shrink-0 mt-0.5" />
                <span>
                  Faltam <strong>{formatNumberBR(demographics.skilledShortageCount, 0)}</strong>{' '}
                  profissionais qualificados (eficiência em{' '}
                  {Math.round(demographics.skilledEfficiency * 100)}%) → Construa{' '}
                  <strong>Escolas</strong> ou <strong>Universidade</strong>.
                </span>
              </div>
            )}
          </div>

          {/* Pension System Status & Dependency Ratio */}
          <div className="rounded-lg bg-slate-950/75 border border-slate-800 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1">
                <HeartHandshake className="w-3.5 h-3.5 text-amber-400" />
                <span>Previdência</span>
                <HelpTooltip term="pension" align="left" />
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${pensionBadge.cls}`}
              >
                {pensionBadge.label}
              </span>
            </div>

            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400 inline-flex items-center gap-1">
                <span>Razão de dependência</span>
                <HelpTooltip term="dependencyRatio" align="left" placement="top" />
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  demographics.dependencyRatio < 2.2
                    ? 'text-rose-400'
                    : demographics.dependencyRatio < 3.2
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                {formatNumberBR(demographics.dependencyRatio, 1)} trab. / aposentado
              </span>
            </div>

            <div className="text-[10px] text-slate-300 leading-snug pt-1 border-t border-slate-800/70">
              {isCommunism ? (
                <span>
                  Consumo físico garantido (idosos + estudantes):{' '}
                  <strong className="font-mono text-amber-200">
                    {demographics.pensionResourceLoad.food} Comida ·{' '}
                    {demographics.pensionResourceLoad.water} Água ·{' '}
                    {demographics.pensionResourceLoad.energy} MW
                  </strong>
                  /mês.
                </span>
              ) : governedSystemId === 'capitalism' ? (
                <span>
                  Previdência privada (sem peso direto no caixa). Risco de pobreza na velhice:{' '}
                  <strong
                    className={`font-mono ${
                      demographics.elderlyPovertyRisk > 35 ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {Math.round(demographics.elderlyPovertyRisk)}%
                  </strong>
                  .
                </span>
              ) : (
                <span>
                  Saldo previdenciário + seguro:{' '}
                  <strong
                    className={`font-mono ${
                      demographics.pensionBalanceM >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {demographics.pensionBalanceM >= 0 ? '+' : ''}
                    {config.currencySymbol} {formatNumberBR(demographics.pensionBalanceM, 1)}M/mês
                  </strong>{' '}
                  (ajuste alíquota ou idade em Governo).
                </span>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* BLOCO 3: POBREZA × RIQUEZA                                        */}
        {/* ================================================================= */}
        <section className="rounded-xl bg-zinc-900/70 border border-slate-800 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
              <span>Pobreza × Riqueza</span>
              <HelpTooltip term="gini" align="left" placement="top" />
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              Gini {formatNumberBR(snapshot.gini, 2)}
            </span>
          </div>

          {/* 3-Color Segmented Bar */}
          <div className="w-full h-3.5 rounded-lg overflow-hidden flex bg-slate-800 border border-slate-700/70">
            <div
              style={{ width: `${classes.povertyPct}%` }}
              title={`Pobreza: ${formatPercentBR(classes.povertyPct, 1)}`}
              className="bg-rose-500 transition-all duration-300"
            />
            <div
              style={{ width: `${classes.middlePct}%` }}
              title={`Classe Média: ${formatPercentBR(classes.middlePct, 1)}`}
              className="bg-sky-400 transition-all duration-300"
            />
            <div
              style={{ width: `${classes.wealthPct}%` }}
              title={`Alta Renda: ${formatPercentBR(classes.wealthPct, 1)}`}
              className="bg-amber-400 transition-all duration-300"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg bg-slate-950/70 border border-rose-500/25 px-1.5 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-rose-300 font-medium">
                <span className="w-2 h-2 rounded-xs bg-rose-500" />
                <span>Pobreza</span>
              </div>
              <div className="text-xs font-mono tabular-nums font-bold text-white mt-0.5">
                {formatPercentBR(classes.povertyPct, 1)}
              </div>
            </div>
            <div className="rounded-lg bg-slate-950/70 border border-sky-500/25 px-1.5 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-sky-300 font-medium">
                <span className="w-2 h-2 rounded-xs bg-sky-400" />
                <span>Classe Média</span>
              </div>
              <div className="text-xs font-mono tabular-nums font-bold text-white mt-0.5">
                {formatPercentBR(classes.middlePct, 1)}
              </div>
            </div>
            <div className="rounded-lg bg-slate-950/70 border border-amber-500/25 px-1.5 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-amber-300 font-medium">
                <span className="w-2 h-2 rounded-xs bg-amber-400" />
                <span>Alta Renda</span>
              </div>
              <div className="text-xs font-mono tabular-nums font-bold text-white mt-0.5">
                {formatPercentBR(classes.wealthPct, 1)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-[10px]">
            <div>
              <div className="text-slate-400">Renda típica</div>
              <div className="font-mono tabular-nums font-bold text-slate-100 mt-0.5 truncate">
                {formatCurrencyBR(
                  snapshot.medianMonthlyIncome,
                  config.currencySymbol,
                  snapshot.isPpcEquivalent
                )}
              </div>
            </div>
            <div>
              <div className="text-slate-400 inline-flex items-center gap-0.5">
                <span>Abastec.</span>
                <HelpTooltip term="supply" align="center" placement="top" />
              </div>
              <div
                className={`font-mono tabular-nums font-bold mt-0.5 ${
                  snapshot.supplyIndex < 68 ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {formatPercentBR(snapshot.supplyIndex, 0)}
              </div>
            </div>
            <div>
              <div className="text-slate-400 inline-flex items-center gap-0.5">
                <span>{snapshot.hasCurrency ? 'Inflação' : 'Regime'}</span>
                {snapshot.hasCurrency && (
                  <HelpTooltip term="inflation" align="right" placement="top" />
                )}
              </div>
              <div
                className={`font-mono tabular-nums font-bold mt-0.5 ${
                  snapshot.inflationAnnualPct !== null && snapshot.inflationAnnualPct > 8
                    ? 'text-rose-400'
                    : 'text-slate-100'
                }`}
              >
                {snapshot.hasCurrency && snapshot.inflationAnnualPct !== null
                  ? formatPercentBR(snapshot.inflationAnnualPct, 1)
                  : 'Sem moeda'}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
