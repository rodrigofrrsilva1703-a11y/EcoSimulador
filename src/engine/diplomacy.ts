import {
  CityEconomyState,
  CityProgressionState,
  CountryConfig,
  DemographicsState,
  DiplomacyEvent,
  DiplomacyState,
  EconomicSystemId,
  ForeignPowerId,
  ForeignPowerState,
  MonthlySnapshot,
  StreetVoiceMessage,
  TradeDealType,
  UrbanSideEffectsState,
  WeatherKind,
  WeatherState,
} from '../types/economy';
import { clamp } from './mathUtils';

// ============================================================================
// 1. FOREIGN POWERS & TRADE DEALS CATALOG (100% LOCAL DETERMINISTIC ENGINE)
// ============================================================================

export const FOREIGN_POWER_IDS: ForeignPowerId[] = [
  'atlantic_fed',
  'eastern_union',
  'southern_league',
  'global_fund',
];

export interface TradeDealDefinition {
  type: TradeDealType;
  name: string;
  shortName: string;
  description: string;
  allowedPowers: ForeignPowerId[];
  minRelation: number;
  monthlyCashDeltaM: number; // positive = income, negative = cost
  foodBonus: number;
  waterBonus: number;
  materialsBonus: number;
  tfpMonthlyBonus: number;
  supplyBonus: number;
  fxRelief: number;
  cargoLabel: string;
}

export const TRADE_DEAL_CATALOG: Record<TradeDealType, TradeDealDefinition> = {
  import_food: {
    type: 'import_food',
    name: 'Importar Alimentos',
    shortName: 'Importar Comida',
    description: 'Compra alimentos pelo porto para acabar com a fome e segurar os preços no mercado.',
    allowedPowers: ['southern_league', 'eastern_union'],
    minRelation: 25,
    monthlyCashDeltaM: -32,
    foodBonus: 62,
    waterBonus: 18,
    materialsBonus: 0,
    tfpMonthlyBonus: 0,
    supplyBonus: 5.5,
    fxRelief: 0.001,
    cargoLabel: '+Alimentos',
  },
  export_goods: {
    type: 'export_goods',
    name: 'Exportar Produção',
    shortName: 'Exportação',
    description: 'Navios carregam a produção da cidade para fora, gerando renda mensal e fortalecendo a moeda.',
    allowedPowers: ['atlantic_fed', 'southern_league', 'eastern_union'],
    minRelation: 35,
    monthlyCashDeltaM: 46,
    foodBonus: -10,
    waterBonus: 0,
    materialsBonus: 10,
    tfpMonthlyBonus: 0.0005,
    supplyBonus: 1.5,
    fxRelief: -0.0028,
    cargoLabel: '+Exportação',
  },
  foreign_investment: {
    type: 'foreign_investment',
    name: 'Atrair Investimento Externo',
    shortName: 'Investimento',
    description: 'Empresas ou cooperativas estrangeiras trazem tecnologia, crédito e produtividade para a ilha.',
    allowedPowers: ['atlantic_fed', 'eastern_union'],
    minRelation: 48,
    monthlyCashDeltaM: 28,
    foodBonus: 0,
    waterBonus: 0,
    materialsBonus: 16,
    tfpMonthlyBonus: 0.0011,
    supplyBonus: 2.5,
    fxRelief: -0.0022,
    cargoLabel: '+Investimento',
  },
};

export function createInitialDiplomacyState(
  initialRegime: EconomicSystemId
): DiplomacyState {
  const isMarket = initialRegime === 'capitalism';
  const isMixed = initialRegime === 'mixed' || initialRegime === 'sandbox';
  const isSoc = initialRegime === 'socialism';
  const isComm = initialRegime === 'communism';

  const powers: Record<ForeignPowerId, ForeignPowerState> = {
    atlantic_fed: {
      id: 'atlantic_fed',
      name: 'Federação Atlântica',
      shortName: 'Fed. Atlântica',
      blocLabel: 'Bloco Capitalista',
      accentColor: '#10b981',
      description:
        'Oferece fábricas multinacionais, tecnologia e crédito barato, mas aplica sanções se você estatizar ou romper com o mercado.',
      likesText: 'Gosta de livre mercado, impostos moderados e tarifas baixas.',
      relation: isMarket ? 74 : isMixed ? 60 : isSoc ? 38 : 26,
      sanctioned: isComm,
      sanctionSeverity: isComm ? 0.55 : 0,
      activeDeals: isMarket || isMixed ? ['export_goods'] : [],
    },
    eastern_union: {
      id: 'eastern_union',
      name: 'União Oriental',
      shortName: 'União Oriental',
      blocLabel: 'Bloco Socialista',
      accentColor: '#f59e0b',
      description:
        'Apoia economias planejadas ou mistas com cooperação industrial, energia e insumos contra desabastecimento.',
      likesText: 'Gosta de planejamento público, empresas estatais e forte rede social.',
      relation: isComm ? 78 : isSoc ? 72 : isMixed ? 55 : 38,
      sanctioned: false,
      sanctionSeverity: 0,
      activeDeals: isSoc || isComm ? ['import_food'] : [],
    },
    southern_league: {
      id: 'southern_league',
      name: 'Liga Comercial do Sul',
      shortName: 'Liga do Sul',
      blocLabel: 'Parceiro Regional',
      accentColor: '#38bdf8',
      description:
        'Compra excedentes de alimentos e indústria pelo porto e vende comida/água emergencial em crises.',
      likesText: 'Pragmática: valoriza comércio marítimo aberto e boa vizinhança.',
      relation: 66,
      sanctioned: false,
      sanctionSeverity: 0,
      activeDeals: isMixed ? [] : [],
    },
    global_fund: {
      id: 'global_fund',
      name: 'Fundo Monetário Global',
      shortName: 'Fundo Global',
      blocLabel: 'Instituição Financeira',
      accentColor: '#a78bfa',
      description:
        'Oferece pacotes de resgate se o caixa entrar em crise grave, mas exige ajuste fiscal ou juros mais altos.',
      likesText: 'Gosta de dívida controlada, inflação baixa e banco central estável.',
      relation: isComm ? 34 : 58,
      sanctioned: false,
      sanctionSeverity: 0,
      activeDeals: [],
    },
  };

  return {
    powers,
    pendingEvent: null,
    usedEventIds: [],
    nextEventMonth: 3, // First diplomatic proposal arrives around month 3
    lastEventHeadline: null,
  };
}

