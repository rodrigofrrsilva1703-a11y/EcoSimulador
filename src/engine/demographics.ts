import {
  CityBuildingType,
  CityEconomyState,
  CityTile,
  CountryConfig,
  DemographicMonthlyFlow,
  DemographicsState,
  DiplomacyState,
  EconomicSystemId,
  ForeignPowerId,
  MonthlySnapshot,
  PensionStatus,
  UrbanSideEffectsState,
} from '../types/economy';
import { clamp, safeNum } from './mathUtils';

// ============================================================================
// SCALING CONSTANTS & BUILDING CLASSIFICATIONS
// ============================================================================

/** 1 unit of building housing capacity = 40 inhabitants (starts at ~1,200 cap in Vilarejo, scales cleanly to 100,000+ in Cidade Desenvolvida). */
export const PEOPLE_PER_HOUSING_UNIT = 40;

/** 1 unit of building jobs = 25 actual jobs (pairs naturally 1:1 with ~62% PEA on 40 people/housing unit). */
export const JOBS_PER_JOB_UNIT = 25;

const MIN_POPULATION = 120;

const RESIDENTIAL_TYPES = new Set<CityBuildingType>([
  'zone_residential',
  'state_housing',
  'coop_village',
  'shanty',
]);

const POLLUTING_FACTORY_TYPES = new Set<CityBuildingType>([
  'zone_industrial',
  'state_factory',
  'comm_workshop',
]);

/** Fraction of a building's jobs that require skilled/qualified labor (0 = 100% basic, 1 = 100% skilled). */
export function getSkilledJobShare(type: CityBuildingType, level: number): number {
  switch (type) {
    case 'tech_park':
    case 'zone_tech':
      return 0.85;
    case 'university':
      return 0.82;
    case 'hospital':
      return 0.72;
    case 'school':
      return 0.68;
    case 'senior_center':
      return 0.55;
    case 'solar_plant':
    case 'wind_park':
      return level >= 2 ? 0.55 : 0.4;
    case 'zone_commercial':
      return level >= 3 ? 0.62 : level === 2 ? 0.42 : 0.14;
    case 'zone_industrial':
    case 'state_factory':
      return level >= 3 ? 0.55 : level === 2 ? 0.34 : 0.12;
    case 'comm_workshop':
      return level >= 2 ? 0.25 : 0.1;
    case 'police_court':
    case 'public_transit':
      return 0.45;
    case 'port_bridge':
      return 0.32;
    case 'city_hall':
      return 0.35;
    case 'water_station':
      return 0.3;
    case 'modern_farm':
    case 'agro_coop':
    case 'collective_farm':
    case 'dist_center':
    case 'starter_pier':
    case 'park':
    case 'zone_residential':
    case 'state_housing':
    case 'coop_village':
    case 'shanty':
    case 'road':
    default:
      return 0.05;
  }
}

export function isBuildingRequiringSkilledWorkforce(type: CityBuildingType, level: number): boolean {
  return getSkilledJobShare(type, level) >= 0.4;
}

function getLevelMult(level: number): number {
  if (level <= 0) return 0;
  if (level === 1) return 1.0;
  if (level === 2) return 1.85;
  return 3.0;
}

/** Lightweight job lookup table matching BUILDING_CATALOG to avoid circular imports with cityGrid.ts */
const BASE_JOB_UNITS: Record<CityBuildingType, number> = {
  city_hall: 28,
  starter_pier: 12,
  road: 0,
  park: 4,
  port_bridge: 48,
  public_transit: 22,
  solar_plant: 16,
  wind_park: 10,
  modern_farm: 24,
  water_station: 14,
  zone_residential: 4,
  zone_commercial: 38,
  zone_industrial: 46,
  zone_tech: 32,
  state_housing: 6,
  state_factory: 56,
  agro_coop: 28,
  dist_center: 34,
  coop_village: 8,
  comm_workshop: 48,
  collective_farm: 32,
  school: 24,
  hospital: 44,
  university: 40,
  police_court: 26,
  tech_park: 54,
  senior_center: 20,
  shanty: 2,
};

