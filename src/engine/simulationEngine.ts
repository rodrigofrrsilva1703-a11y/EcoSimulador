import {
  ActiveLiveShock,
  CelebrationEvent,
  CityBuildingType,
  CityResourceMetrics,
  ComparativeSystemId,
  CountryConfig,
  DilemmaOption,
  DiplomacyOption,
  EconomicSystemId,
  ForeignPowerId,
  GameMode,
  GameOverInfo,
  MegaprojectSlotState,
  MegaprojectType,
  MonthlySnapshot,
  ShockType,
  SimulationState,
  SystemInternalState,
  TradeDealType,
} from '../types/economy';
import {
  clamp,
  computeEffectiveTaxBurden,
  computeLogNormalDistribution,
  formatDateLabel,
  formatNumberBR,
  formatPercentBR,
  normalizeBudget,
  normalizeSectors,
  safeNum,
} from './mathUtils';
import {
  generateMissionsForCountry,
  pickNextDilemma,
  updateMissionsProgress,
} from './dilemmas';
import {
  MEGAPROJECT_BY_TYPE,
  computeMegaprojectCost,
  createInitialMegaprojectSlots,
} from './megaprojects';
import {
  BUILDING_BY_TYPE,
  CityEnvironmentModifiers,
  canAffordBuilding,
  computeCityMetrics,
  createInitialCityState,
  formatCostCompact,
  isValidGridCoord,
  stepCityEconomyMonth,
  tileIndex,
  validateTilePlacement,
} from './cityGrid';
import { generateMonthlyNews, generatePolicyChangeNews, generateShockNews } from './newsGenerator';
import { getRegimeTransitionProfile } from './regimeTransitions';
import {
  TRADE_DEAL_CATALOG,
  computeDiplomacyEffects,
  createInitialDiplomacyState,
  createInitialWeatherState,
  generateStreetVoiceMessage,
  pickNextDiplomacyEvent,
  stepDiplomacyRelations,
  stepWeatherMonth,
} from './diplomacy';
import {
  computeCityJobSummary,
  computeUrbanSideEffects,
  createInitialDemographics,
  stepDemographicsMonth,
} from './demographics';
import {
  STAGE_BY_ID,
  evaluateCityProgression,
  getBuildingUnlockInfo,
} from './cityProgression';

const ALPHA = 0.35; // Elasticidade do capital na Cobb-Douglas
const BASE_CAPITAL_OUTPUT_RATIO = 2.6; // K / Y anual inicial
const BASE_LABOR_PARTICIPATION = 0.54;
const BASE_INCOME_TO_GDP_SHARE = 0.68; // Parcela da renda domiciliar disponível no PIB
const BASE_MONTHLY_DEPRECIATION = 0.06 / 12; // 6% a.a.
const FOREIGN_BENCHMARK_RATE = 4.5; // Taxa externa de referência (% a.a.)

export const COMPARATIVE_SYSTEMS: ComparativeSystemId[] = [
  'mixed',
  'capitalism',
  'socialism',
  'communism',
];

function computeHumanCapitalH(index0to100: number): number {
  const norm = clamp(index0to100, 10, 100) / 100;
  return 0.6 + norm * 1.4; // [0.74, 2.0]
}

function buildInitialSystemState(
  systemId: EconomicSystemId,
  config: CountryConfig
): { snapshot: MonthlySnapshot; internal: SystemInternalState } {
  const initialGdpPerCapita = Math.max(1000, safeNum(config.initialGdpPerCapitaAnnual, 50000));
  const yMonthly0 = initialGdpPerCapita / 12;
  const k0 = BASE_CAPITAL_OUTPUT_RATIO * initialGdpPerCapita;
  const h0 = computeHumanCapitalH(config.humanCapitalIndex);
  const l0 = BASE_LABOR_PARTICIPATION;

  // Calibração exata de A_0 para que A_0 * K_0^alpha * (L_0 * h_0)^(1-alpha) === yMonthly0
  const denominator = Math.pow(k0, ALPHA) * Math.pow(l0 * h0, 1 - ALPHA);
  const tfpA0 = denominator > 0 ? yMonthly0 / denominator : 1;

  const gini0 = clamp(config.initialGini, 0.15, 0.7);
  const meanIncome0 = yMonthly0 * BASE_INCOME_TO_GDP_SHARE;
  const dist0 = computeLogNormalDistribution(meanIncome0, gini0, config.povertyLineMonthly);

  const hasCurrency =
    systemId === 'communism'
      ? false
      : systemId === 'sandbox'
        ? config.policies.hasCurrency
        : true;

  const isPpcEquivalent = !hasCurrency;

  const initialInfl = clamp(config.initialInflationAnnualPct, 0, 80);
  const initialRate = clamp(config.policies.initialInterestRatePct, 0, 45);
  const initialDebt = clamp(config.policies.initialDebtToGdpPct, 0, 220);
  const initialFx = Math.max(0.2, safeNum(config.initialExchangeRate, 5.0));

  const initialStability = clamp(
    68 -
      (gini0 - 0.35) * 40 -
      Math.max(0, dist0.povertyRatePct - 15) * 0.45 +
      (config.institutionalEfficiency - 50) * 0.25,
    30,
    92
  );

  const popMillions = clamp(config.populationMillions, 1, 300);
  const gdpTotalBillions = (initialGdpPerCapita * popMillions) / 1000;

  const internal: SystemInternalState = {
    capitalPerCapita: k0,
    tfpA: tfpA0,
    tfpA0,
    humanCapitalH: h0,
    laborUtilization: l0,
    capitalUtilization: 1.0,
    gini: gini0,
    inflationAnnualPct: initialInfl,
    inflationExpectationPct: initialInfl,
    interestRateAnnualPct: initialRate,
    exchangeRate: initialFx,
    debtToGdpPct: initialDebt,
    supplyIndex: 92,
    socialStability: initialStability,
    monopolyIndex: 18,
    bureaucracyDragPct: 12,
    bubblePressure: 0,
    cyclePhase: 0,
    potentialGdpPerCapita: initialGdpPerCapita,
    lastGdpPerCapita: initialGdpPerCapita,
    initialGdpPerCapita,
    baseIncomeShare: BASE_INCOME_TO_GDP_SHARE,
    unemploymentPct: clamp(7.5 + (55 - config.institutionalEfficiency) * 0.05, 2.5, 22),
    taxReformBoostMonths: 0,
    dynamicInstitutionalEff: clamp(config.institutionalEfficiency, 5, 100),
    activeDilemmaEffects: [],
  };

  const snapshot: MonthlySnapshot = {
    month: 0,
    dateLabel: formatDateLabel(config.startYear, config.startMonth, 0),
    systemId,
    gdpTotalBillions,
    gdpPerCapitaAnnual: initialGdpPerCapita,
    gdpGrowthAnnualizedPct: 0,
    capitalPerCapita: k0,
    tfpA: tfpA0,
    meanMonthlyIncome: meanIncome0,
    medianMonthlyIncome: dist0.medianMonthlyIncome,
    gini: gini0,
    povertyRatePct: dist0.povertyRatePct,
    supplyIndex: 92,
    innovationIndex: 100,
    socialStability: initialStability,
    inflationAnnualPct: hasCurrency ? initialInfl : null,
    interestRateAnnualPct: hasCurrency ? initialRate : null,
    exchangeRate: hasCurrency ? initialFx : null,
    debtToGdpPct: hasCurrency ? initialDebt : null,
    primaryBalancePct: hasCurrency ? 0 : null,
    hasCurrency,
    isPpcEquivalent,
    unemploymentPct: internal.unemploymentPct,
    monopolyIndex: internal.monopolyIndex,
    bureaucracyDragPct: internal.bureaucracyDragPct,
    activeShocks: [],
  };

  return { snapshot, internal };
}

export function createInitialSimulation(
  config: CountryConfig,
  mode: GameMode,
  initialRegime?: EconomicSystemId
): SimulationState {
  const activeSystemIds: EconomicSystemId[] =
    mode === 'comparative' ? [...COMPARATIVE_SYSTEMS] : ['sandbox'];

  const allIds: EconomicSystemId[] = [
    'mixed',
    'capitalism',
    'socialism',
    'communism',
    'sandbox',
  ];

  const systems = {} as SimulationState['systems'];
  for (const id of allIds) {
    const built = buildInitialSystemState(id, config);
    systems[id] = {
      history: [built.snapshot],
      internal: built.internal,
    };
  }

  const governedSystemId: EconomicSystemId =
    mode === 'sandbox'
      ? 'sandbox'
      : initialRegime && activeSystemIds.includes(initialRegime)
        ? initialRegime
        : 'mixed';
  const startDate = formatDateLabel(config.startYear, config.startMonth, 0);
  const initialGovSnap = systems[governedSystemId].history[0];
  const missions = generateMissionsForCountry(config, initialGovSnap);

  const initialCityBase = createInitialCityState(config);
  const initialWeather = createInitialWeatherState();
  const initialDiplomacy = createInitialDiplomacyState(governedSystemId);
  const initialDemographics = createInitialDemographics(
    initialCityBase.tiles,
    config,
    governedSystemId
  );
  const initialUrban = computeUrbanSideEffects(
    initialCityBase.tiles,
    initialDemographics,
    initialGovSnap,
    config
  );
  const dipFx0 = computeDiplomacyEffects(initialDiplomacy);
  const initialCity = {
    ...initialCityBase,
    metrics: computeCityMetrics(initialCityBase.tiles, config, {
      weather: initialWeather,
      ...dipFx0,
      skilledEfficiency: initialDemographics.skilledEfficiency,
      pollutionHappinessPenalty: initialUrban.pollutionHappinessPenalty,
      extraFoodDemand: initialDemographics.pensionResourceLoad.food,
      extraWaterDemand: initialDemographics.pensionResourceLoad.water,
      extraEnergyDemand: initialDemographics.pensionResourceLoad.energy,
      populationPeopleOverride: initialDemographics.totalPopulation,
    }),
  };
  const initialProgression = evaluateCityProgression(
    null,
    initialDemographics,
    initialCity,
    initialGovSnap,
    0
  ).progression;

  // Sync month-0 governed snapshot unemploymentPct with exact PEA unemployment rate
  systems[governedSystemId].history[0] = {
    ...systems[governedSystemId].history[0],
    unemploymentPct: initialDemographics.unemploymentRatePct,
  };
  systems[governedSystemId].internal = {
    ...systems[governedSystemId].internal,
    unemploymentPct: initialDemographics.unemploymentRatePct,
  };

  return {
    mode,
    currentMonth: 0,
    systems,
    activeSystemIds,
    liveShocks: [],
    triggeredMilestones: {},
    governedSystemId,
    politicalCapital: 60,
    lastPcRegen: 0,
    pendingDilemma: null,
    usedDilemmaIds: [],
    nextDilemmaMonth: 4 + Math.floor(Math.random() * 3), // 4 a 6 meses
    missions,
    lowStabilityStreak: 0,
    gameOver: null,
    observerMode: false,
    megaprojects: createInitialMegaprojectSlots(),
    city: initialCity,
    lastCelebrationEvent: null,
    activeTransition: null,
    diplomacy: initialDiplomacy,
    weather: initialWeather,
    demographics: initialDemographics,
    urbanEffects: initialUrban,
    progression: initialProgression,
    sandboxUnlockAll: mode === 'sandbox',
    streetVoices: [
      {
        id: `voice-init-0`,
        citizenName: 'Dona Sônia',
        neighborhood: 'Bairro da Praça',
        mood: 'happy',
        text: `Bem-vindo à prefeitura de ${config.name}! Começamos como Vilarejo Inicial — construa ruas, água e moradias para atrair novos moradores.`,
        month: 0,
      },
    ],
    news: [
      {
        id: `init-${config.id}-0`,
        month: 0,
        dateLabel: startDate,
        systemId: 'all',
        headline: `${config.name} inicia como Vilarejo Inicial (${startDate})`,
        summary:
          mode === 'comparative'
            ? 'Comece com estradas, moradia, fazendas, água e energia solar. Ao crescer para 2.000 habitantes, você destrava Escola, Indústria, Comércio e Delegacia!'
            : 'Modo Sandbox ativo: todos os edifícios estão liberados e você pode ajustar políticas ao vivo.',
        severity: 'neutral',
      },
    ],
  };
}

interface ShockEffects {
  tfpDelta: number;
  investDeltaPct: number;
  inflationDelta: number;
  fxPressure: number;
  supplyDelta: number;
  laborUtilMult: number;
  stabilityDelta: number;
  efficiencyBonus: number;
}

function aggregateShockEffects(
  activeShocks: Array<{ type: ShockType; intensity: number }>,
  config: CountryConfig
): ShockEffects {
  const sectors = normalizeSectors(config.sectors);
  const techW = sectors.tech / 100;
  const agroW = sectors.agro / 100;
  const indW = sectors.industry / 100;
  const openW = clamp(config.policies.tradeOpenness, 0, 100) / 100;

  const fx: ShockEffects = {
    tfpDelta: 0,
    investDeltaPct: 0,
    inflationDelta: 0,
    fxPressure: 0,
    supplyDelta: 0,
    laborUtilMult: 1,
    stabilityDelta: 0,
    efficiencyBonus: 0,
  };

  for (const s of activeShocks) {
    const k = clamp(s.intensity, 0.5, 2.0);
    switch (s.type) {
      case 'ai_boom':
        fx.tfpDelta += (0.0045 + techW * 0.0085 + openW * 0.002) * k;
        fx.investDeltaPct += (1.8 + techW * 3.0) * k;
        fx.supplyDelta += 1.5 * k;
        break;
      case 'drought_el_nino':
        fx.tfpDelta -= (0.0018 + agroW * 0.0075) * k;
        fx.inflationDelta += (1.8 + agroW * 4.5) * k;
        fx.supplyDelta -= (4.5 + agroW * 12.0) * k;
        fx.stabilityDelta -= (1.5 + agroW * 2.5) * k;
        break;
      case 'global_crisis':
        fx.tfpDelta -= (0.0025 + openW * 0.003) * k;
        fx.investDeltaPct -= (4.2 + openW * 3.2) * k;
        fx.fxPressure += (0.032 + openW * 0.025) * k;
        fx.laborUtilMult *= clamp(1 - 0.045 * k, 0.82, 1);
        fx.stabilityDelta -= 2.4 * k;
        break;
      case 'resource_discovery':
        fx.tfpDelta += 0.0025 * k;
        fx.investDeltaPct += 3.2 * k;
        fx.fxPressure -= 0.022 * k;
        fx.supplyDelta += 2.5 * k;
        fx.stabilityDelta += 1.4 * k;
        break;
      case 'general_strike':
        fx.laborUtilMult *= clamp(1 - (0.11 + indW * 0.06) * k, 0.72, 1);
        fx.supplyDelta -= 9.5 * k;
        fx.inflationDelta += 1.6 * k;
        fx.stabilityDelta -= 5.0 * k;
        break;
      case 'tax_reform':
        fx.tfpDelta += 0.0028 * k;
        fx.efficiencyBonus += 10 * k;
        fx.investDeltaPct += 1.4 * k;
        break;
    }
  }

  return fx;
}

