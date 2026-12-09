import { CountryConfig, PolicyConfig, SectorWeights } from '../types/economy';
import { clamp, normalizeSectors } from './mathUtils';

export interface ParsedScenarioResult {
  config: CountryConfig;
  recognized: string[];
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractNumberAfter(text: string, pattern: RegExp): number | null {
  const match = text.match(pattern);
  if (!match || !match[1]) return null;
  const cleaned = match[1].replace(/\./g, '').replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Interpretador 100% local em pt-BR (regex + léxico de regras) sem IA nem chamadas externas.
 * Converte descrições livres do usuário em parâmetros econômicos válidos e retorna feedback claro.
 */
export function parseLocalScenarioText(
  rawText: string,
  baseConfig: CountryConfig
): ParsedScenarioResult {
  const trimmed = rawText.trim();
  const norm = normalizeText(trimmed);
  const recognized: string[] = [];

  const next: CountryConfig = {
    ...baseConfig,
    sectors: { ...baseConfig.sectors },
    policies: {
      ...baseConfig.policies,
      publicBudget: { ...baseConfig.policies.publicBudget },
    },
    scheduledShocks: [...baseConfig.scheduledShocks],
  };

  if (!trimmed) {
    return { config: next, recognized };
  }

  // 1. Nome do país
  const nameMatch = trimmed.match(
    /\b((?:Rep[uú]blica|Federa[cç][aã]o|Imp[eé]rio|Reino|Confedera[cç][aã]o|Cidade-Estado|Estado|Na[cç][aã]o|Comuna)\s+(?:d[aeo]s?\s+)?[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç-]+(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç-]+)?)/
  );
  if (nameMatch && nameMatch[1]) {
    next.name = nameMatch[1].trim();
    recognized.push(`País: ${next.name}`);
  } else {
    const namedMatch = trimmed.match(/(?:pais|nacao|chamado|nome)\s+([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç-]+)/i);
    if (namedMatch && namedMatch[1] && namedMatch[1].length >= 3) {
      next.name = namedMatch[1].trim();
      recognized.push(`País: ${next.name}`);
    }
  }

  // 2. População
  const popMillions = extractNumberAfter(
    norm,
    /(\d+(?:[.,]\d+)?)\s*(?:milhoes|milhao|mi\b|m\b)/
  );
  if (popMillions !== null) {
    next.populationMillions = clamp(popMillions, 1, 300);
    recognized.push(`População: ${next.populationMillions.toLocaleString('pt-BR')}M hab.`);
  } else if (/\b(pequeno|micro|ilha|cidade-estado)\b/.test(norm)) {
    next.populationMillions = 4;
    recognized.push('População reduzida: 4M hab.');
  } else if (/\b(gigante|populoso|continental)\b/.test(norm)) {
    next.populationMillions = 180;
    recognized.push('População continental: 180M hab.');
  }

  // 3. Moeda e existência de moeda
  if (/\b(sem moeda|nao monetaria|sem dinheiro|comunista)\b/.test(norm)) {
    next.policies.hasCurrency = false;
    recognized.push('Regime sem moeda (equivalência PPC)');
  } else if (/\b(dolar|usd)\b/.test(norm)) {
    next.currencySymbol = 'US$';
    next.currencyName = 'Dólar';
    next.initialExchangeRate = 1.0;
    next.policies.hasCurrency = true;
    recognized.push('Moeda: Dólar (US$)');
  } else if (/\b(euro|eur)\b/.test(norm)) {
    next.currencySymbol = '€';
    next.currencyName = 'Euro';
    next.initialExchangeRate = 0.92;
    next.policies.hasCurrency = true;
    recognized.push('Moeda: Euro (€)');
  } else if (/\b(ouro|padrao ouro|pesos?|creditos?|solares?)\b/.test(norm)) {
    const m = norm.match(/\b(ouro|pesos?|creditos?|solares?)\b/);
    if (m) {
      const label = m[1].charAt(0).toUpperCase() + m[1].slice(1);
      next.currencyName = label;
      next.currencySymbol = label.slice(0, 2).toUpperCase() + '$';
      next.policies.hasCurrency = true;
      recognized.push(`Moeda: ${label} (${next.currencySymbol})`);
    }
  }

  // 4. Carga tributária
  const taxPct = extractNumberAfter(
    norm,
    /(?:impostos?|tributos?|carga tributaria)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)\s*%/
  );
  if (taxPct !== null) {
    next.policies.taxBurdenPct = clamp(taxPct, 0, 90);
    recognized.push(`Carga tributária: ${next.policies.taxBurdenPct}%`);
  } else if (/\b(zero imposto|sem imposto|paraiso fiscal)\b/.test(norm)) {
    next.policies.taxBurdenPct = 4;
    recognized.push('Carga tributária mínima: 4%');
  } else if (/\b(impostos? baixos?|tributacao baixa)\b/.test(norm)) {
    next.policies.taxBurdenPct = 14;
    recognized.push('Impostos baixos: 14%');
  } else if (/\b(impostos? altos?|nordico|estado de bem-estar|welfare)\b/.test(norm)) {
    next.policies.taxBurdenPct = 46;
    recognized.push('Carga tributária elevada: 46%');
  }