const BASE_HOUSING_UNITS: Record<CityBuildingType, number> = {
  city_hall: 30,
  starter_pier: 0,
  road: 0,
  park: 0,
  port_bridge: 0,
  public_transit: 0,
  solar_plant: 0,
  wind_park: 0,
  modern_farm: 6,
  water_station: 0,
  zone_residential: 42,
  zone_commercial: 4,
  zone_industrial: 0,
  zone_tech: 6,
  state_housing: 64,
  state_factory: 0,
  agro_coop: 10,
  dist_center: 0,
  coop_village: 58,
  comm_workshop: 0,
  collective_farm: 12,
  school: 0,
  hospital: 0,
  university: 10,
  police_court: 0,
  tech_park: 0,
  senior_center: 14,
  shanty: 14,
};

export interface JobGridSummary {
  basicJobsAvailable: number;
  skilledJobsAvailable: number;
  housingCapacityPeople: number;
  schoolCount: number;
  universityCount: number;
  hospitalCount: number;
  seniorCenterCount: number;
  policeCount: number;
  transitCount: number;
  skilledCandidateTiles: Array<{ x: number; z: number }>;
}

export function computeCityJobSummary(tiles: CityTile[]): JobGridSummary {
  let basicJobs = 0;
  let skilledJobs = 0;
  let housingCap = 0;
  let schoolCount = 0;
  let universityCount = 0;
  let hospitalCount = 0;
  let seniorCenterCount = 0;
  let policeCount = 0;
  let transitCount = 0;
  const skilledCandidateTiles: Array<{ x: number; z: number }> = [];

  for (const tile of tiles) {
    if (!tile.building || tile.level <= 0) continue;
    const mult = getLevelMult(tile.level);
    const totalTileJobs = (BASE_JOB_UNITS[tile.building] ?? 0) * mult * JOBS_PER_JOB_UNIT;
    const skilledShare = getSkilledJobShare(tile.building, tile.level);
    const tileSkilled = totalTileJobs * skilledShare;
    const tileBasic = totalTileJobs - tileSkilled;

    skilledJobs += tileSkilled;
    basicJobs += tileBasic;
    housingCap += (BASE_HOUSING_UNITS[tile.building] ?? 0) * mult * PEOPLE_PER_HOUSING_UNIT;

    if (tile.building === 'school') schoolCount += mult;
    if (tile.building === 'university') universityCount += mult;
    if (tile.building === 'hospital') hospitalCount += mult;
    if (tile.building === 'senior_center') seniorCenterCount += mult;
    if (tile.building === 'police_court') policeCount += mult;
    if (tile.building === 'public_transit') transitCount += mult;

    if (isBuildingRequiringSkilledWorkforce(tile.building, tile.level)) {
      skilledCandidateTiles.push({ x: tile.x, z: tile.z });
    }
  }

  return {
    basicJobsAvailable: Math.round(basicJobs),
    skilledJobsAvailable: Math.round(skilledJobs),
    housingCapacityPeople: Math.max(1200, Math.round(housingCap)),
    schoolCount,
    universityCount,
    hospitalCount,
    seniorCenterCount,
    policeCount,
    transitCount,
    skilledCandidateTiles,
  };
}

// ============================================================================
// URBAN SIDE-EFFECTS (POLLUTION RADIUS, RENT/COST OF LIVING, PUBLIC SECURITY)
// ============================================================================