interface MegaprojectEffects {
  tfpBonus: number;
  humanCapitalBonus: number;
  investBonusPct: number;
  fxRelief: number;
  inflationDelta: number;
  supplyBonus: number;
  stabilityBonus: number;
  giniRelief: number;
  bureaucracyRelief: number;
  crisisDampening: number;
}

function aggregateMegaprojectEffects(slots: MegaprojectSlotState[]): MegaprojectEffects {
  const fx: MegaprojectEffects = {
    tfpBonus: 0,
    humanCapitalBonus: 0,
    investBonusPct: 0,
    fxRelief: 0,
    inflationDelta: 0,
    supplyBonus: 0,
    stabilityBonus: 0,
    giniRelief: 0,
    bureaucracyRelief: 0,
    crisisDampening: 0,
  };

  const counts: Partial<Record<MegaprojectType, number>> = {};
  for (const slot of slots) {
    if (slot.status !== 'completed' || !slot.projectType) continue;
    const prevCount = counts[slot.projectType] ?? 0;
    counts[slot.projectType] = prevCount + 1;
    // Retornos decrescentes para obras duplicadas
    const weight = prevCount === 0 ? 1.0 : 0.45;

    switch (slot.projectType) {
      case 'solar_wind':
        fx.tfpBonus += 0.0012 * weight;
        fx.inflationDelta -= 0.45 * weight;
        fx.supplyBonus += 3.5 * weight;
        fx.investBonusPct += 0.6 * weight;
        break;
      case 'tech_park':
        fx.tfpBonus += 0.0022 * weight;
        fx.humanCapitalBonus += 0.0004 * weight;
        fx.bureaucracyRelief += 3.0 * weight;
        break;
      case 'intl_port':
        fx.fxRelief -= 0.0045 * weight;
        fx.tfpBonus += 0.0009 * weight;
        fx.investBonusPct += 1.0 * weight;
        fx.supplyBonus += 3.0 * weight;
        break;
      case 'hospital_complex':
        fx.stabilityBonus += 4.5 * weight;
        fx.humanCapitalBonus += 0.0012 * weight;
        fx.crisisDampening = clamp(fx.crisisDampening + 0.25 * weight, 0, 0.45);
        break;
      case 'public_university':
        fx.tfpBonus += 0.0008 * weight;
        fx.giniRelief -= 0.0005 * weight;
        if (slot.universityBoostRemainingMonths > 0) {
          fx.humanCapitalBonus += 0.0065 * weight;
        } else {
          fx.humanCapitalBonus += 0.0006 * weight;
        }
        break;
      case 'rail_logistics':
        fx.supplyBonus += 8.5 * weight;
        fx.inflationDelta -= 1.05 * weight;
        fx.tfpBonus += 0.0008 * weight;
        break;
    }
  }
  return fx;
}

