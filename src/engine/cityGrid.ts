import {
  CityBuildTab,
  CityBuildingType,
  CityEconomyState,
  CityResourceMetrics,
  CityTile,
  CountryConfig,
  EconomicSystemId,
  MonthlySnapshot,
  NaturalPropKind,
  PhysicalResources,
  WeatherState,
} from '../types/economy';
import { clamp, formatNumberBR } from './mathUtils';

export const GRID_SIZE = 20;
export const TILE_WORLD_SIZE = 2.2;
export const GRID_HALF_EXTENT = (GRID_SIZE * TILE_WORLD_SIZE) / 2; // 22.0

export type EconomicBuildRegime = 'market' | 'socialist' | 'communist';

export interface BuildingDefinition {
  type: CityBuildingType;
  name: string;
  shortName: string;
  tab: CityBuildTab | 'special';
  description: string;
  regime: 'all' | EconomicBuildRegime;
  accentColor: string;
  accentHex: number;
  gradientClass: string;
  cashCostM: number; // em milhões (ex: 40 = R$ 40M)
  resourceCost: PhysicalResources; // usado em regimes sem moeda
  monthlyUpkeepM: number;
  requiresRoad: boolean;
  requiresCoast?: boolean;
  isPrivateZone?: boolean;
  maxLevel: number;
  // Base outputs at Level 1 (scaled by level 1 -> 1.0, 2 -> 1.85, 3 -> 3.0)
  housing: number;
  jobs: number;
  energyGen: number;
  energyUse: number;
  waterGen: number;
  foodGen: number;
  materialsGen: number;
  taxBaseM: number;
  gdpWeight: number;
  supplyBonus: number;
  stabilityBonus: number;
  innovationBonus: number;
  humanCapitalBonus: number;
  fxRelief: number;
  inflationDelta: number;
  impactBadges: string[];
}