export function computeUrbanSideEffects(
  tiles: CityTile[],
  demographics: Pick<DemographicsState, 'totalPopulation' | 'housingCapacityPeople' | 'unemploymentRatePct' | 'schoolingPct'>,
  snapshot: MonthlySnapshot,
  config: CountryConfig
): UrbanSideEffectsState {
  const factories: Array<{ x: number; z: number }> = [];
  const parks: Array<{ x: number; z: number }> = [];
  const residentials: Array<{ x: number; z: number; isShanty: boolean }> = [];
  let policeLevelSum = 0;
  let transitLevelSum = 0;

  for (const t of tiles) {
    if (!t.building || t.level <= 0) continue;
    if (POLLUTING_FACTORY_TYPES.has(t.building)) {
      factories.push({ x: t.x, z: t.z });
    } else if (t.building === 'park') {
      parks.push({ x: t.x, z: t.z });
    } else if (RESIDENTIAL_TYPES.has(t.building)) {
      residentials.push({ x: t.x, z: t.z, isShanty: t.building === 'shanty' });
    }
    if (t.building === 'police_court') policeLevelSum += getLevelMult(t.level);
    if (t.building === 'public_transit') transitLevelSum += getLevelMult(t.level);
  }

  // 1. Proximity Pollution: 2-tile Chebyshev/Manhattan radius around factories; adjacent park (dist <= 1) mitigates
  const pollutedResidentialTiles: Array<{ x: number; z: number }> = [];
  let mitigatedByParksCount = 0;

  for (const res of residentials) {
    const nearFactory = factories.some(
      (f) => Math.max(Math.abs(f.x - res.x), Math.abs(f.z - res.z)) <= 2
    );
    if (!nearFactory) continue;

    const nearPark = parks.some(
      (p) => Math.max(Math.abs(p.x - res.x), Math.abs(p.z - res.z)) <= 1
    );
    if (nearPark) {
      mitigatedByParksCount++;
    } else {
      pollutedResidentialTiles.push({ x: res.x, z: res.z });
    }
  }

  const pollutionHappinessPenalty = clamp(pollutedResidentialTiles.length * 1.4, 0, 14);

  // 2. Cost of Living & Rent Index (occupancy > 92% + rising GDP per capita pushes rent up)
  const occupancyRatio =
    demographics.housingCapacityPeople > 0
      ? demographics.totalPopulation / demographics.housingCapacityPeople
      : 1;
  const wealthFactor = clamp(
    (snapshot.gdpPerCapitaAnnual / Math.max(10000, config.initialGdpPerCapitaAnnual) - 1) * 28,
    -8,
    34
  );
  const overcrowdingBoost =
    occupancyRatio > 0.92 ? (occupancyRatio - 0.92) * 190 : (occupancyRatio - 0.78) * 18;
  const inflationBoost = snapshot.hasCurrency
    ? Math.max(0, (snapshot.inflationAnnualPct ?? 4) - 5) * 1.2
    : 0;
  const transitRelief = Math.min(10, transitLevelSum * 3.5);
  const rentIndex = Math.round(
    clamp(100 + overcrowdingBoost + Math.max(0, wealthFactor) + inflationBoost - transitRelief, 72, 220)
  );
  const rentPressure = clamp((rentIndex - 115) / 75, 0, 1);
  const costOfLivingLabel: UrbanSideEffectsState['costOfLivingLabel'] =
    rentIndex >= 152 ? 'Crítico' : rentIndex >= 128 ? 'Alto' : rentIndex >= 108 ? 'Moderado' : 'Baixo';

  // 3. Public Security (hurt by high unemployment + high poverty + shanties; helped by jobs, schools & police)
  const shantyCount = residentials.filter((r) => r.isShanty).length;
  const securityBudgetBonus = (config.policies.publicBudget.security - 15) * 0.35;
  const popScale = Math.max(1, demographics.totalPopulation / 6000);
  const policeCoverage = clamp((policeLevelSum * 24) / Math.sqrt(popScale), 0, 30);
  const schoolingBonus = clamp((demographics.schoolingPct - 40) * 0.22, -6, 14);
  const unemploymentDrag = Math.max(0, demographics.unemploymentRatePct - 6) * 1.85;
  const povertyDrag = Math.max(0, snapshot.povertyRatePct - 10) * 0.9;
  const shantyDrag = shantyCount * 1.8;

  const securityScore = Math.round(
    clamp(
      76 + policeCoverage + schoolingBonus + securityBudgetBonus - unemploymentDrag - povertyDrag - shantyDrag,
      12,
      98
    )
  );
  const securityLabel: UrbanSideEffectsState['securityLabel'] =
    securityScore >= 75 ? 'Segura' : securityScore >= 55 ? 'Estável' : securityScore >= 38 ? 'Alerta' : 'Crítica';

  const lowSecurityTiles: Array<{ x: number; z: number }> = [];
  if (securityScore < 50) {
    for (const res of residentials) {
      if (lowSecurityTiles.length >= 6) break;
      if (res.isShanty || (res.x + res.z) % 3 === 0) {
        lowSecurityTiles.push({ x: res.x, z: res.z });
      }
    }
  }

  // 4. Public Transit coverage
  const transitCoveragePct = Math.round(
    clamp((transitLevelSum * 34) / Math.max(1, Math.sqrt(demographics.totalPopulation / 3500)), 0, 100)
  );

  return {
    pollutedResidentialCount: pollutedResidentialTiles.length,
    pollutedResidentialTiles,
    mitigatedByParksCount,
    pollutionHappinessPenalty,
    rentIndex,
    costOfLivingLabel,
    rentPressure,
    securityScore,
    securityLabel,
    lowSecurityTiles,
    transitCoveragePct,
  };
}