function stepSingleSystem(
  systemId: EconomicSystemId,
  prevInternal: SystemInternalState,
  prevSnapshot: MonthlySnapshot,
  config: CountryConfig,
  nextMonth: number,
  activeShockObjs: Array<{ type: ShockType; intensity: number }>,
  activeMegaprojects: MegaprojectSlotState[] = [],
  cityMetrics: CityResourceMetrics | null = null
): { snapshot: MonthlySnapshot; internal: SystemInternalState } {
  const sectors = normalizeSectors(config.sectors);
  const techW = sectors.tech / 100;
  const indW = sectors.industry / 100;
  const servW = sectors.services / 100;
  const popM = clamp(config.populationMillions, 1, 300);
  const lnPop = Math.log(popM + 1);
  const rawShockFx = aggregateShockEffects(activeShockObjs, config);
  const megaFx = aggregateMegaprojectEffects(activeMegaprojects);
  const cTfp = cityMetrics ? safeNum(cityMetrics.cityGdpBonusMonthly + cityMetrics.cityInnovationBonus, 0) : 0;
  const cHuman = cityMetrics ? safeNum(cityMetrics.cityHumanCapitalBonus, 0) : 0;
  const cSupply = cityMetrics ? safeNum(cityMetrics.citySupplyBonus, 0) : 0;
  const cStab = cityMetrics ? safeNum(cityMetrics.cityStabilityBonus, 0) : 0;
  const cFx = cityMetrics ? safeNum(cityMetrics.cityFxRelief, 0) : 0;
  const cInfl = cityMetrics ? safeNum(cityMetrics.cityInflationDelta, 0) : 0;

  // Complexo Hospitalar amortece o impacto negativo de crises e choques
  const damp = 1 - megaFx.crisisDampening;
  const shockFx: ShockEffects = {
    tfpDelta: rawShockFx.tfpDelta < 0 ? rawShockFx.tfpDelta * damp : rawShockFx.tfpDelta,
    investDeltaPct:
      rawShockFx.investDeltaPct < 0 ? rawShockFx.investDeltaPct * damp : rawShockFx.investDeltaPct,
    inflationDelta:
      rawShockFx.inflationDelta > 0 ? rawShockFx.inflationDelta * damp : rawShockFx.inflationDelta,
    fxPressure: rawShockFx.fxPressure > 0 ? rawShockFx.fxPressure * damp : rawShockFx.fxPressure,
    supplyDelta: rawShockFx.supplyDelta < 0 ? rawShockFx.supplyDelta * damp : rawShockFx.supplyDelta,
    laborUtilMult:
      rawShockFx.laborUtilMult < 1
        ? 1 - (1 - rawShockFx.laborUtilMult) * damp
        : rawShockFx.laborUtilMult,
    stabilityDelta:
      rawShockFx.stabilityDelta < 0 ? rawShockFx.stabilityDelta * damp : rawShockFx.stabilityDelta,
    efficiencyBonus: rawShockFx.efficiencyBonus,
  };

  const s: SystemInternalState = {
    ...prevInternal,
    activeDilemmaEffects: prevInternal.activeDilemmaEffects.map((e) => ({ ...e })),
  };

  // Agrega efeitos de longo prazo das decisões de dilemas ativos
  let dilTfp = 0;
  let dilInfl = 0;
  let dilGini = 0;
  let dilStab = 0;
  let dilSupply = 0;
  let dilInvestPct = 0;
  const remainingEffects = [];
  for (const effItem of s.activeDilemmaEffects) {
    dilTfp += safeNum(effItem.tfpMonthlyDelta, 0);
    dilInfl += safeNum(effItem.inflationMonthlyDelta, 0);
    dilGini += safeNum(effItem.giniMonthlyDelta, 0);
    dilStab += safeNum(effItem.stabilityMonthlyDelta, 0);
    dilSupply += safeNum(effItem.supplyMonthlyDelta, 0);
    dilInvestPct += safeNum(effItem.investRateDeltaPct, 0);
    if (effItem.remainingMonths > 1) {
      remainingEffects.push({ ...effItem, remainingMonths: effItem.remainingMonths - 1 });
    }
  }
  s.activeDilemmaEffects = remainingEffects;

  const eff = clamp((s.dynamicInstitutionalEff + shockFx.efficiencyBonus) / 100, 0.05, 1.0);
  const baseInvestRate = clamp(config.investmentRatePct, 5, 45) / 100;

  let hasCurrency = true;
  let isPpcEquivalent = false;
  let effectiveInvestmentRate = baseInvestRate;
  let monthlyDepreciation = BASE_MONTHLY_DEPRECIATION;
  let tfpMonthlyGrowth = 0;
  let humanCapitalMonthlyGrowth = 0.0005;
  let incomeShare = s.baseIncomeShare;
  let primaryBalancePct: number | null = 0;
  let targetInflation = 3.0;
  let budgetStabilityBonus = 0;

  // =========================================================================
  // 1) CAPITALISMO 100% (LAISSEZ-FAIRE)
  // =========================================================================
  if (systemId === 'capitalism') {
    hasCurrency = true;
    const cycleAngle = nextMonth * 0.24;
    s.cyclePhase = cycleAngle;

    const monopolyBuild = nextMonth > 24 ? 0.85 + techW * 0.45 : 0.28;
    s.monopolyIndex = clamp(s.monopolyIndex + monopolyBuild, 10, 88);
    s.bureaucracyDragPct = clamp(s.bureaucracyDragPct * 0.92 + 2.5 * 0.08, 2, 18);

    const monopolyDrag = Math.max(0, (s.monopolyIndex - 42) / 100) * 0.0038;
    tfpMonthlyGrowth =
      0.0029 + techW * 0.0024 + servW * 0.0007 - monopolyDrag + shockFx.tfpDelta + dilTfp + cTfp;

    s.bubblePressure = clamp(
      s.bubblePressure + 0.025 + Math.sin(cycleAngle) * 0.055,
      -0.35,
      0.45
    );
    const bubbleCorrection = s.bubblePressure > 0.34 ? -0.055 : 0;
    if (bubbleCorrection < 0) {
      s.bubblePressure *= 0.4;
    }

    effectiveInvestmentRate = clamp(
      baseInvestRate * 1.28 +
        0.03 +
        Math.sin(cycleAngle) * 0.025 +
        (shockFx.investDeltaPct + dilInvestPct) / 100 +
        bubbleCorrection,
      0.06,
      0.48
    );

    monthlyDepreciation = BASE_MONTHLY_DEPRECIATION * 0.88;
    humanCapitalMonthlyGrowth =
      0.00055 + techW * 0.0004 - Math.max(0, (s.gini - 0.55) * 0.0012) + cHuman;

    const stabilityPenalty = s.socialStability < 42 ? (42 - s.socialStability) * 0.0028 : 0;
    s.laborUtilization = clamp(
      BASE_LABOR_PARTICIPATION * (1.03 + Math.sin(cycleAngle) * 0.032 - stabilityPenalty) * shockFx.laborUtilMult,
      0.34,
      0.66
    );
    s.capitalUtilization = clamp(
      1.03 + Math.sin(cycleAngle) * 0.04 + bubbleCorrection * 1.4 - stabilityPenalty * 0.7,
      0.72,
      1.12
    );

    const rMinusG = 0.0022 + (s.monopolyIndex / 100) * 0.0024;
    s.gini = clamp(s.gini + rMinusG * (1 - s.gini * 0.65) + dilGini, 0.15, 0.78);

    incomeShare = clamp(BASE_INCOME_TO_GDP_SHARE - (s.monopolyIndex - 18) * 0.0011, 0.54, 0.72);

    s.supplyIndex = clamp(
      s.supplyIndex * 0.7 + (97 - stabilityPenalty * 140 + shockFx.supplyDelta + dilSupply * 4 + cSupply) * 0.3,
      42,
      100
    );

    const outputGap = (s.lastGdpPerCapita - s.potentialGdpPerCapita) / Math.max(1, s.potentialGdpPerCapita);
    s.inflationAnnualPct = clamp(
      s.inflationAnnualPct * 0.78 +
        (2.4 + outputGap * 18 + Math.sin(cycleAngle) * 1.8 + shockFx.inflationDelta + dilInfl * 6 + cInfl) * 0.22,
      -1.5,
      28
    );
    s.interestRateAnnualPct = clamp(
      s.interestRateAnnualPct * 0.8 +
        Math.max(1.5, s.inflationAnnualPct + 2.8 + Math.max(0, s.bubblePressure * 6)) * 0.2,
      1.0,
      25
    );
    s.exchangeRate = clamp(
      s.exchangeRate * (1 + shockFx.fxPressure + cFx - (s.interestRateAnnualPct - FOREIGN_BENCHMARK_RATE) * 0.0005),
      0.4,
      config.initialExchangeRate * 4
    );
    primaryBalancePct = 0.4;
    s.debtToGdpPct = clamp(s.debtToGdpPct * 0.985, 0, 200);
    s.unemploymentPct = clamp(5.5 + (0.56 - s.laborUtilization) * 60 + (s.monopolyIndex - 20) * 0.04, 2.2, 26);
  }

  // =========================================================================
  // 2) SOCIALISMO 100% (PLANIFICADO)
  // =========================================================================
  else if (systemId === 'socialism') {
    hasCurrency = true;

    const scaleFactor = clamp((lnPop - 0.5) / 5.2, 0.1, 1.15);
    const targetBureaucracy = clamp(18 + scaleFactor * 42 + (1 - eff) * 18, 15, 82);
    s.bureaucracyDragPct = clamp(s.bureaucracyDragPct * 0.92 + targetBureaucracy * 0.08, 8, 85);
    s.monopolyIndex = clamp(s.monopolyIndex * 0.9 + 65 * 0.1, 20, 75);

    const targetGini = clamp(0.24 + (1 - eff) * 0.05, 0.22, 0.34);
    s.gini = clamp(s.gini + (targetGini - s.gini) * 0.095 + dilGini, 0.18, 0.72);

    humanCapitalMonthlyGrowth =
      (nextMonth <= 30 ? 0.0021 - (s.bureaucracyDragPct / 100) * 0.0006 : 0.0006) + cHuman;

    const calcLoss = (0.0014 + scaleFactor * 0.0032) * (s.bureaucracyDragPct / 50);
    tfpMonthlyGrowth = 0.0009 + indW * 0.0006 - calcLoss + shockFx.tfpDelta * 0.75 + dilTfp + cTfp;

    effectiveInvestmentRate = clamp(
      baseInvestRate * 1.12 + 0.025 + shockFx.investDeltaPct * 0.006 + dilInvestPct / 100,
      0.08,
      0.38
    );
    monthlyDepreciation = BASE_MONTHLY_DEPRECIATION * (1.22 + scaleFactor * 0.28);

    s.laborUtilization = clamp(
      BASE_LABOR_PARTICIPATION * (1.07 - (s.bureaucracyDragPct / 100) * 0.24) * shockFx.laborUtilMult,
      0.34,
      0.64
    );
    s.capitalUtilization = clamp(0.98 - (s.bureaucracyDragPct / 100) * 0.28, 0.58, 1.02);

    incomeShare = clamp(BASE_INCOME_TO_GDP_SHARE + 0.04 - (s.bureaucracyDragPct / 100) * 0.06, 0.56, 0.74);

    const outputRatio = s.lastGdpPerCapita / Math.max(1, s.initialGdpPerCapita);
    const supplyTarget = clamp(
      84 - scaleFactor * 26 - (s.bureaucracyDragPct - 25) * 0.45 + (outputRatio - 1) * 35 + shockFx.supplyDelta * 1.1 + dilSupply * 4 + cSupply,
      28,
      96
    );
    s.supplyIndex = clamp(s.supplyIndex * 0.84 + supplyTarget * 0.16, 22, 98);

    s.inflationAnnualPct = clamp(
      s.inflationAnnualPct * 0.85 + (3.8 + Math.max(0, 72 - s.supplyIndex) * 0.24 + shockFx.inflationDelta * 0.5 + dilInfl * 6 + cInfl) * 0.15,
      1.0,
      38
    );
    s.interestRateAnnualPct = clamp(s.interestRateAnnualPct * 0.9 + 5.5 * 0.1, 2.0, 18);
    s.exchangeRate = clamp(
      s.exchangeRate * (1 + 0.0045 + Math.max(0, 75 - s.supplyIndex) * 0.0004 + shockFx.fxPressure * 0.6 + cFx),
      0.5,
      config.initialExchangeRate * 5
    );
    primaryBalancePct = clamp(-1.8 - scaleFactor * 1.4 - (s.bureaucracyDragPct - 20) * 0.04, -9, 2);
    s.debtToGdpPct = clamp(
      s.debtToGdpPct + (-primaryBalancePct) / 12 + (s.interestRateAnnualPct - s.inflationAnnualPct) * 0.002 * (s.debtToGdpPct / 100),
      15,
      210
    );
    s.unemploymentPct = clamp(1.8 + (s.bureaucracyDragPct / 100) * 2.2, 1.0, 6.5);
  }

  // =========================================================================
  // 3) COMUNISMO 100% (SEM ESTADO E SEM MOEDA — PPC)
  // =========================================================================
  else if (systemId === 'communism') {
    hasCurrency = false;
    isPpcEquivalent = true;

    const coordScale = clamp((lnPop - 0.55) / 5.15, 0.04, 1.05);
    const freeRiderFriction = 0.08 + coordScale * 0.26;
    s.bureaucracyDragPct = clamp(coordScale * 58, 6, 70);
    s.monopolyIndex = 0;

    const floorGini = clamp(0.14 + coordScale * 0.04, 0.13, 0.2);
    s.gini = clamp(s.gini + (floorGini - s.gini) * 0.13 + dilGini, 0.12, 0.72);

    incomeShare = clamp(0.79 - coordScale * 0.06, 0.68, 0.82);

    tfpMonthlyGrowth =
      0.0014 +
      techW * 0.0012 -
      coordScale * 0.0044 -
      freeRiderFriction * 0.0016 +
      shockFx.tfpDelta * 0.7 +
      dilTfp +
      cTfp;

    humanCapitalMonthlyGrowth = 0.0014 - coordScale * 0.0005 + cHuman;

    effectiveInvestmentRate = clamp(
      baseInvestRate * (0.98 - coordScale * 0.34) + shockFx.investDeltaPct * 0.005 + dilInvestPct / 100,
      0.05,
      0.3
    );
    monthlyDepreciation = BASE_MONTHLY_DEPRECIATION * (1.08 + coordScale * 0.35);

    s.laborUtilization = clamp(
      BASE_LABOR_PARTICIPATION * (0.96 - freeRiderFriction * 0.72) * shockFx.laborUtilMult,
      0.28,
      0.56
    );
    s.capitalUtilization = clamp(0.95 - coordScale * 0.31, 0.52, 0.98);

    const supplyTarget = clamp(
      91 - coordScale * 38 + techW * 12 + shockFx.supplyDelta * 1.15 + dilSupply * 4 + cSupply,
      24,
      96
    );
    s.supplyIndex = clamp(s.supplyIndex * 0.84 + supplyTarget * 0.16, 20, 98);
    s.unemploymentPct = clamp(2.5 + coordScale * 7.5, 1.5, 14);
    primaryBalancePct = null;
  }

  // =========================================================================
  // 4) ECONOMIA MISTA & SANDBOX PARAMÉTRICO (COM GOVERNO AO VIVO)
  // =========================================================================
  else {
    const p = config.policies;
    hasCurrency = systemId === 'sandbox' ? p.hasCurrency : true;
    isPpcEquivalent = !hasCurrency;

    const consTax = clamp(p.consumptionTaxPct ?? 20, 0, 40);
    const incTax = clamp(p.incomeTaxPct ?? 24, 0, 50);
    const corpTax = clamp(p.corporateTaxPct ?? 25, 0, 45);
    const importTariff = clamp(p.importTariffPct ?? 12, 0, 40);
    const budget = normalizeBudget(
      p.publicBudget ?? { health: 25, education: 25, infrastructure: 25, security: 25 }
    );

    // Sincroniza carga tributária efetiva mantendo compatibilidade com sliders globais
    const derivedTax = computeEffectiveTaxBurden(consTax, incTax, corpTax, importTariff);
    const taxRate = clamp(
      Math.abs(p.taxBurdenPct - derivedTax) > 0.5 ? p.taxBurdenPct : derivedTax,
      0,
      90
    ) / 100;

    const stateShare = clamp(p.stateOwnershipPct, 0, 100) / 100;
    const ubiPct = clamp(p.universalBasicIncomePct, 0, 25) / 100;
    const effectiveOpenness = clamp(p.tradeOpenness - importTariff * 1.15, 5, 100) / 100;
    const scaleFactor = clamp((lnPop - 0.5) / 5.2, 0.08, 1.1);

    // Efeitos do Orçamento Público (desvios em relação à referência equilibrada de 25%)
    const healthDelta = (budget.health - 25) / 100;
    const eduDelta = (budget.education - 25) / 100;
    const infraDelta = (budget.infrastructure - 25) / 100;
    const secDelta = (budget.security - 25) / 100;

    // Segurança & Instituições elevam eficiência institucional dinâmica gradualmente
    s.dynamicInstitutionalEff = clamp(
      s.dynamicInstitutionalEff + secDelta * 0.45,
      10,
      98
    );
    const dynEff = clamp((s.dynamicInstitutionalEff + shockFx.efficiencyBonus) / 100, 0.05, 1.0);
    budgetStabilityBonus = healthDelta * 14 + secDelta * 8;

    // Distorções tributárias granulares (empresas, consumo, renda e tarifas)
    const taxDistortion = Math.max(0, taxRate - 0.38) * Math.max(0, taxRate - 0.38) * 0.022;
    const corpTfpEffect = -((corpTax - 24) / 100) * 0.0042;
    const corpInvestEffect = -((corpTax - 24) / 100) * 0.14;
    const tariffInflationPush = Math.max(0, importTariff - 10) * 0.08;
    const consInflationPush = Math.max(0, consTax - 20) * 0.05;

    const stateCalcDrag =
      stateShare > 0.45
        ? Math.pow(stateShare - 0.45, 1.5) * (0.0042 + scaleFactor * 0.0055)
        : 0;
    const noMoneyDrag = !hasCurrency ? 0.0018 + scaleFactor * 0.0042 : 0;

    s.bureaucracyDragPct = clamp(
      s.bureaucracyDragPct * 0.9 +
        (8 + stateShare * 42 * scaleFactor + (1 - dynEff) * 20 + Math.max(0, taxRate - 0.4) * 25 - secDelta * 18 - megaFx.bureaucracyRelief) * 0.1,
      4,
      85
    );

    const monopolyTarget =
      stateShare < 0.12 && taxRate < 0.14 ? 58 : clamp(16 + (1 - dynEff) * 14 - stateShare * 8, 8, 45);
    s.monopolyIndex = clamp(s.monopolyIndex * 0.96 + monopolyTarget * 0.04, 5, 80);

    // PTF: eficiência + tech + abertura + infraestrutura + educação + dilemas + megaprojetos + cidade 3D
    tfpMonthlyGrowth =
      0.0017 +
      techW * 0.002 +
      dynEff * 0.0014 +
      effectiveOpenness * 0.0007 +
      infraDelta * 0.0038 +
      eduDelta * 0.0024 +
      corpTfpEffect -
      taxDistortion -
      stateCalcDrag -
      noMoneyDrag -
      (p.priceControls ? 0.0012 : 0) +
      shockFx.tfpDelta +
      dilTfp +
      megaFx.tfpBonus +
      cTfp;

    // Capital humano cresce com arrecadação aplicada em educação, saúde, megaprojetos e escolas/hospitais 3D
    humanCapitalMonthlyGrowth =
      0.0005 +
      Math.min(taxRate, 0.45) * dynEff * 0.0032 +
      eduDelta * 0.0035 +
      healthDelta * 0.0015 +
      megaFx.humanCapitalBonus +
      cHuman -
      (taxRate > 0.65 ? 0.0005 : 0);

    const realInterest = hasCurrency ? s.interestRateAnnualPct - s.inflationExpectationPct : 3.0;
    const rateDrag = clamp((realInterest - 4.5) * 0.0045, -0.02, 0.075);
    const fiscalRiskDrag = hasCurrency && s.debtToGdpPct > 85 ? (s.debtToGdpPct - 85) * 0.0007 : 0;

    effectiveInvestmentRate = clamp(
      baseInvestRate * (1.04 + dynEff * 0.12 - taxDistortion * 18) +
        corpInvestEffect +
        infraDelta * 0.08 -
        rateDrag -
        fiscalRiskDrag -
        stateCalcDrag * 14 -
        noMoneyDrag * 12 +
        (shockFx.investDeltaPct + dilInvestPct + megaFx.investBonusPct) / 100,
      0.05,
      0.46
    );

    // Infraestrutura reduz depreciação efetiva do capital
    monthlyDepreciation =
      BASE_MONTHLY_DEPRECIATION * clamp(0.95 + stateShare * 0.25 + (1 - dynEff) * 0.15 - infraDelta * 0.45, 0.65, 1.8);

    const outputGapPrev = clamp(
      (s.lastGdpPerCapita - s.potentialGdpPerCapita) / Math.max(1, s.potentialGdpPerCapita),
      -0.18,
      0.15
    );
    const rateCooling = hasCurrency ? clamp((realInterest - 5.0) * 0.003, -0.015, 0.045) : 0;
    const ubiEffortAdjustment = ubiPct > 0.12 ? (ubiPct - 0.12) * 0.25 : 0;
    const incTaxLaborDrag = incTax > 36 ? (incTax - 36) * 0.002 : 0;
    const coordUtilizationLoss = !hasCurrency ? 0.06 + scaleFactor * 0.18 : 0;

    s.laborUtilization = clamp(
      BASE_LABOR_PARTICIPATION *
        (1.01 + healthDelta * 0.08 - rateCooling - ubiEffortAdjustment - incTaxLaborDrag - coordUtilizationLoss - stateCalcDrag * 12) *
        shockFx.laborUtilMult,
      0.3,
      0.64
    );
    s.capitalUtilization = clamp(
      1.0 - rateCooling * 0.9 - coordUtilizationLoss * 0.85 - (p.priceControls ? 0.06 : 0),
      0.6,
      1.08
    );

    // Gini responde à progressividade (IR reduz Gini, Consumo eleva Gini), UBI e dilemas
    const regressiveConsDrift = ((consTax - 20) / 100) * 0.0065;
    const progressiveIncPull = ((incTax - 20) / 100) * dynEff * 0.011;
    const redistributiveForce = (taxRate * dynEff * 0.42 + ubiPct * 1.15 + stateShare * 0.16) * 0.022;
    const marketConcentrationForce = (1 - stateShare) * (1 - taxRate * 0.8) * 0.0018;
    const targetGini = clamp(
      config.initialGini -
        (taxRate * dynEff - 0.15) * 0.26 -
        ubiPct * 0.95 -
        stateShare * 0.14 -
        ((incTax - consTax) / 100) * 0.16,
      0.16,
      0.74
    );
    s.gini = clamp(
      s.gini +
        (targetGini - s.gini) * 0.045 +
        marketConcentrationForce -
        redistributiveForce * 0.25 +
        regressiveConsDrift -
        progressiveIncPull +
        dilGini +
        megaFx.giniRelief,
      0.14,
      0.76
    );

    incomeShare = clamp(
      BASE_INCOME_TO_GDP_SHARE -
        Math.max(0, taxRate - 0.35) * 0.16 +
        ubiPct * 0.55 +
        (!hasCurrency ? 0.08 : 0),
      0.52,
      0.8
    );

    if (hasCurrency) {
      targetInflation = 3.0;

      const effectiveRevenuePct = taxRate * 100 * (1 - Math.max(0, taxRate - 0.45) * 0.65);
      const structuralSpendingPct = 24.0 + ubiPct * 100 + stateShare * 14.0 + (1 - dynEff) * 6.5;
      primaryBalancePct = clamp(effectiveRevenuePct - structuralSpendingPct, -16, 12);

      const fiscalRiskSpread =
        Math.max(0, s.debtToGdpPct - 65) * 0.065 + Math.max(0, -primaryBalancePct) * 0.38;
      const rateDiff = s.interestRateAnnualPct - (FOREIGN_BENCHMARK_RATE + fiscalRiskSpread);
      const fxChangeMonthly = clamp(
        -rateDiff * 0.0018 + (s.inflationAnnualPct - 2.5) * 0.0005 + shockFx.fxPressure + megaFx.fxRelief + cFx,
        -0.06,
        0.1
      );
      s.exchangeRate = clamp(
        s.exchangeRate * (1 + fxChangeMonthly),
        0.35,
        config.initialExchangeRate * 8
      );

      const fxPassthroughAnnual = fxChangeMonthly * 12 * (0.14 + effectiveOpenness * 0.18);
      const fiscalMonetization =
        !p.centralBankAutonomy && primaryBalancePct < -2 ? (-primaryBalancePct - 2) * 0.72 : 0;
      const manualRateInflationPush =
        p.manualInterestOverridePct !== null && p.manualInterestOverridePct < s.inflationAnnualPct - 2
          ? (s.inflationAnnualPct - p.manualInterestOverridePct) * 0.22
          : 0;

      const rawPhillipsInflation =
        0.62 * s.inflationAnnualPct +
        0.38 * s.inflationExpectationPct +
        0.28 * (outputGapPrev * 100) +
        0.16 * fxPassthroughAnnual +
        fiscalMonetization +
        manualRateInflationPush +
        tariffInflationPush +
        consInflationPush +
        shockFx.inflationDelta +
        dilInfl * 6 +
        megaFx.inflationDelta +
        cInfl;

      const repressedInflation = p.priceControls
        ? rawPhillipsInflation * 0.55 + 1.2
        : rawPhillipsInflation;
      s.inflationAnnualPct = clamp(repressedInflation, -2.0, 95.0);

      const anchorWeight = p.centralBankAutonomy && p.manualInterestOverridePct === null ? 0.32 : 0.1;
      s.inflationExpectationPct = clamp(
        s.inflationExpectationPct * (1 - anchorWeight - 0.18) +
          targetInflation * anchorWeight +
          s.inflationAnnualPct * 0.18,
        0,
        90
      );

      if (p.manualInterestOverridePct !== null) {
        const targetManual = clamp(p.manualInterestOverridePct, 0, 40);
        s.interestRateAnnualPct = clamp(
          s.interestRateAnnualPct * 0.55 + targetManual * 0.45,
          0,
          42
        );
      } else {
        const rStar = 3.5 + fiscalRiskSpread * 0.35;
        const taylorTarget = clamp(
          rStar +
            s.inflationExpectationPct +
            0.55 * (s.inflationAnnualPct - targetInflation) +
            0.5 * (outputGapPrev * 100),
          0.5,
          42.0
        );
        const smoothing = p.centralBankAutonomy ? 0.24 : 0.08;
        const politicalCap = p.centralBankAutonomy
          ? taylorTarget
          : Math.min(taylorTarget, Math.max(4, s.inflationAnnualPct * 0.75));
        s.interestRateAnnualPct = clamp(
          s.interestRateAnnualPct * (1 - smoothing) + politicalCap * smoothing,
          0.5,
          42.0
        );
      }

      const nominalRateMonthly = s.interestRateAnnualPct / 100 / 12;
      const realGrowthMonthly = clamp(
        (s.lastGdpPerCapita - prevSnapshot.gdpPerCapitaAnnual) / Math.max(1, prevSnapshot.gdpPerCapitaAnnual),
        -0.05,
        0.05
      );
      const nominalGrowthMonthly = realGrowthMonthly + s.inflationAnnualPct / 100 / 12;
      const debtGrowthFactor = (1 + nominalRateMonthly) / Math.max(0.92, 1 + nominalGrowthMonthly);
      s.debtToGdpPct = clamp(s.debtToGdpPct * debtGrowthFactor - primaryBalancePct / 12, 0, 260);
    } else {
      primaryBalancePct = null;
    }

    const priceControlShortage = p.priceControls
      ? 22 + Math.max(0, s.inflationAnnualPct - 3) * 1.6
      : 0;
    const stateShortage = stateShare > 0.65 ? (stateShare - 0.65) * 45 * scaleFactor : 0;
    const noCurrencyShortage = !hasCurrency ? scaleFactor * 30 : 0;
    const supplyTarget = clamp(
      95 -
        priceControlShortage -
        stateShortage -
        noCurrencyShortage +
        effectiveOpenness * 4 +
        infraDelta * 18 +
        shockFx.supplyDelta +
        dilSupply * 4 +
        megaFx.supplyBonus +
        cSupply,
      20,
      100
    );
    s.supplyIndex = clamp(s.supplyIndex * 0.8 + supplyTarget * 0.2, 18, 100);
    s.unemploymentPct = clamp(
      6.8 + (BASE_LABOR_PARTICIPATION - s.laborUtilization) * 65 - stateShare * 2.5,
      1.8,
      28
    );
  }

  // =========================================================================
  // 5) COBB-DOUGLAS & SOLOW (COMUM A TODOS)
  // =========================================================================
  s.tfpA = Math.max(s.tfpA0 * 0.35, s.tfpA * (1 + clamp(tfpMonthlyGrowth, -0.04, 0.05)));
  s.humanCapitalH = clamp(
    s.humanCapitalH * (1 + clamp(humanCapitalMonthlyGrowth, -0.01, 0.015)),
    0.5,
    2.8
  );

  const prevMonthlyY = prevSnapshot.gdpPerCapitaAnnual / 12;
  const monthlyInvestment = effectiveInvestmentRate * prevMonthlyY;
  s.capitalPerCapita = Math.max(
    500,
    (1 - clamp(monthlyDepreciation, 0.001, 0.03)) * s.capitalPerCapita + monthlyInvestment
  );

  const effectiveK = Math.max(100, s.capitalPerCapita * s.capitalUtilization);
  const effectiveLH = Math.max(0.05, s.laborUtilization * s.humanCapitalH);
  const monthlyGdpPerCapita =
    s.tfpA * Math.pow(effectiveK, ALPHA) * Math.pow(effectiveLH, 1 - ALPHA);

  const gdpPerCapitaAnnual = Math.max(
    1000,
    safeNum(monthlyGdpPerCapita * 12, prevSnapshot.gdpPerCapitaAnnual)
  );
  const gdpGrowthAnnualizedPct = clamp(
    (Math.pow(gdpPerCapitaAnnual / Math.max(1, prevSnapshot.gdpPerCapitaAnnual), 12) - 1) * 100,
    -45,
    45
  );

  s.potentialGdpPerCapita = s.potentialGdpPerCapita * 0.94 + gdpPerCapitaAnnual * 0.06;
  s.lastGdpPerCapita = gdpPerCapitaAnnual;

  const meanMonthlyIncome = Math.max(100, (gdpPerCapitaAnnual / 12) * incomeShare);
  const dist = computeLogNormalDistribution(
    meanMonthlyIncome,
    s.gini,
    config.povertyLineMonthly
  );

  const incomeGainScore = clamp(
    (dist.medianMonthlyIncome / Math.max(1, prevSnapshot.medianMonthlyIncome) - 1) * 450,
    -8,
    8
  );
  const inflationPain = hasCurrency ? Math.max(0, s.inflationAnnualPct - 5.5) * 0.85 : 0;
  const supplyPain = Math.max(0, 82 - s.supplyIndex) * 0.85;
  const povertyPain = Math.max(0, dist.povertyRatePct - 12) * 0.55;
  const giniPain = Math.max(0, s.gini - 0.45) * 48;
  const stabilityTarget = clamp(
    84 +
      incomeGainScore +
      budgetStabilityBonus +
      megaFx.stabilityBonus +
      cStab -
      inflationPain -
      supplyPain -
      povertyPain -
      giniPain +
      shockFx.stabilityDelta * 2.5 +
      dilStab * 5,
    4,
    98
  );
  s.socialStability = clamp(s.socialStability * 0.82 + stabilityTarget * 0.18, 4, 99);

  const innovationIndex = clamp((s.tfpA / Math.max(1e-9, s.tfpA0)) * 100, 30, 320);
  const gdpTotalBillions = (gdpPerCapitaAnnual * popM) / 1000;

  const snapshot: MonthlySnapshot = {
    month: nextMonth,
    dateLabel: formatDateLabel(config.startYear, config.startMonth, nextMonth),
    systemId,
    gdpTotalBillions,
    gdpPerCapitaAnnual,
    gdpGrowthAnnualizedPct,
    capitalPerCapita: s.capitalPerCapita,
    tfpA: s.tfpA,
    meanMonthlyIncome,
    medianMonthlyIncome: dist.medianMonthlyIncome,
    gini: s.gini,
    povertyRatePct: dist.povertyRatePct,
    supplyIndex: s.supplyIndex,
    innovationIndex,
    socialStability: s.socialStability,
    inflationAnnualPct: hasCurrency ? s.inflationAnnualPct : null,
    interestRateAnnualPct: hasCurrency ? s.interestRateAnnualPct : null,
    exchangeRate: hasCurrency ? s.exchangeRate : null,
    debtToGdpPct: hasCurrency ? s.debtToGdpPct : null,
    primaryBalancePct: hasCurrency ? primaryBalancePct : null,
    hasCurrency,
    isPpcEquivalent,
    unemploymentPct: s.unemploymentPct,
    monopolyIndex: s.monopolyIndex,
    bureaucracyDragPct: s.bureaucracyDragPct,
    activeShocks: activeShockObjs.map((x) => x.type),
  };

  return { snapshot, internal: s };
}

