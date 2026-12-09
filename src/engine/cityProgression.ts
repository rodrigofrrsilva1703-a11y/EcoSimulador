import {
  CityBuildingType,
  CityEconomyState,
  CityProgressionState,
  CityStageId,
  CityStageRequirement,
  DemographicsState,
  MonthlySnapshot,
} from '../types/economy';
import { clamp, formatNumberBR, formatPercentBR } from './mathUtils';

export interface CityStageDefinition {
  id: CityStageId;
  index: number;
  name: string;
  shortName: string;
  subtitle: string;
  minPopulation: number;
  unlockSummary: string;
}

export const CITY_STAGES: CityStageDefinition[] = [
  {
    id: 'vilarejo',
    index: 0,
    name: 'Vilarejo Inicial',
    shortName: 'Vilarejo',
    subtitle: 'Estradas, moradia básica, fazendas, água, energia solar e parques.',
    minPopulation: 0,
    unlockSummary: 'Estrutura inicial da cidade',
  },
  {
    id: 'expansao',
    index: 1,
    name: 'Cidade em Expansão',
    shortName: 'Expansão',
    subtitle: 'Destrava Escola, Indústria, Comércio/Distribuição e Delegacia.',
    minPopulation: 2000,
    unlockSummary: 'Destrava Escola, Indústria, Comércio e Delegacia',
  },
  {
    id: 'polo',
    index: 2,
    name: 'Polo Econômico',
    shortName: 'Polo',
    subtitle: 'Destrava Hospital, Universidade, Porto Internacional e Transporte Público.',
    minPopulation: 10000,
    unlockSummary: 'Destrava Hospital, Universidade, Porto e Transporte Público',
  },
  {
    id: 'metropole',
    index: 3,
    name: 'Metrópole Moderna',
    shortName: 'Metrópole',
    subtitle: 'Destrava Parque Tecnológico, Zona Tech, Parque Eólico e Centro do Idoso.',
    minPopulation: 35000,
    unlockSummary: 'Destrava Parque Tech, Zona Tech, Eólica e Centro do Idoso',
  },
  {
    id: 'desenvolvida',
    index: 4,
    name: 'Cidade Desenvolvida',
    shortName: 'Desenvolvida',
    subtitle: 'Potência diplomática, turismo próspero e referência em qualidade de vida!',
    minPopulation: 80000,
    unlockSummary: 'Bônus diplomático no Mundo + turismo e investimentos',
  },
];

export const STAGE_BY_ID: Record<CityStageId, CityStageDefinition> = CITY_STAGES.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<CityStageId, CityStageDefinition>
);

/** Minimum City Stage required to construct each building in progressive mode */
export const BUILDING_REQUIRED_STAGE: Record<CityBuildingType, CityStageId> = {
  // Stage 1: Vilarejo Inicial
  city_hall: 'vilarejo',
  starter_pier: 'vilarejo',
  shanty: 'vilarejo',
  road: 'vilarejo',
  park: 'vilarejo',
  solar_plant: 'vilarejo',
  modern_farm: 'vilarejo',
  agro_coop: 'vilarejo',
  collective_farm: 'vilarejo',
  water_station: 'vilarejo',
  zone_residential: 'vilarejo',
  state_housing: 'vilarejo',
  coop_village: 'vilarejo',

  // Stage 2: Cidade em Expansão (2.000+ hab. e necessidades básicas >= 70%)
  school: 'expansao',
  zone_industrial: 'expansao',
  state_factory: 'expansao',
  comm_workshop: 'expansao',
  zone_commercial: 'expansao',
  dist_center: 'expansao',
  police_court: 'expansao',

  // Stage 3: Polo Econômico (10.000+ hab. e escolaridade mínima >= 48%)
  hospital: 'polo',
  university: 'polo',
  port_bridge: 'polo',
  public_transit: 'polo',

  // Stage 4: Metrópole Moderna (35.000+ hab. e mão de obra qualificada)
  tech_park: 'metropole',
  zone_tech: 'metropole',
  wind_park: 'metropole',
  senior_center: 'metropole',
};