// ============================================================================
// INITIAL DEMOGRAPHICS (MONTH 0 — STARTS AS VILAREJO INICIAL < 2.000 HAB.)
// ============================================================================

export function createInitialDemographics(
  tiles: CityTile[],
  config: CountryConfig,
  systemId: EconomicSystemId
): DemographicsState {
  const jobSummary = computeCityJobSummary(tiles);
  const totalPopulation = 960; // Vilarejo Inicial (~960 moradores)

  const students = 192; // 20%
  const retirees = 96; // 10%
  const pea = totalPopulation - students - retirees; // 672 (exact!)

  const initialSkilledSupply = Math.min(pea, Math.round(pea * 0.27)); // 181
  const employedSkilled = Math.min(initialSkilledSupply, jobSummary.skilledJobsAvailable);
  const employedBasic = Math.min(pea - employedSkilled, jobSummary.basicJobsAvailable);
  const employed = employedBasic + employedSkilled;
  const unemployed = pea - employed;

  const unemploymentRatePct = pea > 0 ? (unemployed / pea) * 100 : 0;
  const dependencyRatio = employed / Math.max(1, retirees);
  const skilledShortageCount = Math.max(0, jobSummary.skilledJobsAvailable - initialSkilledSupply);
  const skilledCoverage =
    jobSummary.skilledJobsAvailable > 0
      ? Math.min(1, initialSkilledSupply / jobSummary.skilledJobsAvailable)
      : 1;
  const skilledEfficiency = clamp(0.52 + 0.48 * skilledCoverage, 0.52, 1.0);

  const hasCurrency =
    systemId !== 'communism' && !(systemId === 'sandbox' && !config.policies.hasCurrency);
  const pensionStatus: PensionStatus = !hasCurrency
    ? 'resource_load'
    : systemId === 'capitalism'
      ? 'private'
      : 'surplus';

  return {
    totalPopulation,
    students,
    employed,
    employedBasic,
    employedSkilled,
    unemployed,
    retirees,
    pea,
    unemploymentRatePct: Number(unemploymentRatePct.toFixed(2)),
    dependencyRatio: Number(dependencyRatio.toFixed(2)),
    housingCapacityPeople: jobSummary.housingCapacityPeople,
    housingOccupancyPct: Math.round((totalPopulation / Math.max(1, jobSummary.housingCapacityPeople)) * 100),
    basicJobsAvailable: jobSummary.basicJobsAvailable,
    skilledJobsAvailable: jobSummary.skilledJobsAvailable,
    skilledLaborSupply: initialSkilledSupply,
    skilledShortageCount,
    skilledEfficiency: Number(skilledEfficiency.toFixed(3)),
    skilledShortageTiles: skilledShortageCount > 25 ? jobSummary.skilledCandidateTiles : [],
    schoolingPct: Math.round(clamp(config.humanCapitalIndex * 0.58, 28, 68)),
    lifeExpectancyYears: Number(clamp(68 + config.humanCapitalIndex * 0.08, 68, 78).toFixed(1)),
    pensionStatus,
    pensionBalanceM: pensionStatus === 'surplus' ? 2.4 : 0,
    pensionResourceLoad: !hasCurrency ? { food: 4, water: 4, energy: 2 } : { food: 0, water: 0, energy: 0 },
    elderlyPovertyRisk: systemId === 'capitalism' ? 18 : 8,
    brainDrainTargetId: null,
    brainDrainTargetName: null,
    lastFlow: {
      births: 0,
      deaths: 0,
      immigration: 0,
      emigration: 0,
      brainDrain: 0,
      netDelta: 0,
    },
  };
}

// ============================================================================
// MONTHLY DEMOGRAPHICS STEP (EXACT MATHEMATICAL IDENTITIES GUARANTEED)
// ============================================================================