  // 5. Grau de estatização vs setor privado
  const privatePct = extractNumberAfter(norm, /(\d+(?:[.,]\d+)?)\s*%\s*privad[oa]/);
  const statePct = extractNumberAfter(norm, /(\d+(?:[.,]\d+)?)\s*%\s*(?:estatal|public[oa]|governo)/);
  if (privatePct !== null) {
    next.policies.stateOwnershipPct = clamp(100 - privatePct, 0, 100);
    recognized.push(`Estatização: ${next.policies.stateOwnershipPct}% (${clamp(privatePct, 0, 100)}% privado)`);
  } else if (statePct !== null) {
    next.policies.stateOwnershipPct = clamp(statePct, 0, 100);
    recognized.push(`Estatização: ${next.policies.stateOwnershipPct}%`);
  } else if (/\b(laissez-faire|ultra liberal|anarcocapital|livre mercado)\b/.test(norm)) {
    next.policies.stateOwnershipPct = 5;
    next.policies.tradeOpenness = 90;
    recognized.push('Perfil livre mercado (5% estatal)');
  } else if (/\b(planificad[oa]|socialista|estatizad[oa])\b/.test(norm)) {
    next.policies.stateOwnershipPct = 85;
    recognized.push('Perfil fortemente estatizado (85% estatal)');
  }

  // 6. Controle de preços e Renda Básica
  if (/\b(controle de precos|tabelamento|precos congelados)\b/.test(norm)) {
    next.policies.priceControls = true;
    recognized.push('Controle de preços ativado');
  }
  const ubiPct = extractNumberAfter(norm, /renda basica\s*(?:universal\s*)?(?:de\s*)?(\d+(?:[.,]\d+)?)\s*%/);
  if (ubiPct !== null) {
    next.policies.universalBasicIncomePct = clamp(ubiPct, 0, 25);
    recognized.push(`Renda básica universal: ${next.policies.universalBasicIncomePct}% do PIB`);
  } else if (/\b(renda basica|ubi|renda universal)\b/.test(norm)) {
    next.policies.universalBasicIncomePct = 6;
    recognized.push('Renda básica universal: 6% do PIB');
  }

