import {
  CountryConfig,
  DistrictId,
  MegaprojectDefinition,
  MegaprojectSlotState,
  MegaprojectType,
  MonthlySnapshot,
} from '../types/economy';
import {
  clamp,
  formatCompactBillionsBR,
  formatCurrencyBR,
  formatNumberBR,
  formatPercentBR,
  normalizeSectors,
} from './mathUtils';

export const MEGAPROJECT_SLOT_COUNT = 6;

export const MEGAPROJECT_CATALOG: MegaprojectDefinition[] = [
  {
    type: 'solar_wind',
    name: 'Usina Solar & Eólica',
    shortName: 'Solar & Eólica',
    description: 'Reduz custo estrutural de energia e eleva a produtividade industrial.',
    buildMonths: 5,
    costGdpPct: 1.8,
    accentColor: '#38bdf8',
    accentHex: 0x38bdf8,
    effectsSummary: ['+Produtividade industrial (PTF)', '-Pressão de custos energéticos', '+Abastecimento'],
  },
  {
    type: 'tech_park',
    name: 'Parque Tecnológico',
    shortName: 'Parque Tech',
    description: 'Acelera a taxa de inovação (PTF) e fortalece o ecossistema de Tecnologia.',
    buildMonths: 6,
    costGdpPct: 2.4,
    accentColor: '#a78bfa',
    accentHex: 0xa78bfa,
    effectsSummary: ['+Taxa de inovação (PTF)', '+Setor de Tecnologia', '+Renda qualificada'],
  },
  {
    type: 'intl_port',
    name: 'Porto Internacional',
    shortName: 'Porto Intl.',
    description: 'Amplia exportações, entrada de divisas e reduz pressão cambial.',
    buildMonths: 7,
    costGdpPct: 2.8,
    accentColor: '#0ea5e9',
    accentHex: 0x0ea5e9,
    effectsSummary: ['+Exportações e divisas', '-Pressão cambial', '+Abertura comercial'],
  },
  {
    type: 'hospital_complex',
    name: 'Complexo Hospitalar',
    shortName: 'Hospitalar',
    description: 'Eleva aprovação popular, capital humano e amortece impacto de crises.',
    buildMonths: 5,
    costGdpPct: 2.1,
    accentColor: '#f43f5e',
    accentHex: 0xf43f5e,
    effectsSummary: ['+Aprovação popular', '+Capital humano (h)', '-25% dano de crises'],
  },
  {
    type: 'public_university',
    name: 'Universidade Pública / Centro Técnico',
    shortName: 'Universidade',
    description: 'Eleva o capital humano (h) progressivamente ao longo de 12 meses.',
    buildMonths: 6,
    costGdpPct: 2.0,
    accentColor: '#f59e0b',
    accentHex: 0xf59e0b,
    effectsSummary: ['+Capital humano (h) por 12 meses', '+Inovação contínua', '-Desigualdade'],
  },
  {
    type: 'rail_logistics',
    name: 'Polo Logístico Ferroviário',
    shortName: 'Ferroviário',
    description: 'Melhora o abastecimento nacional e reduz inflação de alimentos e bens.',
    buildMonths: 6,
    costGdpPct: 2.5,
    accentColor: '#10b981',
    accentHex: 0x10b981,
    effectsSummary: ['+Abastecimento nacional', '-Inflação de bens/alimentos', '+Eficiência agro/ind'],
  },
];

export const MEGAPROJECT_BY_TYPE: Record<MegaprojectType, MegaprojectDefinition> =
  MEGAPROJECT_CATALOG.reduce((acc, item) => {
    acc[item.type] = item;
    return acc;
  }, {} as Record<MegaprojectType, MegaprojectDefinition>);

export function createInitialMegaprojectSlots(): MegaprojectSlotState[] {
  return Array.from({ length: MEGAPROJECT_SLOT_COUNT }, (_, slotIndex) => ({
    slotIndex,
    projectType: null,
    status: 'empty',
    startedMonth: null,
    completedMonth: null,
    monthsRemaining: 0,
    totalBuildMonths: 0,
    universityBoostRemainingMonths: 0,
  }));
}

export interface MegaprojectCostDisplay {
  costBillions: number;
  costGdpPct: number;
  label: string;
  sublabel: string;
}