export function stepDemographicsMonth(
  prev: DemographicsState,
  prevUrban: UrbanSideEffectsState,
  city: CityEconomyState,
  snapshot: MonthlySnapshot,
  config: CountryConfig,
  systemId: EconomicSystemId,
  diplomacy: DiplomacyState
): {
  demographics: DemographicsState;
  urbanEffects: UrbanSideEffectsState;
} {
  const jobSummary = computeCityJobSummary(city.tiles);
  const m = city.metrics;
  const prevPop = Math.max(MIN_POPULATION, Math.round(safeNum(prev.totalPopulation, 960)));

  const waterRatio = m.waterConsumed > 0 ? m.waterGenerated / m.waterConsumed : 1.2;
  const foodRatio = m.foodConsumed > 0 ? m.foodGenerated / m.foodConsumed : 1.2;
  const energyRatio = m.energyConsumed > 0 ? m.energyGenerated / m.energyConsumed : 1.2;
  const freeHousingPeople = Math.max(0, jobSummary.housingCapacityPeople - prevPop);
  const totalJobsAvailable = jobSummary.basicJobsAvailable + jobSummary.skilledJobsAvailable;
  const openJobs = Math.max(0, totalJobsAvailable - prev.employed);

  // 1. Longevity & Schooling Evolution
  const healthInfraScore = clamp(
    (jobSummary.hospitalCount * 16 + jobSummary.seniorCenterCount * 12) /
      Math.max(1, Math.sqrt(prevPop / 3500)) +
      (config.policies.publicBudget.health - 20) * 0.25,
    -6,
    24
  );
  const targetLifeExp = clamp(
    69 +
      healthInfraScore * 0.62 +
      (waterRatio >= 1 ? 2.5 : -4.5 * (1 - waterRatio)) +
      (foodRatio >= 1 ? 1.8 : -5.0 * (1 - foodRatio)) -
      prevUrban.pollutedResidentialCount * 0.25,
    64,
    87.5
  );
  const lifeExpectancyYears = Number(
    clamp(prev.lifeExpectancyYears * 0.92 + targetLifeExp * 0.08, 64, 87.5).toFixed(1)
  );

  // Schools raise literacy/graduation rate; Universities accelerate skilled labor supply
  const schoolDensity =
    (jobSummary.schoolCount * 18 + jobSummary.universityCount * 10) /
    Math.max(1, Math.sqrt(prevPop / 3200));
  const eduBudgetBoost = (config.policies.publicBudget.education - 20) * 0.35;
  const targetSchooling = clamp(32 + schoolDensity * 2.1 + eduBudgetBoost, 22, 99);
  const schoolingPct = Number(
    clamp(prev.schoolingPct * 0.88 + targetSchooling * 0.12, 18, 99).toFixed(1)
  );

  // 2. Natural Flow: Births & Deaths (integers >= 0)
  // Wealthier/high-rent cities have naturally lower birth rate; hospitals/water lower death rate
  const wealthBirthDamp = clamp(
    (snapshot.gdpPerCapitaAnnual / Math.max(10000, config.initialGdpPerCapitaAnnual) - 1) * 0.0005,
    0,
    0.0007
  );
  const rentBirthDamp = prevUrban.rentPressure * 0.00055;
  const monthlyBirthRate = clamp(
    0.00175 - wealthBirthDamp - rentBirthDamp + (foodRatio >= 0.95 ? 0.0002 : -0.0006),
    0.0005,
    0.0026
  );

  const crisisMortality =
    (waterRatio < 0.85 ? (0.85 - waterRatio) * 0.003 : 0) +
    (foodRatio < 0.85 ? (0.85 - foodRatio) * 0.0038 : 0) +
    prevUrban.pollutedResidentialCount * 0.00008;
  const longevityRelief = clamp((lifeExpectancyYears - 70) * 0.00004, -0.0003, 0.0005);
  const monthlyDeathRate = clamp(0.00085 - longevityRelief + crisisMortality, 0.00035, 0.0055);

  let births = Math.max(0, Math.round(prevPop * monthlyBirthRate));
  let deaths = Math.max(0, Math.round(prevPop * monthlyDeathRate));

  // 3. Migration Flow: Immigration & Exodus (integers >= 0)
  // Immigration responds strongly to open jobs + free housing + food/water + happiness + low rent
  const moodBonus = clamp((snapshot.socialStability - 42) / 55, 0, 1.2);
  const basicNeedsOk = waterRatio >= 0.88 && foodRatio >= 0.88 && energyRatio >= 0.8;
  const rentBrake = 1 - prevUrban.rentPressure * 0.55;
  const securityBrake = prevUrban.securityScore < 42 ? 0.45 : 1.0;

  // Pull from free housing & open jobs so a city grows dynamically from 960 -> 80,000+ when built up!
  const housingPull = freeHousingPeople * (basicNeedsOk ? 0.14 : 0.03);
  const jobPull = openJobs * (basicNeedsOk ? 0.16 : 0.04);
  const rawImmigration =
    (housingPull * 0.65 + jobPull * 0.55) *
    clamp(0.45 + moodBonus * 0.75, 0.2, 1.35) *
    rentBrake *
    securityBrake;
  // Cap monthly jump to ~14% of pop + 260 so growth feels organic and legible
  const immigration = Math.max(
    0,
    Math.round(Math.min(rawImmigration, Math.max(240, prevPop * 0.14 + 140)))
  );

  // Exodus rises with high unemployment, hunger/thirst, low security, or crushing rent
  const unemploymentPush = Math.max(0, prev.unemploymentRatePct - 10) * 0.0022;
  const hungerThirstPush =
    (waterRatio < 0.85 ? (0.85 - waterRatio) * 0.045 : 0) +
    (foodRatio < 0.85 ? (0.85 - foodRatio) * 0.05 : 0);
  const insecurityPush = Math.max(0, 48 - prevUrban.securityScore) * 0.00065;
  const rentPush = prevUrban.rentIndex > 142 ? (prevUrban.rentIndex - 142) * 0.00045 : 0;
  const baseExodusRate = clamp(
    unemploymentPush + hungerThirstPush + insecurityPush + rentPush,
    0,
    0.095
  );
  const baseExodus = Math.max(0, Math.round(prevPop * baseExodusRate));

  // 4. Brain Drain (Skilled workers leaving for prosperous foreign blocs when opportunities or stability lack)
  const skilledSurplus = Math.max(0, prev.skilledLaborSupply - jobSummary.skilledJobsAvailable);
  const skilledInstability =
    (snapshot.socialStability < 52 ? (52 - snapshot.socialStability) * 0.0012 : 0) +
    (snapshot.hasCurrency && (snapshot.inflationAnnualPct ?? 0) > 12 ? 0.012 : 0) +
    (prevUrban.securityScore < 45 ? 0.01 : 0);
  const brainDrainTriggered =
    prev.skilledLaborSupply >= 60 &&
    (skilledSurplus > prev.skilledLaborSupply * 0.14 || skilledInstability > 0.012);

  let brainDrain = 0;
  let brainDrainTargetId: ForeignPowerId | null = null;
  let brainDrainTargetName: string | null = null;

  if (brainDrainTriggered) {
    const rate = clamp(
      (skilledSurplus / Math.max(1, prev.skilledLaborSupply)) * 0.09 + skilledInstability,
      0.008,
      0.08
    );
    brainDrain = Math.max(1, Math.round(prev.skilledLaborSupply * rate));
    brainDrain = Math.min(brainDrain, Math.floor(prev.skilledLaborSupply * 0.12));

    // Pick destination bloc from Mundo (prefers Atlantic Federation or highest-relation prosperous bloc)
    const candidateIds: ForeignPowerId[] = ['atlantic_fed', 'eastern_union', 'southern_league'];
    let bestId: ForeignPowerId = 'atlantic_fed';
    let bestScore = -1;
    for (const pid of candidateIds) {
      const p = diplomacy.powers[pid];
      const allure = (pid === 'atlantic_fed' ? 22 : pid === 'eastern_union' ? 14 : 10) + p.relation * 0.5;
      if (allure > bestScore) {
        bestScore = allure;
        bestId = pid;
      }
    }
    brainDrainTargetId = bestId;
    brainDrainTargetName = diplomacy.powers[bestId].name;
  }

  let emigration = baseExodus + brainDrain;

  // Enforce MIN_POPULATION floor while keeping exact flow identity:
  // nextTotal === prevPop + births - deaths + immigration - emigration
  const projectedPop = prevPop + births - deaths + immigration - emigration;
  if (projectedPop < MIN_POPULATION) {
    let deficit = MIN_POPULATION - projectedPop;
    const trimEmig = Math.min(emigration, deficit);
    emigration -= trimEmig;
    deficit -= trimEmig;
    if (brainDrain > emigration) brainDrain = emigration;
    if (deficit > 0) {
      const trimDeaths = Math.min(deaths, deficit);
      deaths -= trimDeaths;
      deficit -= trimDeaths;
    }
    if (deficit > 0) {
      births += deficit;
    }
  }

  const netDelta = births - deaths + immigration - emigration;
  const totalPopulation = prevPop + netDelta;

  // 5. Exact 4-Group Partition: students + employed + unemployed + retirees === totalPopulation
  const retirementAge = clamp(safeNum(config.policies.retirementAge ?? 65, 65), 58, 70);
  const retirementAgeEffect = (65 - retirementAge) * 0.0045; // lower retirement age => more retirees

  // Retiree share grows gently with life expectancy and senior centers
  const prevRetireeShare = prev.retirees / Math.max(1, prevPop);
  const targetRetireeShare = clamp(
    0.095 +
      (lifeExpectancyYears - 68) * 0.0072 +
      (jobSummary.seniorCenterCount > 0 ? 0.01 : 0) +
      retirementAgeEffect -
      (immigration / Math.max(1, totalPopulation)) * 0.18,
    0.06,
    0.34
  );
  const retireeShare = clamp(prevRetireeShare * 0.88 + targetRetireeShare * 0.12, 0.06, 0.34);

  // Student share responds to birth rate & schools/universities
  const prevStudentShare = prev.students / Math.max(1, prevPop);
  const targetStudentShare = clamp(
    0.16 +
      (schoolingPct / 100) * 0.075 +
      (monthlyBirthRate - 0.0014) * 18 +
      (jobSummary.universityCount > 0 ? 0.015 : 0),
    0.11,
    0.29
  );
  const studentShare = clamp(prevStudentShare * 0.85 + targetStudentShare * 0.15, 0.11, 0.29);

  let students = Math.max(0, Math.round(totalPopulation * studentShare));
  let retirees = Math.max(0, Math.round(totalPopulation * retireeShare));
  if (students + retirees > totalPopulation) {
    const excess = students + retirees - totalPopulation;
    const cutRet = Math.min(retirees, Math.ceil(excess / 2));
    retirees -= cutRet;
    students = Math.max(0, students - (excess - cutRet));
  }

  const pea = totalPopulation - students - retirees; // Exact integer >= 0

  // 6. Basic vs. Skilled Workforce Pool
  // Monthly graduates from Schools & Universities + skilled share of new immigrants - retirements - brainDrain
  const schoolGraduates = Math.round(jobSummary.schoolCount * 28 * (schoolingPct / 100));
  const uniGraduates = Math.round(jobSummary.universityCount * 95);
  const skilledImmigrants = Math.round(immigration * clamp(0.16 + (schoolingPct / 100) * 0.28, 0.15, 0.5));
  const skilledRetirements = Math.round(prev.skilledLaborSupply * 0.006);
  const skilledNaturalBaseline = Math.round(pea * clamp(0.12 + (schoolingPct / 100) * 0.18, 0.12, 0.32));

  const rawSkilledPool = Math.round(
    prev.skilledLaborSupply +
      schoolGraduates +
      uniGraduates +
      skilledImmigrants -
      skilledRetirements -
      brainDrain
  );
  // Gentle convergence floor so small villages never collapse to 0 skilled talent unless drained
  const skilledLaborSupply = clamp(
    Math.round(rawSkilledPool * 0.92 + Math.max(rawSkilledPool, skilledNaturalBaseline) * 0.08),
    0,
    pea
  );

  // Fill skilled jobs first with skilled supply, then basic jobs with remaining PEA
  // Public transit improves labor matching slightly when open jobs exist
  const employedSkilled = Math.max(0, Math.min(skilledLaborSupply, jobSummary.skilledJobsAvailable));
  const remainingPea = Math.max(0, pea - employedSkilled);
  const employedBasic = Math.max(0, Math.min(remainingPea, jobSummary.basicJobsAvailable));
  const employed = employedBasic + employedSkilled;
  const unemployed = pea - employed; // Guaranteed exact: students + employed + unemployed + retirees === totalPopulation

  const unemploymentRatePct = pea > 0 ? (unemployed / pea) * 100 : 0;
  const dependencyRatio = employed / Math.max(1, retirees);

  // Skilled bottleneck & efficiency
  const skilledShortageCount = Math.max(0, jobSummary.skilledJobsAvailable - skilledLaborSupply);
  const skilledCoverage =
    jobSummary.skilledJobsAvailable > 0
      ? Math.min(1, skilledLaborSupply / jobSummary.skilledJobsAvailable)
      : 1;
  const skilledEfficiency = Number(clamp(0.52 + 0.48 * skilledCoverage, 0.52, 1.0).toFixed(3));
  const skilledShortageTiles =
    skilledShortageCount > 35 && skilledCoverage < 0.88 ? jobSummary.skilledCandidateTiles : [];

  // 7. Regime-Specific Pension & Social Protection Model
  const hasCurrency =
    systemId !== 'communism' && !(systemId === 'sandbox' && !config.policies.hasCurrency);
  const contribPct = clamp(safeNum(config.policies.pensionContributionPct ?? 14, 14), 6, 28);

  let pensionStatus: PensionStatus = 'surplus';
  let pensionBalanceM = 0;
  let pensionResourceLoad = { food: 0, water: 0, energy: 0 };
  let elderlyPovertyRisk = 10;

  if (!hasCurrency) {
    // Communism (no currency): retirees & students receive guaranteed goods without contributing labor hours
    pensionStatus = 'resource_load';
    const dependents = retirees + students;
    pensionResourceLoad = {
      food: Math.round(dependents / 95),
      water: Math.round(dependents / 100),
      energy: Math.round(dependents / 180),
    };
    elderlyPovertyRisk = clamp(
      (foodRatio < 0.9 ? (0.9 - foodRatio) * 65 : 0) + (waterRatio < 0.9 ? (0.9 - waterRatio) * 65 : 0),
      2,
      75
    );
  } else if (systemId === 'capitalism') {
    // Capitalism: predominantly private pensions — near-zero fiscal drain, but high inequality/unemployment hurts elderly & jobless
    pensionStatus = 'private';
    pensionBalanceM = 0;
    elderlyPovertyRisk = Math.round(
      clamp(
        10 +
          Math.max(0, snapshot.gini - 0.36) * 95 +
          Math.max(0, unemploymentRatePct - 6) * 1.9 -
          jobSummary.seniorCenterCount * 8,
        4,
        88
      )
    );
  } else {
    // Mixed & Socialism (and monetary Sandbox): public/mixed pay-as-you-go pension + unemployment insurance
    const scaleM = Math.max(0.4, totalPopulation / 6000);
    // Contributions come from employed workers; outlays go to retirees + unemployed insurance
    const contributionRevenueM =
      (employed / Math.max(1, totalPopulation)) * (contribPct / 14) * 9.5 * scaleM;
    const pensionOutlayM =
      (retirees / Math.max(1, totalPopulation)) * 31.0 * scaleM * (1 + (65 - retirementAge) * 0.03);
    const unemploymentInsuranceM =
      (unemployed / Math.max(1, totalPopulation)) * 18.0 * scaleM;

    const rawBal = contributionRevenueM - pensionOutlayM - unemploymentInsuranceM;
    pensionBalanceM = Number(clamp(rawBal, -28, 18).toFixed(1));

    if (pensionBalanceM >= 0.8 && dependencyRatio >= 2.8) {
      pensionStatus = 'surplus';
    } else if (pensionBalanceM >= -2.5 && dependencyRatio >= 2.0) {
      pensionStatus = 'warning';
    } else {
      pensionStatus = 'deficit';
    }

    elderlyPovertyRisk = Math.round(
      clamp(
        6 +
          (pensionStatus === 'deficit' ? 12 : 0) +
          Math.max(0, snapshot.povertyRatePct - 15) * 0.5 -
          jobSummary.seniorCenterCount * 6,
        3,
        65
      )
    );
  }

  const lastFlow: DemographicMonthlyFlow = {
    births,
    deaths,
    immigration,
    emigration,
    brainDrain,
    netDelta,
  };

  const nextDemographics: DemographicsState = {
    totalPopulation,
    students,
    employed,
    employedBasic,
    employedSkilled,
    unemployed,
    retirees,
    pea,
    unemploymentRatePct: Number(unemploymentRatePct.toFixed(2)),
    dependencyRatio: Number(dependencyRatio.toFixed(2)),
    housingCapacityPeople: jobSummary.housingCapacityPeople,
    housingOccupancyPct: Math.round(
      (totalPopulation / Math.max(1, jobSummary.housingCapacityPeople)) * 100
    ),
    basicJobsAvailable: jobSummary.basicJobsAvailable,
    skilledJobsAvailable: jobSummary.skilledJobsAvailable,
    skilledLaborSupply,
    skilledShortageCount,
    skilledEfficiency,
    skilledShortageTiles,
    schoolingPct,
    lifeExpectancyYears,
    pensionStatus,
    pensionBalanceM,
    pensionResourceLoad,
    elderlyPovertyRisk,
    brainDrainTargetId,
    brainDrainTargetName,
    lastFlow,
  };

  const nextUrban = computeUrbanSideEffects(city.tiles, nextDemographics, snapshot, config);

  return {
    demographics: nextDemographics,
    urbanEffects: nextUrban,
  };
}