export interface BuildingUnlockInfo {
  unlocked: boolean;
  requiredStageId: CityStageId;
  requiredStageName: string;
  hint: string;
}

export function getBuildingUnlockInfo(
  buildingType: CityBuildingType,
  progression: CityProgressionState,
  sandboxUnlockAll: boolean
): BuildingUnlockInfo {
  const reqStageId = BUILDING_REQUIRED_STAGE[buildingType] ?? 'vilarejo';
  const reqStage = STAGE_BY_ID[reqStageId];
  const unlocked = sandboxUnlockAll || progression.stageIndex >= reqStage.index;

  let hint = '';
  if (!unlocked) {
    if (reqStageId === 'expansao') {
      hint = `Destrava em ${reqStage.name}: chegue a 2.000 hab. com necessidades básicas ≥ 70%.`;
    } else if (reqStageId === 'polo') {
      hint = `Destrava em ${reqStage.name}: chegue a 10.000 hab. com escolaridade ≥ 48%.`;
    } else if (reqStageId === 'metropole') {
      hint = `Destrava em ${reqStage.name}: chegue a 35.000 hab. com mão de obra qualificada.`;
    } else {
      hint = `Destrava em ${reqStage.name}.`;
    }
  }

  return {
    unlocked,
    requiredStageId: reqStageId,
    requiredStageName: reqStage.name,
    hint,
  };
}

function computeBasicNeedsScore(city: CityEconomyState, demographics: DemographicsState): number {
  const m = city.metrics;
  const foodPct = clamp((m.foodGenerated / Math.max(1, m.foodConsumed)) * 100, 0, 100);
  const waterPct = clamp((m.waterGenerated / Math.max(1, m.waterConsumed)) * 100, 0, 100);
  const housingPct = clamp(
    (demographics.housingCapacityPeople / Math.max(1, demographics.totalPopulation)) * 100,
    0,
    100
  );
  const energyPct =
    m.energyConsumed > 0
      ? clamp((m.energyGenerated / m.energyConsumed) * 100, 0, 100)
      : 100;
  return Math.round((foodPct + waterPct + housingPct + energyPct) / 4);
}

function buildRequirementsForTarget(
  targetId: CityStageId,
  demographics: DemographicsState,
  city: CityEconomyState,
  snapshot: MonthlySnapshot
): CityStageRequirement[] {
  const pop = demographics.totalPopulation;
  const basicNeedsPct = computeBasicNeedsScore(city, demographics);

  if (targetId === 'expansao') {
    return [
      {
        id: 'pop',
        label: 'População',
        currentLabel: `${formatNumberBR(pop, 0)} hab.`,
        targetLabel: '2.000 hab.',
        met: pop >= 2000,
        progressPct: clamp((pop / 2000) * 100, 0, 100),
      },
      {
        id: 'needs',
        label: 'Necessidades básicas',
        currentLabel: `${basicNeedsPct}%`,
        targetLabel: '≥ 70%',
        met: basicNeedsPct >= 70,
        progressPct: clamp((basicNeedsPct / 70) * 100, 0, 100),
      },
    ];
  }

  if (targetId === 'polo') {
    return [
      {
        id: 'pop',
        label: 'População',
        currentLabel: `${formatNumberBR(pop, 0)} hab.`,
        targetLabel: '10.000 hab.',
        met: pop >= 10000,
        progressPct: clamp((pop / 10000) * 100, 0, 100),
      },
      {
        id: 'schooling',
        label: 'Escolaridade',
        currentLabel: `${Math.round(demographics.schoolingPct)}%`,
        targetLabel: '≥ 48%',
        met: demographics.schoolingPct >= 48,
        progressPct: clamp((demographics.schoolingPct / 48) * 100, 0, 100),
      },
    ];
  }

  if (targetId === 'metropole') {
    const skilledSharePct =
      demographics.pea > 0 ? Math.round((demographics.skilledLaborSupply / demographics.pea) * 100) : 0;
    return [
      {
        id: 'pop',
        label: 'População',
        currentLabel: `${formatNumberBR(pop, 0)} hab.`,
        targetLabel: '35.000 hab.',
        met: pop >= 35000,
        progressPct: clamp((pop / 35000) * 100, 0, 100),
      },
      {
        id: 'skilled',
        label: 'Mão de obra qualificada',
        currentLabel: `${skilledSharePct}% da PEA`,
        targetLabel: '≥ 30%',
        met: skilledSharePct >= 30,
        progressPct: clamp((skilledSharePct / 30) * 100, 0, 100),
      },
      {
        id: 'schooling',
        label: 'Escolaridade',
        currentLabel: `${Math.round(demographics.schoolingPct)}%`,
        targetLabel: '≥ 60%',
        met: demographics.schoolingPct >= 60,
        progressPct: clamp((demographics.schoolingPct / 60) * 100, 0, 100),
      },
    ];
  }

  // Target: 'desenvolvida'
  return [
    {
      id: 'pop',
      label: 'População',
      currentLabel: `${formatNumberBR(pop, 0)} hab.`,
      targetLabel: '80.000 hab.',
      met: pop >= 80000,
      progressPct: clamp((pop / 80000) * 100, 0, 100),
    },
    {
      id: 'unemp',
      label: 'Desemprego (PEA)',
      currentLabel: formatPercentBR(demographics.unemploymentRatePct, 1),
      targetLabel: '< 7%',
      met: demographics.unemploymentRatePct < 7,
      progressPct: clamp(((16 - demographics.unemploymentRatePct) / (16 - 7)) * 100, 0, 100),
    },
    {
      id: 'poverty',
      label: 'Pobreza',
      currentLabel: formatPercentBR(snapshot.povertyRatePct, 1),
      targetLabel: '< 10%',
      met: snapshot.povertyRatePct < 10,
      progressPct: clamp(((24 - snapshot.povertyRatePct) / (24 - 10)) * 100, 0, 100),
    },
    {
      id: 'schooling',
      label: 'Alta escolaridade',
      currentLabel: `${Math.round(demographics.schoolingPct)}%`,
      targetLabel: '≥ 72%',
      met: demographics.schoolingPct >= 72,
      progressPct: clamp((demographics.schoolingPct / 72) * 100, 0, 100),
    },
  ];
}

