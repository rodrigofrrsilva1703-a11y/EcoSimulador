export type EconomicSystemId =
  | 'mixed'
  | 'capitalism'
  | 'socialism'
  | 'communism'
  | 'sandbox';

export type ComparativeSystemId = 'mixed' | 'capitalism' | 'socialism' | 'communism';

export type GameMode = 'comparative' | 'sandbox';

export type ShockType =
  | 'ai_boom'
  | 'drought_el_nino'
  | 'global_crisis'
  | 'resource_discovery'
  | 'general_strike'
  | 'tax_reform';

export interface SectorWeights {
  agro: number;
  industry: number;
  services: number;
  tech: number;
}

export interface PublicBudgetWeights {
  health: number; // %
  education: number; // %
  infrastructure: number; // %
  security: number; // %
}

export interface PolicyConfig {
  taxBurdenPct: number; // 0 - 90 (derivado/sincronizado dos 3 impostos)
  consumptionTaxPct: number; // 0 - 40
  incomeTaxPct: number; // 0 - 50
  corporateTaxPct: number; // 0 - 45
  publicBudget: PublicBudgetWeights; // soma 100%
  importTariffPct: number; // 0 - 40
  manualInterestOverridePct: number | null; // intervenção direta nos juros (quando moeda ativa)
  stateOwnershipPct: number; // 0 - 100
  priceControls: boolean;
  hasCurrency: boolean;
  universalBasicIncomePct: number; // 0 - 25 (% do PIB)
  tradeOpenness: number; // 0 - 100
  initialInterestRatePct: number; // 0 - 40 (% a.a.)
  initialDebtToGdpPct: number; // 0 - 200 (% do PIB)
  centralBankAutonomy: boolean;
  pensionContributionPct?: number; // 6 - 28 (% sobre folha em regimes públicos/mistos)
  retirementAge?: number; // 58 - 70 anos
}

export interface ScheduledShock {
  id: string;
  month: number;
  type: ShockType;
  durationMonths: number;
  intensity: number; // 0.5 - 2.0
}

export interface CountryConfig {
  id: string;
  name: string;
  flagColor: string;
  currencySymbol: string;
  currencyName: string;
  populationMillions: number; // 1 - 300
  initialGdpPerCapitaAnnual: number; // moeda/ano
  investmentRatePct: number; // 5 - 45 (% PIB)
  initialGini: number; // 0.15 - 0.70
  humanCapitalIndex: number; // 20 - 100
  institutionalEfficiency: number; // 0 - 100
  povertyLineMonthly: number; // moeda/mês
  initialInflationAnnualPct: number; // % a.a.
  initialExchangeRate: number; // moeda local / US$
  sectors: SectorWeights;
  policies: PolicyConfig;
  horizonMonths: number; // 24 - 120 (2 a 10 anos)
  startYear: number;
  startMonth: number; // 1 - 12
  scheduledShocks: ScheduledShock[];
}

export interface MonthlySnapshot {
  month: number;
  dateLabel: string;
  systemId: EconomicSystemId;
  gdpTotalBillions: number;
  gdpPerCapitaAnnual: number;
  gdpGrowthAnnualizedPct: number;
  capitalPerCapita: number;
  tfpA: number;
  meanMonthlyIncome: number;
  medianMonthlyIncome: number;
  gini: number;
  povertyRatePct: number;
  supplyIndex: number; // 0 - 100
  innovationIndex: number; // base 100
  socialStability: number; // 0 - 100
  inflationAnnualPct: number | null;
  interestRateAnnualPct: number | null;
  exchangeRate: number | null;
  debtToGdpPct: number | null;
  primaryBalancePct: number | null;
  hasCurrency: boolean;
  isPpcEquivalent: boolean;
  unemploymentPct: number;
  monopolyIndex: number; // 0 - 100
  bureaucracyDragPct: number; // 0 - 100
  activeShocks: ShockType[];
}

export interface ActiveDilemmaEffect {
  id: string;
  label: string;
  remainingMonths: number;
  tfpMonthlyDelta: number;
  inflationMonthlyDelta: number;
  giniMonthlyDelta: number;
  stabilityMonthlyDelta: number;
  supplyMonthlyDelta: number;
  investRateDeltaPct: number;
}

export interface SystemInternalState {
  capitalPerCapita: number;
  tfpA: number;
  tfpA0: number;
  humanCapitalH: number;
  laborUtilization: number;
  capitalUtilization: number;
  gini: number;
  inflationAnnualPct: number;
  inflationExpectationPct: number;
  interestRateAnnualPct: number;
  exchangeRate: number;
  debtToGdpPct: number;
  supplyIndex: number;
  socialStability: number;
  monopolyIndex: number;
  bureaucracyDragPct: number;
  bubblePressure: number;
  cyclePhase: number;
  potentialGdpPerCapita: number;
  lastGdpPerCapita: number;
  initialGdpPerCapita: number;
  baseIncomeShare: number;
  unemploymentPct: number;
  taxReformBoostMonths: number;
  dynamicInstitutionalEff: number;
  activeDilemmaEffects: ActiveDilemmaEffect[];
}