export const BUILDING_CATALOG: BuildingDefinition[] = [
  // ================= INFRAESTRUTURA =================
  {
    type: 'road',
    name: 'Estrada Asfaltada',
    shortName: 'Estrada',
    tab: 'infra',
    description: 'Conecta zonas e edifícios com ajuste automático de curvas e cruzamentos.',
    regime: 'all',
    accentColor: '#94a3b8',
    accentHex: 0x64748b,
    gradientClass: 'from-slate-600 to-slate-800',
    cashCostM: 12,
    resourceCost: { materials: 6, energy: 0, water: 0, food: 0, labor: 4 },
    monthlyUpkeepM: 0.4,
    requiresRoad: false,
    maxLevel: 1,
    housing: 0,
    jobs: 0,
    energyGen: 0,
    energyUse: 0,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 0,
    gdpWeight: 0.02,
    supplyBonus: 0.15,
    stabilityBonus: 0.05,
    innovationBonus: 0,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Conexão', 'Auto-curva'],
  },
  {
    type: 'park',
    name: 'Parque / Praça Arborizada',
    shortName: 'Parque',
    tab: 'infra',
    description: 'Lago, bancos, caminhos de pedra e árvores que elevam aprovação e valorizam bairros.',
    regime: 'all',
    accentColor: '#22c55e',
    accentHex: 0x22c55e,
    gradientClass: 'from-emerald-500 to-green-700',
    cashCostM: 45,
    resourceCost: { materials: 14, energy: 2, water: 4, food: 0, labor: 12 },
    monthlyUpkeepM: 2.0,
    requiresRoad: false,
    maxLevel: 1,
    housing: 0,
    jobs: 4,
    energyGen: 0,
    energyUse: 1,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 1.5,
    gdpWeight: 0.05,
    supplyBonus: 0,
    stabilityBonus: 2.2,
    innovationBonus: 0.2,
    humanCapitalBonus: 0.1,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Felicidade', '-1 Energia'],
  },
  {
    type: 'port_bridge',
    name: 'Porto Comercial / Ponte',
    shortName: 'Porto',
    tab: 'infra',
    description: 'Terminal costeiro com guindaste que amplia exportações, divisas e abastecimento.',
    regime: 'all',
    accentColor: '#0ea5e9',
    accentHex: 0x0ea5e9,
    gradientClass: 'from-sky-500 to-blue-700',
    cashCostM: 190,
    resourceCost: { materials: 70, energy: 14, water: 0, food: 0, labor: 42 },
    monthlyUpkeepM: 7.5,
    requiresRoad: true,
    requiresCoast: true,
    maxLevel: 1,
    housing: 0,
    jobs: 48,
    energyGen: 0,
    energyUse: 12,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 18,
    taxBaseM: 18,
    gdpWeight: 0.85,
    supplyBonus: 4.5,
    stabilityBonus: 0.8,
    innovationBonus: 0.3,
    humanCapitalBonus: 0,
    fxRelief: -0.0032,
    inflationDelta: -0.3,
    impactBadges: ['+48 Empregos', '-12 Energia', '+Exportação'],
  },
  {
    type: 'public_transit',
    name: 'Terminal de Transporte Público',
    shortName: 'Transporte',
    tab: 'infra',
    description: 'Ônibus e trilhos urbanos que conectam bairros a empregos, reduzem o custo de vida e aliviam o trânsito.',
    regime: 'all',
    accentColor: '#14b8a6',
    accentHex: 0x14b8a6,
    gradientClass: 'from-teal-500 to-cyan-700',
    cashCostM: 145,
    resourceCost: { materials: 48, energy: 10, water: 2, food: 0, labor: 30 },
    monthlyUpkeepM: 5.0,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 22,
    energyGen: 0,
    energyUse: 10,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 7,
    gdpWeight: 0.45,
    supplyBonus: 2.8,
    stabilityBonus: 2.6,
    innovationBonus: 0.25,
    humanCapitalBonus: 0.2,
    fxRelief: 0,
    inflationDelta: -0.25,
    impactBadges: ['+Mobilidade', '-Aluguel', '+22 Empregos'],
  },

  // ================= RECURSOS & ENERGIA =================
  {
    type: 'solar_plant',
    name: 'Usina Solar Fotovoltaica',
    shortName: 'Usina Solar',
    tab: 'resources',
    description: 'Fileiras de painéis solares que geram energia limpa e barateiam o custo industrial.',
    regime: 'all',
    accentColor: '#38bdf8',
    accentHex: 0x38bdf8,
    gradientClass: 'from-cyan-500 to-sky-700',
    cashCostM: 110,
    resourceCost: { materials: 38, energy: 0, water: 0, food: 0, labor: 22 },
    monthlyUpkeepM: 3.5,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 16,
    energyGen: 58,
    energyUse: 0,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 6,
    gdpWeight: 0.35,
    supplyBonus: 1.5,
    stabilityBonus: 0.6,
    innovationBonus: 0.4,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: -0.22,
    impactBadges: ['+58 Energia', '+16 Empregos'],
  },
  {
    type: 'wind_park',
    name: 'Parque Eólico',
    shortName: 'Eólica',
    tab: 'resources',
    description: 'Turbinas eólicas altas de alta eficiência para matriz energética renovável.',
    regime: 'all',
    accentColor: '#67e8f9',
    accentHex: 0x06b6d4,
    gradientClass: 'from-teal-400 to-cyan-700',
    cashCostM: 95,
    resourceCost: { materials: 32, energy: 0, water: 0, food: 0, labor: 18 },
    monthlyUpkeepM: 2.8,
    requiresRoad: false,
    maxLevel: 2,
    housing: 0,
    jobs: 10,
    energyGen: 46,
    energyUse: 0,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 4.5,
    gdpWeight: 0.28,
    supplyBonus: 1.1,
    stabilityBonus: 0.5,
    innovationBonus: 0.3,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: -0.18,
    impactBadges: ['+46 Energia', '+10 Empregos'],
  },
  {
    type: 'modern_farm',
    name: 'Fazenda Moderna',
    shortName: 'Fazenda',
    tab: 'resources',
    description: 'Celeiro, silo e plantações mecanizadas que garantem alimentos e freiam a inflação.',
    regime: 'all',
    accentColor: '#84cc16',
    accentHex: 0x84cc16,
    gradientClass: 'from-lime-500 to-emerald-700',
    cashCostM: 75,
    resourceCost: { materials: 24, energy: 4, water: 0, food: 0, labor: 20 },
    monthlyUpkeepM: 2.2,
    requiresRoad: true,
    maxLevel: 2,
    housing: 6,
    jobs: 24,
    energyGen: 0,
    energyUse: 6,
    waterGen: 0,
    foodGen: 65,
    materialsGen: 8,
    taxBaseM: 8,
    gdpWeight: 0.42,
    supplyBonus: 3.2,
    stabilityBonus: 0.8,
    innovationBonus: 0.1,
    humanCapitalBonus: 0,
    fxRelief: -0.001,
    inflationDelta: -0.45,
    impactBadges: ['+65 Comida', '+24 Empregos', '-6 Energia'],
  },
  {
    type: 'water_station',
    name: 'Estação de Água Potável',
    shortName: 'Estação Água',
    tab: 'resources',
    description: 'Fornece água potável e saneamento, eliminando a sede e elevando saúde e felicidade.',
    regime: 'all',
    accentColor: '#60a5fa',
    accentHex: 0x3b82f6,
    gradientClass: 'from-blue-500 to-indigo-700',
    cashCostM: 85,
    resourceCost: { materials: 28, energy: 6, water: 0, food: 0, labor: 18 },
    monthlyUpkeepM: 3.0,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 14,
    energyGen: 0,
    energyUse: 8,
    waterGen: 82,
    foodGen: 10,
    materialsGen: 0,
    taxBaseM: 3,
    gdpWeight: 0.18,
    supplyBonus: 2.6,
    stabilityBonus: 2.2,
    innovationBonus: 0,
    humanCapitalBonus: 0.4,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+82 Água', '+Felicidade', '-8 Energia'],
  },

  // ================= ZONAS PRIVADAS (CAPITALISMO & MISTA) =================
  {
    type: 'zone_residential',
    name: 'Zona Residencial',
    shortName: 'Residencial',
    tab: 'zones',
    description: 'Iniciativa privada constrói e evolui moradias (Nv 1→3) conforme demanda e juros.',
    regime: 'market',
    accentColor: '#10b981',
    accentHex: 0x10b981,
    gradientClass: 'from-emerald-500 to-teal-700',
    cashCostM: 28,
    resourceCost: { materials: 18, energy: 4, water: 6, food: 4, labor: 14 },
    monthlyUpkeepM: 0.8,
    requiresRoad: true,
    isPrivateZone: true,
    maxLevel: 3,
    housing: 42,
    jobs: 4,
    energyGen: 0,
    energyUse: 8,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 8.5,
    gdpWeight: 0.32,
    supplyBonus: 0,
    stabilityBonus: 0.8,
    innovationBonus: 0,
    humanCapitalBonus: 0.05,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+42 Moradia', '-8 Energia'],
  },
  {
    type: 'zone_commercial',
    name: 'Zona Comercial / Financeira',
    shortName: 'Comercial',
    tab: 'zones',
    description: 'Lojas evoluem até arranha-céus corporativos gerando forte arrecadação e empregos.',
    regime: 'market',
    accentColor: '#38bdf8',
    accentHex: 0x38bdf8,
    gradientClass: 'from-sky-500 to-indigo-700',
    cashCostM: 36,
    resourceCost: { materials: 24, energy: 6, water: 4, food: 0, labor: 16 },
    monthlyUpkeepM: 1.0,
    requiresRoad: true,
    isPrivateZone: true,
    maxLevel: 3,
    housing: 4,
    jobs: 38,
    energyGen: 0,
    energyUse: 12,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 4,
    taxBaseM: 16,
    gdpWeight: 0.72,
    supplyBonus: 1.2,
    stabilityBonus: 0.3,
    innovationBonus: 0.35,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+38 Empregos', '-12 Energia', '+Caixa'],
  },
  {
    type: 'zone_industrial',
    name: 'Zona Industrial',
    shortName: 'Industrial',
    tab: 'zones',
    description: 'Fábricas privadas com alta produção física, empregos e peso no PIB manufatureiro.',
    regime: 'market',
    accentColor: '#f59e0b',
    accentHex: 0xf59e0b,
    gradientClass: 'from-amber-500 to-orange-700',
    cashCostM: 40,
    resourceCost: { materials: 26, energy: 8, water: 6, food: 0, labor: 20 },
    monthlyUpkeepM: 1.2,
    requiresRoad: true,
    isPrivateZone: true,
    maxLevel: 3,
    housing: 0,
    jobs: 46,
    energyGen: 0,
    energyUse: 18,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 28,
    taxBaseM: 14,
    gdpWeight: 0.82,
    supplyBonus: 2.2,
    stabilityBonus: -0.45,
    innovationBonus: 0.2,
    humanCapitalBonus: 0,
    fxRelief: -0.0008,
    inflationDelta: -0.1,
    impactBadges: ['+46 Empregos', '-18 Energia', '+PIB'],
  },
  {
    type: 'zone_tech',
    name: 'Distrito Tech Privado',
    shortName: 'Zona Tech',
    tab: 'zones',
    description: 'Hubs de software e P&D que aceleram a produtividade (PTF) e renda qualificada.',
    regime: 'market',
    accentColor: '#a78bfa',
    accentHex: 0xa78bfa,
    gradientClass: 'from-violet-500 to-purple-700',
    cashCostM: 65,
    resourceCost: { materials: 32, energy: 10, water: 4, food: 0, labor: 24 },
    monthlyUpkeepM: 1.8,
    requiresRoad: true,
    isPrivateZone: true,
    maxLevel: 3,
    housing: 6,
    jobs: 32,
    energyGen: 0,
    energyUse: 15,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 10,
    taxBaseM: 19,
    gdpWeight: 0.95,
    supplyBonus: 0.8,
    stabilityBonus: 0.4,
    innovationBonus: 1.3,
    humanCapitalBonus: 0.25,
    fxRelief: -0.0012,
    inflationDelta: 0,
    impactBadges: ['+32 Empregos', '-15 Energia', '+Inovação'],
  },

  // ================= EDIFÍCIOS ESTATAIS (SOCIALISMO) =================
  {
    type: 'state_housing',
    name: 'Conjunto Habitacional Estatal',
    shortName: 'Habitação Est.',
    tab: 'zones',
    description: 'Moradia pública planejada de alta capacidade que reduz rapidamente a pobreza urbana.',
    regime: 'socialist',
    accentColor: '#10b981',
    accentHex: 0x10b981,
    gradientClass: 'from-emerald-500 to-green-700',
    cashCostM: 70,
    resourceCost: { materials: 34, energy: 6, water: 6, food: 0, labor: 24 },
    monthlyUpkeepM: 2.5,
    requiresRoad: true,
    maxLevel: 3,
    housing: 64,
    jobs: 6,
    energyGen: 0,
    energyUse: 10,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 5,
    gdpWeight: 0.26,
    supplyBonus: 0.3,
    stabilityBonus: 1.6,
    innovationBonus: 0,
    humanCapitalBonus: 0.15,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+64 Moradia', '+Felicidade', '-10 Energia'],
  },
  {
    type: 'state_factory',
    name: 'Fábrica Estatal',
    shortName: 'Fábrica Est.',
    tab: 'zones',
    description: 'Planta industrial estatal planejada com pleno emprego e produção de bens de base.',
    regime: 'socialist',
    accentColor: '#f59e0b',
    accentHex: 0xf59e0b,
    gradientClass: 'from-amber-500 to-orange-700',
    cashCostM: 110,
    resourceCost: { materials: 44, energy: 12, water: 6, food: 0, labor: 28 },
    monthlyUpkeepM: 4.5,
    requiresRoad: true,
    maxLevel: 3,
    housing: 0,
    jobs: 62,
    energyGen: 0,
    energyUse: 20,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 34,
    taxBaseM: 16,
    gdpWeight: 0.78,
    supplyBonus: 2.4,
    stabilityBonus: 0.2,
    innovationBonus: 0.15,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: -0.1,
    impactBadges: ['+62 Empregos', '-20 Energia'],
  },
  {
    type: 'agro_coop',
    name: 'Cooperativa Agrícola Estatal',
    shortName: 'Coop. Agro',
    tab: 'zones',
    description: 'Produção de alimentos coordenada pelo plano central para segurança alimentar.',
    regime: 'socialist',
    accentColor: '#84cc16',
    accentHex: 0x84cc16,
    gradientClass: 'from-lime-500 to-green-700',
    cashCostM: 68,
    resourceCost: { materials: 22, energy: 4, water: 0, food: 0, labor: 20 },
    monthlyUpkeepM: 2.2,
    requiresRoad: true,
    maxLevel: 2,
    housing: 10,
    jobs: 32,
    energyGen: 0,
    energyUse: 6,
    waterGen: 0,
    foodGen: 78,
    materialsGen: 10,
    taxBaseM: 8,
    gdpWeight: 0.4,
    supplyBonus: 3.8,
    stabilityBonus: 1.0,
    innovationBonus: 0.1,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: -0.5,
    impactBadges: ['+78 Comida', '+32 Empregos'],
  },
  {
    type: 'dist_center',
    name: 'Centro de Distribuição',
    shortName: 'Distribuição',
    tab: 'zones',
    description: 'Armazém logístico estatal que combate filas, escassez e gargalos de abastecimento.',
    regime: 'socialist',
    accentColor: '#38bdf8',
    accentHex: 0x0284c7,
    gradientClass: 'from-sky-500 to-blue-700',
    cashCostM: 95,
    resourceCost: { materials: 36, energy: 8, water: 4, food: 0, labor: 22 },
    monthlyUpkeepM: 3.4,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 34,
    energyGen: 0,
    energyUse: 10,
    waterGen: 0,
    foodGen: 18,
    materialsGen: 12,
    taxBaseM: 10,
    gdpWeight: 0.46,
    supplyBonus: 6.2,
    stabilityBonus: 1.4,
    innovationBonus: 0.1,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: -0.45,
    impactBadges: ['+34 Empregos', '+Abastecimento', '-10 Energia'],
  },

  // ================= EDIFÍCIOS COMUNITÁRIOS (COMUNISMO / SEM MOEDA) =================
  {
    type: 'coop_village',
    name: 'Vila Cooperativa Solar',
    shortName: 'Vila Coop.',
    tab: 'zones',
    description: 'Moradias autogestionárias com painéis solares que ampliam moradia e força de trabalho.',
    regime: 'communist',
    accentColor: '#fb7185',
    accentHex: 0xfb7185,
    gradientClass: 'from-rose-500 to-pink-700',
    cashCostM: 0,
    resourceCost: { materials: 28, energy: 6, water: 6, food: 8, labor: 22 },
    monthlyUpkeepM: 0,
    requiresRoad: true,
    maxLevel: 3,
    housing: 56,
    jobs: 10,
    energyGen: 8,
    energyUse: 6,
    waterGen: 6,
    foodGen: 6,
    materialsGen: 0,
    taxBaseM: 0,
    gdpWeight: 0.34,
    supplyBonus: 0.8,
    stabilityBonus: 1.8,
    innovationBonus: 0.15,
    humanCapitalBonus: 0.15,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+56 Moradia', '+Felicidade'],
  },
  {
    type: 'comm_workshop',
    name: 'Oficina Comunitária',
    shortName: 'Oficina Com.',
    tab: 'zones',
    description: 'Fábrica autogerida que gera Materiais físicos e bens duráveis para a comuna.',
    regime: 'communist',
    accentColor: '#f59e0b',
    accentHex: 0xf59e0b,
    gradientClass: 'from-amber-500 to-rose-700',
    cashCostM: 0,
    resourceCost: { materials: 36, energy: 10, water: 6, food: 6, labor: 28 },
    monthlyUpkeepM: 0,
    requiresRoad: true,
    maxLevel: 3,
    housing: 0,
    jobs: 48,
    energyGen: 0,
    energyUse: 14,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 46,
    taxBaseM: 0,
    gdpWeight: 0.72,
    supplyBonus: 3.4,
    stabilityBonus: 0.6,
    innovationBonus: 0.3,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+46 Materiais', '+48 Empregos', '-14 Energia'],
  },
  {
    type: 'collective_farm',
    name: 'Fazenda Coletiva',
    shortName: 'Faz. Coletiva',
    tab: 'zones',
    description: 'Produção agrícola comunitária de alta colheita para sustentar a população sem moeda.',
    regime: 'communist',
    accentColor: '#84cc16',
    accentHex: 0x84cc16,
    gradientClass: 'from-lime-500 to-teal-700',
    cashCostM: 0,
    resourceCost: { materials: 20, energy: 4, water: 0, food: 0, labor: 20 },
    monthlyUpkeepM: 0,
    requiresRoad: true,
    maxLevel: 2,
    housing: 12,
    jobs: 30,
    energyGen: 0,
    energyUse: 5,
    waterGen: 0,
    foodGen: 88,
    materialsGen: 10,
    taxBaseM: 0,
    gdpWeight: 0.45,
    supplyBonus: 4.0,
    stabilityBonus: 1.2,
    innovationBonus: 0.1,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+88 Comida', '+30 Empregos'],
  },

  // ================= SERVIÇOS PÚBLICOS =================
  {
    type: 'school',
    name: 'Escola Pública Básica',
    shortName: 'Escola',
    tab: 'services',
    description: 'Eleva a escolaridade dos estudantes, reduz desigualdade e forma a base de profissionais da cidade.',
    regime: 'all',
    accentColor: '#38bdf8',
    accentHex: 0x0284c7,
    gradientClass: 'from-sky-500 to-blue-700',
    cashCostM: 105,
    resourceCost: { materials: 34, energy: 6, water: 6, food: 4, labor: 24 },
    monthlyUpkeepM: 3.8,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 24,
    energyGen: 0,
    energyUse: 6,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 3,
    gdpWeight: 0.28,
    supplyBonus: 0,
    stabilityBonus: 2.4,
    innovationBonus: 0.45,
    humanCapitalBonus: 1.15,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Escolaridade', '+Qualificação', '-6 Energia'],
  },
  {
    type: 'hospital',
    name: 'Complexo Hospitalar',
    shortName: 'Hospital',
    tab: 'services',
    description: 'Saúde de alta complexidade que eleva aprovação popular, expectativa de vida e resiliência.',
    regime: 'all',
    accentColor: '#f43f5e',
    accentHex: 0xf43f5e,
    gradientClass: 'from-rose-500 to-red-700',
    cashCostM: 165,
    resourceCost: { materials: 58, energy: 14, water: 10, food: 6, labor: 36 },
    monthlyUpkeepM: 6.5,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 44,
    energyGen: 0,
    energyUse: 14,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 4,
    gdpWeight: 0.35,
    supplyBonus: 0.6,
    stabilityBonus: 4.6,
    innovationBonus: 0.25,
    humanCapitalBonus: 0.9,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Saúde', '+Longevidade', '-14 Energia'],
  },
  {
    type: 'university',
    name: 'Universidade Pública',
    shortName: 'Universidade',
    tab: 'services',
    description: 'Campus com cúpula e pátio que forma profissionais qualificados todo mês e acelera a inovação.',
    regime: 'all',
    accentColor: '#fbbf24',
    accentHex: 0xf59e0b,
    gradientClass: 'from-amber-400 to-yellow-700',
    cashCostM: 175,
    resourceCost: { materials: 60, energy: 12, water: 8, food: 6, labor: 38 },
    monthlyUpkeepM: 6.8,
    requiresRoad: true,
    maxLevel: 2,
    housing: 10,
    jobs: 40,
    energyGen: 0,
    energyUse: 12,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 5,
    gdpWeight: 0.5,
    supplyBonus: 0,
    stabilityBonus: 2.2,
    innovationBonus: 1.1,
    humanCapitalBonus: 1.6,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Qualificados/mês', '+Inovação', '-12 Energia'],
  },
  {
    type: 'police_court',
    name: 'Delegacia & Tribunal',
    shortName: 'Segurança',
    tab: 'services',
    description: 'Combate a criminalidade, protege investimentos e fortalece a segurança pública dos bairros.',
    regime: 'all',
    accentColor: '#818cf8',
    accentHex: 0x6366f1,
    gradientClass: 'from-indigo-500 to-slate-700',
    cashCostM: 135,
    resourceCost: { materials: 45, energy: 8, water: 4, food: 0, labor: 28 },
    monthlyUpkeepM: 5.2,
    requiresRoad: true,
    maxLevel: 1,
    housing: 0,
    jobs: 26,
    energyGen: 0,
    energyUse: 8,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 6,
    gdpWeight: 0.3,
    supplyBonus: 0.8,
    stabilityBonus: 3.8,
    innovationBonus: 0.2,
    humanCapitalBonus: 0.1,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Segurança', '+26 Empregos', '-8 Energia'],
  },
  {
    type: 'tech_park',
    name: 'Parque Tecnológico',
    shortName: 'Parque Tech',
    tab: 'services',
    description: 'Centro avançado de P&D e inteligência produtiva que exige mão de obra qualificada e acelera o PIB.',
    regime: 'all',
    accentColor: '#c084fc',
    accentHex: 0xa855f7,
    gradientClass: 'from-purple-500 to-fuchsia-700',
    cashCostM: 240,
    resourceCost: { materials: 78, energy: 22, water: 8, food: 0, labor: 45 },
    monthlyUpkeepM: 8.5,
    requiresRoad: true,
    maxLevel: 2,
    housing: 0,
    jobs: 54,
    energyGen: 0,
    energyUse: 22,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 14,
    taxBaseM: 22,
    gdpWeight: 1.35,
    supplyBonus: 1.2,
    stabilityBonus: 1.0,
    innovationBonus: 2.4,
    humanCapitalBonus: 0.65,
    fxRelief: -0.0022,
    inflationDelta: 0,
    impactBadges: ['+54 Qualif.', '+Inovação', '-22 Energia'],
  },
  {
    type: 'senior_center',
    name: 'Centro de Saúde & Convivência do Idoso',
    shortName: 'Centro Idoso',
    tab: 'services',
    description: 'Acolhimento, saúde preventiva e lazer para aposentados, elevando bem-estar e reduzindo vulnerabilidade.',
    regime: 'all',
    accentColor: '#f472b6',
    accentHex: 0xec4899,
    gradientClass: 'from-pink-500 to-rose-700',
    cashCostM: 150,
    resourceCost: { materials: 48, energy: 8, water: 8, food: 6, labor: 28 },
    monthlyUpkeepM: 5.5,
    requiresRoad: true,
    maxLevel: 2,
    housing: 14,
    jobs: 20,
    energyGen: 0,
    energyUse: 8,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 3,
    gdpWeight: 0.25,
    supplyBonus: 0.4,
    stabilityBonus: 4.2,
    innovationBonus: 0.1,
    humanCapitalBonus: 0.3,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['+Bem-estar Idosos', '+Longevidade', '+14 Moradia'],
  },

  // ================= MARCOS INICIAIS E DINÂMICOS (NÃO CONSTRUÍVEIS) =================
  {
    type: 'city_hall',
    name: 'Prefeitura / Centro Cívico',
    shortName: 'Prefeitura',
    tab: 'special',
    description: 'Sede administrativa da cidade; gera energia e água iniciais e coordena o orçamento.',
    regime: 'all',
    accentColor: '#38bdf8',
    accentHex: 0x38bdf8,
    gradientClass: 'from-sky-500 to-slate-700',
    cashCostM: 0,
    resourceCost: { materials: 0, energy: 0, water: 0, food: 0, labor: 0 },
    monthlyUpkeepM: 0,
    requiresRoad: false,
    maxLevel: 1,
    housing: 30,
    jobs: 28,
    energyGen: 40,
    energyUse: 0,
    waterGen: 48,
    foodGen: 25,
    materialsGen: 18,
    taxBaseM: 12,
    gdpWeight: 0.4,
    supplyBonus: 2,
    stabilityBonus: 2,
    innovationBonus: 0.3,
    humanCapitalBonus: 0.1,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['Sede Cívica'],
  },
  {
    type: 'starter_pier',
    name: 'Píer Inicial',
    shortName: 'Píer',
    tab: 'special',
    description: 'Atracadouro histórico na costa que fornece suprimentos básicos e pesca artesanal.',
    regime: 'all',
    accentColor: '#38bdf8',
    accentHex: 0x0ea5e9,
    gradientClass: 'from-sky-600 to-cyan-800',
    cashCostM: 0,
    resourceCost: { materials: 0, energy: 0, water: 0, food: 0, labor: 0 },
    monthlyUpkeepM: 0,
    requiresRoad: false,
    maxLevel: 1,
    housing: 0,
    jobs: 12,
    energyGen: 0,
    energyUse: 0,
    waterGen: 0,
    foodGen: 24,
    materialsGen: 12,
    taxBaseM: 5,
    gdpWeight: 0.2,
    supplyBonus: 2.5,
    stabilityBonus: 0.5,
    innovationBonus: 0,
    humanCapitalBonus: 0,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['Acesso Costeiro'],
  },
  {
    type: 'shanty',
    name: 'Assentamento Precário',
    shortName: 'Periferia',
    tab: 'special',
    description: 'Surge espontaneamente nas bordas quando falta moradia ou a desigualdade/pobreza sobe.',
    regime: 'all',
    accentColor: '#d97706',
    accentHex: 0xb45309,
    gradientClass: 'from-amber-700 to-stone-800',
    cashCostM: 0,
    resourceCost: { materials: 0, energy: 0, water: 0, food: 0, labor: 0 },
    monthlyUpkeepM: 0,
    requiresRoad: false,
    maxLevel: 1,
    housing: 14,
    jobs: 2,
    energyGen: 0,
    energyUse: 2,
    waterGen: 0,
    foodGen: 0,
    materialsGen: 0,
    taxBaseM: 0.5,
    gdpWeight: 0.04,
    supplyBonus: -0.4,
    stabilityBonus: -1.3,
    innovationBonus: 0,
    humanCapitalBonus: -0.05,
    fxRelief: 0,
    inflationDelta: 0,
    impactBadges: ['Falta de Moradia'],
  },
];