/**
 * Evaluates current city development stage.
 * Once unlocked, stages never regress (prevents frustrating lockouts during temporary shocks).
 */
export function evaluateCityProgression(
  prevProgression: CityProgressionState | null,
  demographics: DemographicsState,
  city: CityEconomyState,
  snapshot: MonthlySnapshot,
  currentMonth: number
): { progression: CityProgressionState; leveledUp: boolean } {
  const prevIdx = prevProgression?.stageIndex ?? 0;
  let stageIndex = prevIdx;

  // Check sequentially if next stage(s) are now unlocked
  while (stageIndex < CITY_STAGES.length - 1) {
    const nextStageDef = CITY_STAGES[stageIndex + 1];
    const reqs = buildRequirementsForTarget(nextStageDef.id, demographics, city, snapshot);
    if (reqs.every((r) => r.met)) {
      stageIndex++;
    } else {
      break;
    }
  }

  const currentDef = CITY_STAGES[stageIndex];
  const nextDef = stageIndex < CITY_STAGES.length - 1 ? CITY_STAGES[stageIndex + 1] : null;
  const nextReqs = nextDef
    ? buildRequirementsForTarget(nextDef.id, demographics, city, snapshot)
    : [];

  const overallProgressPct = nextDef
    ? Math.round(
        nextReqs.reduce((acc, r) => acc + r.progressPct, 0) / Math.max(1, nextReqs.length)
      )
    : 100;

  const leveledUp = prevProgression !== null && stageIndex > prevIdx;

  return {
    progression: {
      stageId: currentDef.id,
      stageIndex,
      stageName: currentDef.name,
      stageSubtitle: currentDef.subtitle,
      nextStageId: nextDef?.id ?? null,
      nextStageName: nextDef?.name ?? null,
      overallProgressPct,
      requirements: nextReqs,
      isDevelopedPowerhouse: stageIndex >= 4,
      stageUpJustHappenedMonth: leveledUp
        ? currentMonth
        : (prevProgression?.stageUpJustHappenedMonth ?? null),
    },
    leveledUp,
  };
}