export interface NewsItem {
  id: string;
  month: number;
  dateLabel: string;
  systemId: EconomicSystemId | 'all';
  headline: string;
  summary: string;
  severity: 'positive' | 'neutral' | 'warning' | 'critical';
}

export interface ActiveLiveShock {
  id: string;
  type: ShockType;
  startMonth: number;
  endMonth: number;
  intensity: number;
}

export interface DilemmaImpactTag {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
}

export interface DilemmaOption {
  id: string;
  title: string;
  description: string;
  impactTags: DilemmaImpactTag[];
  immediate: {
    debtDeltaPct?: number; // pontos percentuais de Dívida/PIB
    gdpShockPct?: number; // % instantâneo na PTF
    inflationDeltaPp?: number; // p.p. na inflação anual
    giniDelta?: number; // delta direto no Gini
    stabilityDelta?: number; // delta na aprovação/estabilidade
    supplyDelta?: number; // delta no abastecimento
    politicalCapitalDelta?: number; // custo ou ganho imediato de CP
  };
  longTerm?: Omit<ActiveDilemmaEffect, 'id'>;
}

export interface DilemmaCard {
  id: string;
  category: string;
  title: string;
  context: string;
  requiresCurrency?: boolean;
  options: [DilemmaOption, DilemmaOption, DilemmaOption];
}

export type MissionKind =
  | 'poverty_below'
  | 'gdp_growth_pct'
  | 'stability_streak'
  | 'gini_reduction'
  | 'inflation_streak'
  | 'innovation_target'
  | 'supply_streak';

export interface MissionProgress {
  id: string;
  kind: MissionKind;
  title: string;
  description: string;
  targetValue: number;
  currentValue: number;
  progressPct: number; // 0 - 100
  completed: boolean;
  streakMonths?: number;
  requiredMonths?: number;
  unitLabel: string;
}

export interface GameOverInfo {
  reason: 'impeachment' | 'fiscal_hyperinflation';
  month: number;
  dateLabel: string;
  title: string;
  diagnosis: string;
  metricsAtCollapse: {
    stability: number;
    debtToGdpPct: number | null;
    inflationAnnualPct: number | null;
    povertyRatePct: number;
    gini: number;
  };
}

export type MegaprojectType =
  | 'solar_wind'
  | 'tech_park'
  | 'intl_port'
  | 'hospital_complex'
  | 'public_university'
  | 'rail_logistics';

export type DistrictId = 'financial' | 'industrial' | 'residential' | 'periphery';

export interface MegaprojectDefinition {
  type: MegaprojectType;
  name: string;
  shortName: string;
  description: string;
  buildMonths: number;
  costGdpPct: number; // % do PIB anual (ou esforço produtivo em sistemas sem moeda)
  accentColor: string;
  accentHex: number;
  effectsSummary: string[];
}

export interface MegaprojectSlotState {
  slotIndex: number; // 0..5
  projectType: MegaprojectType | null;
  status: 'empty' | 'building' | 'completed';
  startedMonth: number | null;
  completedMonth: number | null;
  monthsRemaining: number;
  totalBuildMonths: number;
  universityBoostRemainingMonths: number;
}

export interface CelebrationEvent {
  id: string;
  kind: 'mission' | 'megaproject' | 'upgrade' | 'stage';
  slotIndex?: number;
  tileX?: number;
  tileZ?: number;
  label: string;
  month: number;
}

export type CityBuildingType =
  | 'city_hall'
  | 'starter_pier'
  | 'road'
  | 'park'
  | 'port_bridge'
  | 'public_transit'
  | 'solar_plant'
  | 'wind_park'
  | 'modern_farm'
  | 'water_station'
  | 'zone_residential'
  | 'zone_commercial'
  | 'zone_industrial'
  | 'zone_tech'
  | 'state_housing'
  | 'state_factory'
  | 'agro_coop'
  | 'dist_center'
  | 'coop_village'
  | 'comm_workshop'
  | 'collective_farm'
  | 'school'
  | 'hospital'
  | 'university'
  | 'police_court'
  | 'tech_park'
  | 'senior_center'
  | 'shanty';

export type CityBuildTab = 'infra' | 'resources' | 'zones' | 'services';

export type CityToolMode =
  | { kind: 'inspect' }
  | { kind: 'demolish' }
  | { kind: 'build'; buildingType: CityBuildingType };