function evaluateGameOver(
  snap: MonthlySnapshot,
  lowStabilityStreak: number,
  config: CountryConfig
): GameOverInfo | null {
  if (lowStabilityStreak >= 3) {
    const causes: string[] = [];
    if (snap.povertyRatePct > 22) {
      causes.push(`pobreza elevada (${formatPercentBR(snap.povertyRatePct, 1)})`);
    }
    if (snap.supplyIndex < 65) {
      causes.push(`desabastecimento crítico (${formatPercentBR(snap.supplyIndex, 0)})`);
    }
    if (snap.inflationAnnualPct !== null && snap.inflationAnnualPct > 12) {
      causes.push(`inflação corroendo salários (${formatPercentBR(snap.inflationAnnualPct, 1)} a.a.)`);
    }
    if (snap.gini > 0.54) {
      causes.push(`desigualdade extrema (Gini ${formatNumberBR(snap.gini, 3)})`);
    }
    const reasonClause =
      causes.length > 0
        ? `O desgaste foi agravado por ${causes.join(', ')}.`
        : 'A sequência de decisões impopulares esgotou a base de apoio social.';

    return {
      reason: 'impeachment',
      month: snap.month,
      dateLabel: snap.dateLabel,
      title: 'Impeachment — Perda de Governabilidade',
      diagnosis: `A aprovação/estabilidade social permaneceu abaixo de 20% por 3 meses consecutivos em ${config.name}. ${reasonClause}`,
      metricsAtCollapse: {
        stability: snap.socialStability,
        debtToGdpPct: snap.debtToGdpPct,
        inflationAnnualPct: snap.inflationAnnualPct,
        povertyRatePct: snap.povertyRatePct,
        gini: snap.gini,
      },
    };
  }

  if (
    snap.hasCurrency &&
    snap.debtToGdpPct !== null &&
    snap.inflationAnnualPct !== null &&
    snap.debtToGdpPct > 160 &&
    snap.inflationAnnualPct > 40
  ) {
    return {
      reason: 'fiscal_hyperinflation',
      month: snap.month,
      dateLabel: snap.dateLabel,
      title: 'Colapso Fiscal e Espiral Hiperinflacionária',
      diagnosis: `A Dívida Líquida ultrapassou ${formatPercentBR(snap.debtToGdpPct, 1)} do PIB simultaneamente a uma inflação de ${formatPercentBR(snap.inflationAnnualPct, 1)} a.a. O financiamento monetário de déficits e a perda de credibilidade do Banco Central levaram à quebra de confiança na moeda (${config.currencyName}).`,
      metricsAtCollapse: {
        stability: snap.socialStability,
        debtToGdpPct: snap.debtToGdpPct,
        inflationAnnualPct: snap.inflationAnnualPct,
        povertyRatePct: snap.povertyRatePct,
        gini: snap.gini,
      },
    };
  }

  return null;
}