// ============================================================================
// 2. AGGREGATED MACRO & CITY EFFECTS FROM DIPLOMACY
// ============================================================================

export interface DiplomacyAggregateEffects {
  treasuryDeltaM: number;
  foodBonus: number;
  waterBonus: number;
  energyBonus: number;
  materialsBonus: number;
  inflationDelta: number;
  supplyDelta: number;
  fxRelief: number;
  tfpMonthlyBonus: number;
  stabilityDelta: number;
  activeTradeCount: number;
  sanctionedCount: number;
  severeEmbargo: boolean;
  primaryCargoLabel: string;
}

export function computeDiplomacyEffects(
  diplomacy: DiplomacyState
): DiplomacyAggregateEffects {
  let treasuryDeltaM = 0;
  let foodBonus = 0;
  let waterBonus = 0;
  let energyBonus = 0;
  let materialsBonus = 0;
  let inflationDelta = 0;
  let supplyDelta = 0;
  let fxRelief = 0;
  let tfpMonthlyBonus = 0;
  let stabilityDelta = 0;
  let activeTradeCount = 0;
  let sanctionedCount = 0;
  let totalSanctionSeverity = 0;
  let primaryCargoLabel = '+Exportação';

  for (const id of FOREIGN_POWER_IDS) {
    const p = diplomacy.powers[id];
    if (p.sanctioned) {
      sanctionedCount += 1;
      totalSanctionSeverity += p.sanctionSeverity;
      inflationDelta += 1.8 * p.sanctionSeverity;
      supplyDelta -= 6.5 * p.sanctionSeverity;
      fxRelief += 0.0045 * p.sanctionSeverity;
      tfpMonthlyBonus -= 0.00065 * p.sanctionSeverity;
      treasuryDeltaM -= 22 * p.sanctionSeverity;
      stabilityDelta -= 1.8 * p.sanctionSeverity;
    }

    for (const dealType of p.activeDeals) {
      const def = TRADE_DEAL_CATALOG[dealType];
      if (!def) continue;
      // Sanctions cut effectiveness if active on same power
      const eff = p.sanctioned ? 0.3 : 1.0;
      activeTradeCount += 1;
      treasuryDeltaM += def.monthlyCashDeltaM * eff;
      foodBonus += def.foodBonus * eff;
      waterBonus += def.waterBonus * eff;
      materialsBonus += def.materialsBonus * eff;
      tfpMonthlyBonus += def.tfpMonthlyBonus * eff;
      supplyDelta += def.supplyBonus * eff;
      fxRelief += def.fxRelief * eff;

      if (dealType === 'import_food') {
        primaryCargoLabel = '+Alimentos';
      } else if (dealType === 'foreign_investment' && primaryCargoLabel === '+Exportação') {
        primaryCargoLabel = '+Investimento';
      }
    }

    // Friendly Eastern Union supplies subtle energy/materials boost
    if (id === 'eastern_union' && p.relation >= 68 && !p.sanctioned) {
      energyBonus += 12;
      materialsBonus += 8;
    }
    // Friendly Atlantic Federation lowers fx pressure subtly
    if (id === 'atlantic_fed' && p.relation >= 70 && !p.sanctioned) {
      fxRelief -= 0.0012;
      tfpMonthlyBonus += 0.0003;
    }
  }

  const severeEmbargo = totalSanctionSeverity >= 0.85 || (sanctionedCount >= 1 && activeTradeCount === 0);

  return {
    treasuryDeltaM: Math.round(treasuryDeltaM),
    foodBonus: Math.round(foodBonus),
    waterBonus: Math.round(waterBonus),
    energyBonus: Math.round(energyBonus),
    materialsBonus: Math.round(materialsBonus),
    inflationDelta: clamp(inflationDelta, -2.5, 6.0),
    supplyDelta: clamp(supplyDelta, -14, 12),
    fxRelief: clamp(fxRelief, -0.008, 0.01),
    tfpMonthlyBonus: clamp(tfpMonthlyBonus, -0.002, 0.003),
    stabilityDelta: clamp(stabilityDelta, -5, 4),
    activeTradeCount,
    sanctionedCount,
    severeEmbargo,
    primaryCargoLabel,
  };
}

