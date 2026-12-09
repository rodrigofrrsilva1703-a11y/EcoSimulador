import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ArrowUpCircle,
  Clock,
  Compass,
  Moon,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  X,
} from 'lucide-react';
import {
  CelebrationEvent,
  CityBuildingType,
  CityEconomyState,
  CityTile,
  CityToolMode,
  CountryConfig,
  DemographicsState,
  DiplomacyState,
  EconomicSystemId,
  MonthlySnapshot,
  ShockType,
  UrbanSideEffectsState,
  WeatherState,
} from '../types/economy';
import {
  BUILDING_BY_TYPE,
  GRID_HALF_EXTENT,
  GRID_SIZE,
  TILE_WORLD_SIZE,
  canAffordBuilding,
  formatCostCompact,
  getRoadBitmask,
  isValidGridCoord,
  tileIndex,
  tileToWorld,
  validateTilePlacement,
} from '../engine/cityGrid';
import { computeDiplomacyEffects } from '../engine/diplomacy';
import { isBuildingRequiringSkilledWorkforce } from '../engine/demographics';
import { AnimatedPartRef, BuildingFactory } from '../three/buildingFactory';
import { buildOrganicIslandTerrain } from '../three/islandTerrain';
import {
  CargoShipSystem,
  CitizenCrowdSystem,
  CoastalMarineSystem,
  FloatingStatusSystem,
  FloatingTextSystem,
  IndustrialSmokeSystem,
  RoadTrafficSystem,
  WeatherAndSkySystem,
} from '../three/livingCityFx';

export type TimeOfDayMode = 'auto' | 'day' | 'sunset' | 'night';

interface CityScene3DProps {
  config: CountryConfig;
  snapshot: MonthlySnapshot;
  currentMonth: number;
  activeShockTypes: ShockType[];
  selectedSystemId: EconomicSystemId;
  governedSystemId: EconomicSystemId | null;
  city: CityEconomyState;
  diplomacy: DiplomacyState;
  weather: WeatherState;
  demographics: DemographicsState;
  urbanEffects: UrbanSideEffectsState;
  toolMode: CityToolMode;
  lastCelebrationEvent: CelebrationEvent | null;
  onPlaceBuilding: (x: number, z: number, type: CityBuildingType) => void;
  onBatchPlaceBuildings?: (coords: Array<{ x: number; z: number }>, type: CityBuildingType) => void;
  onUpgradeBuilding: (x: number, z: number) => void;
  onDemolishBuilding: (x: number, z: number) => void;
  onBatchDemolishBuildings?: (coords: Array<{ x: number; z: number }>,) => void;
  onCancelTool: () => void;
}

const DRAG_PAINT_BUILDINGS = new Set<CityBuildingType>([
  'road',
  'zone_residential',
  'zone_commercial',
  'zone_industrial',
  'zone_tech',
]);

function isDragPaintTool(mode: CityToolMode): boolean {
  if (mode.kind === 'demolish') return true;
  if (mode.kind === 'build') return DRAG_PAINT_BUILDINGS.has(mode.buildingType);
  return false;
}

function traceGridLine(
  x0: number,
  z0: number,
  x1: number,
  z1: number
): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  let cx = x0;
  let cz = z0;
  const dx = Math.abs(x1 - x0);
  const dz = Math.abs(z1 - z0);
  const sx = x0 < x1 ? 1 : -1;
  const sz = z0 < z1 ? 1 : -1;
  let err = dx - dz;
  let guard = 0;
  while (guard++ < 64) {
    out.push({ x: cx, z: cz });
    if (cx === x1 && cz === z1) break;
    const e2 = err * 2;
    if (e2 > -dz) {
      err -= dz;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cz += sz;
    }
  }
  return out;
}

interface TileSceneEntry {
  key: string;
  group: THREE.Group;
  animatedParts: AnimatedPartRef[];
  smokeOrigins: Array<{ x: number; y: number; z: number }>;
}

interface BuildAnim {
  idx: number;
  group: THREE.Group;
  crane: THREE.Group | null;
  craneParts: AnimatedPartRef[];
  elapsed: number;
  duration: number;
}

interface DemolishAnim {
  group: THREE.Group;
  elapsed: number;
  duration: number;
}

interface HoverStatus {
  x: number;
  z: number;
  valid: boolean;
  reason?: string;
}

function getTileLocalDemand(tile: CityTile, snapshot: MonthlySnapshot, city: CityEconomyState): string {
  const b = tile.building;
  if (!b) return 'Terreno livre pronto para urbanização.';
  if (b === 'shanty') {
    return 'Assentamento informal: construa moradias, reduza o Gini ou amplie serviços públicos para reurbanizar.';
  }
  if (b === 'city_hall') {
    return snapshot.socialStability < 40
      ? 'Manifestantes ocupam a praça cívica cobrando alívio no custo de vida e serviços públicos.'
      : 'Centro administrativo operando normalmente. Aprovação social acompanha o abastecimento e empregos.';
  }
  if (b === 'starter_pier' || b === 'port_bridge') {
    return 'Operadores portuários destacam que o escoamento marítimo alivia o câmbio e amplia receitas.';
  }
  if (city.metrics.waterGenerated < city.metrics.waterConsumed) {
    return 'Alerta de sede: falta água potável nos bairros. Construa ou expanda uma Estação de Água.';
  }
  if (city.metrics.energyGenerated < city.metrics.energyConsumed) {
    return 'Alerta local: falta energia elétrica reduz o ritmo de produção e evolução dos bairros.';
  }
  if (city.metrics.foodGenerated < city.metrics.foodConsumed) {
    return 'Moradores relatam preços altos de alimentos; novas fazendas estabilizam o abastecimento.';
  }
  if (b === 'zone_residential' || b === 'state_housing' || b === 'coop_village') {
    return snapshot.inflationAnnualPct !== null && snapshot.inflationAnnualPct > 8
      ? 'Famílias sentem perda do poder de compra com a inflação elevada.'
      : 'Bairro valorizado! Boas conexões viárias e parques elevam a satisfação local.';
  }
  if (b === 'zone_commercial' || b === 'dist_center') {
    return snapshot.interestRateAnnualPct !== null && snapshot.interestRateAnnualPct > 11
      ? 'Comerciantes reclamam de crédito caro e juros elevados segurando o consumo.'
      : 'Movimento comercial aquecido impulsionando a arrecadação municipal.';
  }
  if (b === 'zone_industrial' || b === 'state_factory' || b === 'comm_workshop') {
    return 'Setor produtivo demanda energia estável, vias conectadas e mão de obra qualificada.';
  }
  if (b === 'zone_tech' || b === 'tech_park') {
    return 'Cluster de inovação elevando a produtividade e a renda média da cidade.';
  }
  if (b === 'hospital' || b === 'university' || b === 'police_court') {
    return 'Serviço público essencial fortalecendo a saúde, educação e estabilidade da cidade.';
  }
  return 'Estrutura operando em regime normal dentro da malha urbana.';
}

function getBuildFloaterCopy(buildingType: CityBuildingType, level: number): { text: string; color: string } | null {
  if (buildingType === 'road') return null;
  if (level >= 2) return { text: `Nível ${level}!`, color: '#38bdf8' };
  const def = BUILDING_BY_TYPE[buildingType];
  if (!def) return null;
  if (def.waterGen > 0) return { text: `+${def.waterGen} Água`, color: '#38bdf8' };
  if (def.energyGen > 0) return { text: `+${def.energyGen} ⚡`, color: '#fbbf24' };
  if (def.foodGen > 0) return { text: `+${def.foodGen} Comida`, color: '#a3e635' };
  if (def.housing > 0) return { text: `+${def.housing} Moradia`, color: '#34d399' };
  if (def.jobs > 0) return { text: `+${def.jobs} Empr.`, color: '#38bdf8' };
  if (def.stabilityBonus >= 1.5) return { text: `+Felicidade`, color: '#34d399' };
  return null;
}