export function advanceSimulationOneMonth(
  state: SimulationState,
  config: CountryConfig
): SimulationState {
  if (state.currentMonth >= config.horizonMonths) {
    return state;
  }
  if (
    state.pendingDilemma ||
    state.diplomacy.pendingEvent ||
    (state.gameOver && !state.observerMode)
  ) {
    return state;
  }

  const nextMonth = state.currentMonth + 1;
  const nextSystems = { ...state.systems };
  const nextMilestones = { ...state.triggeredMilestones };
  const newNewsItems = [...state.news];

  const scheduledActive = config.scheduledShocks
    .filter((sh) => nextMonth >= sh.month && nextMonth < sh.month + sh.durationMonths)
    .map((sh) => ({ type: sh.type, intensity: sh.intensity, isNew: sh.month === nextMonth }));

  const liveActive = state.liveShocks
    .filter((sh) => nextMonth >= sh.startMonth && nextMonth <= sh.endMonth)
    .map((sh) => ({ type: sh.type, intensity: sh.intensity, isNew: false }));

  const combinedShocks = [...scheduledActive, ...liveActive];
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, nextMonth);

  for (const sh of scheduledActive) {
    if (sh.isNew) {
      newNewsItems.unshift(generateShockNews(sh.type, config, nextMonth, dateLabel, true));
    }
  }

  const govId = state.governedSystemId;
  let lastCelebrationEvent: CelebrationEvent | null = state.lastCelebrationEvent;

  // Avança obras de Megaprojetos antes de calcular o mês (obras concluídas já começam a operar!)
  const newlyCompletedSlots: MegaprojectSlotState[] = [];
  const nextMegaprojects: MegaprojectSlotState[] = state.megaprojects.map((slot) => {
    if (slot.status === 'building' && slot.projectType) {
      const nextRem = Math.max(0, slot.monthsRemaining - 1);
      if (nextRem <= 0) {
        const completedSlot: MegaprojectSlotState = {
          ...slot,
          status: 'completed',
          completedMonth: nextMonth,
          monthsRemaining: 0,
          universityBoostRemainingMonths: slot.projectType === 'public_university' ? 12 : 0,
        };
        newlyCompletedSlots.push(completedSlot);
        return completedSlot;
      }
      return { ...slot, monthsRemaining: nextRem };
    }
    if (slot.status === 'completed' && slot.universityBoostRemainingMonths > 0) {
      return {
        ...slot,
        universityBoostRemainingMonths: Math.max(0, slot.universityBoostRemainingMonths - 1),
      };
    }
    return slot;
  });

  // Avança o clima dinâmico (Ensolarado / Chuvoso / Seca) e relações diplomáticas
  const nextWeather = stepWeatherMonth(state.weather, nextMonth);
  if (nextWeather.kind !== state.weather.kind && govId) {
    newNewsItems.unshift({
      id: `weather-${nextWeather.kind}-${nextMonth}`,
      month: nextMonth,
      dateLabel,
      systemId: 'all',
      headline:
        nextWeather.kind === 'drought'
          ? 'Alerta climático: período de seca atinge a ilha'
          : nextWeather.kind === 'rainy'
            ? 'Temporada de chuvas reforça reservatórios e colheitas'
            : 'Tempo firme e ensolarado impulsiona geração solar',
      summary: `Clima atual: ${nextWeather.label} (${nextWeather.effectSummary}).`,
      severity: nextWeather.kind === 'drought' ? 'warning' : 'positive',
    });
  }

  const govPrevHistory = govId && state.systems[govId] ? state.systems[govId].history : null;
  const govPrevSnap = govPrevHistory
    ? govPrevHistory[govPrevHistory.length - 1]
    : state.systems[state.activeSystemIds[0]].history[0];

  const dipStepped = stepDiplomacyRelations(
    state.diplomacy,
    config,
    govId ?? state.activeSystemIds[0],
    govPrevSnap,
    state.city,
    state.progression,
    state.urbanEffects
  );
  let nextDiplomacy = dipStepped.diplomacy;
  if (dipStepped.sanctionTriggeredBy && govId) {
    const pName = nextDiplomacy.powers[dipStepped.sanctionTriggeredBy].name;
    newNewsItems.unshift({
      id: `sanction-${dipStepped.sanctionTriggeredBy}-${nextMonth}`,
      month: nextMonth,
      dateLabel,
      systemId: govId,
      headline: `${pName} impõe sanções comerciais!`,
      summary:
        'As tensões diplomáticas levaram a sanções que encarecem importações, reduzem exportações e afastam navios cargueiros do porto.',
      severity: 'critical',
    });
  }

  const dipFx = computeDiplomacyEffects(nextDiplomacy);
  const powerhouseCashBonus = state.progression.isDevelopedPowerhouse ? 24 : 0;
  const powerhouseTfpBonus = state.progression.isDevelopedPowerhouse ? 0.0007 : 0;
  const securityPenalty =
    state.urbanEffects.securityScore < 55
      ? (55 - state.urbanEffects.securityScore) * 0.14
      : 0;
  const elderlyPovertyPenalty =
    state.demographics.pensionStatus === 'private' && state.demographics.elderlyPovertyRisk > 30
      ? (state.demographics.elderlyPovertyRisk - 30) * 0.12
      : 0;

  const envModifiers: CityEnvironmentModifiers = {
    weather: nextWeather,
    foodBonus: dipFx.foodBonus,
    waterBonus: dipFx.waterBonus,
    energyBonus: dipFx.energyBonus,
    materialsBonus: dipFx.materialsBonus,
    treasuryDeltaM: dipFx.treasuryDeltaM + powerhouseCashBonus,
    supplyDelta: dipFx.supplyDelta,
    stabilityDelta: dipFx.stabilityDelta - elderlyPovertyPenalty,
    inflationDelta: dipFx.inflationDelta,
    fxRelief: dipFx.fxRelief,
    tfpMonthlyBonus: dipFx.tfpMonthlyBonus + powerhouseTfpBonus,
    skilledEfficiency: state.demographics.skilledEfficiency,
    pollutionHappinessPenalty: state.urbanEffects.pollutionHappinessPenalty,
    securityStabilityPenalty: securityPenalty,
    pensionCashDeltaM: state.demographics.pensionBalanceM,
    extraFoodDemand: state.demographics.pensionResourceLoad.food,
    extraWaterDemand: state.demographics.pensionResourceLoad.water,
    extraEnergyDemand: state.demographics.pensionResourceLoad.energy,
    rentStress: state.urbanEffects.rentIndex >= 138,
    populationPeopleOverride: state.demographics.totalPopulation,
  };

  // Avança a economia do City Builder 20x20 (evolução orgânica de zonas, caixa/recursos e periferia dinâmica)
  const cityStepped = stepCityEconomyMonth(
    state.city,
    config,
    govId ?? state.activeSystemIds[0],
    govPrevSnap,
    nextMonth,
    envModifiers
  );
  let nextCity = cityStepped.city;
  if (cityStepped.autoUpgrades.length > 0 && govId) {
    const lv3 = cityStepped.autoUpgrades.find((u) => u.newLevel === 3);
    if (lv3) {
      newNewsItems.unshift({
        id: `city-lv3-${lv3.x}-${lv3.z}-${nextMonth}`,
        month: nextMonth,
        dateLabel,
        systemId: govId,
        headline: `Iniciativa privada ergue torre Nível 3 (${lv3.name})`,
        summary: `Investidores ampliaram o lote (${lv3.x + 1}, ${lv3.z + 1}) aproveitando a demanda e a infraestrutura urbana.`,
        severity: 'positive',
      });
      lastCelebrationEvent = {
        id: `celeb-lv3-${lv3.x}-${lv3.z}-${nextMonth}`,
        kind: 'upgrade',
        tileX: lv3.x,
        tileZ: lv3.z,
        label: `${lv3.name} evoluiu para Nível 3`,
        month: nextMonth,
      };
    }
  }

  for (const sysId of state.activeSystemIds) {
    const entry = state.systems[sysId];
    const prevSnapshot = entry.history[entry.history.length - 1];
    const stepped = stepSingleSystem(
      sysId,
      entry.internal,
      prevSnapshot,
      config,
      nextMonth,
      combinedShocks,
      sysId === govId ? nextMegaprojects : [],
      sysId === govId ? nextCity.metrics : null
    );

    nextSystems[sysId] = {
      history: [...entry.history, stepped.snapshot],
      internal: stepped.internal,
    };

    const generated = generateMonthlyNews(stepped.snapshot, prevSnapshot, config, nextMilestones);
    for (const item of generated) {
      newNewsItems.unshift(item);
    }
  }

  // Aplica bônus imediatos e registra inaugurações de Megaprojetos
  if (govId && nextSystems[govId] && newlyCompletedSlots.length > 0) {
    const govEntry = nextSystems[govId];
    const lastHistIdx = govEntry.history.length - 1;
    const updatedSnap = { ...govEntry.history[lastHistIdx] };
    const updatedInternal = { ...govEntry.internal };

    for (const doneSlot of newlyCompletedSlots) {
      if (!doneSlot.projectType) continue;
      const def = MEGAPROJECT_BY_TYPE[doneSlot.projectType];
      if (doneSlot.projectType === 'hospital_complex') {
        updatedInternal.socialStability = clamp(updatedInternal.socialStability + 5, 4, 99);
        updatedSnap.socialStability = updatedInternal.socialStability;
      } else if (doneSlot.projectType === 'rail_logistics') {
        updatedInternal.supplyIndex = clamp(updatedInternal.supplyIndex + 5, 18, 100);
        updatedSnap.supplyIndex = updatedInternal.supplyIndex;
      }
      newNewsItems.unshift({
        id: `mega-done-${doneSlot.slotIndex}-${nextMonth}`,
        month: nextMonth,
        dateLabel,
        systemId: govId,
        headline: `Megaprojeto inaugurado: ${def.name}`,
        summary: `Obra no Lote ${doneSlot.slotIndex + 1} concluída em ${config.name}. ${def.description}`,
        severity: 'positive',
      });
      lastCelebrationEvent = {
        id: `celeb-mega-${doneSlot.slotIndex}-${nextMonth}`,
        kind: 'megaproject',
        slotIndex: doneSlot.slotIndex,
        label: def.name,
        month: nextMonth,
      };
    }

    const nextHist = [...govEntry.history];
    nextHist[lastHistIdx] = updatedSnap;
    nextSystems[govId] = { history: nextHist, internal: updatedInternal };
  }

  // Atualização de Capital Político, Missões, Game Over e Cartas de Dilema
  let politicalCapital = state.politicalCapital;
  let lastPcRegen = state.lastPcRegen;
  let missions = state.missions;
  let lowStabilityStreak = state.lowStabilityStreak;
  let gameOver: SimulationState['gameOver'] = state.gameOver;
  let pendingDilemma: SimulationState['pendingDilemma'] = state.pendingDilemma;
  let nextDilemmaMonth = state.nextDilemmaMonth;
  const usedDilemmaIds = [...state.usedDilemmaIds];

  if (govId && nextSystems[govId]) {
    const govHist = nextSystems[govId].history;
    const govSnap = govHist[govHist.length - 1];
    const govInit = govHist[0];

    // Regeneração mensal de +2 a +6 pontos de Capital Político conforme Aprovação Popular
    lastPcRegen = clamp(Math.round(2 + (govSnap.socialStability / 100) * 4), 2, 6);
    politicalCapital = clamp(politicalCapital + lastPcRegen, 0, 100);

    // Atualiza progresso das 3 missões e anuncia conquistas na Gazeta
    const prevCompletedIds = new Set(missions.filter((m) => m.completed).map((m) => m.id));
    missions = updateMissionsProgress(missions, govInit, govSnap);
    for (const m of missions) {
      if (m.completed && !prevCompletedIds.has(m.id)) {
        newNewsItems.unshift({
          id: `mission-done-${m.id}-${nextMonth}`,
          month: nextMonth,
          dateLabel,
          systemId: govId,
          headline: `Meta de mandato cumprida: ${m.title}`,
          summary: `${config.name} atingiu o objetivo estratégico no Mês ${nextMonth} (${dateLabel}).`,
          severity: 'positive',
        });
        lastCelebrationEvent = {
          id: `celeb-mission-${m.id}-${nextMonth}`,
          kind: 'mission',
          label: m.title,
          month: nextMonth,
        };
      }
    }

    // Condição de derrota (Colapso / Impeachment) se não estiver em modo observador
    lowStabilityStreak = govSnap.socialStability < 20 ? lowStabilityStreak + 1 : 0;
    if (!state.observerMode && !gameOver) {
      const collapse = evaluateGameOver(govSnap, lowStabilityStreak, config);
      if (collapse) {
        gameOver = collapse;
        newNewsItems.unshift({
          id: `collapse-${nextMonth}`,
          month: nextMonth,
          dateLabel,
          systemId: govId,
          headline: collapse.title,
          summary: collapse.diagnosis,
          severity: 'critical',
        });
      }
    }

    // Dispara Carta de Dilema a cada 4 a 6 meses quando governando ativamente
    if (
      !gameOver &&
      !state.observerMode &&
      nextMonth >= nextDilemmaMonth &&
      nextMonth < config.horizonMonths
    ) {
      const card = pickNextDilemma(
        usedDilemmaIds,
        govSnap.hasCurrency,
        nextMonth * 17 + Math.round(govSnap.gdpPerCapitaAnnual)
      );
      if (card) {
        pendingDilemma = card;
        usedDilemmaIds.push(card.id);
        nextDilemmaMonth = nextMonth + 4 + ((nextMonth + usedDilemmaIds.length) % 3); // 4, 5 ou 6 meses
      }
    }
    // Dispara Proposta ou Pressão Diplomática a cada 3 a 5 meses (sem colidir com Dilema no mesmo mês)
    if (
      !gameOver &&
      !pendingDilemma &&
      !state.observerMode &&
      nextMonth >= nextDiplomacy.nextEventMonth &&
      nextMonth < config.horizonMonths
    ) {
      const dipEvent = pickNextDiplomacyEvent(
        nextDiplomacy,
        nextCity,
        govSnap,
        govId,
        nextMonth * 29 + nextCity.metrics.totalBuildings * 7
      );
      if (dipEvent) {
        nextDiplomacy = {
          ...nextDiplomacy,
          pendingEvent: dipEvent,
          usedEventIds: [...nextDiplomacy.usedEventIds, dipEvent.id],
          nextEventMonth: nextMonth + 3 + (nextMonth % 3), // 3, 4 ou 5 meses
        };
      }
    }
  }

  // Avança Motor Demográfico Rigoroso, Mercado de Trabalho, Previdência e Efeitos Urbanos
  const activeGovKey = govId && nextSystems[govId] ? govId : state.activeSystemIds[0];
  const rawGovHist = nextSystems[activeGovKey].history;
  const rawGovSnap = rawGovHist[rawGovHist.length - 1];

  const demoStep = stepDemographicsMonth(
    state.demographics,
    state.urbanEffects,
    nextCity,
    rawGovSnap,
    config,
    activeGovKey,
    nextDiplomacy
  );
  const nextDemographics = demoStep.demographics;
  const nextUrbanEffects = demoStep.urbanEffects;

  // Sincroniza a taxa de desemprego exata (sobre PEA) no snapshot do sistema governado
  const syncedGovSnap: MonthlySnapshot = {
    ...rawGovSnap,
    unemploymentPct: nextDemographics.unemploymentRatePct,
  };
  const updatedGovHist = [...rawGovHist];
  updatedGovHist[updatedGovHist.length - 1] = syncedGovSnap;
  nextSystems[activeGovKey] = {
    history: updatedGovHist,
    internal: {
      ...nextSystems[activeGovKey].internal,
      unemploymentPct: nextDemographics.unemploymentRatePct,
    },
  };

  // Recomputa métricas da cidade com população e eficiência qualificada recém-calculadas
  nextCity = {
    ...nextCity,
    metrics: computeCityMetrics(nextCity.tiles, config, {
      ...envModifiers,
      skilledEfficiency: nextDemographics.skilledEfficiency,
      pollutionHappinessPenalty: nextUrbanEffects.pollutionHappinessPenalty,
      securityStabilityPenalty:
        nextUrbanEffects.securityScore < 55 ? (55 - nextUrbanEffects.securityScore) * 0.14 : 0,
      pensionCashDeltaM: nextDemographics.pensionBalanceM,
      extraFoodDemand: nextDemographics.pensionResourceLoad.food,
      extraWaterDemand: nextDemographics.pensionResourceLoad.water,
      extraEnergyDemand: nextDemographics.pensionResourceLoad.energy,
      populationPeopleOverride: nextDemographics.totalPopulation,
    }),
  };

  // Avalia progressão de estágio da cidade (Vilarejo -> Expansão -> Polo -> Metrópole -> Desenvolvida)
  const progEval = evaluateCityProgression(
    state.progression,
    nextDemographics,
    nextCity,
    syncedGovSnap,
    nextMonth
  );
  const nextProgression = progEval.progression;
  if (progEval.leveledUp) {
    const stageDef = STAGE_BY_ID[nextProgression.stageId];
    newNewsItems.unshift({
      id: `city-stage-${nextProgression.stageId}-${nextMonth}`,
      month: nextMonth,
      dateLabel,
      systemId: activeGovKey,
      headline: `Evolução Urbana: ${config.name} agora é ${stageDef.name}!`,
      summary: `${stageDef.unlockSummary}.`,
      severity: 'positive',
    });
    lastCelebrationEvent = {
      id: `celeb-stage-${nextProgression.stageId}-${nextMonth}`,
      kind: 'stage',
      label: `Novo estágio: ${stageDef.name}! ${stageDef.unlockSummary}`,
      month: nextMonth,
    };
  }

  // Notícia pontual quando ocorre fuga de cérebros relevante
  if (
    nextDemographics.lastFlow.brainDrain >= 8 &&
    nextDemographics.brainDrainTargetName &&
    nextMonth % 3 === 0
  ) {
    newNewsItems.unshift({
      id: `brain-drain-${nextMonth}`,
      month: nextMonth,
      dateLabel,
      systemId: activeGovKey,
      headline: `Fuga de cérebros para ${nextDemographics.brainDrainTargetName}`,
      summary: `${nextDemographics.lastFlow.brainDrain} profissionais qualificados emigraram este mês. Crie vagas qualificadas (Parque Tech, Hospitais, Comércio avançado) e melhore estabilidade.`,
      severity: 'warning',
    });
  }

  const newVoice = generateStreetVoiceMessage(
    nextCity,
    syncedGovSnap,
    nextDiplomacy,
    nextWeather,
    nextMonth,
    state.streetVoices.length,
    nextDemographics,
    nextUrbanEffects,
    nextProgression
  );
  const nextStreetVoices = [newVoice, ...state.streetVoices].slice(0, 12);

  const nextTransition =
    state.activeTransition && state.activeTransition.monthsRemaining > 1
      ? {
          ...state.activeTransition,
          monthsRemaining: state.activeTransition.monthsRemaining - 1,
        }
      : null;

  return {
    ...state,
    currentMonth: nextMonth,
    systems: nextSystems,
    news: newNewsItems.slice(0, 120),
    triggeredMilestones: nextMilestones,
    politicalCapital,
    lastPcRegen,
    missions,
    lowStabilityStreak,
    gameOver,
    pendingDilemma,
    usedDilemmaIds,
    nextDilemmaMonth,
    megaprojects: nextMegaprojects,
    city: nextCity,
    lastCelebrationEvent,
    activeTransition: nextTransition,
    diplomacy: nextDiplomacy,
    weather: nextWeather,
    demographics: nextDemographics,
    urbanEffects: nextUrbanEffects,
    progression: nextProgression,
    streetVoices: nextStreetVoices,
  };
}