// ============================================================================
// 3. MONTHLY RELATION DRIFT & SANCTION TRIGGERS
// ============================================================================

export function stepDiplomacyRelations(
  prev: DiplomacyState,
  config: CountryConfig,
  governedSystemId: EconomicSystemId,
  snapshot: MonthlySnapshot,
  city: CityEconomyState,
  progression?: CityProgressionState,
  urbanEffects?: UrbanSideEffectsState
): { diplomacy: DiplomacyState; sanctionTriggeredBy: ForeignPowerId | null } {
  const powers: Record<ForeignPowerId, ForeignPowerState> = {
    atlantic_fed: { ...prev.powers.atlantic_fed, activeDeals: [...prev.powers.atlantic_fed.activeDeals] },
    eastern_union: { ...prev.powers.eastern_union, activeDeals: [...prev.powers.eastern_union.activeDeals] },
    southern_league: { ...prev.powers.southern_league, activeDeals: [...prev.powers.southern_league.activeDeals] },
    global_fund: { ...prev.powers.global_fund, activeDeals: [...prev.powers.global_fund.activeDeals] },
  };

  const p = config.policies;
  const isCap = governedSystemId === 'capitalism';
  const isMixed = governedSystemId === 'mixed' || governedSystemId === 'sandbox';
  const isSoc = governedSystemId === 'socialism';
  const isComm = governedSystemId === 'communism';
  const powerhouseBonus = progression?.isDevelopedPowerhouse ? 10 : 0;
  const securityPenalty = urbanEffects && urbanEffects.securityScore < 48 ? (48 - urbanEffects.securityScore) * 0.35 : 0;

  let sanctionTriggeredBy: ForeignPowerId | null = null;

  // 1) Federação Atlântica
  {
    const af = powers.atlantic_fed;
    let target = 55 + powerhouseBonus - securityPenalty;
    if (isCap) target += 24;
    else if (isMixed) target += 8;
    else if (isSoc) target -= 24;
    else if (isComm) target -= 36;

    target -= Math.max(0, p.importTariffPct - 12) * 0.7;
    target -= Math.max(0, p.stateOwnershipPct - 45) * 0.35;
    target -= Math.max(0, p.corporateTaxPct - 25) * 0.4;
    if (p.priceControls) target -= 10;
    if (af.activeDeals.length > 0) target += 8;

    af.relation = clamp(af.relation + (clamp(target, 5, 98) - af.relation) * 0.14, 0, 100);

    // Automatic sanctions if relation drops under 28
    if (!af.sanctioned && af.relation < 28) {
      af.sanctioned = true;
      af.sanctionSeverity = isComm ? 0.9 : 0.65;
      af.activeDeals = []; // Sanction cancels active Atlantic deals
      sanctionTriggeredBy = 'atlantic_fed';
    } else if (af.sanctioned && af.relation >= 50) {
      af.sanctioned = false;
      af.sanctionSeverity = 0;
    } else if (af.sanctioned) {
      af.sanctionSeverity = clamp(0.45 + (35 - af.relation) * 0.015, 0.35, 1.0);
    }
  }

  // 2) União Oriental
  {
    const eu = powers.eastern_union;
    let target = 52 + powerhouseBonus;
    if (isComm) target += 30;
    else if (isSoc) target += 24;
    else if (isMixed) target += 8;
    else if (isCap) target -= 20;

    target += (p.stateOwnershipPct - 35) * 0.25;
    if (eu.activeDeals.length > 0) target += 7;
    if (powers.atlantic_fed.sanctioned) target += 6; // Solidarity against Western sanctions

    eu.relation = clamp(eu.relation + (clamp(target, 10, 98) - eu.relation) * 0.14, 0, 100);
    if (eu.sanctioned && eu.relation >= 48) {
      eu.sanctioned = false;
      eu.sanctionSeverity = 0;
    }
  }

  // 3) Liga Comercial do Sul
  {
    const sl = powers.southern_league;
    let target = 68 + powerhouseBonus - Math.max(0, p.importTariffPct - 18) * 0.85;
    if (sl.activeDeals.length > 0) target += 10;
    if (city.metrics.totalBuildings >= 8) target += 4;
    sl.relation = clamp(sl.relation + (clamp(target, 18, 98) - sl.relation) * 0.14, 0, 100);
  }

  // 4) Fundo Monetário Global
  {
    const gf = powers.global_fund;
    let target = 62;
    if (isComm) target -= 28;
    if (snapshot.hasCurrency) {
      const debt = snapshot.debtToGdpPct ?? 50;
      const infl = snapshot.inflationAnnualPct ?? 4;
      if (debt > 85) target -= (debt - 85) * 0.4;
      if (infl > 10) target -= (infl - 10) * 0.9;
      if (p.centralBankAutonomy) target += 8;
      if (city.treasuryM < 180) target -= 10;
    }
    gf.relation = clamp(gf.relation + (clamp(target, 12, 94) - gf.relation) * 0.14, 0, 100);
  }

  return {
    diplomacy: {
      ...prev,
      powers,
    },
    sanctionTriggeredBy,
  };
}

// ============================================================================
// 4. DIPLOMATIC PROPOSALS & PRESSURES (EVERY 3-5 MONTHS)
// ============================================================================