export const CityScene3D: React.FC<CityScene3DProps> = ({
  config,
  snapshot,
  currentMonth,
  activeShockTypes,
  selectedSystemId,
  governedSystemId,
  city,
  diplomacy,
  weather,
  demographics,
  urbanEffects,
  toolMode,
  lastCelebrationEvent,
  onPlaceBuilding,
  onBatchPlaceBuildings,
  onUpgradeBuilding,
  onDemolishBuilding,
  onBatchDemolishBuildings,
  onCancelTool,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapMenusRef = useRef<HTMLDivElement | null>(null);

  const [timeMode, setTimeMode] = useState<TimeOfDayMode>('auto');
  const [openMapMenu, setOpenMapMenu] = useState<'time' | 'camera' | null>(null);
  const [dragCount, setDragCount] = useState<number>(0);
  const timeModeRef = useRef<TimeOfDayMode>('auto');
  timeModeRef.current = timeMode;

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const cityRef = useRef(city);
  cityRef.current = city;
  const diplomacyRef = useRef(diplomacy);
  diplomacyRef.current = diplomacy;
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const demographicsRef = useRef(demographics);
  demographicsRef.current = demographics;
  const urbanEffectsRef = useRef(urbanEffects);
  urbanEffectsRef.current = urbanEffects;
  const configRef = useRef(config);
  configRef.current = config;
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const governedIdRef = useRef<EconomicSystemId>(governedSystemId ?? selectedSystemId);
  governedIdRef.current = governedSystemId ?? selectedSystemId;
  const activeShocksRef = useRef<ShockType[]>(activeShockTypes);
  activeShocksRef.current = activeShockTypes;

  const callbacksRef = useRef({
    onPlaceBuilding,
    onBatchPlaceBuildings,
    onDemolishBuilding,
    onBatchDemolishBuildings,
    onCancelTool,
  });
  callbacksRef.current = {
    onPlaceBuilding,
    onBatchPlaceBuildings,
    onDemolishBuilding,
    onBatchDemolishBuildings,
    onCancelTool,
  };

  const [inspectedCoords, setInspectedCoords] = useState<{ x: number; z: number } | null>(null);
  const [hoverStatus, setHoverStatus] = useState<HoverStatus | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [celebrationBanner, setCelebrationBanner] = useState<string | null>(null);

  const cameraPresetRef = useRef<((preset: 'island' | 'center' | 'close') => void) | null>(null);
  const reconcileCityRef = useRef<((animateNew: boolean) => void) | null>(null);
  const refreshGhostRef = useRef<(() => void) | null>(null);
  const syncToolControlsRef = useRef<(() => void) | null>(null);
  const syncStatusSpritesRef = useRef<(() => void) | null>(null);
  const setInspectRingRef = useRef<((coords: { x: number; z: number } | null) => void) | null>(null);
  const triggerCelebrationRef = useRef<
    ((tileX?: number, tileZ?: number, isStage?: boolean) => void) | null
  >(null);
  const spawnFloaterRef = useRef<
    ((x: number, z: number, y: number, text: string, color?: string) => void) | null
  >(null);

  const lastCelebrationIdRef = useRef<string | null>(null);
  const prevMonthRef = useRef<number>(currentMonth);

  // Close compact top-left popovers when clicking outside
  useEffect(() => {
    if (!openMapMenu) return;
    const onDocDown = (e: MouseEvent) => {
      if (mapMenusRef.current && !mapMenusRef.current.contains(e.target as Node)) {
        setOpenMapMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [openMapMenu]);

  // Sync 3D inspect ring position
  useEffect(() => {
    setInspectRingRef.current?.(inspectedCoords);
  }, [inspectedCoords]);

  // Clear inspected panel, update smart grid visibility & OrbitControls mouse mapping on tool switch
  useEffect(() => {
    if (toolMode.kind !== 'inspect') {
      setInspectedCoords(null);
    }
    syncToolControlsRef.current?.();
    refreshGhostRef.current?.();
  }, [toolMode]);

  // Reconcile 3D city tiles & floating status icons whenever city, snapshot, demographics or urban side-effects update
  useEffect(() => {
    reconcileCityRef.current?.(true);
    refreshGhostRef.current?.();
    syncStatusSpritesRef.current?.();
  }, [
    city.tiles,
    city.lastActionId,
    snapshot.socialStability,
    snapshot.supplyIndex,
    demographics.skilledShortageTiles.length,
    urbanEffects.pollutedResidentialCount,
    urbanEffects.securityScore,
  ]);

  // Spawn monthly revenue / physical output floater when a simulation month completes
  useEffect(() => {
    if (currentMonth > prevMonthRef.current) {
      prevMonthRef.current = currentMonth;
      const govId = governedIdRef.current;
      const hasCurrency = !(govId === 'communism' || (govId === 'sandbox' && !config.policies.hasCurrency));
      const chPos = tileToWorld(10, 10);

      if (hasCurrency) {
        const net = Math.round(city.metrics.netCashFlowM);
        if (net !== 0) {
          spawnFloaterRef.current?.(
            chPos.x,
            chPos.z,
            2.5,
            `${net > 0 ? '+' : ''}${config.currencySymbol} ${net}M`,
            net > 0 ? '#34d399' : '#fb7185'
          );
        }
      } else {
        const mat = Math.round(city.metrics.materialsProduced);
        const en = Math.round(city.metrics.energyGenerated);
        spawnFloaterRef.current?.(
          chPos.x,
          chPos.z,
          2.5,
          `+${mat} Mat · +${en} ⚡`,
          '#fbbf24'
        );
      }
    } else if (currentMonth < prevMonthRef.current) {
      prevMonthRef.current = currentMonth;
    }
  }, [currentMonth, city.metrics, config.currencySymbol, config.policies.hasCurrency]);

  // Trigger positive 3D celebration wave & fireworks on stage-ups / upgrades / missions
  useEffect(() => {
    if (!lastCelebrationEvent || lastCelebrationEvent.id === lastCelebrationIdRef.current) return;
    lastCelebrationIdRef.current = lastCelebrationEvent.id;
    setCelebrationBanner(lastCelebrationEvent.label);
    triggerCelebrationRef.current?.(
      lastCelebrationEvent.tileX,
      lastCelebrationEvent.tileZ,
      lastCelebrationEvent.kind === 'stage'
    );

    if (
      typeof lastCelebrationEvent.tileX === 'number' &&
      typeof lastCelebrationEvent.tileZ === 'number'
    ) {
      const w = tileToWorld(lastCelebrationEvent.tileX, lastCelebrationEvent.tileZ);
      const t = cityRef.current.tiles[tileIndex(lastCelebrationEvent.tileX, lastCelebrationEvent.tileZ)];
      spawnFloaterRef.current?.(
        w.x,
        w.z,
        2.6,
        t && t.level >= 2 ? `Nível ${t.level}!` : 'Expandido!',
        '#38bdf8'
      );
    } else if (lastCelebrationEvent.kind === 'stage') {
      const ch = tileToWorld(10, 10);
      spawnFloaterRef.current?.(ch.x, ch.z, 3.2, 'Novo Estágio!', '#fbbf24');
    }

    const timer = window.setTimeout(
      () => setCelebrationBanner(null),
      lastCelebrationEvent.kind === 'stage' ? 5200 : 3800
    );
    return () => window.clearTimeout(timer);
  }, [lastCelebrationEvent]);

  // Main Three.js WebGL Lifecycle (runs ONCE on mount)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 340);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color('#3582c9');
    scene.background = bgColor;
    const sceneFog = new THREE.FogExp2('#3582c9', 0.0046);
    scene.fog = sceneFog;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 340);
    camera.position.set(25, 25, 31);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.screenSpacePanning = false;
    controls.enablePan = true;
    controls.minDistance = 8.5;
    controls.maxDistance = 96;
    controls.maxPolarAngle = Math.PI * 0.455;
    controls.minPolarAngle = 0.22;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.target.set(0, 0, 2);
    controls.update();

    cameraPresetRef.current = (preset) => {
      if (preset === 'island') {
        camera.position.set(39, 36, 45);
        controls.target.set(0, 0, 0);
      } else if (preset === 'center') {
        camera.position.set(20, 20, 24);
        controls.target.set(0, 0, 2);
      } else {
        camera.position.set(10, 9.5, 13);
        controls.target.set(0, 0, 3);
      }
      controls.update();
    };

    // Cinematic Warm/Cool Outdoor Lighting Rig (Day / Sunset / Night)
    const hemiLight = new THREE.HemisphereLight('#c8e8ff', '#3a5743', 1.0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff2d6', 1.82);
    sunLight.position.set(34, 48, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 148;
    const shadowBound = 32;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 3;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#7cc0ff', 0.46);
    rimLight.position.set(-36, 22, -30);
    scene.add(rimLight);

    // =========================================================================
    // ORGANIC LOW-POLY INDIE ISLAND, TURQUOISE SHALLOWS & SMART GRID
    // =========================================================================
    const envGeos: THREE.BufferGeometry[] = [];
    const envMats: THREE.Material[] = [];

    const islandTerrain = buildOrganicIslandTerrain(renderer.capabilities.getMaxAnisotropy());
    scene.add(islandTerrain.group);

    // Smart conditional 20×20 grid: HIDDEN in inspect mode, subtle when building/demolishing
    const gridPoints: number[] = [];
    for (let i = 0; i <= GRID_SIZE; i++) {
      const pos = -GRID_HALF_EXTENT + i * TILE_WORLD_SIZE;
      gridPoints.push(-GRID_HALF_EXTENT, 0.018, pos, GRID_HALF_EXTENT, 0.018, pos);
      gridPoints.push(pos, 0.018, -GRID_HALF_EXTENT, pos, 0.018, GRID_HALF_EXTENT);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPoints, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: '#f0fdf4',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    envGeos.push(gridGeo);
    envMats.push(gridMat);
    const gridLines = new THREE.LineSegments(gridGeo, gridMat);
    gridLines.visible = toolModeRef.current.kind !== 'inspect';
    scene.add(gridLines);

    // =========================================================================
    // BUILDING FACTORY & LIVING CITY FX SUBSYSTEMS
    // =========================================================================
    const factory = new BuildingFactory(renderer.capabilities.getMaxAnisotropy());
    const cityGroup = new THREE.Group();
    scene.add(cityGroup);

    const trafficSystem = new RoadTrafficSystem(36);
    scene.add(trafficSystem.group);

    const marineSystem = new CoastalMarineSystem();
    scene.add(marineSystem.group);

    const smokeSystem = new IndustrialSmokeSystem(44);
    scene.add(smokeSystem.group);

    const statusSystem = new FloatingStatusSystem(26);
    scene.add(statusSystem.group);

    const floatingTextSystem = new FloatingTextSystem();
    scene.add(floatingTextSystem.group);

    const cargoShipSystem = new CargoShipSystem(2);
    scene.add(cargoShipSystem.group);

    const citizenSystem = new CitizenCrowdSystem(104, 44);
    scene.add(citizenSystem.group);

    const weatherSkySystem = new WeatherAndSkySystem();
    scene.add(weatherSkySystem.group);

    spawnFloaterRef.current = (x, z, y, text, color) => {
      floatingTextSystem.spawn(x, z, y, text, color);
    };

    const tileEntries = new Map<number, TileSceneEntry>();
    const buildAnims: BuildAnim[] = [];
    const demolishAnims: DemolishAnim[] = [];

    // Selection & Hover Highlight Rings
    const ringGeo = new THREE.RingGeometry(0.92, 1.08, 4);
    ringGeo.rotateZ(Math.PI / 4);
    ringGeo.rotateX(-Math.PI / 2);
    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const hoverRing = new THREE.Mesh(ringGeo, hoverRingMat);
    hoverRing.position.y = 0.04;
    hoverRing.visible = false;
    scene.add(hoverRing);

    const inspectRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const inspectRing = new THREE.Mesh(ringGeo, inspectRingMat);
    inspectRing.position.y = 0.05;
    inspectRing.visible = false;
    scene.add(inspectRing);
    setInspectRingRef.current = (coords) => {
      if (!coords) {
        inspectRing.visible = false;
        return;
      }
      const w = tileToWorld(coords.x, coords.z);
      inspectRing.position.set(w.x, 0.05, w.z);
      inspectRing.visible = true;
    };
    envGeos.push(ringGeo);
    envMats.push(hoverRingMat, inspectRingMat);

    // Ghost Preview Container
    const ghostRoot = new THREE.Group();
    ghostRoot.visible = false;
    scene.add(ghostRoot);
    let ghostKey = '';

    // Celebration Wave Ring
    const waveGeo = new THREE.RingGeometry(0.5, 0.95, 32);
    waveGeo.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    envGeos.push(waveGeo);
    envMats.push(waveMat);
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    waveMesh.position.y = 0.14;
    waveMesh.visible = false;
    scene.add(waveMesh);
    let waveTime = -1;

    triggerCelebrationRef.current = (tileX, tileZ, isStage = false) => {
      const target =
        typeof tileX === 'number' && typeof tileZ === 'number'
          ? tileToWorld(tileX, tileZ)
          : tileToWorld(10, 10);
      waveMesh.position.set(target.x, 0.14, target.z);
      waveMesh.scale.setScalar(isStage ? 1.45 : 1);
      waveMesh.visible = true;
      waveTime = 0;
      citizenSystem.triggerCelebration(target.x, target.z, isStage);
    };

    const syncSmokeEmitters = () => {
      const list: Array<{ x: number; y: number; z: number }> = [];
      for (const entry of tileEntries.values()) {
        for (const pt of entry.smokeOrigins) {
          list.push(pt);
        }
      }
      smokeSystem.setEmitters(list);
    };

    // =========================================================================
    // INCREMENTAL 20×20 TILE RECONCILIATION
    // =========================================================================
    const reconcileCity = (animateChanges: boolean) => {
      const curCity = cityRef.current;
      const tiles = curCity.tiles;
      trafficSystem.syncRoadNetwork(tiles);
      let smokeChanged = false;

      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        const mask = tile.building === 'road' ? getRoadBitmask(tiles, tile.x, tile.z) : 0;
        const key = `${tile.building ?? 'none'}:${tile.level}:${tile.naturalProp}:${mask}`;
        const existing = tileEntries.get(i);

        if (existing && existing.key === key) continue;

        const wasBuilding = existing && !existing.key.startsWith('none:');
        const isNowBuilding = tile.building !== null;

        if (existing) {
          if (existing.smokeOrigins.length > 0) smokeChanged = true;
          if (animateChanges && wasBuilding && !isNowBuilding) {
            demolishAnims.push({
              group: existing.group,
              elapsed: 0,
              duration: 0.34,
            });
          } else {
            cityGroup.remove(existing.group);
          }
          tileEntries.delete(i);
        }

        if (tile.building) {
          const built = factory.buildTile(tile.building, tile.level, tile.variant, mask);
          const pos = tileToWorld(tile.x, tile.z);
          built.group.position.set(pos.x, 0, pos.z);
          cityGroup.add(built.group);

          const worldSmokes = (built.smokeOrigins ?? []).map(([ox, oy, oz]) => ({
            x: pos.x + ox,
            y: oy,
            z: pos.z + oz,
          }));
          if (worldSmokes.length > 0) smokeChanged = true;

          tileEntries.set(i, {
            key,
            group: built.group,
            animatedParts: built.animatedParts,
            smokeOrigins: worldSmokes,
          });

          if (animateChanges && tile.building !== 'road') {
            const isZoneLot = tile.level === 0;
            const craneBuilt = isZoneLot ? null : factory.createConstructionOverlay();
            if (craneBuilt) {
              craneBuilt.group.position.set(pos.x, 0, pos.z);
              cityGroup.add(craneBuilt.group);
            }
            built.group.scale.set(1, 0.08, 1);
            buildAnims.push({
              idx: i,
              group: built.group,
              crane: craneBuilt ? craneBuilt.group : null,
              craneParts: craneBuilt ? craneBuilt.animatedParts : [],
              elapsed: 0,
              duration: isZoneLot ? 0.38 : 0.92,
            });

            // Spawn a neat rising callout over newly placed/upgraded buildings
            const floater = getBuildFloaterCopy(tile.building, tile.level);
            if (floater) {
              floatingTextSystem.spawn(pos.x, pos.z, 2.0, floater.text, floater.color);
            }
          }
        } else if (tile.naturalProp !== 'none') {
          const built = factory.buildNaturalProp(tile.naturalProp, tile.variant);
          const pos = tileToWorld(tile.x, tile.z);
          built.group.position.set(pos.x, 0, pos.z);
          cityGroup.add(built.group);
          tileEntries.set(i, {
            key,
            group: built.group,
            animatedParts: built.animatedParts,
            smokeOrigins: [],
          });
        }
      }

      if (smokeChanged || !animateChanges) {
        syncSmokeEmitters();
      }
      cargoShipSystem.syncPorts(tiles);
      citizenSystem.syncWalkableNetwork(tiles);
    };

    reconcileCityRef.current = reconcileCity;
    syncStatusSpritesRef.current = () => {
      statusSystem.sync(
        cityRef.current,
        snapshotRef.current,
        demographicsRef.current,
        urbanEffectsRef.current
      );
    };

    reconcileCity(false);
    statusSystem.sync(
      cityRef.current,
      snapshotRef.current,
      demographicsRef.current,
      urbanEffectsRef.current
    );

    // =========================================================================
    // O(1) GROUND-PLANE RAYCASTING, GHOST PREVIEW & CLICK-AND-DRAG PAINTING
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    // Lightweight InstancedMesh preview for multi-tile click-and-drag painting
    const MAX_DRAG_TILES = 160;
    const dragQuadGeo = new THREE.PlaneGeometry(2.02, 2.02);
    dragQuadGeo.rotateX(-Math.PI / 2);
    const dragQuadMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    envGeos.push(dragQuadGeo);
    envMats.push(dragQuadMat);
    const dragPreviewMesh = new THREE.InstancedMesh(dragQuadGeo, dragQuadMat, MAX_DRAG_TILES);
    dragPreviewMesh.count = 0;
    dragPreviewMesh.visible = false;
    dragPreviewMesh.frustumCulled = false;
    dragPreviewMesh.renderOrder = 5;
    scene.add(dragPreviewMesh);

    const dragDummy = new THREE.Object3D();
    const dragColorOk = new THREE.Color('#34d399');
    const dragColorBad = new THREE.Color('#f43f5e');
    const dragColorDemolish = new THREE.Color('#fb7185');

    let hoveredGrid: { x: number; z: number } | null = null;
    let pointerDownPos = { x: 0, y: 0, button: 0 };
    let lastMoveTs = 0;
    let isDraggingPaint = false;
    let lastDragCoord: { x: number; z: number } | null = null;
    const activePointerIds = new Set<number>();
    let wasMultiTouch = false;
    const dragTilesList: Array<{ x: number; z: number }> = [];
    const dragTilesSet = new Set<number>();

    const syncOrbitButtons = () => {
      const mode = toolModeRef.current;
      gridLines.visible = mode.kind !== 'inspect';
      gridMat.opacity = mode.kind === 'demolish' ? 0.28 : 0.24;

      if (mode.kind === 'inspect') {
        controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
        controls.touches.ONE = THREE.TOUCH.ROTATE;
        controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
      } else {
        // Left-drag builds/paints with zero camera conflict; right-drag rotates camera!
        // On mobile: 1-finger drag paints for drag-tools (road/zone/demolish) or rotates for single buildings; 2-finger pinch always zooms & pans.
        controls.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
        controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        controls.touches.ONE = isDragPaintTool(mode)
          ? (null as unknown as THREE.TOUCH)
          : THREE.TOUCH.ROTATE;
        controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
      }
    };
    syncToolControlsRef.current = syncOrbitButtons;
    syncOrbitButtons();

    const clearDragPreview = () => {
      isDraggingPaint = false;
      lastDragCoord = null;
      dragTilesList.length = 0;
      dragTilesSet.clear();
      dragPreviewMesh.count = 0;
      dragPreviewMesh.visible = false;
      setDragCount(0);
    };

    const refreshDragPreviewMesh = () => {
      const mode = toolModeRef.current;
      const count = Math.min(dragTilesList.length, MAX_DRAG_TILES);
      if (count === 0) {
        dragPreviewMesh.count = 0;
        dragPreviewMesh.visible = false;
        setDragCount(0);
        return;
      }
      const govId = governedIdRef.current;
      const hasCurrency = !(
        govId === 'communism' ||
        (govId === 'sandbox' && !configRef.current.policies.hasCurrency)
      );

      for (let i = 0; i < count; i++) {
        const pt = dragTilesList[i];
        const w = tileToWorld(pt.x, pt.z);
        dragDummy.position.set(w.x, 0.055, w.z);
        dragDummy.scale.set(1, 1, 1);
        dragDummy.updateMatrix();
        dragPreviewMesh.setMatrixAt(i, dragDummy.matrix);

        if (mode.kind === 'demolish') {
          const tile = cityRef.current.tiles[tileIndex(pt.x, pt.z)];
          const canDem = Boolean(
            tile?.building && tile.building !== 'city_hall' && tile.building !== 'starter_pier'
          );
          dragPreviewMesh.setColorAt(i, canDem ? dragColorDemolish : dragColorBad);
        } else if (mode.kind === 'build') {
          const tile = cityRef.current.tiles[tileIndex(pt.x, pt.z)];
          const isOccupied = Boolean(tile?.building && tile.building !== 'shanty');
          const v = validateTilePlacement(cityRef.current, pt.x, pt.z, mode.buildingType, hasCurrency);
          // For roads or zones, allow preview green on unoccupied tiles even if road will chain during batch commit
          const looksOk = mode.buildingType === 'road' ? !isOccupied : v.canPlace;
          dragPreviewMesh.setColorAt(i, looksOk ? dragColorOk : dragColorBad);
        }
      }
      dragPreviewMesh.count = count;
      dragPreviewMesh.visible = true;
      dragPreviewMesh.instanceMatrix.needsUpdate = true;
      if (dragPreviewMesh.instanceColor) dragPreviewMesh.instanceColor.needsUpdate = true;
      setDragCount(count);
    };

    const addCoordToDragStroke = (gx: number, gz: number) => {
      if (!isValidGridCoord(gx, gz)) return;
      const idx = tileIndex(gx, gz);
      if (dragTilesSet.has(idx) || dragTilesList.length >= MAX_DRAG_TILES) return;
      dragTilesSet.add(idx);
      dragTilesList.push({ x: gx, z: gz });
    };

    const clearGhost = () => {
      while (ghostRoot.children.length > 0) {
        ghostRoot.remove(ghostRoot.children[0]);
      }
      ghostRoot.visible = false;
      ghostKey = '';
      hoverRing.visible = false;
      setHoverStatus(null);
    };

    const updateGhostVisual = () => {
      const mode = toolModeRef.current;
      gridLines.visible = mode.kind !== 'inspect';
      gridMat.opacity = mode.kind === 'demolish' ? 0.28 : 0.24;

      if (!hoveredGrid) {
        clearGhost();
        return;
      }

      const { x, z } = hoveredGrid;
      const world = tileToWorld(x, z);
      const govId = governedIdRef.current;
      const hasCurrency = !(
        govId === 'communism' ||
        (govId === 'sandbox' && !configRef.current.policies.hasCurrency)
      );

      if (mode.kind === 'build') {
        const validation = validateTilePlacement(
          cityRef.current,
          x,
          z,
          mode.buildingType,
          hasCurrency
        );
        const nextKey = `${mode.buildingType}:${validation.canPlace ? 'ok' : 'bad'}`;
        if (ghostKey !== nextKey) {
          while (ghostRoot.children.length > 0) {
            ghostRoot.remove(ghostRoot.children[0]);
          }
          const mesh = factory.createGhostMesh(mode.buildingType, validation.canPlace);
          ghostRoot.add(mesh);
          ghostKey = nextKey;
        }
        ghostRoot.position.set(world.x, 0.02, world.z);
        ghostRoot.visible = !isDraggingPaint;

        hoverRing.position.set(world.x, 0.04, world.z);
        hoverRingMat.color.set(validation.canPlace ? '#34d399' : '#f43f5e');
        hoverRing.visible = true;
        setHoverStatus({ x, z, valid: validation.canPlace, reason: validation.reason });
      } else if (mode.kind === 'demolish') {
        ghostRoot.visible = false;
        const tile = cityRef.current.tiles[tileIndex(x, z)];
        const canDemolish = Boolean(
          tile?.building &&
            tile.building !== 'city_hall' &&
            tile.building !== 'starter_pier'
        );
        hoverRing.position.set(world.x, 0.04, world.z);
        hoverRingMat.color.set(canDemolish ? '#f43f5e' : '#64748b');
        hoverRing.visible = true;
        setHoverStatus({
          x,
          z,
          valid: canDemolish,
          reason: canDemolish
            ? `Demolir ${BUILDING_BY_TYPE[tile.building!].name}`
            : tile?.building
              ? 'Estrutura protegida'
              : 'Lote vazio',
        });
      } else {
        ghostRoot.visible = false;
        const tile = cityRef.current.tiles[tileIndex(x, z)];
        hoverRing.position.set(world.x, 0.04, world.z);
        hoverRingMat.color.set(tile?.building ? '#38bdf8' : '#94a3b8');
        hoverRing.visible = Boolean(tile?.building);
        setHoverStatus(null);
      }
    };

    refreshGhostRef.current = updateGhostVisual;

    const raycastGrid = (clientX: number, clientY: number): { x: number; z: number } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const ok = raycaster.ray.intersectPlane(groundPlane, hitPoint);
      if (!ok) return null;
      const gx = Math.floor((hitPoint.x + GRID_HALF_EXTENT) / TILE_WORLD_SIZE);
      const gz = Math.floor((hitPoint.z + GRID_HALF_EXTENT) / TILE_WORLD_SIZE);
      if (!isValidGridCoord(gx, gz)) return null;
      return { x: gx, z: gz };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (!isDraggingPaint && now - lastMoveTs < 20) return;
      lastMoveTs = now;
      const hit = raycastGrid(e.clientX, e.clientY);
      hoveredGrid = hit;

      if (isDraggingPaint && hit) {
        if (lastDragCoord) {
          const line = traceGridLine(lastDragCoord.x, lastDragCoord.z, hit.x, hit.z);
          for (const pt of line) {
            addCoordToDragStroke(pt.x, pt.z);
          }
        } else {
          addCoordToDragStroke(hit.x, hit.z);
        }
        lastDragCoord = hit;
        refreshDragPreviewMesh();
      }
      updateGhostVisual();
    };

    const handlePointerLeave = () => {
      hoveredGrid = null;
      clearGhost();
    };

    const handlePointerDown = (e: PointerEvent) => {
      activePointerIds.add(e.pointerId);
      if (activePointerIds.size >= 2) {
        // Second finger touched: user is pinch-zooming or 2-finger panning; abort any active tile paint
        wasMultiTouch = true;
        if (isDraggingPaint) clearDragPreview();
        return;
      }
      wasMultiTouch = false;
      pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };
      if (e.button === 0 && isDragPaintTool(toolModeRef.current)) {
        const hit = raycastGrid(e.clientX, e.clientY);
        if (hit) {
          isDraggingPaint = true;
          dragTilesList.length = 0;
          dragTilesSet.clear();
          lastDragCoord = hit;
          addCoordToDragStroke(hit.x, hit.z);
          refreshDragPreviewMesh();
          updateGhostVisual();
        }
      }
    };

    const commitDragStroke = () => {
      if (!isDraggingPaint) return;
      const coords = [...dragTilesList];
      const mode = toolModeRef.current;
      clearDragPreview();
      if (coords.length === 0) return;

      if (mode.kind === 'build') {
        if (coords.length > 1 && callbacksRef.current.onBatchPlaceBuildings) {
          callbacksRef.current.onBatchPlaceBuildings(coords, mode.buildingType);
        } else {
          for (const c of coords) {
            callbacksRef.current.onPlaceBuilding(c.x, c.z, mode.buildingType);
          }
        }
      } else if (mode.kind === 'demolish') {
        if (coords.length > 1 && callbacksRef.current.onBatchDemolishBuildings) {
          callbacksRef.current.onBatchDemolishBuildings(coords);
        } else {
          for (const c of coords) {
            callbacksRef.current.onDemolishBuilding(c.x, c.z);
          }
        }
      }
      updateGhostVisual();
    };

    const handlePointerUp = (e: PointerEvent) => {
      activePointerIds.delete(e.pointerId);
      if (wasMultiTouch) {
        if (activePointerIds.size === 0) wasMultiTouch = false;
        if (isDraggingPaint) clearDragPreview();
        return;
      }

      if (e.button === 0 && isDraggingPaint) {
        commitDragStroke();
        return;
      }

      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      const tapThreshold = e.pointerType === 'touch' ? 14 : 6;
      if (Math.hypot(dx, dy) > tapThreshold) return;

      if (e.button === 2) {
        if (toolModeRef.current.kind !== 'inspect') {
          callbacksRef.current.onCancelTool();
        }
        return;
      }
      if (e.button !== 0) return;

      const hit = raycastGrid(e.clientX, e.clientY);
      if (!hit) {
        setInspectedCoords(null);
        return;
      }

      const mode = toolModeRef.current;
      if (mode.kind === 'build') {
        callbacksRef.current.onPlaceBuilding(hit.x, hit.z, mode.buildingType);
      } else if (mode.kind === 'demolish') {
        callbacksRef.current.onDemolishBuilding(hit.x, hit.z);
      } else {
        const tile = cityRef.current.tiles[tileIndex(hit.x, hit.z)];
        if (tile && tile.building) {
          setInspectedCoords({ x: hit.x, z: hit.z });
        } else {
          setInspectedCoords(null);
        }
      }
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      activePointerIds.delete(e.pointerId);
      if (activePointerIds.size === 0) wasMultiTouch = false;
      if (isDraggingPaint) {
        commitDragStroke();
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      activePointerIds.delete(e.pointerId);
      if (activePointerIds.size === 0) wasMultiTouch = false;
      if (isDraggingPaint) clearDragPreview();
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (toolModeRef.current.kind !== 'inspect') {
        e.preventDefault();
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointermove', handlePointerMove);
    dom.addEventListener('pointerleave', handlePointerLeave);
    dom.addEventListener('pointerdown', handlePointerDown);
    dom.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    dom.addEventListener('contextmenu', handleContextMenu);
    dom.addEventListener('webglcontextlost', handleContextLost);
    dom.addEventListener('webglcontextrestored', handleContextRestored);

    let orientationResizeTimer: number | null = null;
    const syncCanvasSize = (rawW?: number, rawH?: number) => {
      const w = Math.max(Math.floor(rawW ?? container.clientWidth), 240);
      const h = Math.max(Math.floor(rawH ?? container.clientHeight), 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
    };

    const handleViewportResize = () => {
      syncCanvasSize();
      if (orientationResizeTimer !== null) {
        window.clearTimeout(orientationResizeTimer);
      }
      // Follow-up pass after mobile Safari/Chrome settles dynamic bars post-rotation
      orientationResizeTimer = window.setTimeout(() => {
        syncCanvasSize();
      }, 180);
    };

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        syncCanvasSize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    resizeObserver.observe(container);
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', handleViewportResize);

    // =========================================================================
    // DAY / SUNSET / NIGHT PALETTES & SHOCK WEATHER TINTS
    // =========================================================================
    const skyDay = new THREE.Color('#2c78c4');
    const skySunset = new THREE.Color('#c25e37');
    const skyNight = new THREE.Color('#091124');
    const skyDrought = new THREE.Color('#7a5b39');
    const skyStorm = new THREE.Color('#1d2638');

    const sunDayColor = new THREE.Color('#fff7e6');
    const sunSunsetColor = new THREE.Color('#ff9a44');
    const sunNightColor = new THREE.Color('#6b95d6');

    const oceanDay = new THREE.Color('#1b77b8');
    const oceanSunset = new THREE.Color('#344e75');
    const oceanNight = new THREE.Color('#0b2240');

    const hemiDaySky = new THREE.Color('#cce8ff');
    const hemiSunsetSky = new THREE.Color('#f7b17c');
    const hemiNightSky = new THREE.Color('#233863');

    const targetSky = new THREE.Color();
    const targetSunColor = new THREE.Color();
    const targetOcean = new THREE.Color();
    const targetHemiSky = new THREE.Color();

    let cyclePhase = 0.22; // 0..1 (0.22 = crisp bright day, 0.50 = golden sunset, 0.78 = deep night)
    let smoothNightFactor = 0;

    const gl = renderer.getContext();
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    let pendingFence: WebGLSync | null = null;
    let rafId = 0;
    let lastTs = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) return;

      if (isWebGL2 && pendingFence) {
        const status = (gl as WebGL2RenderingContext).clientWaitSync(pendingFence, 0, 0);
        if (status === (gl as WebGL2RenderingContext).TIMEOUT_EXPIRED) {
          return;
        }
        (gl as WebGL2RenderingContext).deleteSync(pendingFence);
        pendingFence = null;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now * 0.001;

      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -26, 26);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -26, 26);
      controls.target.y = 0;
      controls.update();

      // =====================================================================
      // DAY / SUNSET / NIGHT CYCLE + ECONOMIC SHOCK WEATHER
      // =====================================================================
      const tMode = timeModeRef.current;
      if (tMode === 'auto') {
        cyclePhase = (cyclePhase + dt / 72) % 1; // Smooth 72-second full day/night loop
      } else {
        const targetPhase = tMode === 'day' ? 0.22 : tMode === 'sunset' ? 0.5 : 0.78;
        let diff = targetPhase - cyclePhase;
        if (diff > 0.5) diff -= 1;
        if (diff < -0.5) diff += 1;
        cyclePhase = (cyclePhase + diff * Math.min(1, dt * 3.8) + 1) % 1;
      }

      // Compute clean Day (0), Sunset (1), Night (2) weights along 0..1 circle
      // 0.00 -> sunrise, 0.22 -> bright day, 0.50 -> sunset, 0.78 -> midnight
      const sunElevation = Math.sin(cyclePhase * Math.PI * 2); // +1 day peak, 0 horizon, -1 midnight
      const sunsetWeight = Math.exp(-Math.pow((sunElevation - 0.02) / 0.32, 2));
      const nightWeight = THREE.MathUtils.clamp((-sunElevation + 0.12) / 0.85, 0, 1);
      smoothNightFactor = THREE.MathUtils.lerp(smoothNightFactor, nightWeight, Math.min(1, dt * 4));

      // Blend sky, ocean, hemisphere & directional sun light
      targetSky.copy(skyDay).lerp(skyNight, nightWeight).lerp(skySunset, sunsetWeight * 0.82);
      targetOcean.copy(oceanDay).lerp(oceanNight, nightWeight).lerp(oceanSunset, sunsetWeight * 0.55);
      targetSunColor
        .copy(sunDayColor)
        .lerp(sunNightColor, nightWeight)
        .lerp(sunSunsetColor, sunsetWeight * 0.9);
      targetHemiSky
        .copy(hemiDaySky)
        .lerp(hemiNightSky, nightWeight)
        .lerp(hemiSunsetSky, sunsetWeight * 0.75);

      // Subtle atmospheric drama during severe economic shocks & dynamic weather
      const shocks = activeShocksRef.current;
      const curWeatherKind = weatherRef.current.kind;
      const hasDrought = shocks.includes('drought_el_nino') || curWeatherKind === 'drought';
      const isRainy = curWeatherKind === 'rainy';
      const hasSevereCrisis =
        shocks.includes('global_crisis') || shocks.includes('general_strike');

      let targetFogDensity = 0.0044 + nightWeight * 0.0012 + sunsetWeight * 0.0008;
      let shockLightMult = 1.0;

      if (hasDrought) {
        targetSky.lerp(skyDrought, shocks.includes('drought_el_nino') ? 0.42 : 0.24);
        targetFogDensity = 0.0064;
        shockLightMult = 0.96;
      } else if (isRainy) {
        targetSky.lerp(skyStorm, 0.34);
        targetFogDensity = 0.0068;
        shockLightMult = 0.84;
      } else if (hasSevereCrisis) {
        targetSky.lerp(skyStorm, 0.48);
        targetFogDensity = 0.0074;
        shockLightMult = 0.82;
      }

      bgColor.lerp(targetSky, Math.min(1, dt * 3.5));
      scene.background = bgColor;
      sceneFog.color.copy(bgColor);
      sceneFog.density = THREE.MathUtils.lerp(sceneFog.density, targetFogDensity, dt * 2.5);

      islandTerrain.oceanMat.color.lerp(targetOcean, Math.min(1, dt * 3.5));
      hemiLight.color.lerp(targetHemiSky, Math.min(1, dt * 3.5));
      hemiLight.intensity = (0.42 + (1 - nightWeight) * 0.62) * shockLightMult;

      // Orbit sun smoothly across the sky (moon takes over gently at night)
      const sunAngle = cyclePhase * Math.PI * 2;
      const sunY = Math.max(12, Math.abs(Math.sin(sunAngle)) * 52);
      sunLight.position.set(Math.cos(sunAngle) * 46, sunY, 26);
      sunLight.color.lerp(targetSunColor, Math.min(1, dt * 4));
      sunLight.intensity = (0.48 + (1 - nightWeight) * 1.38 + sunsetWeight * 0.26) * shockLightMult;
      rimLight.intensity = 0.28 + nightWeight * 0.45;

      // Auto-illuminate building windows, streetlamps, neon signs, car headlights & boat lights at dusk/night!
      // Dim residential windows slightly during strong population exodus!
      const curDemoFlow = demographicsRef.current.lastFlow;
      const exodusRatio =
        curDemoFlow.emigration > curDemoFlow.immigration + 15
          ? Math.min(0.75, (curDemoFlow.emigration - curDemoFlow.immigration) / Math.max(80, demographicsRef.current.totalPopulation * 0.06))
          : 0;
      const duskNightGlow = Math.max(smoothNightFactor, sunsetWeight * 0.55);
      factory.setWindowGlowIntensity(0.16 + duskNightGlow * 1.35, exodusRatio);
      factory.setNightLightsIntensity(duskNightGlow);
      trafficSystem.setHeadlightIntensity(duskNightGlow);
      marineSystem.setNightFactor(duskNightGlow);
      cargoShipSystem.setNightFactor(duskNightGlow);

      // =====================================================================
      // BUILD / DEMOLISH ANIMATIONS
      // =====================================================================
      for (let i = buildAnims.length - 1; i >= 0; i--) {
        const anim = buildAnims[i];
        anim.elapsed += dt;
        const p = Math.min(1, anim.elapsed / anim.duration);
        const eased = p < 0.75 ? (p / 0.75) * 1.08 : 1.08 - ((p - 0.75) / 0.25) * 0.08;
        anim.group.scale.set(1, Math.max(0.08, eased), 1);
        for (const cp of anim.craneParts) {
          cp.object.rotation.y += dt * 1.8;
        }
        if (p >= 1) {
          anim.group.scale.set(1, 1, 1);
          if (anim.crane) {
            cityGroup.remove(anim.crane);
          }
          buildAnims.splice(i, 1);
        }
      }

      for (let i = demolishAnims.length - 1; i >= 0; i--) {
        const da = demolishAnims[i];
        da.elapsed += dt;
        const p = Math.min(1, da.elapsed / da.duration);
        const s = Math.max(0.01, 1 - p);
        da.group.scale.set(s, s * s, s);
        if (p >= 1) {
          cityGroup.remove(da.group);
          demolishAnims.splice(i, 1);
        }
      }

      // =====================================================================
      // CONTINUOUS LIVING ANIMATIONS (Wind Turbines, Trees, Boats, Smoke, Traffic, Icons)
      // =====================================================================
      for (const entry of tileEntries.values()) {
        for (const part of entry.animatedParts) {
          if (part.kind === 'turbine') {
            part.object.rotation.z -= dt * 2.75;
          } else if (part.kind === 'ring') {
            part.object.rotation.z += dt * 0.9;
            part.object.position.y = 1.6 + Math.sin(tSec * 2.2 + part.phase) * 0.08;
          } else if (part.kind === 'boat') {
            part.object.position.y = -1.2 + Math.sin(tSec * 2.4 + part.phase) * 0.04;
            part.object.rotation.z = Math.sin(tSec * 1.8 + part.phase) * 0.04;
          } else if (part.kind === 'foliage') {
            part.object.rotation.z = Math.sin(tSec * 1.65 + part.phase) * 0.055;
            part.object.rotation.x = Math.cos(tSec * 1.25 + part.phase * 0.7) * 0.035;
          }
        }
      }

      // Coastal perimeter peninsula trees swaying gently & shoreline foam/turquoise shimmer
      for (const part of islandTerrain.animatedParts) {
        if (part.kind === 'foliage') {
          part.object.rotation.z = Math.sin(tSec * 1.55 + part.phase) * 0.05;
          part.object.rotation.x = Math.cos(tSec * 1.2 + part.phase * 0.8) * 0.03;
        }
      }
      islandTerrain.update(tSec, smoothNightFactor);

      const curCity = cityRef.current;
      const curSnap = snapshotRef.current;

      // Traffic on built roads
      trafficSystem.update(dt, curCity, curSnap);

      // Sea boats gliding smoothly around the organic island
      marineSystem.update(tSec);

      // Industrial smokestack particles (pause if blackout or severe crisis)
      const industryActive =
        curCity.metrics.energyGenerated >= curCity.metrics.energyConsumed &&
        curSnap.socialStability >= 28 &&
        curSnap.supplyIndex >= 45;
      smokeSystem.update(dt, industryActive, smoothNightFactor);

      // Floating high-res 3D status icons & rising text floaters
      statusSystem.update(tSec);
      floatingTextSystem.update(dt);

      // Diplomatic cargo ships & passenger immigration ferry docking at piers
      const dipFx = computeDiplomacyEffects(diplomacyRef.current);
      cargoShipSystem.update(
        dt,
        tSec,
        dipFx.activeTradeCount > 0,
        dipFx.severeEmbargo,
        dipFx.primaryCargoLabel,
        (wx, wz, label, color) => {
          floatingTextSystem.spawn(wx, wz, 1.4, label, color);
        },
        demographicsRef.current.lastFlow.immigration
      );

      // Instanced citizens walking, protesting at City Hall, and radiant confetti
      citizenSystem.update(dt, tSec, curCity, curSnap);

      // Dynamic clouds, circling seabirds, and rain streaks
      weatherSkySystem.update(dt, tSec, curWeatherKind, smoothNightFactor);

      // Celebration shockwave ring
      if (waveTime >= 0) {
        waveTime += dt;
        const wp = waveTime / 1.5;
        if (wp >= 1) {
          waveMesh.visible = false;
          waveTime = -1;
        } else {
          waveMesh.scale.setScalar(1 + wp * 7.5);
          waveMat.opacity = (1 - wp) * 0.85;
        }
      }

      renderer.render(scene, camera);

      if (isWebGL2) {
        pendingFence = (gl as WebGL2RenderingContext).fenceSync(
          (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
          0
        );
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (isWebGL2 && pendingFence) {
        (gl as WebGL2RenderingContext).deleteSync(pendingFence);
      }
      if (orientationResizeTimer !== null) {
        window.clearTimeout(orientationResizeTimer);
      }
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('orientationchange', handleViewportResize);
      dom.removeEventListener('pointermove', handlePointerMove);
      dom.removeEventListener('pointerleave', handlePointerLeave);
      dom.removeEventListener('pointerdown', handlePointerDown);
      dom.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      dom.removeEventListener('contextmenu', handleContextMenu);
      dom.removeEventListener('webglcontextlost', handleContextLost);
      dom.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      islandTerrain.dispose();
      factory.dispose();
      trafficSystem.dispose();
      marineSystem.dispose();
      smokeSystem.dispose();
      statusSystem.dispose();
      floatingTextSystem.dispose();
      cargoShipSystem.dispose();
      citizenSystem.dispose();
      weatherSkySystem.dispose();
      envGeos.forEach((g) => g.dispose());
      envMats.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  const inspectedTile = useMemo(() => {
    if (!inspectedCoords) return null;
    const t = city.tiles[tileIndex(inspectedCoords.x, inspectedCoords.z)];
    return t && t.building ? t : null;
  }, [inspectedCoords, city.tiles]);

  const inspectedDef = inspectedTile?.building ? BUILDING_BY_TYPE[inspectedTile.building] : null;
  const activeGovId = governedSystemId ?? selectedSystemId;
  const hasCurrency = !(
    activeGovId === 'communism' || (activeGovId === 'sandbox' && !config.policies.hasCurrency)
  );

  const upgradeCostMult = inspectedTile
    ? inspectedTile.level === 0
      ? 1.0
      : inspectedTile.level === 1
        ? 1.35
        : 1.75
    : 1.0;

  const canUpgradeInspected = Boolean(
    inspectedTile &&
      inspectedDef &&
      inspectedTile.level < inspectedDef.maxLevel &&
      canAffordBuilding(city, inspectedDef, hasCurrency, upgradeCostMult).ok
  );

  const isInspectedDemolishable = Boolean(
    inspectedTile?.building &&
      inspectedTile.building !== 'city_hall' &&
      inspectedTile.building !== 'starter_pier'
  );

  const activeTimeIcon =
    timeMode === 'day' ? (
      <Sun className="w-3.5 h-3.5 text-amber-300" />
    ) : timeMode === 'sunset' ? (
      <Sunset className="w-3.5 h-3.5 text-orange-300" />
    ) : timeMode === 'night' ? (
      <Moon className="w-3.5 h-3.5 text-sky-300" />
    ) : (
      <Clock className="w-3.5 h-3.5 text-amber-200" />
    );

  const activeTimeLabel =
    timeMode === 'day'
      ? 'Dia'
      : timeMode === 'sunset'
        ? 'Pôr do Sol'
        : timeMode === 'night'
          ? 'Noite'
          : 'Auto';

  const canDragTool = isDragPaintTool(toolMode);

  return (
    <section
      aria-label="Cidade 3D interativa em grid 20 por 20"
      className="relative w-full h-full overflow-hidden bg-slate-950"
    >
      {/* Full-Viewport 3D WebGL Canvas */}
      <div
        ref={containerRef}
        className={`w-full h-full select-none touch-none ${
          toolMode.kind === 'build'
            ? 'cursor-crosshair'
            : toolMode.kind === 'demolish'
              ? 'cursor-not-allowed'
              : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center p-6 text-center z-30">
          <div className="max-w-sm space-y-2">
            <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
            <p className="text-sm font-semibold text-white">Contexto 3D pausado pelo navegador</p>
            <p className="text-xs text-slate-400">
              O motor econômico continua ativo. Recarregue ou redimensione a janela para restaurar o WebGL.
            </p>
          </div>
        </div>
      )}

      {/* Compact Top-Left 2-Button Popover Controls (Time-of-Day & Camera) */}
      <div
        ref={mapMenusRef}
        className="absolute safe-map-tools z-20 flex items-center gap-1.5 pointer-events-auto"
      >
        {/* Popover Button 1: Day / Sunset / Night Cycle */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMapMenu((m) => (m === 'time' ? null : 'time'))}
            title={`Iluminação: ${activeTimeLabel} (clique para alterar)`}
            aria-label={`Iluminação solar: ${activeTimeLabel}`}
            aria-expanded={openMapMenu === 'time'}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border shadow-lg transition-colors cursor-pointer ${
              openMapMenu === 'time'
                ? 'bg-slate-800 border-amber-400/70 text-amber-200'
                : 'bg-slate-950/88 hover:bg-slate-900 border-slate-700/80 text-slate-200'
            }`}
          >
            {activeTimeIcon}
          </button>

          {openMapMenu === 'time' && (
            <div className="absolute top-10 left-0 w-36 rounded-xl bg-slate-950/96 border border-slate-700/90 p-1 shadow-2xl space-y-0.5">
              {(
                [
                  ['auto', 'Automático', <Clock key="c" className="w-3.5 h-3.5 text-amber-200" />],
                  ['day', 'Dia', <Sun key="s" className="w-3.5 h-3.5 text-amber-300" />],
                  ['sunset', 'Pôr do Sol', <Sunset key="u" className="w-3.5 h-3.5 text-orange-300" />],
                  ['night', 'Noite', <Moon key="m" className="w-3.5 h-3.5 text-sky-300" />],
                ] as const
              ).map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTimeMode(id);
                    setOpenMapMenu(null);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    timeMode === id
                      ? 'bg-slate-800 text-amber-200'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Popover Button 2: Camera Presets */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMapMenu((m) => (m === 'camera' ? null : 'camera'))}
            title="Enquadramentos de câmera"
            aria-label="Enquadramentos de câmera"
            aria-expanded={openMapMenu === 'camera'}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border shadow-lg transition-colors cursor-pointer ${
              openMapMenu === 'camera'
                ? 'bg-slate-800 border-sky-400/70 text-sky-200'
                : 'bg-slate-950/88 hover:bg-slate-900 border-slate-700/80 text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-sky-300" />
          </button>

          {openMapMenu === 'camera' && (
            <div className="absolute top-10 left-0 w-36 rounded-xl bg-slate-950/96 border border-slate-700/90 p-1 shadow-2xl space-y-0.5">
              {(
                [
                  ['island', 'Ilha Inteira'],
                  ['center', 'Centro'],
                  ['close', 'Ruas'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    cameraPresetRef.current?.(preset);
                    setOpenMapMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Celebration Toast */}
      {celebrationBanner && (
        <div className="absolute top-[66px] left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-950/95 border border-emerald-500/60 text-xs font-semibold text-emerald-200 shadow-lg pointer-events-none">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{celebrationBanner}</span>
        </div>
      )}

      {/* Active Build/Demolish Floating Hint (cleanly positioned above centered bottom dock) */}
      {toolMode.kind !== 'inspect' && (
        <div className="absolute bottom-[132px] left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950/92 border border-slate-700 text-xs shadow-xl whitespace-nowrap max-w-[92vw]">
          {toolMode.kind === 'build' ? (
            <>
              <span className="font-semibold text-emerald-300">
                Construir: {BUILDING_BY_TYPE[toolMode.buildingType]?.shortName}
              </span>
              {dragCount > 1 ? (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-emerald-300 font-mono tabular-nums font-semibold">
                    {dragCount} lotes selecionados
                  </span>
                </>
              ) : hoverStatus ? (
                <>
                  <span className="text-slate-600">·</span>
                  <span
                    className={hoverStatus.valid ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}
                  >
                    {hoverStatus.valid
                      ? canDragTool
                        ? 'Clique ou arraste'
                        : 'Clique para construir'
                      : hoverStatus.reason}
                  </span>
                </>
              ) : canDragTool ? (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">Arraste para pintar · Botão direito gira</span>
                </>
              ) : null}
            </>
          ) : (
            <>
              <span className="font-semibold text-rose-400">Modo Demolir</span>
              {dragCount > 1 ? (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-rose-300 font-mono tabular-nums font-semibold">
                    {dragCount} lotes marcados
                  </span>
                </>
              ) : hoverStatus?.reason ? (
                <>
                  <span className="text-slate-600">·</span>
                  <span className={hoverStatus.valid ? 'text-rose-300' : 'text-slate-400'}>
                    {hoverStatus.reason}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">Clique ou arraste sobre lotes</span>
                </>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onCancelTool}
            className="ml-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-200 cursor-pointer"
          >
            ESC
          </button>
        </div>
      )}

      {/* Floating Building Inspector Card (positioned top-left under compact buttons so Voz das Ruas never collides) */}
      {inspectedTile && inspectedDef && (
        <div className="absolute top-[106px] left-3 z-20 w-[295px] sm:w-[320px] rounded-xl bg-slate-950/96 border border-slate-700 p-3.5 shadow-2xl space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: inspectedDef.accentColor }}
                />
                <h3 className="text-xs font-bold text-white leading-tight">
                  {inspectedDef.name}
                </h3>
                {inspectedDef.maxLevel > 1 && (
                  <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                    {inspectedTile.level === 0
                      ? 'Lote livre'
                      : `Nv.${inspectedTile.level}/${inspectedDef.maxLevel}`}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Lote ({inspectedTile.x + 1}, {inspectedTile.z + 1}) · {inspectedDef.impactBadges.join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectedCoords(null)}
              className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
              aria-label="Fechar inspetor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {inspectedDef.housing > 0 && (
              <div className="rounded-md bg-slate-900 border border-slate-800 px-2 py-1 flex justify-between">
                <span className="text-slate-400">Moradia</span>
                <span className="font-mono tabular-nums text-emerald-300">
                  +{Math.round(inspectedDef.housing * Math.max(0.25, inspectedTile.level === 0 ? 0.25 : 1 + (inspectedTile.level - 1) * 0.85))}
                </span>
              </div>
            )}
            {inspectedDef.jobs > 0 && (
              <div className="rounded-md bg-slate-900 border border-slate-800 px-2 py-1 flex justify-between">
                <span className="text-slate-400">Empregos</span>
                <span className="font-mono tabular-nums text-sky-300">
                  +{Math.round(inspectedDef.jobs * Math.max(0.25, inspectedTile.level === 0 ? 0.25 : 1 + (inspectedTile.level - 1) * 0.85))}
                </span>
              </div>
            )}
            {inspectedDef.waterGen > 0 && (
              <div className="rounded-md bg-slate-900 border border-slate-800 px-2 py-1 flex justify-between">
                <span className="text-slate-400">Água</span>
                <span className="font-mono tabular-nums text-sky-300">
                  +{Math.round(inspectedDef.waterGen * Math.max(1, 1 + (inspectedTile.level - 1) * 0.85))} m³
                </span>
              </div>
            )}
            {(inspectedDef.energyGen > 0 || inspectedDef.energyUse > 0) && (
              <div className="rounded-md bg-slate-900 border border-slate-800 px-2 py-1 flex justify-between">
                <span className="text-slate-400">Energia</span>
                <span
                  className={`font-mono tabular-nums ${
                    inspectedDef.energyGen >= inspectedDef.energyUse ? 'text-amber-300' : 'text-slate-300'
                  }`}
                >
                  {inspectedDef.energyGen - inspectedDef.energyUse > 0
                    ? `+${inspectedDef.energyGen - inspectedDef.energyUse}`
                    : inspectedDef.energyGen - inspectedDef.energyUse}{' '}
                  MW
                </span>
              </div>
            )}
            {inspectedDef.foodGen > 0 && (
              <div className="rounded-md bg-slate-900 border border-slate-800 px-2 py-1 flex justify-between">
                <span className="text-slate-400">Comida</span>
                <span className="font-mono tabular-nums text-lime-300">
                  +{inspectedDef.foodGen} t
                </span>
              </div>
            )}
            {hasCurrency && (inspectedDef.taxBaseM > 0 || inspectedDef.monthlyUpkeepM > 0) && (
              <div className="col-span-2 rounded-md bg-slate-900 border border-slate-800 px-2 py-1 flex justify-between">
                <span className="text-slate-400">Receita mensal</span>
                <span
                  className={`font-mono tabular-nums ${
                    inspectedDef.taxBaseM - inspectedDef.monthlyUpkeepM >= 0
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                >
                  {inspectedDef.taxBaseM - inspectedDef.monthlyUpkeepM >= 0 ? '+' : ''}
                  {config.currencySymbol}{' '}
                  {Math.round((inspectedDef.taxBaseM - inspectedDef.monthlyUpkeepM) * 10) / 10}M/mês
                </span>
              </div>
            )}
          </div>

          {inspectedDef.isPrivateZone && inspectedTile.level < inspectedDef.maxLevel && (
            <div className="rounded-md bg-sky-500/10 border border-sky-500/30 px-2.5 py-1.5 text-[10px] text-sky-200">
              Zona privada: cresce sozinha quando há energia, água e estradas — ou expanda manualmente abaixo.
            </div>
          )}

          {inspectedTile.building &&
            inspectedTile.level > 0 &&
            demographics.skilledShortageCount > 35 &&
            isBuildingRequiringSkilledWorkforce(inspectedTile.building, inspectedTile.level) && (
              <div className="rounded-md bg-violet-500/15 border border-violet-500/40 px-2.5 py-1.5 text-[10px] text-violet-200">
                <strong>Faltam profissionais qualificados</strong> (eficiência em{' '}
                {Math.round(demographics.skilledEfficiency * 100)}%) — construa Escolas ou Universidade.
              </div>
            )}

          {urbanEffects.pollutedResidentialTiles.some(
            (pt) => pt.x === inspectedTile.x && pt.z === inspectedTile.z
          ) && (
            <div className="rounded-md bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-[10px] text-amber-200">
              <strong>Poluição industrial vizinha:</strong> construa um Parque ao lado para filtrar a fumaça.
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-slate-300 bg-slate-900/90 border border-slate-800/80 rounded-lg px-2.5 py-2">
            {getTileLocalDemand(inspectedTile, snapshot, city)}
          </p>

          <div className="flex items-center gap-2 pt-0.5">
            {inspectedTile.level < inspectedDef.maxLevel && (
              <button
                type="button"
                disabled={!canUpgradeInspected}
                onClick={() => onUpgradeBuilding(inspectedTile.x, inspectedTile.z)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-[11px] font-bold transition-colors cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>
                  Expandir ({formatCostCompact(inspectedDef, hasCurrency, config.currencySymbol, upgradeCostMult)})
                </span>
              </button>
            )}
            {isInspectedDemolishable && (
              <button
                type="button"
                onClick={() => {
                  onDemolishBuilding(inspectedTile.x, inspectedTile.z);
                  setInspectedCoords(null);
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Demolir</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