  // 7. Taxa de Juros e Banco Central
  const jurosPct = extractNumberAfter(
    norm,
    /(?:juros|selic|taxa basica)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)\s*%/
  );
  if (jurosPct !== null) {
    next.policies.initialInterestRatePct = clamp(jurosPct, 0, 40);
    recognized.push(`Juros iniciais: ${next.policies.initialInterestRatePct}% a.a.`);
  } else if (/\b(juros baixos|credito barato)\b/.test(norm)) {
    next.policies.initialInterestRatePct = 3.5;
    recognized.push('Juros baixos: 3,5% a.a.');
  } else if (/\b(juros altos|aperto monetario)\b/.test(norm)) {
    next.policies.initialInterestRatePct = 15.0;
    recognized.push('Juros altos: 15,0% a.a.');
  }

  if (/\b(bc autonomo|banco central autonomo|banco central independente)\b/.test(norm)) {
    next.policies.centralBankAutonomy = true;
    recognized.push('Banco Central autônomo');
  } else if (/\b(sem autonomia do bc|banco central subordinado|imprimir dinheiro)\b/.test(norm)) {
    next.policies.centralBankAutonomy = false;
    recognized.push('Banco Central sem autonomia');
  }

  // 8. PIB per capita, Gini e Eficiência Institucional
  const pibPerCap = extractNumberAfter(norm, /pib\s*per\s*capita\s*(?:de\s*)?(?:r\$|us\$|€)?\s*(\d+(?:[.,]\d+)?)/);
  if (pibPerCap !== null) {
    const adjusted = pibPerCap < 500 ? pibPerCap * 1000 : pibPerCap;
    next.initialGdpPerCapitaAnnual = clamp(adjusted, 4000, 450000);
    recognized.push(`PIB per capita: ${next.currencySymbol} ${next.initialGdpPerCapitaAnnual.toLocaleString('pt-BR')}/ano`);
  } else if (/\b(rico|desenvolvido|alta renda|prospero|nordico)\b/.test(norm)) {
    next.initialGdpPerCapitaAnnual = 165000;
    next.humanCapitalIndex = 86;
    next.institutionalEfficiency = 82;
    recognized.push('Economia de alta renda e instituições fortes');
  } else if (/\b(pobre|baixa renda|subdesenvolvido|emergente)\b/.test(norm)) {
    next.initialGdpPerCapitaAnnual = 18000;
    next.humanCapitalIndex = 46;
    recognized.push('Economia emergente de renda inicial menor');
  }

  const giniVal = extractNumberAfter(norm, /gini\s*(?:de\s*)?(0[.,]\d+)/);
  if (giniVal !== null) {
    next.initialGini = clamp(giniVal, 0.15, 0.7);
    recognized.push(`Gini inicial: ${next.initialGini.toFixed(3)}`);
  } else if (/\b(igualitario|baixa desigualdade|nordico)\b/.test(norm)) {
    next.initialGini = 0.28;
    recognized.push('Baixa desigualdade inicial (Gini 0,28)');
  } else if (/\b(desigual|alta desigualdade)\b/.test(norm)) {
    next.initialGini = 0.58;
    recognized.push('Alta desigualdade inicial (Gini 0,58)');
  }

  if (/\b(corrupto|instituicoes fracas|ineficiente)\b/.test(norm)) {
    next.institutionalEfficiency = 28;
    recognized.push('Eficiência institucional baixa (28/100)');
  } else if (/\b(eficiente|transparente|instituicoes fortes)\b/.test(norm)) {
    next.institutionalEfficiency = 86;
    recognized.push('Alta eficiência institucional (86/100)');
  }

  // 9. Matriz Setorial
  const sectors: SectorWeights = { ...next.sectors };
  let sectorTouched = false;
  if (/\b(tecnologia|tech|ia|inovacao|digital|startups?)\b/.test(norm)) {
    sectors.tech = 42;
    sectors.services = 40;
    sectors.industry = 15;
    sectors.agro = 3;
    sectorTouched = true;
    recognized.push('Foco setorial: Tecnologia (42%)');
  } else if (/\b(agro|agrario|agricola|fazendas?|commodities)\b/.test(norm)) {
    sectors.agro = 45;
    sectors.industry = 18;
    sectors.services = 33;
    sectors.tech = 4;
    sectorTouched = true;
    recognized.push('Foco setorial: Agropecuária (45%)');
  } else if (/\b(industrial|fabrica|manufatura|exportador industrial)\b/.test(norm)) {
    sectors.industry = 44;
    sectors.services = 38;
    sectors.tech = 13;
    sectors.agro = 5;
    sectorTouched = true;
    recognized.push('Foco setorial: Indústria (44%)');
  } else if (/\b(servicos|turismo|financeiro|comercio)\b/.test(norm)) {
    sectors.services = 66;
    sectors.tech = 14;
    sectors.industry = 15;
    sectors.agro = 5;
    sectorTouched = true;
    recognized.push('Foco setorial: Serviços (66%)');
  }

  if (sectorTouched) {
    next.sectors = normalizeSectors(sectors);
  }

  // 10. Abertura comercial e dívida
  if (/\b(fechado|protecionista|tarifas altas)\b/.test(norm)) {
    next.policies.tradeOpenness = 20;
    recognized.push('Economia fechada / protecionista (20%)');
  } else if (/\b(aberto|livre comercio|exportador)\b/.test(norm)) {
    next.policies.tradeOpenness = 85;
    recognized.push('Alta abertura comercial (85%)');
  }

  const debtPct = extractNumberAfter(norm, /divida\s*(?:publica\s*)?(?:de\s*)?(\d+(?:[.,]\d+)?)\s*%/);
  if (debtPct !== null) {
    next.policies.initialDebtToGdpPct = clamp(debtPct, 0, 200);
    recognized.push(`Dívida inicial: ${next.policies.initialDebtToGdpPct}% do PIB`);
  }

  // 11. Horizonte em anos
  const years = extractNumberAfter(norm, /(\d+)\s*anos?/);
  if (years !== null) {
    next.horizonMonths = clamp(Math.round(years) * 12, 24, 120);
    recognized.push(`Horizonte: ${next.horizonMonths / 12} anos (${next.horizonMonths} meses)`);
  }

  // Garante consistência final de política
  const cleanPolicies: PolicyConfig = {
    ...next.policies,
    taxBurdenPct: clamp(next.policies.taxBurdenPct, 0, 90),
    stateOwnershipPct: clamp(next.policies.stateOwnershipPct, 0, 100),
    universalBasicIncomePct: clamp(next.policies.universalBasicIncomePct, 0, 25),
    tradeOpenness: clamp(next.policies.tradeOpenness, 0, 100),
    initialInterestRatePct: clamp(next.policies.initialInterestRatePct, 0, 40),
    initialDebtToGdpPct: clamp(next.policies.initialDebtToGdpPct, 0, 200),
  };
  next.policies = cleanPolicies;

  if (recognized.length === 0) {
    recognized.push('Nenhum termo específico reconhecido — tente mencionar população, impostos, setor ou juros.');
  }

  return { config: next, recognized };
}