const DIPLOMACY_EVENTS_CATALOG: DiplomacyEvent[] = [
  {
    id: 'atlantic_multinational_hub',
    powerId: 'atlantic_fed',
    title: 'Proposta de Fábrica Multinacional',
    badge: 'Investimento Externo',
    summary:
      'A Federação Atlântica quer instalar um polo industrial exportador na sua ilha. Eles oferecem capital imediato e tecnologia, mas pedem incentivo fiscal temporário.',
    options: [
      {
        id: 'accept_hub',
        title: 'Aceitar com isenção parcial',
        description: 'Entrada imediata no caixa e salto de produtividade, mas eleva um pouco a desigualdade.',
        previewTags: ['+260M Caixa', '+Inovação', '+12 Fed. Atlântica', '+Desigualdade'],
        relationDeltas: { atlantic_fed: 12, eastern_union: -5 },
        immediate: {
          treasuryDeltaM: 260,
          stabilityDelta: 3,
          addDeal: { powerId: 'atlantic_fed', deal: 'foreign_investment' },
        },
        longTerm: {
          label: 'Polo Multinacional Atlântico',
          remainingMonths: 8,
          tfpMonthlyDelta: 0.0014,
          inflationMonthlyDelta: 0,
          giniMonthlyDelta: 0.0018,
          stabilityMonthlyDelta: 0,
          supplyMonthlyDelta: 0,
          investRateDeltaPct: 1.8,
        },
      },
      {
        id: 'negotiate_local',
        title: 'Exigir contrapartida de empregos locais',
        description: 'Ganhos moderados com distribuição equilibrada e apoio popular.',
        previewTags: ['+140M Caixa', '+Felicidade', '+6 Fed. Atlântica'],
        relationDeltas: { atlantic_fed: 6, southern_league: 4 },
        immediate: {
          treasuryDeltaM: 140,
          stabilityDelta: 5,
          supplyDelta: 3,
        },
        longTerm: {
          label: 'Parceria Industrial Equilibrada',
          remainingMonths: 6,
          tfpMonthlyDelta: 0.0007,
          inflationMonthlyDelta: 0,
          giniMonthlyDelta: 0,
          stabilityMonthlyDelta: 0.3,
          supplyMonthlyDelta: 0.4,
          investRateDeltaPct: 0.9,
        },
      },
      {
        id: 'decline_hub',
        title: 'Recusar e priorizar indústria nacional',
        description: 'Aumenta autonomia interna e agrada a União Oriental, mas esfria laços atlânticos.',
        previewTags: ['+10 União Oriental', '-8 Fed. Atlântica', '+5 CP'],
        relationDeltas: { atlantic_fed: -8, eastern_union: 10 },
        immediate: {
          politicalCapitalDelta: 5,
          stabilityDelta: 1,
        },
      },
    ],
  },
  {
    id: 'atlantic_sanction_ultimatum',
    powerId: 'atlantic_fed',
    title: 'Pressão Comercial da Federação Atlântica',
    badge: 'Alerta de Sanção',
    summary:
      'Representantes atlânticos criticam o controle estatal e barreiras da sua cidade e ameaçam aplicar sanções comerciais que encarecem importações e travam exportações.',
    options: [
      {
        id: 'concede_openness',
        title: 'Abrir mercado e assinar acordo comercial',
        description: 'Evita sanções e traz divisas, mas irrita setores mais protecionistas.',
        previewTags: ['Evita Sanção', '+16 Fed. Atlântica', '-4 Felicidade'],
        relationDeltas: { atlantic_fed: 16, eastern_union: -8 },
        immediate: {
          stabilityDelta: -4,
          liftSanctionsFrom: 'atlantic_fed',
          addDeal: { powerId: 'atlantic_fed', deal: 'export_goods' },
        },
      },
      {
        id: 'resist_sanction',
        title: 'Manter soberania e enfrentar sanções',
        description: 'Ganha apoio da União Oriental e capital político, mas sofre sanção comercial atlântica.',
        previewTags: ['Sanção Atlântica', '+14 União Oriental', '+10 CP'],
        relationDeltas: { atlantic_fed: -16, eastern_union: 14 },
        immediate: {
          politicalCapitalDelta: 10,
          stabilityDelta: 2,
          imposeSanctionsFrom: 'atlantic_fed',
        },
      },
    ],
  },
  {
    id: 'eastern_industrial_coop',
    powerId: 'eastern_union',
    title: 'Cooperação Industrial e Energética',
    badge: 'Acordo de Insumos',
    summary:
      'A União Oriental propõe enviar engenheiros, insumos industriais e turbinas a baixo custo para turbinar o abastecimento da sua cidade.',
    options: [
      {
        id: 'sign_coop',
        title: 'Assinar cooperação completa',
        description: 'Fortalece abastecimento, materiais e estabilidade; reduz um pouco a afinidade com o bloco atlântico.',
        previewTags: ['+Abastecimento', '+Materiais/Energia', '+14 União Oriental', '-6 Atlântico'],
        relationDeltas: { eastern_union: 14, atlantic_fed: -6 },
        immediate: {
          supplyDelta: 8,
          stabilityDelta: 4,
          physicalMaterialsDelta: 80,
          physicalEnergyDelta: 55,
          addDeal: { powerId: 'eastern_union', deal: 'foreign_investment' },
        },
        longTerm: {
          label: 'Cooperação Industrial Oriental',
          remainingMonths: 6,
          tfpMonthlyDelta: 0.0003,
          inflationMonthlyDelta: -0.25,
          giniMonthlyDelta: -0.0008,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 2.2,
          investRateDeltaPct: 0.5,
        },
      },
      {
        id: 'tech_only',
        title: 'Aceitar apenas intercâmbio técnico',
        description: 'Benefício mais discreto sem causar atrito diplomático com outros blocos.',
        previewTags: ['+4 Abastecimento', '+6 União Oriental', 'Sem atrito'],
        relationDeltas: { eastern_union: 6 },
        immediate: {
          supplyDelta: 4,
          physicalMaterialsDelta: 35,
        },
      },
    ],
  },
  {
    id: 'southern_food_water_corridor',
    powerId: 'southern_league',
    title: 'Corredor Marítimo de Alimentos e Água',
    badge: 'Parceria Regional',
    summary:
      'A Liga Comercial do Sul oferece um navio semanal trazendo alimentos e insumos de tratamento de água diretamente para o seu porto.',
    options: [
      {
        id: 'buy_corridor',
        title: 'Ativar importação de alimentos',
        description: 'Combate fome e inflação rapidamente com um custo mensal moderado pelo porto.',
        previewTags: ['+62 Comida/mês', '-Inflação', '+10 Liga do Sul'],
        relationDeltas: { southern_league: 10 },
        immediate: {
          supplyDelta: 7,
          stabilityDelta: 5,
          inflationDeltaPp: -1.2,
          physicalFoodDelta: 90,
          physicalWaterDelta: 65,
          addDeal: { powerId: 'southern_league', deal: 'import_food' },
        },
      },
      {
        id: 'spot_purchase',
        title: 'Compra emergencial única',
        description: 'Resolve um aperto imediato sem compromisso mensal fixo.',
        previewTags: ['-110M Caixa', '+Abastecimento', '+5 Liga do Sul'],
        relationDeltas: { southern_league: 5 },
        immediate: {
          treasuryDeltaM: -110,
          supplyDelta: 6,
          stabilityDelta: 4,
          physicalFoodDelta: 75,
          physicalWaterDelta: 55,
        },
      },
      {
        id: 'self_reliance',
        title: 'Agradecer e produzir localmente',
        description: 'Poupa recursos externos e aposta nas suas próprias fazendas e estações de água.',
        previewTags: ['Sem custo', '+3 CP'],
        relationDeltas: { southern_league: -2 },
        immediate: {
          politicalCapitalDelta: 3,
        },
      },
    ],
  },
  {
    id: 'southern_export_boom',
    powerId: 'southern_league',
    title: 'Demanda Recorde no Porto Regional',
    badge: 'Oportunidade Comercial',
    summary:
      'Países vizinhos da Liga do Sul querem comprar a produção industrial e agrícola da sua cidade com bônus de frete.',
    options: [
      {
        id: 'expand_exports',
        title: 'Fechar contrato de exportação',
        description: 'Aumenta o fluxo de navios cargueiros e reforça o caixa todos os meses.',
        previewTags: ['+180M Caixa', '+Acordo Exportação', '+12 Liga do Sul'],
        relationDeltas: { southern_league: 12, atlantic_fed: 4 },
        immediate: {
          treasuryDeltaM: 180,
          stabilityDelta: 3,
          addDeal: { powerId: 'southern_league', deal: 'export_goods' },
        },
      },
      {
        id: 'supply_home_first',
        title: 'Segurar parte da produção no mercado interno',
        description: 'Mantém comida barata para os moradores e reduz inflação local.',
        previewTags: ['-1,5% Inflação', '+6 Felicidade', '+4 Liga do Sul'],
        relationDeltas: { southern_league: 4 },
        immediate: {
          inflationDeltaPp: -1.5,
          stabilityDelta: 6,
          supplyDelta: 5,
        },
      },
    ],
  },
  {
    id: 'global_fund_bailout',
    powerId: 'global_fund',
    title: 'Pacote de Resgate do Fundo Monetário Global',
    badge: 'Crédito Emergencial',
    summary:
      'O Fundo Monetário Global oferece uma linha emergencial de caixa para evitar estrangulamento financeiro, mas exige contenção fiscal que pesa sobre o humor da população.',
    options: [
      {
        id: 'accept_bailout',
        title: 'Aceitar pacote com ajuste fiscal',
        description: 'Injeta +550M imediatamente no caixa e acalma o câmbio, mas reduz a felicidade popular por 6 meses.',
        previewTags: ['+550M Caixa', '+Dívida', '-8 Felicidade', '+12 Fundo Global'],
        relationDeltas: { global_fund: 12, atlantic_fed: 6, eastern_union: -6 },
        immediate: {
          treasuryDeltaM: 550,
          debtDeltaPct: 8,
          stabilityDelta: -8,
          inflationDeltaPp: -1.0,
        },
        longTerm: {
          label: 'Contrapartida do Fundo Global',
          remainingMonths: 6,
          tfpMonthlyDelta: 0,
          inflationMonthlyDelta: -0.3,
          giniMonthlyDelta: 0.0014,
          stabilityMonthlyDelta: -0.4,
          supplyMonthlyDelta: 0,
          investRateDeltaPct: 0,
        },
      },
      {
        id: 'partial_credit',
        title: 'Pegar linha menor sem austeridade severa',
        description: 'Ajuda moderada no caixa com menor impacto social.',
        previewTags: ['+240M Caixa', '+4% Dívida', '-3 Felicidade'],
        relationDeltas: { global_fund: 5 },
        immediate: {
          treasuryDeltaM: 240,
          debtDeltaPct: 4,
          stabilityDelta: -3,
        },
      },
      {
        id: 'reject_fund',
        title: 'Recusar empréstimo externo',
        description: 'Preserva autonomia e popularidade, mas exige equilíbrio com receitas próprias.',
        previewTags: ['+6 Felicidade', '+6 CP', '-6 Fundo Global'],
        relationDeltas: { global_fund: -6, eastern_union: 5 },
        immediate: {
          stabilityDelta: 6,
          politicalCapitalDelta: 6,
        },
      },
    ],
  },
  {
    id: 'eastern_solidarity_convoy',
    powerId: 'eastern_union',
    title: 'Comboio de Solidariedade contra Escassez',
    badge: 'Ajuda Humanitária',
    summary:
      'Diante das necessidades da população, a União Oriental oferece um comboio com alimentos, água e materiais sem exigir pagamento em dinheiro.',
    options: [
      {
        id: 'accept_convoy',
        title: 'Receber comboio no porto',
        description: 'Alivia fome, sede e desabastecimento na hora e aproxima a cidade do bloco oriental.',
        previewTags: ['+Abastecimento', '+8 Felicidade', '+12 União Oriental'],
        relationDeltas: { eastern_union: 12, atlantic_fed: -5 },
        immediate: {
          supplyDelta: 10,
          stabilityDelta: 8,
          physicalFoodDelta: 110,
          physicalWaterDelta: 90,
          physicalMaterialsDelta: 60,
        },
      },
      {
        id: 'trade_fairly',
        title: 'Trocar por parceria comercial regular',
        description: 'Converte a ajuda em acordo de abastecimento contínuo.',
        previewTags: ['+Acordo Alimentos', '+8 União Oriental', '+5 Felicidade'],
        relationDeltas: { eastern_union: 8, southern_league: 3 },
        immediate: {
          supplyDelta: 6,
          stabilityDelta: 5,
          addDeal: { powerId: 'eastern_union', deal: 'import_food' },
        },
      },
    ],
  },
  {
    id: 'atlantic_green_credit',
    powerId: 'atlantic_fed',
    title: 'Crédito Verde para Transição Energética',
    badge: 'Energia & Tecnologia',
    summary:
      'Bancos da Federação Atlântica oferecem financiamento barato voltado para usinas limpas e parques tecnológicos.',
    options: [
      {
        id: 'take_green_credit',
        title: 'Captar crédito verde (+320M)',
        description: 'Financia novas obras limpas e acelera a inovação da ilha.',
        previewTags: ['+320M Caixa', '+Inovação', '+8 Fed. Atlântica'],
        relationDeltas: { atlantic_fed: 8, global_fund: 6 },
        immediate: {
          treasuryDeltaM: 320,
          debtDeltaPct: 3,
          stabilityDelta: 3,
        },
        longTerm: {
          label: 'Financiamento Verde Internacional',
          remainingMonths: 6,
          tfpMonthlyDelta: 0.0009,
          inflationMonthlyDelta: 0,
          giniMonthlyDelta: 0,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: 1.2,
        },
      },
      {
        id: 'decline_green_credit',
        title: 'Financiar apenas com recursos internos',
        description: 'Mantém dívida intacta sem compromissos externos.',
        previewTags: ['Sem dívida', '+4 CP'],
        relationDeltas: { atlantic_fed: -2 },
        immediate: {
          politicalCapitalDelta: 4,
        },
      },
    ],
  },
];