export function applyGovernmentAction(
  state: SimulationState,
  config: CountryConfig,
  costPc: number,
  description: string,
  immediateEffects?: {
    debtDeltaPct?: number;
    stabilityDelta?: number;
  }
): SimulationState {
  if (state.politicalCapital < costPc) {
    return state;
  }

  const nextSystems = { ...state.systems };
  const govId = state.governedSystemId;
  if (govId && nextSystems[govId] && immediateEffects) {
    const entry = nextSystems[govId];
    const nextInternal = { ...entry.internal };
    const nextHistory = [...entry.history];
    const lastSnap = { ...nextHistory[nextHistory.length - 1] };

    if (typeof immediateEffects.debtDeltaPct === 'number' && lastSnap.hasCurrency) {
      nextInternal.debtToGdpPct = clamp(
        nextInternal.debtToGdpPct + immediateEffects.debtDeltaPct,
        0,
        260
      );
      lastSnap.debtToGdpPct = nextInternal.debtToGdpPct;
    }
    if (typeof immediateEffects.stabilityDelta === 'number') {
      nextInternal.socialStability = clamp(
        nextInternal.socialStability + immediateEffects.stabilityDelta,
        4,
        99
      );
      lastSnap.socialStability = nextInternal.socialStability;
    }

    nextHistory[nextHistory.length - 1] = lastSnap;
    nextSystems[govId] = { history: nextHistory, internal: nextInternal };
  }

  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const item = generatePolicyChangeNews(config, state.currentMonth, dateLabel, `${description} (-${costPc} CP)`);

  return {
    ...state,
    systems: nextSystems,
    politicalCapital: clamp(state.politicalCapital - costPc, 0, 100),
    news: [item, ...state.news].slice(0, 120),
  };
}

export function resolveDilemmaChoice(
  state: SimulationState,
  config: CountryConfig,
  option: DilemmaOption
): SimulationState {
  const card = state.pendingDilemma;
  const govId = state.governedSystemId;
  if (!card || !govId || !state.systems[govId]) {
    return { ...state, pendingDilemma: null };
  }

  const nextSystems = { ...state.systems };
  const entry = nextSystems[govId];
  const nextInternal: SystemInternalState = {
    ...entry.internal,
    activeDilemmaEffects: [...entry.internal.activeDilemmaEffects],
  };
  const nextHistory = [...entry.history];
  const lastSnap = { ...nextHistory[nextHistory.length - 1] };

  const imm = option.immediate;
  if (typeof imm.debtDeltaPct === 'number' && lastSnap.hasCurrency) {
    nextInternal.debtToGdpPct = clamp(nextInternal.debtToGdpPct + imm.debtDeltaPct, 0, 260);
    lastSnap.debtToGdpPct = nextInternal.debtToGdpPct;
  }
  if (typeof imm.gdpShockPct === 'number') {
    const mult = clamp(1 + imm.gdpShockPct / 100, 0.85, 1.15);
    nextInternal.tfpA = Math.max(nextInternal.tfpA0 * 0.35, nextInternal.tfpA * mult);
    lastSnap.gdpPerCapitaAnnual = Math.max(1000, lastSnap.gdpPerCapitaAnnual * mult);
    lastSnap.gdpTotalBillions = (lastSnap.gdpPerCapitaAnnual * clamp(config.populationMillions, 1, 300)) / 1000;
    lastSnap.innovationIndex = clamp((nextInternal.tfpA / Math.max(1e-9, nextInternal.tfpA0)) * 100, 30, 320);
  }
  if (typeof imm.inflationDeltaPp === 'number' && lastSnap.hasCurrency) {
    nextInternal.inflationAnnualPct = clamp(
      nextInternal.inflationAnnualPct + imm.inflationDeltaPp,
      -2,
      95
    );
    lastSnap.inflationAnnualPct = nextInternal.inflationAnnualPct;
  }
  if (typeof imm.giniDelta === 'number') {
    nextInternal.gini = clamp(nextInternal.gini + imm.giniDelta, 0.14, 0.76);
    lastSnap.gini = nextInternal.gini;
    const dist = computeLogNormalDistribution(
      lastSnap.meanMonthlyIncome,
      lastSnap.gini,
      config.povertyLineMonthly
    );
    lastSnap.medianMonthlyIncome = dist.medianMonthlyIncome;
    lastSnap.povertyRatePct = dist.povertyRatePct;
  }
  if (typeof imm.stabilityDelta === 'number') {
    nextInternal.socialStability = clamp(nextInternal.socialStability + imm.stabilityDelta, 4, 99);
    lastSnap.socialStability = nextInternal.socialStability;
  }
  if (typeof imm.supplyDelta === 'number') {
    nextInternal.supplyIndex = clamp(nextInternal.supplyIndex + imm.supplyDelta, 18, 100);
    lastSnap.supplyIndex = nextInternal.supplyIndex;
  }

  if (option.longTerm) {
    nextInternal.activeDilemmaEffects.push({
      id: `dilemma-${card.id}-${option.id}-${state.currentMonth}`,
      ...option.longTerm,
    });
  }

  nextHistory[nextHistory.length - 1] = lastSnap;
  nextSystems[govId] = { history: nextHistory, internal: nextInternal };

  const nextPc = clamp(
    state.politicalCapital + safeNum(imm.politicalCapitalDelta ?? 0, 0),
    0,
    100
  );

  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const headlineItem = {
    id: `dilemma-res-${card.id}-${state.currentMonth}`,
    month: state.currentMonth,
    dateLabel,
    systemId: govId,
    headline: `Decisão em crise: ${card.title}`,
    summary: `Governo optou por "${option.title}". ${option.description}`,
    severity: 'neutral' as const,
  };

  return {
    ...state,
    systems: nextSystems,
    politicalCapital: nextPc,
    pendingDilemma: null,
    news: [headlineItem, ...state.news].slice(0, 120),
  };
}

export function toggleObserverMode(state: SimulationState, enabled: boolean): SimulationState {
  return {
    ...state,
    observerMode: enabled,
    pendingDilemma: enabled ? null : state.pendingDilemma,
  };
}

export function injectLiveShock(
  state: SimulationState,
  config: CountryConfig,
  type: ShockType,
  durationMonths: number,
  intensity = 1.0
): SimulationState {
  const startMonth = state.currentMonth + 1;
  const endMonth = startMonth + Math.max(1, durationMonths) - 1;
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const newShock: ActiveLiveShock = {
    id: `live-${type}-${Date.now()}`,
    type,
    startMonth,
    endMonth,
    intensity: clamp(intensity, 0.5, 2.0),
  };

  return {
    ...state,
    liveShocks: [...state.liveShocks, newShock],
    news: [
      generateShockNews(type, config, state.currentMonth, dateLabel, false),
      ...state.news,
    ].slice(0, 120),
  };
}

export function recordSandboxPolicyChange(
  state: SimulationState,
  config: CountryConfig,
  description: string
): SimulationState {
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const item = generatePolicyChangeNews(config, state.currentMonth, dateLabel, description);
  return {
    ...state,
    news: [item, ...state.news].slice(0, 120),
  };
}

export function startMegaprojectConstruction(
  state: SimulationState,
  config: CountryConfig,
  slotIndex: number,
  projectType: MegaprojectType
): SimulationState {
  const slot = state.megaprojects[slotIndex];
  const govId = state.governedSystemId;
  if (!slot || slot.status !== 'empty' || !govId || !state.systems[govId]) {
    return state;
  }

  const def = MEGAPROJECT_BY_TYPE[projectType];
  const entry = state.systems[govId];
  const nextInternal = { ...entry.internal };
  const nextHistory = [...entry.history];
  const lastSnap = { ...nextHistory[nextHistory.length - 1] };

  const costDisplay = computeMegaprojectCost(def, config, lastSnap);
  if (lastSnap.hasCurrency) {
    nextInternal.debtToGdpPct = clamp(nextInternal.debtToGdpPct + def.costGdpPct, 0, 260);
    lastSnap.debtToGdpPct = nextInternal.debtToGdpPct;
  } else {
    // Mobilização real de esforço produtivo em sistemas sem moeda
    nextInternal.supplyIndex = clamp(nextInternal.supplyIndex - def.costGdpPct * 1.4, 20, 100);
    lastSnap.supplyIndex = nextInternal.supplyIndex;
  }

  nextHistory[nextHistory.length - 1] = lastSnap;
  const nextSystems = {
    ...state.systems,
    [govId]: { history: nextHistory, internal: nextInternal },
  };

  const nextMegaprojects = state.megaprojects.map((s) =>
    s.slotIndex === slotIndex
      ? {
          ...s,
          projectType,
          status: 'building' as const,
          startedMonth: state.currentMonth,
          completedMonth: null,
          monthsRemaining: def.buildMonths,
          totalBuildMonths: def.buildMonths,
          universityBoostRemainingMonths: 0,
        }
      : s
  );

  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const newsItem = {
    id: `mega-start-${slotIndex}-${projectType}-${state.currentMonth}`,
    month: state.currentMonth,
    dateLabel,
    systemId: govId,
    headline: `Obra iniciada: ${def.name} (Lote ${slotIndex + 1})`,
    summary: `Investimento de ${costDisplay.label} (${costDisplay.sublabel}). Conclusão prevista em ${def.buildMonths} meses.`,
    severity: 'neutral' as const,
  };

  return {
    ...state,
    systems: nextSystems,
    megaprojects: nextMegaprojects,
    news: [newsItem, ...state.news].slice(0, 120),
  };
}

// ============================================================================
// AÇÕES DO CITY BUILDER 3D (GRID 20×20)
// ============================================================================

export function setGovernedSystem(
  state: SimulationState,
  systemId: EconomicSystemId
): SimulationState {
  if (!state.systems[systemId] || state.governedSystemId === systemId) {
    return state;
  }
  return {
    ...state,
    governedSystemId: systemId,
  };
}

/**
 * Switches the player's active economic regime mid-game while preserving the 20x20 city,
 * applying realistic 6-month transition effects (capital flight, price shock, or logistical adaptation).
 */