export function computeMegaprojectCost(
  def: MegaprojectDefinition,
  config: CountryConfig,
  snapshot: MonthlySnapshot
): MegaprojectCostDisplay {
  const gdpBi = Math.max(10, snapshot.gdpTotalBillions);
  const costBillions = (gdpBi * def.costGdpPct) / 100;

  if (snapshot.hasCurrency) {
    return {
      costBillions,
      costGdpPct: def.costGdpPct,
      label: formatCompactBillionsBR(costBillions, config.currencySymbol, false),
      sublabel: `+${formatPercentBR(def.costGdpPct, 1)} na Dívida/PIB`,
    };
  }

  return {
    costBillions,
    costGdpPct: def.costGdpPct,
    label: `Esforço ${formatPercentBR(def.costGdpPct, 1)}`,
    sublabel: 'Mobilização produtiva direta (sem moeda)',
  };
}

export interface DistrictMetric {
  label: string;
  value: string;
  tone?: 'positive' | 'warning' | 'danger' | 'neutral';
}

export interface DistrictReport {
  id: DistrictId;
  name: string;
  subtitle: string;
  accentColor: string;
  metrics: DistrictMetric[];
  demandQuote: string;
  demandCategory: string;
}

export function buildDistrictReport(
  districtId: DistrictId,
  config: CountryConfig,
  snapshot: MonthlySnapshot,
  megaprojects: MegaprojectSlotState[]
): DistrictReport {
  const sectors = normalizeSectors(config.sectors);
  const completedTypes = new Set(
    megaprojects.filter((m) => m.status === 'completed' && m.projectType).map((m) => m.projectType)
  );

  if (districtId === 'financial') {
    const servicesTechWeight = sectors.services + sectors.tech;
    const interest = snapshot.interestRateAnnualPct;
    const inflation = snapshot.inflationAnnualPct;
    const fx = snapshot.exchangeRate;

    let demandQuote =
      'Executivos avaliam o ambiente de negócios como previsível e ampliam linhas de crédito.';
    let demandCategory = 'Clima favorável';

    if (!snapshot.hasCurrency) {
      demandQuote =
        'Antigas sedes bancárias operam como centros de contabilidade física e alocação comunitária.';
      demandCategory = 'Gestão sem moeda';
    } else if (interest !== null && interest > 13.5) {
      demandQuote = `Empresários reclamam de juros altos (${formatPercentBR(interest, 1)} a.a.) encarecendo o capital de giro e travando investimentos.`;
      demandCategory = 'Pressão por crédito';
    } else if (config.policies.corporateTaxPct > 32) {
      demandQuote = `Conselhos empresariais pedem alívio no imposto sobre empresas (${config.policies.corporateTaxPct}%) para conter fuga de projetos.`;
      demandCategory = 'Carga empresarial';
    } else if (inflation !== null && inflation > 9) {
      demandQuote = `Mercado financeiro cobra âncora fiscal firme para conter a inflação de ${formatPercentBR(inflation, 1)} a.a.`;
      demandCategory = 'Risco inflacionário';
    } else if (snapshot.monopolyIndex > 60) {
      demandQuote =
        'Startups locais cobram regras antitruste contra grandes conglomerados dominando o crédito.';
      demandCategory = 'Concentração';
    } else if (completedTypes.has('tech_park')) {
      demandQuote =
        'Investidores celebram a sinergia com o Parque Tecnológico e aceleram aportes em inovação.';
      demandCategory = 'Expansão Tech';
    }

    return {
      id: 'financial',
      name: 'Centro Financeiro & Serviços',
      subtitle: 'Torre corporativa, bancos, comércio e tecnologia',
      accentColor: '#38bdf8',
      metrics: [
        {
          label: 'Peso Serv.+Tech',
          value: `${Math.round(servicesTechWeight)}%`,
          tone: servicesTechWeight >= 55 ? 'positive' : 'neutral',
        },
        {
          label: 'Índice de Inovação',
          value: `${Math.round(snapshot.innovationIndex)} pts`,
          tone: snapshot.innovationIndex >= 110 ? 'positive' : 'neutral',
        },
        {
          label: snapshot.hasCurrency ? 'Taxa de Juros' : 'Regime',
          value:
            snapshot.hasCurrency && interest !== null
              ? formatPercentBR(interest, 1)
              : 'Sem moeda (PPC)',
          tone: interest !== null && interest > 14 ? 'warning' : 'neutral',
        },
        {
          label: snapshot.hasCurrency ? 'Câmbio' : 'Burocracia',
          value:
            snapshot.hasCurrency && fx !== null
              ? `${config.currencySymbol} ${formatNumberBR(fx, 2)}/US$`
              : formatPercentBR(snapshot.bureaucracyDragPct, 0),
          tone: 'neutral',
        },
      ],
      demandQuote,
      demandCategory,
    };
  }

  if (districtId === 'industrial') {
    const indShare = sectors.industry;
    const capacityUse = clamp(
      100 - snapshot.unemploymentPct * 1.4 - (100 - snapshot.supplyIndex) * 0.45,
      38,
      98
    );

    let demandQuote =
      'Fábricas operam com encomendas regulares e estoques equilibrados para exportação.';
    let demandCategory = 'Produção estável';

    if (snapshot.activeShocks.includes('general_strike')) {
      demandQuote =
        'Sindicatos paralisaram turnos nas montadoras; indústrias pedem negociação imediata.';
      demandCategory = 'Greve no setor';
    } else if (snapshot.supplyIndex < 72) {
      demandQuote =
        'Fábricas relatam falta de insumos e pedem investimentos urgentes em logística e energia.';
      demandCategory = 'Gargalo de insumos';
    } else if (config.policies.importTariffPct > 25) {
      demandQuote = `Indústrias de ponta reclamam que tarifas de ${config.policies.importTariffPct}% encareceram maquinário importado.`;
      demandCategory = 'Custo de insumos';
    } else if (config.policies.corporateTaxPct > 30) {
      demandQuote =
        'Federação das Indústrias cobra simplificação tributária e redução do custo energético.';
      demandCategory = 'Custo produtivo';
    } else if (completedTypes.has('solar_wind') || completedTypes.has('intl_port')) {
      demandQuote =
        'Energia limpa e acesso portuário reduziram custos e elevaram a competitividade das exportações.';
      demandCategory = 'Ganho logístico';
    }

    return {
      id: 'industrial',
      name: 'Polo Industrial',
      subtitle: 'Manufatura, metalurgia, energia e cadeia exportadora',
      accentColor: '#f59e0b',
      metrics: [
        {
          label: 'Peso Industrial',
          value: `${Math.round(indShare)}%`,
          tone: indShare >= 22 ? 'positive' : 'neutral',
        },
        {
          label: 'Uso da Capacidade',
          value: formatPercentBR(capacityUse, 0),
          tone: capacityUse < 65 ? 'warning' : 'positive',
        },
        {
          label: 'Abastecimento',
          value: formatPercentBR(snapshot.supplyIndex, 0),
          tone: snapshot.supplyIndex < 70 ? 'danger' : 'positive',
        },
        {
          label: 'Tarifa Import.',
          value: `${Math.round(config.policies.importTariffPct)}%`,
          tone: config.policies.importTariffPct > 25 ? 'warning' : 'neutral',
        },
      ],
      demandQuote,
      demandCategory,
    };
  }

  if (districtId === 'residential') {
    const inflation = snapshot.inflationAnnualPct;
    let demandQuote =
      'Famílias relatam melhora gradual no poder de compra e serviços urbanos regulares.';
    let demandCategory = 'Bem-estar estável';

    if (snapshot.supplyIndex < 68) {
      demandQuote =
        'Consumidores enfrentam prateleiras vazias nos mercados e cobram o fim do desabastecimento.';
      demandCategory = 'Desabastecimento';
    } else if (inflation !== null && inflation > 8.5) {
      demandQuote = `Moradores cobram redução no custo de vida diante da inflação de ${formatPercentBR(inflation, 1)} a.a.`;
      demandCategory = 'Custo de vida';
    } else if (config.policies.consumptionTaxPct > 28) {
      demandQuote = `Associações de moradores pedem corte no imposto sobre consumo (${config.policies.consumptionTaxPct}%) que pesa na cesta básica.`;
      demandCategory = 'Peso tributário';
    } else if (snapshot.socialStability < 45) {
      demandQuote =
        'Classe média demonstra forte insatisfação nas ruas e exige reformas em saúde e segurança.';
      demandCategory = 'Tensão social';
    } else if (completedTypes.has('hospital_complex') || completedTypes.has('public_university')) {
      demandQuote =
        'Moradores elogiam a expansão de hospitais e ensino técnico público no entorno do bairro.';
      demandCategory = 'Serviços aprovados';
    }

    return {
      id: 'residential',
      name: 'Área Residencial & Cooperativas',
      subtitle: 'Conjuntos habitacionais, vilas urbanas e consumo doméstico',
      accentColor: '#10b981',
      metrics: [
        {
          label: 'Renda Mediana',
          value: `${formatCurrencyBR(snapshot.medianMonthlyIncome, config.currencySymbol, snapshot.isPpcEquivalent)}/mês`,
          tone: 'positive',
        },
        {
          label: 'Aprovação Social',
          value: `${Math.round(snapshot.socialStability)}/100`,
          tone:
            snapshot.socialStability < 35
              ? 'danger'
              : snapshot.socialStability < 55
                ? 'warning'
                : 'positive',
        },
        {
          label: snapshot.hasCurrency ? 'Inflação Anual' : 'Abastecimento',
          value:
            snapshot.hasCurrency && inflation !== null
              ? formatPercentBR(inflation, 1)
              : formatPercentBR(snapshot.supplyIndex, 0),
          tone: inflation !== null && inflation > 9 ? 'danger' : 'neutral',
        },
        {
          label: 'Imposto Consumo',
          value: `${Math.round(config.policies.consumptionTaxPct)}%`,
          tone: config.policies.consumptionTaxPct > 28 ? 'warning' : 'neutral',
        },
      ],
      demandQuote,
      demandCategory,
    };
  }

  // periphery (Periferia, Serviços Públicos & Cinturão Agro)
  let demandQuote =
    'Cinturão periférico e rural apresenta redução de vulnerabilidade e acesso básico em expansão.';
  let demandCategory = 'Inclusão gradual';

  if (snapshot.activeShocks.includes('drought_el_nino')) {
    demandQuote =
      'Produtores do cinturão verde sofrem quebra de safra pela seca e cobram crédito emergencial.';
    demandCategory = 'Emergência climática';
  } else if (snapshot.povertyRatePct > 22) {
    demandQuote = `Famílias da periferia cobram emprego formal, moradia digna e combate à pobreza (${formatPercentBR(snapshot.povertyRatePct, 1)}).`;
    demandCategory = 'Urgência social';
  } else if (snapshot.gini > 0.54) {
    demandQuote = `Lideranças comunitárias denunciam desigualdade elevada (Gini ${formatNumberBR(snapshot.gini, 3)}) e cobram mais verba em saúde e educação.`;
    demandCategory = 'Desigualdade';
  } else if (snapshot.unemploymentPct > 11) {
    demandQuote = `Trabalhadores informais cobram qualificação técnica e geração de vagas diante do desemprego de ${formatPercentBR(snapshot.unemploymentPct, 1)}.`;
    demandCategory = 'Emprego e renda';
  } else if (completedTypes.has('rail_logistics')) {
    demandQuote =
      'Escoamento ferroviário barateou alimentos e abriu novas vagas logísticas na região.';
    demandCategory = 'Integração regional';
  }

  return {
    id: 'periphery',
    name: 'Periferia, Agro & Serviços Públicos',
    subtitle: 'Habitação popular, hospital, escola e cinturão agrícola',
    accentColor: '#fb7185',
    metrics: [
      {
        label: 'Taxa de Pobreza',
        value: formatPercentBR(snapshot.povertyRatePct, 1),
        tone:
          snapshot.povertyRatePct > 22
            ? 'danger'
            : snapshot.povertyRatePct < 10
              ? 'positive'
              : 'warning',
      },
      {
        label: 'Índice de Gini',
        value: formatNumberBR(snapshot.gini, 3),
        tone: snapshot.gini > 0.52 ? 'warning' : 'positive',
      },
      {
        label: 'Desemprego',
        value: formatPercentBR(snapshot.unemploymentPct, 1),
        tone: snapshot.unemploymentPct > 10 ? 'danger' : 'neutral',
      },
      {
        label: 'Peso Agro',
        value: `${Math.round(sectors.agro)}%`,
        tone: 'neutral',
      },
    ],
    demandQuote,
    demandCategory,
  };
}