export function pickNextDiplomacyEvent(
  diplomacy: DiplomacyState,
  city: CityEconomyState,
  snapshot: MonthlySnapshot,
  governedSystemId: EconomicSystemId,
  seed: number
): DiplomacyEvent | null {
  const used = new Set(diplomacy.usedEventIds);
  const candidates = DIPLOMACY_EVENTS_CATALOG.filter((ev) => !used.has(ev.id));
  const pool = candidates.length > 0 ? candidates : DIPLOMACY_EVENTS_CATALOG;

  // Context-aware prioritization so international interference feels genuinely reactive!
  const needsFoodOrWater =
    city.metrics.foodGenerated < city.metrics.foodConsumed ||
    city.metrics.waterGenerated < city.metrics.waterConsumed;
  const cashCrisis = snapshot.hasCurrency && city.treasuryM < 240;
  const westernFriction =
    (governedSystemId === 'socialism' || governedSystemId === 'communism') &&
    diplomacy.powers.atlantic_fed.relation < 46;

  if (cashCrisis) {
    const bailout = pool.find((e) => e.id === 'global_fund_bailout');
    if (bailout) return bailout;
  }
  if (needsFoodOrWater) {
    const foodEv =
      pool.find((e) => e.id === 'southern_food_water_corridor') ??
      pool.find((e) => e.id === 'eastern_solidarity_convoy');
    if (foodEv) return foodEv;
  }
  if (westernFriction) {
    const ultimatum = pool.find((e) => e.id === 'atlantic_sanction_ultimatum');
    if (ultimatum) return ultimatum;
  }

  const idx = Math.abs(seed) % pool.length;
  return pool[idx] ?? null;
}