export function transitionCityRegime(
  state: SimulationState,
  config: CountryConfig,
  targetSystemId: ComparativeSystemId
): SimulationState {
  const fromId = state.governedSystemId ?? state.activeSystemIds[0];
  if (fromId === targetSystemId || !state.systems[targetSystemId]) {
    return state;
  }

  const profile = getRegimeTransitionProfile(fromId, targetSystemId);
  const nextSystems = { ...state.systems };
  const targetEntry = nextSystems[targetSystemId];
  const nextInternal: SystemInternalState = {
    ...targetEntry.internal,
    activeDilemmaEffects: [
      ...targetEntry.internal.activeDilemmaEffects.filter((e) => !e.id.startsWith('regime-trans-')),
      {
        id: `regime-trans-${fromId}-${targetSystemId}-${state.currentMonth}`,
        ...profile.sixMonthEffect,
      },
    ],
  };

  const nextHistory = [...targetEntry.history];
  const lastSnap = { ...nextHistory[nextHistory.length - 1] };

  // Apply immediate transition impacts safely
  nextInternal.socialStability = clamp(
    nextInternal.socialStability + profile.immediate.stabilityDelta,
    6,
    99
  );
  lastSnap.socialStability = nextInternal.socialStability;

  nextInternal.supplyIndex = clamp(
    nextInternal.supplyIndex + profile.immediate.supplyDelta,
    20,
    100
  );
  lastSnap.supplyIndex = nextInternal.supplyIndex;

  nextInternal.gini = clamp(nextInternal.gini + profile.immediate.giniDelta, 0.14, 0.76);
  lastSnap.gini = nextInternal.gini;
  const dist = computeLogNormalDistribution(
    lastSnap.meanMonthlyIncome,
    lastSnap.gini,
    config.povertyLineMonthly
  );
  lastSnap.medianMonthlyIncome = dist.medianMonthlyIncome;
  lastSnap.povertyRatePct = dist.povertyRatePct;

  if (lastSnap.hasCurrency) {
    nextInternal.inflationAnnualPct = clamp(
      nextInternal.inflationAnnualPct + profile.immediate.inflationDeltaPp,
      -2,
      95
    );
    lastSnap.inflationAnnualPct = nextInternal.inflationAnnualPct;

    nextInternal.debtToGdpPct = clamp(
      nextInternal.debtToGdpPct + profile.immediate.debtDeltaPct,
      0,
      260
    );
    lastSnap.debtToGdpPct = nextInternal.debtToGdpPct;
  }

  nextHistory[nextHistory.length - 1] = lastSnap;
  nextSystems[targetSystemId] = { history: nextHistory, internal: nextInternal };

  // If moving into communism, ensure minimum physical starter buffer so player isn't immediately soft-locked
  const nextCity =
    targetSystemId === 'communism'
      ? {
          ...state.city,
          physicalResources: {
            materials: Math.max(140, state.city.physicalResources.materials),
            energy: Math.max(80, state.city.physicalResources.energy),
            water: Math.max(100, state.city.physicalResources.water),
            food: Math.max(120, state.city.physicalResources.food),
            labor: Math.max(100, state.city.physicalResources.labor),
          },
        }
      : {
          ...state.city,
          treasuryM: Math.max(350, state.city.treasuryM),
        };

  // Reação geopolítica imediata à troca de regime
  const dipPowers = {
    atlantic_fed: { ...state.diplomacy.powers.atlantic_fed, activeDeals: [...state.diplomacy.powers.atlantic_fed.activeDeals] },
    eastern_union: { ...state.diplomacy.powers.eastern_union, activeDeals: [...state.diplomacy.powers.eastern_union.activeDeals] },
    southern_league: { ...state.diplomacy.powers.southern_league, activeDeals: [...state.diplomacy.powers.southern_league.activeDeals] },
    global_fund: { ...state.diplomacy.powers.global_fund, activeDeals: [...state.diplomacy.powers.global_fund.activeDeals] },
  };
  if (targetSystemId === 'communism' || targetSystemId === 'socialism') {
    const drop = targetSystemId === 'communism' ? 24 : 15;
    dipPowers.atlantic_fed.relation = clamp(dipPowers.atlantic_fed.relation - drop, 0, 100);
    dipPowers.eastern_union.relation = clamp(dipPowers.eastern_union.relation + 14, 0, 100);
    if (dipPowers.atlantic_fed.relation < 34) {
      dipPowers.atlantic_fed.sanctioned = true;
      dipPowers.atlantic_fed.sanctionSeverity = targetSystemId === 'communism' ? 0.9 : 0.65;
      dipPowers.atlantic_fed.activeDeals = [];
    }
  } else if (targetSystemId === 'capitalism') {
    dipPowers.atlantic_fed.relation = clamp(dipPowers.atlantic_fed.relation + 16, 0, 100);
    dipPowers.eastern_union.relation = clamp(dipPowers.eastern_union.relation - 12, 0, 100);
    if (dipPowers.atlantic_fed.sanctioned && dipPowers.atlantic_fed.relation >= 44) {
      dipPowers.atlantic_fed.sanctioned = false;
      dipPowers.atlantic_fed.sanctionSeverity = 0;
    }
  } else if (targetSystemId === 'mixed') {
    dipPowers.atlantic_fed.relation = clamp(dipPowers.atlantic_fed.relation + 6, 0, 100);
    dipPowers.southern_league.relation = clamp(dipPowers.southern_league.relation + 6, 0, 100);
  }
  const nextDiplomacy = { ...state.diplomacy, powers: dipPowers };
  const dipFx = computeDiplomacyEffects(nextDiplomacy);

  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const transitionNews = {
    id: `regime-switch-${fromId}-${targetSystemId}-${state.currentMonth}-${Date.now()}`,
    month: state.currentMonth,
    dateLabel,
    systemId: targetSystemId,
    headline: profile.title,
    summary: `${profile.summary} Efeitos de adaptação ativos pelos próximos ${profile.durationMonths} meses.`,
    severity: 'warning' as const,
  };

  const nextPensionStatus =
    targetSystemId === 'communism'
      ? ('resource_load' as const)
      : targetSystemId === 'capitalism'
        ? ('private' as const)
        : state.demographics.dependencyRatio < 2.2
          ? ('deficit' as const)
          : state.demographics.dependencyRatio < 3.2
            ? ('warning' as const)
            : ('surplus' as const);

  const nextDemographics = {
    ...state.demographics,
    pensionStatus: nextPensionStatus,
  };

  return {
    ...state,
    governedSystemId: targetSystemId,
    systems: nextSystems,
    diplomacy: nextDiplomacy,
    demographics: nextDemographics,
    city: {
      ...nextCity,
      metrics: computeCityMetrics(nextCity.tiles, config, {
        weather: state.weather,
        ...dipFx,
        skilledEfficiency: nextDemographics.skilledEfficiency,
        populationPeopleOverride: nextDemographics.totalPopulation,
        pollutionHappinessPenalty: state.urbanEffects.pollutionHappinessPenalty,
        securityStabilityPenalty: Math.max(0, (68 - state.urbanEffects.securityScore) * 0.14),
        extraFoodDemand: nextDemographics.pensionResourceLoad.food,
        extraWaterDemand: nextDemographics.pensionResourceLoad.water,
        extraEnergyDemand: nextDemographics.pensionResourceLoad.energy,
      }),
    },
    activeTransition: {
      from: fromId,
      to: targetSystemId,
      monthsRemaining: profile.durationMonths,
      label: profile.sixMonthEffect.label,
    },
    news: [transitionNews, ...state.news].slice(0, 120),
  };
}

export function toggleSandboxUnlockAll(
  state: SimulationState,
  enabled: boolean
): SimulationState {
  return {
    ...state,
    sandboxUnlockAll: enabled,
  };
}

function refreshDemographicsOnGridChange(
  state: SimulationState,
  config: CountryConfig,
  nextTiles: SimulationState['city']['tiles']
): {
  demographics: SimulationState['demographics'];
  urbanEffects: SimulationState['urbanEffects'];
} {
  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const lastSnap = state.systems[govId].history[state.systems[govId].history.length - 1];
  const jobSummary = computeCityJobSummary(nextTiles);
  const d = state.demographics;
  const skilledShortageCount = Math.max(0, jobSummary.skilledJobsAvailable - d.skilledLaborSupply);
  const skilledCoverage =
    jobSummary.skilledJobsAvailable > 0
      ? Math.min(1, d.skilledLaborSupply / jobSummary.skilledJobsAvailable)
      : 1;
  const skilledEfficiency = Number(clamp(0.52 + 0.48 * skilledCoverage, 0.52, 1.0).toFixed(3));
  const nextDemo = {
    ...d,
    housingCapacityPeople: jobSummary.housingCapacityPeople,
    housingOccupancyPct: Math.round(
      (d.totalPopulation / Math.max(1, jobSummary.housingCapacityPeople)) * 100
    ),
    basicJobsAvailable: jobSummary.basicJobsAvailable,
    skilledJobsAvailable: jobSummary.skilledJobsAvailable,
    skilledShortageCount,
    skilledEfficiency,
    skilledShortageTiles:
      skilledShortageCount > 35 && skilledCoverage < 0.88 ? jobSummary.skilledCandidateTiles : [],
  };
  const nextUrban = computeUrbanSideEffects(nextTiles, nextDemo, lastSnap, config);
  return { demographics: nextDemo, urbanEffects: nextUrban };
}

export function placeCityBuilding(
  state: SimulationState,
  config: CountryConfig,
  x: number,
  z: number,
  buildingType: CityBuildingType
): SimulationState {
  const unlockInfo = getBuildingUnlockInfo(
    buildingType,
    state.progression,
    state.sandboxUnlockAll
  );
  if (!unlockInfo.unlocked) return state;

  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const hasCurrency = !(govId === 'communism' || (govId === 'sandbox' && !config.policies.hasCurrency));
  const check = validateTilePlacement(state.city, x, z, buildingType, hasCurrency);
  if (!check.canPlace) return state;

  const def = BUILDING_BY_TYPE[buildingType];
  if (!def) return state;

  const idx = tileIndex(x, z);
  const prevTile = state.city.tiles[idx];
  const nextTiles = [...state.city.tiles];
  nextTiles[idx] = {
    ...prevTile,
    x,
    z,
    building: buildingType,
    level: def.isPrivateZone ? 0 : 1,
    builtAtMonth: state.currentMonth,
    naturalProp: 'none',
  };

  let nextTreasury = state.city.treasuryM;
  const nextRes = { ...state.city.physicalResources };

  if (!hasCurrency) {
    nextRes.materials = Math.max(0, safeNum(nextRes.materials - def.resourceCost.materials, 0));
    nextRes.energy = Math.max(0, safeNum(nextRes.energy - def.resourceCost.energy, 0));
    nextRes.water = Math.max(0, safeNum(nextRes.water - def.resourceCost.water, 0));
    nextRes.food = Math.max(0, safeNum(nextRes.food - def.resourceCost.food, 0));
    nextRes.labor = Math.max(0, safeNum(nextRes.labor - def.resourceCost.labor, 0));
  } else {
    nextTreasury = Math.max(0, safeNum(nextTreasury - def.cashCostM, 0));
  }

  const refreshed = refreshDemographicsOnGridChange(state, config, nextTiles);
  const nextActionId = state.city.lastActionId + 1;
  const dipFx = computeDiplomacyEffects(state.diplomacy);
  const nextMetrics = computeCityMetrics(nextTiles, config, {
    weather: state.weather,
    ...dipFx,
    skilledEfficiency: refreshed.demographics.skilledEfficiency,
    pollutionHappinessPenalty: refreshed.urbanEffects.pollutionHappinessPenalty,
    extraFoodDemand: refreshed.demographics.pensionResourceLoad.food,
    extraWaterDemand: refreshed.demographics.pensionResourceLoad.water,
    extraEnergyDemand: refreshed.demographics.pensionResourceLoad.energy,
    populationPeopleOverride: refreshed.demographics.totalPopulation,
  });
  const nextCity = {
    ...state.city,
    tiles: nextTiles,
    treasuryM: nextTreasury,
    physicalResources: nextRes,
    metrics: nextMetrics,
    lastActionId: nextActionId,
    lastBuiltTile: { x, z, actionId: nextActionId },
  };

  const isMajorBuilding =
    buildingType === 'school' ||
    buildingType === 'hospital' ||
    buildingType === 'university' ||
    buildingType === 'tech_park' ||
    buildingType === 'port_bridge' ||
    buildingType === 'public_transit' ||
    buildingType === 'senior_center' ||
    buildingType === 'solar_plant' ||
    buildingType === 'wind_park' ||
    buildingType === 'state_factory';

  let nextNews = state.news;
  if (isMajorBuilding) {
    const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
    const costLabel = formatCostCompact(def, hasCurrency, config.currencySymbol);
    nextNews = [
      {
        id: `city-build-${buildingType}-${x}-${z}-${nextActionId}`,
        month: state.currentMonth,
        dateLabel,
        systemId: govId,
        headline: `Nova obra concluída: ${def.name}`,
        summary: `Implantada no lote (${x + 1}, ${z + 1}) por ${costLabel}. ${def.impactBadges.join(' · ')}.`,
        severity: 'positive' as const,
      },
      ...state.news,
    ].slice(0, 120);
  }

  return {
    ...state,
    city: nextCity,
    demographics: refreshed.demographics,
    urbanEffects: refreshed.urbanEffects,
    news: nextNews,
  };
}

export function upgradeCityBuilding(
  state: SimulationState,
  config: CountryConfig,
  x: number,
  z: number
): SimulationState {
  if (!isValidGridCoord(x, z)) return state;
  const idx = tileIndex(x, z);
  const tile = state.city.tiles[idx];
  if (!tile || !tile.building) return state;

  const def = BUILDING_BY_TYPE[tile.building];
  if (!def || tile.level >= def.maxLevel) return state;

  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const hasCurrency = !(govId === 'communism' || (govId === 'sandbox' && !config.policies.hasCurrency));
  const costMult = tile.level === 0 ? 1.0 : tile.level === 1 ? 1.35 : 1.75;

  if (!canAffordBuilding(state.city, def, hasCurrency, costMult).ok) {
    return state;
  }

  let nextTreasury = state.city.treasuryM;
  const nextRes = { ...state.city.physicalResources };
  if (!hasCurrency) {
    nextRes.materials = Math.max(0, safeNum(nextRes.materials - Math.round(def.resourceCost.materials * costMult), 0));
    nextRes.energy = Math.max(0, safeNum(nextRes.energy - Math.round(def.resourceCost.energy * costMult), 0));
    nextRes.water = Math.max(0, safeNum(nextRes.water - Math.round(def.resourceCost.water * costMult), 0));
    nextRes.food = Math.max(0, safeNum(nextRes.food - Math.round(def.resourceCost.food * costMult), 0));
    nextRes.labor = Math.max(0, safeNum(nextRes.labor - Math.round(def.resourceCost.labor * costMult), 0));
  } else {
    nextTreasury = Math.max(0, safeNum(nextTreasury - Math.round(def.cashCostM * costMult), 0));
  }

  const nextLevel = Math.min(def.maxLevel, tile.level + 1);
  const nextTiles = [...state.city.tiles];
  nextTiles[idx] = {
    ...tile,
    level: nextLevel,
    builtAtMonth: state.currentMonth,
  };

  const refreshed = refreshDemographicsOnGridChange(state, config, nextTiles);
  const nextActionId = state.city.lastActionId + 1;
  const dipFx = computeDiplomacyEffects(state.diplomacy);
  const nextMetrics = computeCityMetrics(nextTiles, config, {
    weather: state.weather,
    ...dipFx,
    skilledEfficiency: refreshed.demographics.skilledEfficiency,
    pollutionHappinessPenalty: refreshed.urbanEffects.pollutionHappinessPenalty,
    extraFoodDemand: refreshed.demographics.pensionResourceLoad.food,
    extraWaterDemand: refreshed.demographics.pensionResourceLoad.water,
    extraEnergyDemand: refreshed.demographics.pensionResourceLoad.energy,
    populationPeopleOverride: refreshed.demographics.totalPopulation,
  });
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);

  return {
    ...state,
    city: {
      ...state.city,
      tiles: nextTiles,
      treasuryM: nextTreasury,
      physicalResources: nextRes,
      metrics: nextMetrics,
      lastActionId: nextActionId,
      lastBuiltTile: { x, z, actionId: nextActionId },
    },
    demographics: refreshed.demographics,
    urbanEffects: refreshed.urbanEffects,
    lastCelebrationEvent: {
      id: `city-upgrade-${x}-${z}-${nextActionId}`,
      label: `${def.name} expandido para Nível ${nextLevel}`,
      month: state.currentMonth,
      kind: 'upgrade',
      tileX: x,
      tileZ: z,
    },
    news: [
      {
        id: `city-upg-news-${x}-${z}-${nextActionId}`,
        month: state.currentMonth,
        dateLabel,
        systemId: govId,
        headline: `Expansão urbana: ${def.name} Nv.${nextLevel}`,
        summary: `Modernização realizada no lote (${x + 1}, ${z + 1}), ampliando capacidade e produtividade local.`,
        severity: 'positive' as const,
      },
      ...state.news,
    ].slice(0, 120),
  };
}

