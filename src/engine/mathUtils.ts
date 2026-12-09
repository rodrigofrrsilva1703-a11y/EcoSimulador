import { PublicBudgetWeights, SectorWeights } from '../types/economy';

export function safeNum(value: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

export function clamp(value: number, min: number, max: number): number {
  const safe = safeNum(value, min);
  if (safe < min) return min;
  if (safe > max) return max;
  return safe;
}

/**
 * Função de distribuição acumulada da Normal Padrão Φ(x).
 * Aproximação de Abramowitz & Stegun (7.1.26) com erro absoluto < 1.5e-7.
 */
export function normCDF(x: number): number {
  const z = safeNum(x, 0);
  if (z < -8) return 0;
  if (z > 8) return 1;

  const sign = z < 0 ? -1 : 1;
  const absZ = Math.abs(z) / Math.SQRT2;

  const t = 1.0 / (1.0 + 0.3275911 * absZ);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;

  const erf =
    1.0 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-absZ * absZ);

  return clamp(0.5 * (1.0 + sign * erf), 0, 1);
}

/**
 * Inversa da Normal Padrão Φ⁻¹(p) usando a aproximação racional de Peter John Acklam.
 * Erro relativo máximo inferior a 1.15e-9 em todo o domínio (0, 1).
 */
export function normInv(probability: number): number {
  const p = clamp(probability, 1e-12, 1 - 1e-12);

  const a1 = -3.969683028665376e1;
  const a2 = 2.209460984245205e2;
  const a3 = -2.759285104469687e2;
  const a4 = 1.383577518672690e2;
  const a5 = -3.066479806614716e1;
  const a6 = 2.506628277459239e0;

  const b1 = -5.447609879822406e1;
  const b2 = 1.615858368580409e2;
  const b3 = -1.556989798598866e2;
  const b4 = 6.680131188771972e1;
  const b5 = -1.328068155288572e1;

  const c1 = -7.784894002430293e-3;
  const c2 = -3.223964580411365e-1;
  const c3 = -2.400758277161838e0;
  const c4 = -2.549732539343734e0;
  const c5 = 4.374664141464968e0;
  const c6 = 2.938163982698783e0;

  const d1 = 7.784695709041462e-3;
  const d2 = 3.224671290700398e-1;
  const d3 = 2.445134137142996e0;
  const d4 = 3.754408661907416e0;

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  let q: number;
  let r: number;

  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
      ((((d1 * q + d2) * q + d3) * q + d4) * q + 1)
    );
  }

  if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (
      ((((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q) /
      (((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1)
    );
  }

  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
    ((((d1 * q + d2) * q + d3) * q + d4) * q + 1)
  );
}

export interface LogNormalIncomeMetrics {
  sigma: number;
  medianMonthlyIncome: number;
  povertyRatePct: number;
}

/**
 * Estatística exata da distribuição Log-Normal de renda:
 * - sigma = sqrt(2) * Φ⁻¹((1 + G) / 2)
 * - Mediana = mu * exp(-0.5 * sigma²)  (converge para mu quando G -> 0)
 * - Pobreza = Φ((ln(L_pobreza) - (ln(mu) - 0.5 * sigma²)) / sigma)
 */
export function computeLogNormalDistribution(
  meanMonthlyIncome: number,
  gini: number,
  povertyLineMonthly: number
): LogNormalIncomeMetrics {
  const mu = Math.max(1, safeNum(meanMonthlyIncome, 1000));
  const g = clamp(gini, 0.01, 0.95);
  const line = Math.max(1, safeNum(povertyLineMonthly, 500));

  const sigma = Math.max(1e-6, Math.SQRT2 * normInv((1 + g) / 2));
  const halfSigmaSq = 0.5 * sigma * sigma;
  const medianMonthlyIncome = Math.max(1, mu * Math.exp(-halfSigmaSq));

  const logMean = Math.log(mu) - halfSigmaSq;
  const z = (Math.log(line) - logMean) / sigma;
  const povertyRatePct = clamp(normCDF(z) * 100, 0, 100);

  return {
    sigma,
    medianMonthlyIncome,
    povertyRatePct,
  };
}

export function normalizeSectors(sectors: SectorWeights): SectorWeights {
  const a = Math.max(0, safeNum(sectors.agro, 0));
  const i = Math.max(0, safeNum(sectors.industry, 0));
  const s = Math.max(0, safeNum(sectors.services, 0));
  const t = Math.max(0, safeNum(sectors.tech, 0));
  const total = a + i + s + t;

  if (total <= 0.001) {
    return { agro: 15, industry: 25, services: 50, tech: 10 };
  }

  const agro = Math.round((a / total) * 100);
  const industry = Math.round((i / total) * 100);
  const tech = Math.round((t / total) * 100);
  const services = Math.max(0, 100 - agro - industry - tech);

  return { agro, industry, services, tech };
}

export function normalizeBudget(budget: PublicBudgetWeights): PublicBudgetWeights {
  const h = Math.max(0, safeNum(budget.health, 0));
  const e = Math.max(0, safeNum(budget.education, 0));
  const inf = Math.max(0, safeNum(budget.infrastructure, 0));
  const sec = Math.max(0, safeNum(budget.security, 0));
  const total = h + e + inf + sec;

  if (total <= 0.001) {
    return { health: 28, education: 28, infrastructure: 24, security: 20 };
  }

  const health = Math.round((h / total) * 100);
  const education = Math.round((e / total) * 100);
  const infrastructure = Math.round((inf / total) * 100);
  const security = Math.max(0, 100 - health - education - infrastructure);

  return { health, education, infrastructure, security };
}

export function computeEffectiveTaxBurden(
  consumptionTaxPct: number,
  incomeTaxPct: number,
  corporateTaxPct: number,
  importTariffPct = 0
): number {
  const c = clamp(consumptionTaxPct, 0, 40);
  const i = clamp(incomeTaxPct, 0, 50);
  const corp = clamp(corporateTaxPct, 0, 45);
  const tar = clamp(importTariffPct, 0, 40);
  return clamp(Number((c * 0.52 + i * 0.36 + corp * 0.32 + tar * 0.12).toFixed(1)), 0, 90);
}

const MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function formatDateLabel(startYear: number, startMonth: number, monthOffset: number): string {
  const zeroBasedMonth = (Math.max(1, Math.min(12, Math.round(startMonth))) - 1) + Math.max(0, Math.round(monthOffset));
  const year = Math.round(startYear) + Math.floor(zeroBasedMonth / 12);
  const monthIdx = ((zeroBasedMonth % 12) + 12) % 12;
  return `${MONTHS_PT[monthIdx]}/${year}`;
}

export function formatCurrencyBR(
  value: number,
  symbol = 'R$',
  isPpc = false,
  decimals = 0
): string {
  const safe = safeNum(value, 0);
  const formatted = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
  const suffix = isPpc ? ' PPC' : '';
  return `${symbol} ${formatted}${suffix}`;
}

export function formatCompactBillionsBR(
  billions: number,
  symbol = 'R$',
  isPpc = false
): string {
  const safe = safeNum(billions, 0);
  const suffix = isPpc ? ' PPC' : '';
  if (safe >= 1000) {
    const tri = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe / 1000);
    return `${symbol} ${tri} tri${suffix}`;
  }
  const bi = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(safe);
  return `${symbol} ${bi} bi${suffix}`;
}

export function formatPercentBR(value: number, decimals = 1): string {
  const safe = safeNum(value, 0);
  return `${new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe)}%`;
}

export function formatNumberBR(value: number, decimals = 2): string {
  const safe = safeNum(value, 0);
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}