// ============================================================================
// 5. DYNAMIC WEATHER SYSTEM (SUNNY / RAINY / DROUGHT WITH REAL IMPACT)
// ============================================================================

export function buildWeatherState(kind: WeatherKind, monthsRemaining: number): WeatherState {
  if (kind === 'rainy') {
    return {
      kind: 'rainy',
      monthsRemaining,
      label: 'Chuvoso',
      effectSummary: '+20% Fazendas · +15% Água',
      solarMult: 0.9,
      farmMult: 1.2,
      waterMult: 1.15,
    };
  }
  if (kind === 'drought') {
    return {
      kind: 'drought',
      monthsRemaining,
      label: 'Seca',
      effectSummary: '-25% Água e Colheita · +10% Solar',
      solarMult: 1.1,
      farmMult: 0.75,
      waterMult: 0.75,
    };
  }
  return {
    kind: 'sunny',
    monthsRemaining,
    label: 'Ensolarado',
    effectSummary: '+20% Usinas Solares',
    solarMult: 1.2,
    farmMult: 1.0,
    waterMult: 1.0,
  };
}

export function createInitialWeatherState(): WeatherState {
  return buildWeatherState('sunny', 4);
}

export function stepWeatherMonth(prev: WeatherState, nextMonth: number): WeatherState {
  if (prev.monthsRemaining > 1) {
    return {
      ...prev,
      monthsRemaining: prev.monthsRemaining - 1,
    };
  }
  // Deterministic varied cycle: sunny (~48%), rainy (~34%), drought (~18%)
  const roll = ((nextMonth * 37 + 13) % 100) / 100;
  let nextKind: WeatherKind = 'sunny';
  if (prev.kind === 'drought') {
    // Drought always breaks into rain or sun
    nextKind = roll < 0.65 ? 'rainy' : 'sunny';
  } else if (prev.kind === 'rainy') {
    nextKind = roll < 0.72 ? 'sunny' : 'drought';
  } else {
    nextKind = roll < 0.56 ? 'rainy' : roll < 0.82 ? 'sunny' : 'drought';
  }
  const duration = nextKind === 'drought' ? 3 : 3 + (nextMonth % 3);
  return buildWeatherState(nextKind, duration);
}