export function demolishCityBuilding(
  state: SimulationState,
  config: CountryConfig,
  x: number,
  z: number
): SimulationState {
  if (!isValidGridCoord(x, z)) return state;
  const idx = tileIndex(x, z);
  const tile = state.city.tiles[idx];
  if (!tile || !tile.building) return state;

  if (tile.building === 'city_hall' || tile.building === 'starter_pier') {
    return state;
  }

  const def = BUILDING_BY_TYPE[tile.building];
  if (!def) return state;

  const removedType = tile.building;
  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const hasCurrency = !(govId === 'communism' || (govId === 'sandbox' && !config.policies.hasCurrency));

  let nextTreasury = state.city.treasuryM;
  const nextRes = { ...state.city.physicalResources };

  if (removedType !== 'shanty') {
    if (!hasCurrency) {
      nextRes.materials = safeNum(nextRes.materials + Math.round(def.resourceCost.materials * 0.25), nextRes.materials);
    } else {
      nextTreasury = safeNum(nextTreasury + Math.round(def.cashCostM * 0.25), nextTreasury);
    }
  }

  const nextTiles = [...state.city.tiles];
  nextTiles[idx] = {
    ...tile,
    building: null,
    level: 0,
    builtAtMonth: 0,
  };

  const refreshed = refreshDemographicsOnGridChange(state, config, nextTiles);
  const nextActionId = state.city.lastActionId + 1;
  const dipFx = computeDiplomacyEffects(state.diplomacy);
  const nextMetrics = computeCityMetrics(nextTiles, config, {
    weather: state.weather,
    ...dipFx,
    skilledEfficiency: refreshed.demographics.skilledEfficiency,
    pollutionHappinessPenalty: refreshed.urbanEffects.pollutionHappinessPenalty,
    extraFoodDemand: refreshed.demographics.pensionResourceLoad.food,
    extraWaterDemand: refreshed.demographics.pensionResourceLoad.water,
    extraEnergyDemand: refreshed.demographics.pensionResourceLoad.energy,
    populationPeopleOverride: refreshed.demographics.totalPopulation,
  });

  return {
    ...state,
    city: {
      ...state.city,
      tiles: nextTiles,
      treasuryM: nextTreasury,
      physicalResources: nextRes,
      metrics: nextMetrics,
      lastActionId: nextActionId,
      lastDemolishedTile: { x, z, building: removedType, actionId: nextActionId },
    },
    demographics: refreshed.demographics,
    urbanEffects: refreshed.urbanEffects,
  };
}

export function issueCityBond(
  state: SimulationState,
  config: CountryConfig
): SimulationState {
  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const entry = state.systems[govId];
  if (!entry) return state;

  const isResourceRegime = govId === 'communism' || (govId === 'sandbox' && !config.policies.hasCurrency);
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);

  if (isResourceRegime) {
    // Mobilização extraordinária de mutirão comunitário (+materiais e +trabalho)
    const nextRes = {
      ...state.city.physicalResources,
      materials: safeNum(state.city.physicalResources.materials + 120, 120),
      labor: safeNum(state.city.physicalResources.labor + 80, 80),
      energy: safeNum(state.city.physicalResources.energy + 40, 40),
      water: safeNum(state.city.physicalResources.water + 50, 50),
    };
    const nextInternal = {
      ...entry.internal,
      socialStability: clamp(entry.internal.socialStability - 3, 5, 100),
    };
    const nextHistory = [...entry.history];
    nextHistory[nextHistory.length - 1] = {
      ...nextHistory[nextHistory.length - 1],
      socialStability: nextInternal.socialStability,
    };
    return {
      ...state,
      systems: { ...state.systems, [govId]: { history: nextHistory, internal: nextInternal } },
      city: { ...state.city, physicalResources: nextRes },
      news: [
        {
          id: `city-mutirao-${state.currentMonth}-${Date.now()}`,
          month: state.currentMonth,
          dateLabel,
          systemId: govId,
          headline: 'Mutirão extraordinário mobiliza recursos físicos',
          summary: 'Força-tarefa comunitária eleva estoques de Materiais (+120), Trabalho (+80) e Energia (+40) ao custo de leve fadiga social (-3 estabilidade).',
          severity: 'neutral' as const,
        },
        ...state.news,
      ].slice(0, 120),
    };
  }

  const nextInternal = {
    ...entry.internal,
    debtToGdpPct: clamp(entry.internal.debtToGdpPct + 1.5, 0, 260),
  };
  const nextHistory = [...entry.history];
  nextHistory[nextHistory.length - 1] = {
    ...nextHistory[nextHistory.length - 1],
    debtToGdpPct: nextInternal.debtToGdpPct,
  };

  return {
    ...state,
    systems: { ...state.systems, [govId]: { history: nextHistory, internal: nextInternal } },
    city: {
      ...state.city,
      treasuryM: safeNum(state.city.treasuryM + 400, state.city.treasuryM),
    },
    news: [
      {
        id: `city-bond-${state.currentMonth}-${Date.now()}`,
        month: state.currentMonth,
        dateLabel,
        systemId: govId,
        headline: `Tesouro emite ${config.currencySymbol} 400M em títulos de infraestrutura`,
        summary: 'Recurso reforça imediatamente o caixa de obras da cidade em troca de +1,5 p.p. na Dívida/PIB.',
        severity: 'neutral' as const,
      },
      ...state.news,
    ].slice(0, 120),
  };
}

// ============================================================================
// AÇÕES DIPLOMÁTICAS E ACORDOS COMERCIAIS (MUNDO)
// ============================================================================

function rebuildCityWithEnv(state: SimulationState, config: CountryConfig, diplomacy: SimulationState['diplomacy']) {
  const dipFx = computeDiplomacyEffects(diplomacy);
  return {
    ...state.city,
    metrics: computeCityMetrics(state.city.tiles, config, {
      weather: state.weather,
      ...dipFx,
    }),
  };
}

export function resolveDiplomacyChoice(
  state: SimulationState,
  config: CountryConfig,
  option: DiplomacyOption
): SimulationState {
  const ev = state.diplomacy.pendingEvent;
  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  if (!ev || !state.systems[govId]) {
    return {
      ...state,
      diplomacy: { ...state.diplomacy, pendingEvent: null },
    };
  }

  const powers = {
    atlantic_fed: { ...state.diplomacy.powers.atlantic_fed, activeDeals: [...state.diplomacy.powers.atlantic_fed.activeDeals] },
    eastern_union: { ...state.diplomacy.powers.eastern_union, activeDeals: [...state.diplomacy.powers.eastern_union.activeDeals] },
    southern_league: { ...state.diplomacy.powers.southern_league, activeDeals: [...state.diplomacy.powers.southern_league.activeDeals] },
    global_fund: { ...state.diplomacy.powers.global_fund, activeDeals: [...state.diplomacy.powers.global_fund.activeDeals] },
  };

  for (const [k, delta] of Object.entries(option.relationDeltas)) {
    const pid = k as ForeignPowerId;
    if (powers[pid] && typeof delta === 'number') {
      powers[pid].relation = clamp(powers[pid].relation + delta, 0, 100);
    }
  }

  const imm = option.immediate;
  if (imm.liftSanctionsFrom && powers[imm.liftSanctionsFrom]) {
    powers[imm.liftSanctionsFrom].sanctioned = false;
    powers[imm.liftSanctionsFrom].sanctionSeverity = 0;
  }
  if (imm.imposeSanctionsFrom && powers[imm.imposeSanctionsFrom]) {
    powers[imm.imposeSanctionsFrom].sanctioned = true;
    powers[imm.imposeSanctionsFrom].sanctionSeverity = 0.85;
    powers[imm.imposeSanctionsFrom].activeDeals = [];
  }
  if (imm.addDeal && powers[imm.addDeal.powerId]) {
    const targetP = powers[imm.addDeal.powerId];
    if (!targetP.activeDeals.includes(imm.addDeal.deal)) {
      targetP.activeDeals.push(imm.addDeal.deal);
    }
  }

  const nextDiplomacy = {
    ...state.diplomacy,
    powers,
    pendingEvent: null,
    lastEventHeadline: `${ev.title}: ${option.title}`,
  };

  // Apply immediate macro & city impacts
  const entry = state.systems[govId];
  const nextInternal: SystemInternalState = {
    ...entry.internal,
    activeDilemmaEffects: [...entry.internal.activeDilemmaEffects],
  };
  const nextHistory = [...entry.history];
  const lastSnap = { ...nextHistory[nextHistory.length - 1] };

  if (typeof imm.stabilityDelta === 'number') {
    nextInternal.socialStability = clamp(nextInternal.socialStability + imm.stabilityDelta, 4, 99);
    lastSnap.socialStability = nextInternal.socialStability;
  }
  if (typeof imm.supplyDelta === 'number') {
    nextInternal.supplyIndex = clamp(nextInternal.supplyIndex + imm.supplyDelta, 18, 100);
    lastSnap.supplyIndex = nextInternal.supplyIndex;
  }
  if (typeof imm.inflationDeltaPp === 'number' && lastSnap.hasCurrency) {
    nextInternal.inflationAnnualPct = clamp(
      nextInternal.inflationAnnualPct + imm.inflationDeltaPp,
      -2,
      95
    );
    lastSnap.inflationAnnualPct = nextInternal.inflationAnnualPct;
  }
  if (typeof imm.debtDeltaPct === 'number' && lastSnap.hasCurrency) {
    nextInternal.debtToGdpPct = clamp(nextInternal.debtToGdpPct + imm.debtDeltaPct, 0, 260);
    lastSnap.debtToGdpPct = nextInternal.debtToGdpPct;
  }
  if (option.longTerm) {
    nextInternal.activeDilemmaEffects.push({
      id: `dip-${ev.id}-${option.id}-${state.currentMonth}`,
      ...option.longTerm,
    });
  }
  nextHistory[nextHistory.length - 1] = lastSnap;

  const baseCity = rebuildCityWithEnv(state, config, nextDiplomacy);
  const nextCity = {
    ...baseCity,
    treasuryM: clamp(
      Number((baseCity.treasuryM + (imm.treasuryDeltaM ?? 0)).toFixed(1)),
      0,
      99999
    ),
    physicalResources: {
      materials: clamp(baseCity.physicalResources.materials + (imm.physicalMaterialsDelta ?? 0), 0, 9999),
      energy: clamp(baseCity.physicalResources.energy + (imm.physicalEnergyDelta ?? 0), 0, 9999),
      water: clamp(baseCity.physicalResources.water + (imm.physicalWaterDelta ?? 0), 0, 9999),
      food: clamp(baseCity.physicalResources.food + (imm.physicalFoodDelta ?? 0), 0, 9999),
      labor: baseCity.physicalResources.labor,
    },
  };

  const nextPc = clamp(state.politicalCapital + (imm.politicalCapitalDelta ?? 0), 0, 100);
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const voice = generateStreetVoiceMessage(
    nextCity,
    lastSnap,
    nextDiplomacy,
    state.weather,
    state.currentMonth,
    state.streetVoices.length + 1
  );

  return {
    ...state,
    systems: { ...state.systems, [govId]: { history: nextHistory, internal: nextInternal } },
    city: nextCity,
    diplomacy: nextDiplomacy,
    politicalCapital: nextPc,
    streetVoices: [voice, ...state.streetVoices].slice(0, 12),
    news: [
      {
        id: `dip-res-${ev.id}-${state.currentMonth}`,
        month: state.currentMonth,
        dateLabel,
        systemId: govId,
        headline: `Diplomacia: ${ev.title}`,
        summary: `Decisão: "${option.title}". ${option.description}`,
        severity: imm.imposeSanctionsFrom ? ('critical' as const) : ('positive' as const),
      },
      ...state.news,
    ].slice(0, 120),
  };
}

export function toggleTradeDeal(
  state: SimulationState,
  config: CountryConfig,
  powerId: ForeignPowerId,
  deal: TradeDealType
): SimulationState {
  const power = state.diplomacy.powers[powerId];
  const def = TRADE_DEAL_CATALOG[deal];
  if (!power || !def || !def.allowedPowers.includes(powerId)) return state;

  const isActive = power.activeDeals.includes(deal);
  if (!isActive && (power.sanctioned || power.relation < def.minRelation)) {
    return state;
  }

  const nextDeals = isActive
    ? power.activeDeals.filter((d) => d !== deal)
    : [...power.activeDeals, deal];

  const nextPower = {
    ...power,
    activeDeals: nextDeals,
    relation: clamp(power.relation + (isActive ? -4 : 5), 0, 100),
  };
  const nextDiplomacy = {
    ...state.diplomacy,
    powers: {
      ...state.diplomacy.powers,
      [powerId]: nextPower,
    },
  };

  const nextCity = rebuildCityWithEnv(state, config, nextDiplomacy);
  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const lastSnap = state.systems[govId].history[state.systems[govId].history.length - 1];
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);
  const voice = generateStreetVoiceMessage(
    nextCity,
    lastSnap,
    nextDiplomacy,
    state.weather,
    state.currentMonth,
    state.streetVoices.length + 2
  );

  return {
    ...state,
    diplomacy: nextDiplomacy,
    city: nextCity,
    streetVoices: [voice, ...state.streetVoices].slice(0, 12),
    news: [
      {
        id: `deal-${powerId}-${deal}-${state.currentMonth}-${Date.now()}`,
        month: state.currentMonth,
        dateLabel,
        systemId: govId,
        headline: isActive
          ? `Acordo encerrado: ${def.name} (${power.shortName})`
          : `Novo acordo assinado: ${def.name} com ${power.name}`,
        summary: isActive
          ? `A cidade cancelou o acordo de ${def.shortName.toLowerCase()} com ${power.name}.`
          : def.description,
        severity: isActive ? ('neutral' as const) : ('positive' as const),
      },
      ...state.news,
    ].slice(0, 120),
  };
}

export function negotiateLiftSanctions(
  state: SimulationState,
  config: CountryConfig,
  powerId: ForeignPowerId
): SimulationState {
  const power = state.diplomacy.powers[powerId];
  const costPc = 12;
  if (!power || !power.sanctioned || state.politicalCapital < costPc) {
    return state;
  }

  const nextPower = {
    ...power,
    sanctioned: false,
    sanctionSeverity: 0,
    relation: clamp(Math.max(50, power.relation + 22), 0, 100),
  };
  const nextDiplomacy = {
    ...state.diplomacy,
    powers: {
      ...state.diplomacy.powers,
      [powerId]: nextPower,
    },
  };

  const nextCity = rebuildCityWithEnv(state, config, nextDiplomacy);
  const govId = state.governedSystemId ?? state.activeSystemIds[0];
  const dateLabel = formatDateLabel(config.startYear, config.startMonth, state.currentMonth);

  return {
    ...state,
    diplomacy: nextDiplomacy,
    city: nextCity,
    politicalCapital: clamp(state.politicalCapital - costPc, 0, 100),
    news: [
      {
        id: `lift-sanction-${powerId}-${state.currentMonth}-${Date.now()}`,
        month: state.currentMonth,
        dateLabel,
        systemId: govId,
        headline: `Acordo diplomático encerra sanções de ${power.name}`,
        summary:
          'Após negociação (-12 CP), o bloqueio comercial foi suspenso e os navios cargueiros voltaram a operar normalmente no porto.',
        severity: 'positive' as const,
      },
      ...state.news,
    ].slice(0, 120),
  };
}