export type NaturalPropKind = 'none' | 'pine' | 'oak' | 'rock';

export interface PhysicalResources {
  materials: number;
  energy: number;
  water: number;
  food: number;
  labor: number;
}

export interface CityTile {
  x: number;
  z: number;
  building: CityBuildingType | null;
  level: number; // 0 = zona demarcada vazia (mercado), 1..3 = construído/evoluído
  builtAtMonth: number;
  naturalProp: NaturalPropKind;
  variant: number; // 0..3 seed visual determinística
}

export interface CityResourceMetrics {
  energyGenerated: number;
  energyConsumed: number;
  waterGenerated: number;
  waterConsumed: number;
  foodGenerated: number;
  foodConsumed: number;
  housingCapacity: number;
  populationUnits: number;
  jobsTotal: number;
  materialsProduced: number;
  laborAvailable: number;
  monthlyRevenueM: number; // em milhões na moeda do país
  monthlyUpkeepM: number;
  netCashFlowM: number;
  cityGdpBonusMonthly: number; // delta mensal de PTF
  citySupplyBonus: number;
  cityStabilityBonus: number;
  cityInnovationBonus: number;
  cityHumanCapitalBonus: number;
  cityFxRelief: number;
  cityInflationDelta: number;
  totalBuildings: number;
  shantyCount: number;
}

export interface CityEconomyState {
  gridSize: number; // 20
  tiles: CityTile[]; // 400 lotes
  treasuryM: number; // caixa disponível em milhões (ex: 1200 = 1,2 bi)
  physicalResources: PhysicalResources; // usado no Comunismo / sem moeda
  metrics: CityResourceMetrics;
  lastActionId: number;
  lastBuiltTile: { x: number; z: number; actionId: number } | null;
  lastDemolishedTile: { x: number; z: number; building: CityBuildingType; actionId: number } | null;
}

export interface SimulationState {
  mode: GameMode;
  currentMonth: number;
  systems: Record<EconomicSystemId, {
    history: MonthlySnapshot[];
    internal: SystemInternalState;
  }>;
  activeSystemIds: EconomicSystemId[];
  news: NewsItem[];
  liveShocks: ActiveLiveShock[];
  triggeredMilestones: Record<string, boolean>;
  // Camada ativa de governo e estratégia
  governedSystemId: EconomicSystemId | null;
  politicalCapital: number; // 0 - 100
  lastPcRegen: number;
  pendingDilemma: DilemmaCard | null;
  usedDilemmaIds: string[];
  nextDilemmaMonth: number;
  missions: MissionProgress[];
  lowStabilityStreak: number;
  gameOver: GameOverInfo | null;
  observerMode: boolean;
  // Camada 3D interativa (legado megaprojetos + City Builder 20x20)
  megaprojects: MegaprojectSlotState[];
  city: CityEconomyState;
  lastCelebrationEvent: CelebrationEvent | null;
  activeTransition: ActiveRegimeTransition | null;
  // Geopolítica, clima dinâmico e Voz das Ruas
  diplomacy: DiplomacyState;
  weather: WeatherState;
  streetVoices: StreetVoiceMessage[];
  // Demografia rigorosa, mercado de trabalho, previdência e estágios da cidade
  demographics: DemographicsState;
  urbanEffects: UrbanSideEffectsState;
  progression: CityProgressionState;
  sandboxUnlockAll: boolean;
}

export type PensionStatus = 'surplus' | 'warning' | 'deficit' | 'private' | 'resource_load';

export interface DemographicMonthlyFlow {
  births: number;
  deaths: number;
  immigration: number;
  emigration: number;
  brainDrain: number; // subconjunto de emigration (profissionais qualificados)
  netDelta: number; // identidade exata: births - deaths + immigration - emigration
}

export interface DemographicsState {
  totalPopulation: number; // identidade exata: students + employed + unemployed + retirees
  students: number;
  employed: number; // identidade exata: employedBasic + employedSkilled
  employedBasic: number;
  employedSkilled: number;
  unemployed: number;
  retirees: number;
  pea: number; // identidade exata: employed + unemployed
  unemploymentRatePct: number; // pea > 0 ? (unemployed / pea) * 100 : 0
  dependencyRatio: number; // employed / Math.max(1, retirees)
  housingCapacityPeople: number;
  housingOccupancyPct: number;
  basicJobsAvailable: number;
  skilledJobsAvailable: number;
  skilledLaborSupply: number;
  skilledShortageCount: number;
  skilledEfficiency: number; // 0.52..1.0
  skilledShortageTiles: Array<{ x: number; z: number }>;
  schoolingPct: number; // 0..100
  lifeExpectancyYears: number; // 65..88
  pensionStatus: PensionStatus;
  pensionBalanceM: number; // impacto mensal no caixa (+superávit / -déficit)
  pensionResourceLoad: { food: number; water: number; energy: number };
  elderlyPovertyRisk: number; // 0..100
  brainDrainTargetId: ForeignPowerId | null;
  brainDrainTargetName: string | null;
  lastFlow: DemographicMonthlyFlow;
}