// ============================================================================
// 6. VOZ DAS RUAS (100% LOCAL RULE-BASED CITIZEN FEED)
// ============================================================================

const CITIZEN_NAMES = [
  'Dona Sônia',
  'Carlos Eduardo',
  'Mariana Lima',
  'Seu Joaquim',
  'Lucas Ferreira',
  'Aline Rocha',
  'Rafael Mendes',
  'Patrícia Alves',
  'Tiago Nogueira',
  'Beatriz Costa',
  'Henrique Dias',
  'Camila Prado',
];

const NEIGHBORHOODS = [
  'Bairro da Praça',
  'Vila do Porto',
  'Jardim Central',
  'Setor Industrial',
  'Alto da Colina',
  'Parque das Águas',
  'Avenida Nova',
  'Morro do Sol',
];

export function generateStreetVoiceMessage(
  city: CityEconomyState,
  snapshot: MonthlySnapshot,
  diplomacy: DiplomacyState,
  weather: WeatherState,
  month: number,
  seq = 0,
  demographics?: DemographicsState,
  urbanEffects?: UrbanSideEffectsState,
  progression?: CityProgressionState
): StreetVoiceMessage {
  const m = city.metrics;
  const pickName = (offset: number) =>
    CITIZEN_NAMES[(month * 3 + offset + seq) % CITIZEN_NAMES.length];
  const pickHood = (offset: number) =>
    NEIGHBORHOODS[(month * 5 + offset + seq) % NEIGHBORHOODS.length];

  const pool: Array<{ mood: StreetVoiceMessage['mood']; text: string }> = [];

  const waterDeficit = m.waterGenerated < m.waterConsumed;
  const foodDeficit = m.foodGenerated < m.foodConsumed;
  const powerDeficit = m.energyGenerated < m.energyConsumed;
  const housingDeficit =
    (demographics
      ? demographics.totalPopulation > demographics.housingCapacityPeople
      : m.housingCapacity < m.populationUnits) || m.shantyCount > 0;
  const hasSanction = FOREIGN_POWER_IDS.some((id) => diplomacy.powers[id].sanctioned);
  const hasSouthDeal = diplomacy.powers.southern_league.activeDeals.length > 0;
  const hasEastDeal = diplomacy.powers.eastern_union.activeDeals.length > 0;
  const hasAtlanticDeal = diplomacy.powers.atlantic_fed.activeDeals.length > 0;

  // Demographic, Labor, Pension & Urban Side-Effects Citizen Voices
  if (demographics && demographics.lastFlow.brainDrain > 0 && demographics.brainDrainTargetName) {
    pool.push({
      mood: 'worried',
      text: `Vários profissionais formados aqui aceitaram propostas na ${demographics.brainDrainTargetName}. Precisamos de mais vagas qualificadas e estabilidade!`,
    });
  }
  if (demographics && demographics.skilledShortageTiles.length > 0) {
    pool.push({
      mood: 'worried',
      text: 'Empresas modernas e serviços estão operando devagar porque faltam profissionais qualificados. Construa Escolas ou Universidade!',
    });
  }
  if (demographics && demographics.pensionStatus === 'deficit') {
    pool.push({
      mood: 'worried',
      text: `A Previdência entrou no vermelho (${demographics.dependencyRatio.toFixed(1)} trab. por aposentado). Precisamos gerar mais empregos ou ajustar regras no Governo.`,
    });
  }
  if (demographics && demographics.unemploymentRatePct >= 11) {
    pool.push({
      mood: 'angry',
      text: `O desemprego bateu ${demographics.unemploymentRatePct.toFixed(1)}% da população ativa! Muita gente procurando vaga sem achar trabalho.`,
    });
  }
  if (urbanEffects && urbanEffects.pollutedResidentialCount > 0) {
    pool.push({
      mood: 'angry',
      text: 'A fumaça das fábricas vizinhas está sufocando as casas! Um Parque entre as fábricas e os bairros ajudaria muito.',
    });
  }
  if (urbanEffects && urbanEffects.rentIndex >= 132) {
    pool.push({
      mood: 'worried',
      text: 'O aluguel subiu demais nos bairros centrais! Precisamos de mais moradias ou Transporte Público para aliviar o custo de vida.',
    });
  }
  if (urbanEffects && urbanEffects.securityScore < 50) {
    pool.push({
      mood: 'angry',
      text: 'A insegurança aumentou nas ruas à noite. Emprego, Escola e uma Delegacia fariam toda diferença por aqui.',
    });
  }

  if (waterDeficit) {
    pool.push({
      mood: 'angry',
      text: 'Faltou água no meu bairro hoje cedo! Precisamos de uma nova Estação de Água urgente.',
    });
  }
  if (foodDeficit) {
    pool.push({
      mood: 'angry',
      text: 'A fila no mercado está enorme e a comida sumiu da prateleira. Precisamos de fazendas ou importação!',
    });
  }
  if (powerDeficit) {
    pool.push({
      mood: 'worried',
      text: 'Deu apagão na rua de novo à noite. As usinas não estão dando conta da cidade.',
    });
  }
  if (housingDeficit) {
    pool.push({
      mood: 'worried',
      text: 'Falta moradia para as novas famílias que chegam. Muita gente está indo para áreas sem estrutura.',
    });
  }
  if (hasSanction) {
    pool.push({
      mood: 'worried',
      text: 'A sanção externa encareceu tudo no mercado e os navios pararam de chegar no porto.',
    });
  }
  if (snapshot.hasCurrency && (snapshot.inflationAnnualPct ?? 0) > 10) {
    pool.push({
      mood: 'angry',
      text: 'Todo mês o preço do pão e da feira sobe! O salário não está rendendo nada.',
    });
  }
  if (weather.kind === 'drought') {
    pool.push({
      mood: 'worried',
      text: 'Essa seca está castigando as plantações e baixando o nível dos reservatórios.',
    });
  } else if (weather.kind === 'rainy') {
    pool.push({
      mood: 'happy',
      text: 'A chuva chegou na hora certa! As fazendas estão verdinhas e os reservatórios cheios.',
    });
  }

  // Positive / stage-up / diplomatic reactions
  if (progression && progression.stageUpJustHappenedMonth === month) {
    pool.push({
      mood: 'happy',
      text: `Que conquista! Nossa cidade alcançou o estágio ${progression.stageName} e novas obras foram destravadas!`,
    });
  }
  if (demographics && demographics.lastFlow.immigration >= 80 && !housingDeficit) {
    pool.push({
      mood: 'happy',
      text: `Chegaram ${demographics.lastFlow.immigration} novos moradores pelo píer este mês! A cidade está cheia de oportunidades.`,
    });
  }
  if (hasSouthDeal && !foodDeficit) {
    pool.push({
      mood: 'happy',
      text: 'Os preços caíram e a feira ficou farta depois do acordo com a Liga do Sul!',
    });
  }
  if (hasAtlanticDeal && !hasSanction) {
    pool.push({
      mood: 'happy',
      text: 'O porto está cheio de navios cargueiros e abriram vagas novas no comércio.',
    });
  }
  if (hasEastDeal) {
    pool.push({
      mood: 'happy',
      text: 'A parceria com a União Oriental ajudou a manter insumos e abastecimento em dia.',
    });
  }
  if (!housingDeficit && m.totalBuildings >= 6) {
    pool.push({
      mood: 'happy',
      text: 'Finalmente saí do aluguel com as novas moradias perto da avenida!',
    });
  }
  if (snapshot.socialStability >= 78 && !waterDeficit && !foodDeficit) {
    pool.push({
      mood: 'happy',
      text: 'Que orgulho morar aqui! As praças estão cheias e a cidade não para de crescer.',
    });
  }
  if (pool.length === 0) {
    pool.push({
      mood: 'neutral',
      text: 'A cidade está ganhando forma aos poucos. Mal posso esperar pelas próximas obras!',
    });
  }

  const chosen = pool[(month + seq) % pool.length];
  return {
    id: `voice-${month}-${seq}-${chosen.text.slice(0, 12)}`,
    citizenName: pickName(seq),
    neighborhood: pickHood(seq),
    mood: chosen.mood,
    text: chosen.text,
    month,
  };
}