export const BUILDING_BY_TYPE: Record<CityBuildingType, BuildingDefinition> =
  BUILDING_CATALOG.reduce((acc, def) => {
    acc[def.type] = def;
    return acc;
  }, {} as Record<CityBuildingType, BuildingDefinition>);

export function getActiveBuildRegime(
  systemId: EconomicSystemId,
  config: CountryConfig
): EconomicBuildRegime {
  if (systemId === 'communism' || (systemId === 'sandbox' && !config.policies.hasCurrency)) {
    return 'communist';
  }
  if (
    systemId === 'socialism' ||
    (systemId === 'sandbox' && config.policies.stateOwnershipPct >= 65)
  ) {
    return 'socialist';
  }
  return 'market';
}

export function getBuildableItemsForTab(
  tab: CityBuildTab,
  regime: EconomicBuildRegime
): BuildingDefinition[] {
  return BUILDING_CATALOG.filter(
    (def) => def.tab === tab && (def.regime === 'all' || def.regime === regime)
  );
}

export function tileIndex(x: number, z: number): number {
  return z * GRID_SIZE + x;
}

export function isValidGridCoord(x: number, z: number): boolean {
  return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

export function tileToWorld(x: number, z: number): { x: number; z: number } {
  return {
    x: -GRID_HALF_EXTENT + (x + 0.5) * TILE_WORLD_SIZE,
    z: -GRID_HALF_EXTENT + (z + 0.5) * TILE_WORLD_SIZE,
  };
}

export function isCoastTile(x: number, z: number): boolean {
  return x === 0 || x === GRID_SIZE - 1 || z === 0 || z === GRID_SIZE - 1;
}

export function hasAdjacentRoad(tiles: CityTile[], x: number, z: number): boolean {
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (const [dx, dz] of dirs) {
    const nx = x + dx;
    const nz = z + dz;
    if (!isValidGridCoord(nx, nz)) continue;
    const b = tiles[tileIndex(nx, nz)].building;
    if (b === 'road' || b === 'city_hall' || b === 'port_bridge') return true;
  }
  return false;
}

export function getRoadBitmask(tiles: CityTile[], x: number, z: number): number {
  // N=1 (z-1), E=2 (x+1), S=4 (z+1), W=8 (x-1)
  let mask = 0;
  const check = (nx: number, nz: number) => {
    if (!isValidGridCoord(nx, nz)) return false;
    const b = tiles[tileIndex(nx, nz)].building;
    return b === 'road' || b === 'city_hall' || b === 'starter_pier' || b === 'port_bridge';
  };
  if (check(x, z - 1)) mask |= 1;
  if (check(x + 1, z)) mask |= 2;
  if (check(x, z + 1)) mask |= 4;
  if (check(x - 1, z)) mask |= 8;
  return mask;
}

export function getLevelMultiplier(level: number): number {
  if (level <= 0) return 0;
  if (level === 1) return 1.0;
  if (level === 2) return 1.85;
  return 3.0;
}

export function canAffordBuilding(
  city: CityEconomyState,
  def: BuildingDefinition,
  hasCurrency: boolean,
  costMultiplier = 1
): { ok: boolean; reason?: string } {
  if (hasCurrency) {
    const cost = Math.round(def.cashCostM * costMultiplier);
    if (city.treasuryM < cost) {
      return { ok: false, reason: `Caixa insuficiente (precisa de ${cost}M)` };
    }
    return { ok: true };
  }

  const r = city.physicalResources;
  const needMat = Math.round(def.resourceCost.materials * costMultiplier);
  const needEn = Math.round(def.resourceCost.energy * costMultiplier);
  const needWat = Math.round(def.resourceCost.water * costMultiplier);
  const needFood = Math.round(def.resourceCost.food * costMultiplier);
  const needLab = Math.round(def.resourceCost.labor * costMultiplier);
  if (r.materials < needMat) return { ok: false, reason: `Faltam Materiais (${needMat})` };
  if (r.energy < needEn) return { ok: false, reason: `Falta Energia (${needEn})` };
  if (r.water < needWat) return { ok: false, reason: `Falta Água (${needWat})` };
  if (r.food < needFood) return { ok: false, reason: `Faltam Alimentos (${needFood})` };
  if (r.labor < needLab) return { ok: false, reason: `Faltam Horas de Trabalho (${needLab})` };
  return { ok: true };
}

export function validateTilePlacement(
  city: CityEconomyState,
  x: number,
  z: number,
  buildingType: CityBuildingType,
  hasCurrency: boolean
): { canPlace: boolean; reason?: string } {
  if (!isValidGridCoord(x, z)) {
    return { canPlace: false, reason: 'Fora da ilha' };
  }
  const tile = city.tiles[tileIndex(x, z)];
  const def = BUILDING_BY_TYPE[buildingType];
  if (!def || def.tab === 'special') {
    return { canPlace: false, reason: 'Edifício indisponível' };
  }
  if (tile.building && tile.building !== 'shanty') {
    return { canPlace: false, reason: 'Lote ocupado' };
  }
  if (def.requiresCoast && !isCoastTile(x, z)) {
    return { canPlace: false, reason: 'Construa na borda costeira da ilha' };
  }
  if (def.requiresRoad && !hasAdjacentRoad(city.tiles, x, z)) {
    return { canPlace: false, reason: 'Requer estrada adjacente' };
  }
  const afford = canAffordBuilding(city, def, hasCurrency, 1);
  if (!afford.ok) {
    return { canPlace: false, reason: afford.reason };
  }
  return { canPlace: true };
}

export interface CityEnvironmentModifiers {
  weather?: WeatherState;
  foodBonus?: number;
  waterBonus?: number;
  energyBonus?: number;
  materialsBonus?: number;
  treasuryDeltaM?: number;
  supplyDelta?: number;
  stabilityDelta?: number;
  inflationDelta?: number;
  fxRelief?: number;
  tfpMonthlyBonus?: number;
  // Demographic, urban side-effects & pension coupling
  skilledEfficiency?: number; // 0.52..1.0
  pollutionHappinessPenalty?: number;
  securityStabilityPenalty?: number;
  pensionCashDeltaM?: number;
  extraFoodDemand?: number;
  extraWaterDemand?: number;
  extraEnergyDemand?: number;
  rentStress?: boolean;
  populationPeopleOverride?: number;
}

export function computeCityMetrics(
  tiles: CityTile[],
  config: CountryConfig,
  env?: CityEnvironmentModifiers
): CityResourceMetrics {
  let energyGenerated = Math.max(0, env?.energyBonus ?? 0);
  let energyConsumed = Math.max(0, env?.extraEnergyDemand ?? 0);
  let waterGenerated = Math.max(0, env?.waterBonus ?? 0);
  let foodGenerated = Math.max(0, env?.foodBonus ?? 0);
  let housingCapacity = 0;
  let jobsTotal = 0;
  let materialsProduced = Math.max(0, env?.materialsBonus ?? 0);
  let rawTaxBaseM = 0;
  let monthlyUpkeepM = 0;
  let gdpWeightSum = 0;
  let supplyBonus = 0;
  let stabilityBonus = 0;
  let innovationBonus = 0;
  let humanCapitalBonus = 0;
  let fxRelief = env?.fxRelief ?? 0;
  let inflationDelta = env?.inflationDelta ?? 0;
  let totalBuildings = 0;
  let shantyCount = 0;

  const solarMult = env?.weather?.solarMult ?? 1.0;
  const farmMult = env?.weather?.farmMult ?? 1.0;
  const waterMult = env?.weather?.waterMult ?? 1.0;
  const skilledEff = clamp(env?.skilledEfficiency ?? 1.0, 0.52, 1.0);

  for (const tile of tiles) {
    if (!tile.building) continue;
    const def = BUILDING_BY_TYPE[tile.building];
    if (!def) continue;

    if (tile.building === 'shanty') shantyCount++;
    if (tile.building !== 'road') totalBuildings++;

    // Zonas demarcadas vazias (level === 0) ainda não produzem
    if (tile.level <= 0) {
      monthlyUpkeepM += def.monthlyUpkeepM * 0.25;
      continue;
    }

    const mult = getLevelMultiplier(tile.level);
    const eMult = tile.building === 'solar_plant' ? solarMult : 1.0;
    const wMult = tile.building === 'water_station' ? waterMult : 1.0;
    const fMult =
      tile.building === 'modern_farm' ||
      tile.building === 'collective_farm' ||
      tile.building === 'agro_coop'
        ? farmMult
        : 1.0;

    // Advanced buildings requiring skilled workforce operate at reduced efficiency if skilled labor is scarce
    const isSkilledBuilding =
      tile.building === 'tech_park' ||
      tile.building === 'zone_tech' ||
      tile.building === 'hospital' ||
      tile.building === 'university' ||
      tile.building === 'school' ||
      tile.building === 'senior_center' ||
      ((tile.building === 'zone_commercial' ||
        tile.building === 'zone_industrial' ||
        tile.building === 'state_factory') &&
        tile.level >= 2);
    const effMult = isSkilledBuilding ? skilledEff : 1.0;

    energyGenerated += def.energyGen * mult * eMult * (tile.building === 'wind_park' ? (0.75 + 0.25 * skilledEff) : 1);
    energyConsumed += def.energyUse * mult;
    waterGenerated += def.waterGen * mult * wMult;
    foodGenerated += def.foodGen * mult * fMult;
    housingCapacity += def.housing * mult;
    jobsTotal += def.jobs * mult;
    materialsProduced += def.materialsGen * mult * effMult;
    rawTaxBaseM += def.taxBaseM * mult * effMult;
    monthlyUpkeepM += def.monthlyUpkeepM * (1 + (tile.level - 1) * 0.45);
    gdpWeightSum += def.gdpWeight * mult * effMult;
    supplyBonus += def.supplyBonus * mult * effMult;
    stabilityBonus += def.stabilityBonus * Math.sqrt(mult) * effMult;
    innovationBonus += def.innovationBonus * mult * effMult;
    humanCapitalBonus += def.humanCapitalBonus * Math.sqrt(mult) * effMult;
    fxRelief += def.fxRelief * Math.sqrt(mult) * effMult;
    inflationDelta += def.inflationDelta * Math.sqrt(mult);
  }

  // Allow negative foodBonus (from exports) to be subtracted safely
  if ((env?.foodBonus ?? 0) < 0) {
    foodGenerated = Math.max(0, foodGenerated + (env?.foodBonus ?? 0));
  }

  // População em unidades proporcionais (sincronizada com demografia real quando disponível)
  const populationUnits =
    typeof env?.populationPeopleOverride === 'number' && env.populationPeopleOverride > 0
      ? Math.max(12, Math.round(env.populationPeopleOverride / 40))
      : Math.max(
          24,
          Math.round(Math.min(housingCapacity * 1.15, Math.max(24, housingCapacity * 0.82 + jobsTotal * 0.28)))
        );
  const waterConsumed = Math.max(
    18,
    Math.round(populationUnits * 0.52 + Math.max(0, env?.extraWaterDemand ?? 0))
  );
  const foodConsumed = Math.max(
    20,
    Math.round(populationUnits * 0.55 + Math.max(0, env?.extraFoodDemand ?? 0))
  );
  const laborAvailable = Math.max(20, Math.round(populationUnits * 0.65));

  // Penalidades se faltar energia, água potável ou alimento na cidade
  const energyRatio = energyConsumed > 0 ? energyGenerated / energyConsumed : 1.5;
  const waterRatio = waterConsumed > 0 ? waterGenerated / waterConsumed : 1.5;
  const foodRatio = foodConsumed > 0 ? foodGenerated / foodConsumed : 1.5;
  const energyDeficitPenalty = energyRatio < 1 ? (1 - energyRatio) * 14 : 0;
  const waterDeficitPenalty = waterRatio < 1 ? (1 - waterRatio) * 16 : 0;
  const foodDeficitPenalty = foodRatio < 1 ? (1 - foodRatio) * 16 : 0;

  const taxRateFactor = clamp(config.policies.taxBurdenPct / 30, 0.35, 1.85);
  const pensionCash = env?.pensionCashDeltaM ?? 0;
  const monthlyRevenueM = Math.max(
    0,
    rawTaxBaseM * taxRateFactor * clamp(energyRatio, 0.5, 1.1) +
      Math.max(0, env?.treasuryDeltaM ?? 0) +
      Math.max(0, pensionCash)
  );
  const totalUpkeepM =
    monthlyUpkeepM + Math.max(0, -(env?.treasuryDeltaM ?? 0)) + Math.max(0, -pensionCash);
  const netCashFlowM = monthlyRevenueM - totalUpkeepM;

  // Conversão segura e suave para deltas macroeconômicos (zero NaN / sem explosão exponencial)
  const cityGdpBonusMonthly = clamp(
    Math.log1p(gdpWeightSum) * 0.0014 +
      (env?.tfpMonthlyBonus ?? 0) -
      (energyDeficitPenalty + waterDeficitPenalty * 0.7 + foodDeficitPenalty) * 0.00018,
    -0.006,
    0.0085
  );

  const pollutionPen = Math.max(0, env?.pollutionHappinessPenalty ?? 0);
  const securityPen = Math.max(0, env?.securityStabilityPenalty ?? 0);

  return {
    energyGenerated: Math.round(energyGenerated),
    energyConsumed: Math.round(energyConsumed),
    waterGenerated: Math.round(waterGenerated),
    waterConsumed: Math.round(waterConsumed),
    foodGenerated: Math.round(foodGenerated),
    foodConsumed: Math.round(foodConsumed),
    housingCapacity: Math.round(housingCapacity),
    populationUnits,
    jobsTotal: Math.round(jobsTotal),
    materialsProduced: Math.round(materialsProduced),
    laborAvailable,
    monthlyRevenueM: Number(monthlyRevenueM.toFixed(1)),
    monthlyUpkeepM: Number(totalUpkeepM.toFixed(1)),
    netCashFlowM: Number(netCashFlowM.toFixed(1)),
    cityGdpBonusMonthly,
    citySupplyBonus: clamp(
      supplyBonus * 0.45 +
        (env?.supplyDelta ?? 0) -
        energyDeficitPenalty -
        waterDeficitPenalty * 0.7 -
        foodDeficitPenalty,
      -24,
      18
    ),
    cityStabilityBonus: clamp(
      stabilityBonus * 0.45 +
        (env?.stabilityDelta ?? 0) -
        energyDeficitPenalty * 0.7 -
        waterDeficitPenalty * 0.95 -
        foodDeficitPenalty * 0.9 -
        pollutionPen -
        securityPen,
      -26,
      16
    ),
    cityInnovationBonus: clamp(innovationBonus * 0.00045, 0, 0.0045),
    cityHumanCapitalBonus: clamp(
      humanCapitalBonus * 0.00045 - waterDeficitPenalty * 0.00012,
      -0.0025,
      0.0045
    ),
    cityFxRelief: clamp(fxRelief, -0.014, 0.012),
    cityInflationDelta: clamp(inflationDelta + foodDeficitPenalty * 0.14, -4.0, 6.5),
    totalBuildings,
    shantyCount,
  };
}

/**
 * Creates a brand-new starter 20x20 island city from scratch:
 * - City Hall at center (10, 10)
 * - 5 connected starter road tiles (10,11), (10,12), (10,13), (9,11), (11,11)
 * - Starter Pier at southern coastal edge (10, 19)
 * - Procedural low-poly pines, oaks & rocks scattered naturally across empty lots
 */
export function createInitialCityState(config: CountryConfig): CityEconomyState {
  const tiles: CityTile[] = [];
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const r = rand();
      const distCenter = Math.hypot(x - 10, z - 10);
      let naturalProp: NaturalPropKind = 'none';
      if (distCenter > 3.2 && !isCoastTile(x, z)) {
        if (r < 0.13) naturalProp = 'pine';
        else if (r < 0.22) naturalProp = 'oak';
        else if (r < 0.26) naturalProp = 'rock';
      } else if (isCoastTile(x, z) && r < 0.14) {
        naturalProp = 'rock';
      }

      tiles.push({
        x,
        z,
        building: null,
        level: 0,
        builtAtMonth: 0,
        naturalProp,
        variant: Math.floor(rand() * 4),
      });
    }
  }

  const placeStarter = (x: number, z: number, building: CityBuildingType, level = 1) => {
    const t = tiles[tileIndex(x, z)];
    t.building = building;
    t.level = level;
    t.naturalProp = 'none';
    t.builtAtMonth = 0;
  };

  // Prefeitura no centro exato
  placeStarter(10, 10, 'city_hall', 1);

  // 5 trechos de estrada conectados em frente à Prefeitura (prontos para construir ao lado!)
  placeStarter(10, 11, 'road', 1);
  placeStarter(9, 11, 'road', 1);
  placeStarter(11, 11, 'road', 1);
  placeStarter(10, 12, 'road', 1);
  placeStarter(10, 13, 'road', 1);

  // Píer Inicial na borda d'água sul
  placeStarter(10, 19, 'starter_pier', 1);

  const metrics = computeCityMetrics(tiles, config);

  return {
    gridSize: GRID_SIZE,
    tiles,
    treasuryM: 1200, // Caixa inicial confortável para começar a cidade do zero
    physicalResources: {
      materials: 320,
      energy: 140,
      water: 180,
      food: 240,
      labor: 220,
    },
    metrics,
    lastActionId: 0,
    lastBuiltTile: null,
    lastDemolishedTile: null,
  };
}