export interface UrbanSideEffectsState {
  pollutedResidentialCount: number;
  pollutedResidentialTiles: Array<{ x: number; z: number }>;
  mitigatedByParksCount: number;
  pollutionHappinessPenalty: number;
  rentIndex: number; // 100 = base, >125 caro, >150 crítico
  costOfLivingLabel: 'Baixo' | 'Moderado' | 'Alto' | 'Crítico';
  rentPressure: number; // 0..1
  securityScore: number; // 0..100
  securityLabel: 'Segura' | 'Estável' | 'Alerta' | 'Crítica';
  lowSecurityTiles: Array<{ x: number; z: number }>;
  transitCoveragePct: number; // 0..100
}

export type CityStageId =
  | 'vilarejo'
  | 'expansao'
  | 'polo'
  | 'metropole'
  | 'desenvolvida';

export interface CityStageRequirement {
  id: string;
  label: string;
  currentLabel: string;
  targetLabel: string;
  met: boolean;
  progressPct: number;
}

export interface CityProgressionState {
  stageId: CityStageId;
  stageIndex: number; // 0..4
  stageName: string;
  stageSubtitle: string;
  nextStageId: CityStageId | null;
  nextStageName: string | null;
  overallProgressPct: number;
  requirements: CityStageRequirement[];
  isDevelopedPowerhouse: boolean;
  stageUpJustHappenedMonth: number | null;
}

export interface ActiveRegimeTransition {
  from: EconomicSystemId;
  to: EconomicSystemId;
  monthsRemaining: number;
  label: string;
}

export type ForeignPowerId =
  | 'atlantic_fed'
  | 'eastern_union'
  | 'southern_league'
  | 'global_fund';

export type TradeDealType =
  | 'import_food'
  | 'export_goods'
  | 'foreign_investment';

export interface ForeignPowerState {
  id: ForeignPowerId;
  name: string;
  shortName: string;
  blocLabel: string;
  accentColor: string;
  description: string;
  likesText: string;
  relation: number; // 0 a 100
  sanctioned: boolean;
  sanctionSeverity: number; // 0 a 1
  activeDeals: TradeDealType[];
}

export interface DiplomacyOption {
  id: string;
  title: string;
  description: string;
  previewTags: string[];
  relationDeltas: Partial<Record<ForeignPowerId, number>>;
  immediate: {
    treasuryDeltaM?: number;
    stabilityDelta?: number;
    supplyDelta?: number;
    inflationDeltaPp?: number;
    debtDeltaPct?: number;
    politicalCapitalDelta?: number;
    physicalFoodDelta?: number;
    physicalWaterDelta?: number;
    physicalEnergyDelta?: number;
    physicalMaterialsDelta?: number;
    liftSanctionsFrom?: ForeignPowerId;
    imposeSanctionsFrom?: ForeignPowerId;
    addDeal?: { powerId: ForeignPowerId; deal: TradeDealType };
  };
  longTerm?: Omit<ActiveDilemmaEffect, 'id'>;
}

export interface DiplomacyEvent {
  id: string;
  powerId: ForeignPowerId;
  title: string;
  badge: string;
  summary: string;
  options: DiplomacyOption[];
}

export interface DiplomacyState {
  powers: Record<ForeignPowerId, ForeignPowerState>;
  pendingEvent: DiplomacyEvent | null;
  usedEventIds: string[];
  nextEventMonth: number;
  lastEventHeadline: string | null;
}

export type WeatherKind = 'sunny' | 'rainy' | 'drought';

export interface WeatherState {
  kind: WeatherKind;
  monthsRemaining: number;
  label: string;
  effectSummary: string;
  solarMult: number;
  farmMult: number;
  waterMult: number;
}

export interface StreetVoiceMessage {
  id: string;
  citizenName: string;
  neighborhood: string;
  mood: 'happy' | 'neutral' | 'worried' | 'angry';
  text: string;
  month: number;
}

export interface SystemMeta {
  id: EconomicSystemId;
  name: string;
  shortName: string;
  subtitle: string;
  color: string;
  accentHex: number;
}

export interface ShockDefinition {
  type: ShockType;
  name: string;
  shortDescription: string;
  defaultDurationMonths: number;
  category: 'positive' | 'negative' | 'structural';
}
