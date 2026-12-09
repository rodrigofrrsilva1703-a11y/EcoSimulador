import {
  CountryConfig,
  MonthlySnapshot,
  NewsItem,
  ShockType,
} from '../types/economy';
import { formatCurrencyBR, formatPercentBR } from './mathUtils';
import { SHOCK_CATALOG, SYSTEM_METADATA } from './presets';

export function generateShockNews(
  shockType: ShockType,
  config: CountryConfig,
  month: number,
  dateLabel: string,
  scheduled: boolean
): NewsItem {
  const def = SHOCK_CATALOG.find((s) => s.type === shockType);
  const label = def ? def.name : 'Choque Econômico';
  const severity: NewsItem['severity'] =
    def?.category === 'positive'
      ? 'positive'
      : def?.category === 'structural'
        ? 'neutral'
        : 'critical';

  return {
    id: `shock-${shockType}-${month}-${Math.random().toString(36).slice(2, 6)}`,
    month,
    dateLabel,
    systemId: 'all',
    headline: `${label} atinge ${config.name}`,
    summary: `${scheduled ? 'Evento agendado' : 'Evento disparado ao vivo'}: ${def?.shortDescription ?? 'Impacto imediato sobre os indicadores macroeconômicos.'}`,
    severity,
  };
}

export function generatePolicyChangeNews(
  config: CountryConfig,
  month: number,
  dateLabel: string,
  description: string
): NewsItem {
  return {
    id: `policy-${month}-${Math.random().toString(36).slice(2, 6)}`,
    month,
    dateLabel,
    systemId: 'sandbox',
    headline: `Nova diretriz de política econômica em ${config.name}`,
    summary: description,
    severity: 'neutral',
  };
}

export function generateMonthlyNews(
  curr: MonthlySnapshot,
  prev: MonthlySnapshot,
  config: CountryConfig,
  milestones: Record<string, boolean>
): NewsItem[] {
  const items: NewsItem[] = [];
  const sysName = SYSTEM_METADATA[curr.systemId].shortName;
  const prefix = `${curr.systemId}`;

  const emitOnce = (
    key: string,
    headline: string,
    summary: string,
    severity: NewsItem['severity']
  ) => {
    const fullKey = `${prefix}:${key}`;
    if (milestones[fullKey]) return;
    milestones[fullKey] = true;
    items.push({
      id: `news-${fullKey}-${curr.month}`,
      month: curr.month,
      dateLabel: curr.dateLabel,
      systemId: curr.systemId,
      headline,
      summary,
      severity,
    });
  };

  // Marcos de pobreza
  if (curr.povertyRatePct < 8 && prev.povertyRatePct >= 8) {
    emitOnce(
      'poverty-low',
      `[${sysName}] Pobreza cai abaixo de 8% em ${config.name}`,
      `Com renda mediana em ${formatCurrencyBR(curr.medianMonthlyIncome, config.currencySymbol, curr.isPpcEquivalent)}/mês, a parcela abaixo da linha de pobreza recuou para ${formatPercentBR(curr.povertyRatePct)}.`,
      'positive'
    );
  } else if (curr.povertyRatePct > 30 && prev.povertyRatePct <= 30) {
    emitOnce(
      'poverty-high',
      `[${sysName}] Alerta social: pobreza ultrapassa 30%`,
      `A perda de renda real ou concentração elevou a pobreza para ${formatPercentBR(curr.povertyRatePct)} da população.`,
      'critical'
    );
  }

  // Abastecimento e filas
  if (curr.supplyIndex < 68 && prev.supplyIndex >= 68) {
    emitOnce(
      'supply-shortage',
      `[${sysName}] Filas e desabastecimento pressionam o consumo urbano`,
      `O índice de abastecimento caiu para ${Math.round(curr.supplyIndex)}%, refletindo gargalos de coordenação ou preços represados.`,
      'warning'
    );
  }

  // Estabilidade social / protestos
  if (curr.socialStability < 40 && prev.socialStability >= 40) {
    emitOnce(
      'stability-crisis',
      `[${sysName}] Protestos urbanos com queda da estabilidade social`,
      `O humor popular atingiu ${Math.round(curr.socialStability)}/100 em ${config.name}, afetando a atividade nas avenidas e serviços.`,
      'critical'
    );
  }

  // Monopólios no Capitalismo
  if (curr.monopolyIndex > 55 && prev.monopolyIndex <= 55) {
    emitOnce(
      'monopoly-surge',
      `[${sysName}] Conglomerados dominam setores-chave em ${config.name}`,
      `Sem antitruste, o poder de monopólio atingiu ${Math.round(curr.monopolyIndex)}/100 e elevou o Gini para ${curr.gini.toFixed(3)}.`,
      'warning'
    );
  }

  // Inflação alta
  if (
    curr.inflationAnnualPct !== null &&
    prev.inflationAnnualPct !== null &&
    curr.inflationAnnualPct >= 10 &&
    prev.inflationAnnualPct < 10
  ) {
    emitOnce(
      'inflation-10',
      `[${sysName}] Inflação anualizada rompe dois dígitos (${formatPercentBR(curr.inflationAnnualPct)})`,
      `Pressões de demanda, câmbio ou financiamento fiscal aceleraram a alta de preços em ${config.currencyName}.`,
      'warning'
    );
  }

  // Dívida pública acima de 100% do PIB
  if (
    curr.debtToGdpPct !== null &&
    prev.debtToGdpPct !== null &&
    curr.debtToGdpPct >= 100 &&
    prev.debtToGdpPct < 100
  ) {
    emitOnce(
      'debt-100',
      `[${sysName}] Dívida líquida supera 100% do PIB em ${config.name}`,
      `O prêmio de risco fiscal pressiona o câmbio e reduz o espaço para novos investimentos.`,
      'warning'
    );
  }

  // Salto de inovação
  if (curr.innovationIndex >= 118 && prev.innovationIndex < 118) {
    emitOnce(
      'innovation-boom',
      `[${sysName}] Fronteira tecnológica avança e amplia o PIB per capita`,
      `A produtividade acumulada elevou o índice de inovação para ${Math.round(curr.innovationIndex)} e o PIB per capita chegou a ${formatCurrencyBR(curr.gdpPerCapitaAnnual, config.currencySymbol, curr.isPpcEquivalent)}/ano.`,
      'positive'
    );
  }

  // Balanço anual automático (apenas para o primeiro sistema ou a cada 12 meses)
  if (curr.month > 0 && curr.month % 12 === 0 && (curr.systemId === 'mixed' || curr.systemId === 'sandbox')) {
    const yearNum = curr.month / 12;
    items.push({
      id: `annual-${curr.systemId}-${curr.month}`,
      month: curr.month,
      dateLabel: curr.dateLabel,
      systemId: curr.systemId,
      headline: `Balanço do Ano ${yearNum} — ${config.name} (${sysName})`,
      summary: `PIB per capita em ${formatCurrencyBR(curr.gdpPerCapitaAnnual, config.currencySymbol, curr.isPpcEquivalent)}/ano · Renda mediana ${formatCurrencyBR(curr.medianMonthlyIncome, config.currencySymbol, curr.isPpcEquivalent)}/mês · Gini ${curr.gini.toFixed(3)} · Pobreza ${formatPercentBR(curr.povertyRatePct)}.`,
      severity: 'neutral',
    });
  }

  return items;
}