/**
 * Advances city economy by 1 month:
 * - Updates cash treasury OR physical resources
 * - Private zones organically construct (Lv 0 -> 1) and evolve (Lv 1 -> 2 -> 3) in market regimes
 * - Spawns or clears dynamic periphery shanties based on housing deficit, poverty and Gini
 */
export function stepCityEconomyMonth(
  prevCity: CityEconomyState,
  config: CountryConfig,
  systemId: EconomicSystemId,
  prevSnapshot: MonthlySnapshot,
  nextMonth: number,
  env?: CityEnvironmentModifiers
): {
  city: CityEconomyState;
  autoUpgrades: Array<{ x: number; z: number; name: string; newLevel: number }>;
} {
  const tiles = prevCity.tiles.map((t) => ({ ...t }));
  const regime = getActiveBuildRegime(systemId, config);
  const autoUpgrades: Array<{ x: number; z: number; name: string; newLevel: number }> = [];

  const preMetrics = computeCityMetrics(tiles, config, env);
  const hasPower = preMetrics.energyGenerated >= preMetrics.energyConsumed * 0.85;
  const hasFood = preMetrics.foodGenerated >= preMetrics.foodConsumed * 0.75;

  // 1. Crescimento orgânico privado (Capitalismo e Economia Mista)
  if (regime === 'market') {
    const interest = prevSnapshot.interestRateAnnualPct ?? 8;
    const tax = config.policies.taxBurdenPct;
    const marketHealth =
      (interest < 14 ? 0.35 : 0.1) +
      (tax < 40 ? 0.3 : 0.08) +
      (prevSnapshot.socialStability > 45 ? 0.25 : 0.05) +
      (hasPower ? 0.25 : -0.3) +
      (hasFood ? 0.15 : -0.2);

    // Máximo de 3 construções/evoluções privadas por mês para ritmo orgânico
    let budgetOps = marketHealth > 0.65 ? 3 : marketHealth > 0.3 ? 2 : 1;

    // Primeiro: construir Nv 1 em zonas demarcadas vazias conectadas à estrada
    for (let i = 0; i < tiles.length && budgetOps > 0; i++) {
      const idx = (i * 13 + nextMonth * 7) % tiles.length;
      const tile = tiles[idx];
      if (!tile.building) continue;
      const def = BUILDING_BY_TYPE[tile.building];
      if (!def?.isPrivateZone || tile.level !== 0) continue;
      if (!hasAdjacentRoad(tiles, tile.x, tile.z)) continue;

      tile.level = 1;
      tile.builtAtMonth = nextMonth;
      autoUpgrades.push({ x: tile.x, z: tile.z, name: def.shortName, newLevel: 1 });
      budgetOps--;
    }

    // Segundo: evoluir Nv 1 -> 2 -> 3 quando a economia vai bem
    if (marketHealth > 0.52 && budgetOps > 0) {
      for (let i = 0; i < tiles.length && budgetOps > 0; i++) {
        const idx = (i * 17 + nextMonth * 11) % tiles.length;
        const tile = tiles[idx];
        if (!tile.building) continue;
        const def = BUILDING_BY_TYPE[tile.building];
        if (!def?.isPrivateZone || tile.level < 1 || tile.level >= def.maxLevel) continue;
        if (nextMonth - tile.builtAtMonth < 4) continue; // maturação mínima de 4 meses

        // Requisitos para Nv 3: estabilidade e inovação/serviços
        if (tile.level === 2 && (prevSnapshot.socialStability < 58 || !hasPower)) continue;

        tile.level += 1;
        tile.builtAtMonth = nextMonth;
        autoUpgrades.push({ x: tile.x, z: tile.z, name: def.shortName, newLevel: tile.level });
        budgetOps--;
      }
    }
  }

  // 2. Periferia Dinâmica (moradias precárias nas bordas quando falta moradia, aluguel dispara ou Gini/pobreza sobe)
  const housingStress =
    preMetrics.jobsTotal > preMetrics.housingCapacity * 1.15 || Boolean(env?.rentStress);
  const povertyStress = prevSnapshot.povertyRatePct > 23 || prevSnapshot.gini > 0.56;
  const shouldSpawnShanty = (housingStress || povertyStress) && preMetrics.shantyCount < 14;
  const shouldClearShanty =
    !housingStress && prevSnapshot.povertyRatePct < 17 && prevSnapshot.gini < 0.5 && preMetrics.shantyCount > 0;

  if (shouldSpawnShanty && nextMonth % 2 === 0) {
    // Procura lote vazio nas bordas externas (anel 1..2 da borda)
    for (let attempt = 0; attempt < 40; attempt++) {
      const idx = (attempt * 23 + nextMonth * 19) % tiles.length;
      const t = tiles[idx];
      const nearEdge = t.x <= 2 || t.x >= GRID_SIZE - 3 || t.z <= 2 || t.z >= GRID_SIZE - 3;
      if (nearEdge && !isCoastTile(t.x, t.z) && !t.building) {
        t.building = 'shanty';
        t.level = 1;
        t.naturalProp = 'none';
        t.builtAtMonth = nextMonth;
        break;
      }
    }
  } else if (shouldClearShanty) {
    const shantyTile = tiles.find((t) => t.building === 'shanty');
    if (shantyTile) {
      shantyTile.building = null;
      shantyTile.level = 0;
    }
  }

  const metrics = computeCityMetrics(tiles, config, env);

  // 3. Atualiza Caixa (sistemas com moeda) ou Recursos Físicos (Comunismo / sem moeda)
  const nextTreasuryM = clamp(
    prevCity.treasuryM + metrics.netCashFlowM + 18, // +18M base de repasse federal/estadual
    0,
    99999
  );

  const prevRes = prevCity.physicalResources;
  const nextPhysical: PhysicalResources = {
    materials: clamp(
      Math.round(prevRes.materials + Math.max(8, metrics.materialsProduced * 0.45)),
      0,
      9999
    ),
    energy: clamp(
      Math.round(Math.max(10, metrics.energyGenerated - metrics.energyConsumed * 0.55) + prevRes.energy * 0.5),
      0,
      9999
    ),
    water: clamp(
      Math.round(prevRes.water * 0.55 + Math.max(12, metrics.waterGenerated - metrics.waterConsumed * 0.45)),
      0,
      9999
    ),
    food: clamp(
      Math.round(prevRes.food * 0.6 + Math.max(12, metrics.foodGenerated - metrics.foodConsumed * 0.45)),
      0,
      9999
    ),
    labor: clamp(
      Math.round(Math.max(25, metrics.laborAvailable * 1.4)),
      0,
      9999
    ),
  };

  return {
    city: {
      ...prevCity,
      tiles,
      treasuryM: Number(nextTreasuryM.toFixed(1)),
      physicalResources: nextPhysical,
      metrics,
    },
    autoUpgrades,
  };
}

export function formatCostCompact(
  def: BuildingDefinition,
  hasCurrency: boolean,
  currencySymbol: string,
  multiplier = 1
): string {
  if (hasCurrency) {
    const val = Math.round(def.cashCostM * multiplier);
    if (val >= 1000) {
      return `${currencySymbol} ${formatNumberBR(val / 1000, 2)} bi`;
    }
    return `${currencySymbol} ${val}M`;
  }
  const parts: string[] = [];
  const m = Math.round(def.resourceCost.materials * multiplier);
  const e = Math.round(def.resourceCost.energy * multiplier);
  const w = Math.round(def.resourceCost.water * multiplier);
  const f = Math.round(def.resourceCost.food * multiplier);
  const l = Math.round(def.resourceCost.labor * multiplier);
  if (m > 0) parts.push(`${m} Mat`);
  if (e > 0) parts.push(`${e} Ene`);
  if (w > 0) parts.push(`${w} Ág`);
  if (f > 0) parts.push(`${f} Com`);
  if (l > 0) parts.push(`${l} Trab`);
  return parts.length > 0 ? parts.join(' · ') : 'Gratuito';
}
