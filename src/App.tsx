import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  StepForward,
  RotateCcw,
  SlidersHorizontal,
  Zap,
  BookOpen,
  BarChart3,
  Newspaper,
  Award,
  Share2,
  Check,
  X,
  AlertTriangle,
  TrendingUp,
  Info,
  Landmark,
  Target,
  CheckCircle2,
  ShieldAlert,
  Volume2,
  VolumeX,
  RefreshCw,
  Users,
  Coins,
  Plus,
  Heart,
  Droplets,
  Wheat,
  Hammer,
  Sparkles,
  Globe,
  Sun,
  CloudRain,
  Flame,
  Crown,
  ChevronDown,
  Unlock,
  Lock,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import {
  CityBuildTab,
  CityBuildingType,
  CityToolMode,
  ComparativeSystemId,
  CountryConfig,
  DilemmaOption,
  DiplomacyOption,
  EconomicSystemId,
  ForeignPowerId,
  GameMode,
  MonthlySnapshot,
  ShockType,
  SimulationState,
  TradeDealType,
} from './types/economy';
import {
  PRESET_COUNTRIES,
  SHOCK_CATALOG,
  SYSTEM_METADATA,
  cloneCountryConfig,
} from './engine/presets';
import {
  advanceSimulationOneMonth,
  applyGovernmentAction,
  createInitialSimulation,
  demolishCityBuilding,
  injectLiveShock,
  issueCityBond,
  negotiateLiftSanctions,
  placeCityBuilding,
  resolveDilemmaChoice,
  resolveDiplomacyChoice,
  toggleObserverMode,
  toggleSandboxUnlockAll,
  toggleTradeDeal,
  transitionCityRegime,
  upgradeCityBuilding,
} from './engine/simulationEngine';
import { computeDiplomacyEffects } from './engine/diplomacy';
import {
  formatCompactBillionsBR,
  formatCurrencyBR,
  formatDateLabel,
  formatNumberBR,
  formatPercentBR,
} from './engine/mathUtils';
import { buildShareableUrl, decodeScenarioFromHash } from './engine/urlCodec';
import { soundEffects } from './engine/soundEffects';
import {
  getSavedGameSummary,
  loadGameFromStorage,
  saveGameToStorage,
  SavedGameSummary,
} from './engine/localSave';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { PWAInstallModal } from './components/PWAInstallModal';
import { RotateDeviceOverlay, tryLockLandscape } from './components/RotateDeviceOverlay';
import { CityScene3D } from './components/CityScene3D';
import { CityBuildBar } from './components/CityBuildBar';
import { SandboxCreator } from './components/SandboxCreator';
import { DashboardCharts } from './components/DashboardCharts';
import { MethodologyModal } from './components/MethodologyModal';
import { FinalReportModal } from './components/FinalReportModal';
import {
  GovernmentDrawer,
  GovernmentReformPayload,
} from './components/GovernmentDrawer';
import { DilemmaModal } from './components/DilemmaModal';
import { GameOverModal } from './components/GameOverModal';
import { WelcomeRegimeModal } from './components/WelcomeRegimeModal';
import { RegimeSwitchModal } from './components/RegimeSwitchModal';
import { DiplomacyDrawer } from './components/DiplomacyDrawer';
import { DiplomacyEventModal } from './components/DiplomacyEventModal';
import { StreetVoiceWidget } from './components/StreetVoiceWidget';
import {
  PopulationPulsePanel,
  computePopulationNeeds,
  getPopulationMoodInfo,
} from './components/PopulationPulsePanel';
import { HelpTooltip, HelpTermKey } from './components/HelpTooltip';

type SpeedOption = 1 | 2 | 5;
type ActiveDrawer = 'pulse' | 'world' | 'government' | 'charts' | 'missions' | 'lab' | null;
type ChartsSubTab = 'charts' | 'gazette';

function getInitialBoot(): { config: CountryConfig; mode: GameMode; fromSharedUrl: boolean } {
  if (typeof window !== 'undefined' && window.location.hash) {
    const decoded = decodeScenarioFromHash(window.location.hash);
    if (decoded) {
      return { config: decoded, mode: 'sandbox', fromSharedUrl: true };
    }
  }
  const base = cloneCountryConfig(PRESET_COUNTRIES[0]);
  return {
    config: { ...base, name: 'Nova Esperança' },
    mode: 'comparative',
    fromSharedUrl: false,
  };
}

export default function App() {
  const boot = useMemo(() => getInitialBoot(), []);

  const [config, setConfig] = useState<CountryConfig>(boot.config);
  const [mode, setMode] = useState<GameMode>(boot.mode);
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulation(boot.config, boot.mode, 'mixed')
  );
  const [selectedSystemId, setSelectedSystemId] = useState<EconomicSystemId>(
    boot.mode === 'sandbox' ? 'sandbox' : 'mixed'
  );
  const [viewMonth, setViewMonth] = useState<number>(0);

  // ALWAYS starts paused on load — never auto-runs before player starts building
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<SpeedOption>(1);

  // Clean HUD drawer & modal states
  const [showWelcome, setShowWelcome] = useState<boolean>(!boot.fromSharedUrl);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(null);
  const [chartsSubTab, setChartsSubTab] = useState<ChartsSubTab>('charts');
  const [gazetteFilter, setGazetteFilter] = useState<EconomicSystemId | 'all'>('all');

  const [isRegimeSwitchOpen, setIsRegimeSwitchOpen] = useState<boolean>(false);
  const [isSandboxOpen, setIsSandboxOpen] = useState<boolean>(false);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState<boolean>(false);
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);
  const [isShockModalOpen, setIsShockModalOpen] = useState<boolean>(false);
  const [shockIntensity, setShockIntensity] = useState<number>(1.0);

  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [sharedNoticeVisible, setSharedNoticeVisible] = useState<boolean>(boot.fromSharedUrl);
  const [activeBuildTab, setActiveBuildTab] = useState<CityBuildTab>('infra');
  const [toolMode, setToolMode] = useState<CityToolMode>({ kind: 'inspect' });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isStagePopoverOpen, setIsStagePopoverOpen] = useState<boolean>(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(false);
  const [savedSummary, setSavedSummary] = useState<SavedGameSummary | null>(() =>
    getSavedGameSummary()
  );
  const stagePopoverRef = useRef<HTMLDivElement | null>(null);

  const pwaInstall = usePWAInstall();
  const isOnline = useOnlineStatus();

  useEffect(() => {
    if (!isStagePopoverOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (stagePopoverRef.current && !stagePopoverRef.current.contains(e.target as Node)) {
        setIsStagePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [isStagePopoverOpen]);

  // Automatic localStorage save whenever a building changes, a month advances, or regime/policies change
  useEffect(() => {
    if (showWelcome) return;
    const ok = saveGameToStorage(config, mode, selectedSystemId, simState);
    if (ok) {
      setSavedSummary(getSavedGameSummary());
    }
  }, [
    showWelcome,
    config,
    mode,
    selectedSystemId,
    simState.currentMonth,
    simState.city.lastActionId,
    simState.governedSystemId,
    simState.politicalCapital,
    simState.sandboxUnlockAll,
  ]);

  const toggleDrawer = (drawer: Exclude<ActiveDrawer, null>) => {
    setActiveDrawer((prev) => (prev === drawer ? null : drawer));
  };

  const toggleSoundMuted = () => {
    setIsMuted((prev) => {
      const next = !prev;
      soundEffects.setMuted(next);
      return next;
    });
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 5 : 1));
  };

  // Press ESC anywhere to deselect active build/demolish tool or close floating drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (toolMode.kind !== 'inspect') {
          setToolMode({ kind: 'inspect' });
        } else if (activeDrawer !== null) {
          setActiveDrawer(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toolMode.kind, activeDrawer]);

  const resumeAfterDilemmaRef = useRef<boolean>(false);
  const lastSoundDilemmaIdRef = useRef<string | null>(null);
  const lastSoundDiplomacyIdRef = useRef<string | null>(null);
  const lastSoundCelebrationIdRef = useRef<string | null>(null);
  const isCompleted = simState.currentMonth >= config.horizonMonths;
  const isBlockedByModal = Boolean(
    showWelcome ||
      simState.pendingDilemma ||
      simState.diplomacy.pendingEvent ||
      (simState.gameOver && !simState.observerMode)
  );

  // Auto-pause & alert sound whenever a Dilemma Card opens
  useEffect(() => {
    if (simState.pendingDilemma) {
      if (simState.pendingDilemma.id !== lastSoundDilemmaIdRef.current) {
        lastSoundDilemmaIdRef.current = simState.pendingDilemma.id;
        soundEffects.playAlert();
      }
      if (isPlaying) {
        resumeAfterDilemmaRef.current = true;
        setIsPlaying(false);
      }
    }
  }, [simState.pendingDilemma, isPlaying]);

  // Auto-pause & alert sound whenever a Diplomatic Proposal / Pressure opens
  useEffect(() => {
    if (simState.diplomacy.pendingEvent) {
      if (simState.diplomacy.pendingEvent.id !== lastSoundDiplomacyIdRef.current) {
        lastSoundDiplomacyIdRef.current = simState.diplomacy.pendingEvent.id;
        soundEffects.playAlert();
      }
      if (isPlaying) {
        resumeAfterDilemmaRef.current = true;
        setIsPlaying(false);
      }
    }
  }, [simState.diplomacy.pendingEvent, isPlaying]);

  // Play positive chord on mission completion or building level-up celebration
  useEffect(() => {
    if (
      simState.lastCelebrationEvent &&
      simState.lastCelebrationEvent.id !== lastSoundCelebrationIdRef.current
    ) {
      lastSoundCelebrationIdRef.current = simState.lastCelebrationEvent.id;
      soundEffects.playSuccessChord();
    }
  }, [simState.lastCelebrationEvent]);

  useEffect(() => {
    if (simState.gameOver && !simState.observerMode) {
      soundEffects.playAlert();
      if (isPlaying) {
        resumeAfterDilemmaRef.current = false;
        setIsPlaying(false);
      }
    }
  }, [simState.gameOver, simState.observerMode, isPlaying]);

  // Deterministic playback timer
  useEffect(() => {
    if (!isPlaying || isBlockedByModal) return;
    if (simState.currentMonth >= config.horizonMonths) {
      setIsPlaying(false);
      return;
    }

    const intervalMs = speed === 5 ? 180 : speed === 2 ? 420 : 850;
    const timer = window.setInterval(() => {
      setSimState((prev) => {
        if (
          prev.currentMonth >= config.horizonMonths ||
          prev.pendingDilemma ||
          prev.diplomacy.pendingEvent ||
          (prev.gameOver && !prev.observerMode)
        ) {
          return prev;
        }
        const next = advanceSimulationOneMonth(prev, config);
        setViewMonth(next.currentMonth);
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, isBlockedByModal, speed, config, simState.currentMonth]);

  useEffect(() => {
    if (simState.currentMonth >= config.horizonMonths && isPlaying) {
      setIsPlaying(false);
    }
  }, [simState.currentMonth, config.horizonMonths, isPlaying]);

  const handleRestart = (
    nextConfig = config,
    nextMode = mode,
    initialRegime?: ComparativeSystemId
  ) => {
    setIsPlaying(false);
    resumeAfterDilemmaRef.current = false;
    const resolvedRegime: ComparativeSystemId =
      initialRegime ??
      (selectedSystemId === 'sandbox' ? 'mixed' : selectedSystemId);
    setConfig(nextConfig);
    setMode(nextMode);
    setSimState(createInitialSimulation(nextConfig, nextMode, resolvedRegime));
    setSelectedSystemId(nextMode === 'sandbox' ? 'sandbox' : resolvedRegime);
    setViewMonth(0);
    setGazetteFilter('all');
    setToolMode({ kind: 'inspect' });
  };

  const handleStartFromWelcome = (cityName: string, regime: ComparativeSystemId) => {
    tryLockLandscape();
    const nextConfig: CountryConfig = {
      ...config,
      name: cityName,
    };
    setShowWelcome(false);
    // Keep simulation strictly paused so the player builds at their own pace
    handleRestart(nextConfig, 'comparative', regime);
  };

  const handleContinueSavedCity = () => {
    tryLockLandscape();
    const saved = loadGameFromStorage();
    if (!saved) {
      setSavedSummary(null);
      return;
    }
    setIsPlaying(false);
    resumeAfterDilemmaRef.current = false;
    setConfig(saved.config);
    setMode(saved.mode);
    setSelectedSystemId(saved.selectedSystemId);
    setSimState(saved.simState);
    setViewMonth(saved.simState.currentMonth);
    setGazetteFilter('all');
    setToolMode({ kind: 'inspect' });
    setShowWelcome(false);
  };

  const handleClickInstallApp = async () => {
    if (pwaInstall.isInstallable) {
      const accepted = await pwaInstall.install();
      if (!accepted) {
        setIsInstallModalOpen(true);
      }
    } else {
      setIsInstallModalOpen(true);
    }
  };

  const handleConfirmRegimeSwitch = (target: ComparativeSystemId) => {
    setSimState((prev) => transitionCityRegime(prev, config, target));
    if (mode === 'comparative') {
      setSelectedSystemId(target);
    }
    setToolMode({ kind: 'inspect' });
    setIsRegimeSwitchOpen(false);
    soundEffects.playAlert();
  };

  const handleSelectPreset = (presetId: string) => {
    const found = PRESET_COUNTRIES.find((p) => p.id === presetId);
    if (!found) return;
    handleRestart(cloneCountryConfig(found), mode);
  };

  const handleModeSwitch = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    handleRestart(config, nextMode);
  };

  const handleStepForward = () => {
    if (isBlockedByModal) return;
    setIsPlaying(false);
    resumeAfterDilemmaRef.current = false;
    setSimState((prev) => {
      if (prev.currentMonth >= config.horizonMonths) return prev;
      const next = advanceSimulationOneMonth(prev, config);
      setViewMonth(next.currentMonth);
      return next;
    });
  };

  const handleApplySandbox = (nextConfig: CountryConfig, targetMode: GameMode) => {
    setShowWelcome(false);
    handleRestart(nextConfig, targetMode);
  };

  const handleTriggerShock = (type: ShockType) => {
    const def = SHOCK_CATALOG.find((s) => s.type === type);
    const dur = def ? def.defaultDurationMonths : 8;
    setSimState((prev) => injectLiveShock(prev, config, type, dur, shockIntensity));
    soundEffects.playAlert();
    setIsShockModalOpen(false);
  };

  const handleApplyGovernmentReform = (payload: GovernmentReformPayload) => {
    const nextConfig: CountryConfig = {
      ...config,
      policies: {
        ...config.policies,
        ...payload.policyPatch,
        publicBudget: payload.policyPatch.publicBudget
          ? { ...payload.policyPatch.publicBudget }
          : { ...config.policies.publicBudget },
      },
    };
    setConfig(nextConfig);
    setSimState((prev) =>
      applyGovernmentAction(
        prev,
        nextConfig,
        payload.costPc,
        payload.description,
        payload.immediateEffects
      )
    );
  };

  const handleResolveDilemma = (option: DilemmaOption) => {
    setSimState((prev) => resolveDilemmaChoice(prev, config, option));
    if (resumeAfterDilemmaRef.current) {
      resumeAfterDilemmaRef.current = false;
      setIsPlaying(true);
    }
  };

  const handleResolveDiplomacy = (option: DiplomacyOption) => {
    setSimState((prev) => resolveDiplomacyChoice(prev, config, option));
    soundEffects.playSuccessChord();
    if (resumeAfterDilemmaRef.current) {
      resumeAfterDilemmaRef.current = false;
      setIsPlaying(true);
    }
  };

  const handleToggleTradeDeal = (powerId: ForeignPowerId, deal: TradeDealType) => {
    setSimState((prev) => toggleTradeDeal(prev, config, powerId, deal));
    soundEffects.playSuccessChord();
  };

  const handleNegotiateLiftSanctions = (powerId: ForeignPowerId) => {
    setSimState((prev) => negotiateLiftSanctions(prev, config, powerId));
    soundEffects.playSuccessChord();
  };

  const handleContinueObserver = () => {
    setSimState((prev) => toggleObserverMode(prev, true));
  };

  const handleToggleObserver = (enabled: boolean) => {
    setSimState((prev) => toggleObserverMode(prev, enabled));
  };

  const handleToggleSandboxUnlockAll = (enabled: boolean) => {
    setSimState((prev) => toggleSandboxUnlockAll(prev, enabled));
  };

  const handlePlaceCityBuilding = (x: number, z: number, buildingType: CityBuildingType) => {
    setSimState((prev) => {
      const next = placeCityBuilding(prev, config, x, z, buildingType);
      if (next !== prev) {
        soundEffects.playBuild(buildingType === 'road');
      }
      return next;
    });
  };

  const handleBatchPlaceCityBuildings = (
    coords: Array<{ x: number; z: number }>,
    buildingType: CityBuildingType
  ) => {
    setSimState((prev) => {
      let cur = prev;
      let placed = 0;
      for (const pt of coords) {
        const next = placeCityBuilding(cur, config, pt.x, pt.z, buildingType);
        if (next !== cur) {
          cur = next;
          placed++;
        }
      }
      if (placed > 0) {
        soundEffects.playBuild(buildingType === 'road');
      }
      return cur;
    });
  };

  const handleUpgradeCityBuilding = (x: number, z: number) => {
    setSimState((prev) => upgradeCityBuilding(prev, config, x, z));
  };

  const handleDemolishCityBuilding = (x: number, z: number) => {
    setSimState((prev) => {
      const next = demolishCityBuilding(prev, config, x, z);
      if (next !== prev) {
        soundEffects.playDemolish();
      }
      return next;
    });
  };

  const handleBatchDemolishCityBuildings = (coords: Array<{ x: number; z: number }>) => {
    setSimState((prev) => {
      let cur = prev;
      let removed = 0;
      for (const pt of coords) {
        const next = demolishCityBuilding(cur, config, pt.x, pt.z);
        if (next !== cur) {
          cur = next;
          removed++;
        }
      }
      if (removed > 0) {
        soundEffects.playDemolish();
      }
      return cur;
    });
  };

  const handleIssueCityBond = () => {
    setSimState((prev) => issueCityBond(prev, config));
    soundEffects.playSuccessChord();
  };

  const handleQuickShare = async () => {
    const url = buildShareableUrl(config);
    window.history.replaceState(null, '', url.slice(url.indexOf('#')));
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Hash already updated in URL bar
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2400);
  };

  const clampedViewMonth = Math.min(viewMonth, simState.currentMonth);

  const historiesBySystem = useMemo(() => {
    const out = {} as Record<EconomicSystemId, MonthlySnapshot[]>;
    for (const sysId of simState.activeSystemIds) {
      out[sysId] = simState.systems[sysId].history;
    }
    return out;
  }, [simState]);

  const activeSnapshots = useMemo(() => {
    const map = {} as Record<EconomicSystemId, MonthlySnapshot>;
    for (const sysId of simState.activeSystemIds) {
      const hist = simState.systems[sysId].history;
      map[sysId] = hist[clampedViewMonth] ?? hist[hist.length - 1];
    }
    return map;
  }, [simState, clampedViewMonth]);

  const focusedSnapshot: MonthlySnapshot =
    activeSnapshots[selectedSystemId] ?? activeSnapshots[simState.activeSystemIds[0]];

  const focusedHistory =
    simState.systems[selectedSystemId]?.history ??
    simState.systems[simState.activeSystemIds[0]].history;
  const focusedPrevSnapshot: MonthlySnapshot | null =
    clampedViewMonth > 0 ? focusedHistory[clampedViewMonth - 1] ?? null : null;

  const governedSystemId: EconomicSystemId =
    simState.governedSystemId ?? (mode === 'sandbox' ? 'sandbox' : 'mixed');
  const governedHistory = simState.systems[governedSystemId].history;
  const governedLatestSnap = governedHistory[governedHistory.length - 1];
  const governedActiveEffects = simState.systems[governedSystemId].internal.activeDilemmaEffects;

  const filteredNews = useMemo(() => {
    if (gazetteFilter === 'all') return simState.news;
    return simState.news.filter(
      (n) => n.systemId === 'all' || n.systemId === gazetteFilter
    );
  }, [simState.news, gazetteFilter]);

  const activeShockTypes = useMemo(() => {
    const list: ShockType[] = [];
    for (const s of config.scheduledShocks) {
      if (clampedViewMonth >= s.month && clampedViewMonth <= s.month + s.durationMonths) {
        list.push(s.type);
      }
    }
    for (const s of simState.liveShocks) {
      if (clampedViewMonth >= s.startMonth && clampedViewMonth <= s.endMonth) {
        list.push(s.type);
      }
    }
    return list;
  }, [config.scheduledShocks, simState.liveShocks, clampedViewMonth]);

  const currentDateLabel = formatDateLabel(config.startYear, config.startMonth, clampedViewMonth);
  const completedMissionsCount = simState.missions.filter((m) => m.completed).length;

  const regimeMeta = SYSTEM_METADATA[governedSystemId];
  const isCommunismNoMoney =
    governedSystemId === 'communism' ||
    (governedSystemId === 'sandbox' && !config.policies.hasCurrency);

  const cityMetrics = simState.city.metrics;
  const energyNet = Math.round(cityMetrics.energyGenerated - cityMetrics.energyConsumed);
  const energyDeficit = energyNet < 0;
  const mood = getPopulationMoodInfo(focusedSnapshot.socialStability);
  const popNeeds = computePopulationNeeds(
    simState.city,
    focusedSnapshot,
    simState.demographics,
    simState.urbanEffects
  );
  const dipSummary = computeDiplomacyEffects(simState.diplomacy);
  const progression = simState.progression;
  const demographics = simState.demographics;

  const glossaryItems: Array<{ term: HelpTermKey; label: string }> = [
    { term: 'unemploymentPea', label: 'Desemprego (PEA)' },
    { term: 'dependencyRatio', label: 'Razão Dependência' },
    { term: 'qualification', label: 'Qualificação' },
    { term: 'brainDrain', label: 'Fuga de Cérebros' },
    { term: 'pension', label: 'Previdência' },
    { term: 'security', label: 'Segurança Pública' },
    { term: 'costOfLiving', label: 'Aluguel & Custo' },
    { term: 'inflation', label: 'Inflação (IPCA)' },
    { term: 'interest', label: 'Taxa de Juros' },
    { term: 'gdp', label: 'PIB por pessoa' },
    { term: 'gini', label: 'Desigualdade (Gini)' },
    { term: 'debt', label: 'Dívida Pública' },
  ];

  return (
    <div className="h-[100dvh] w-screen overflow-hidden relative bg-[#060b16] text-slate-100 select-none">
      {/* FULL-SCREEN 3D PROCEDURAL CITY VIEWPORT */}
      <div className="absolute inset-0">
        <CityScene3D
          config={config}
          snapshot={focusedSnapshot}
          currentMonth={simState.currentMonth}
          activeShockTypes={activeShockTypes}
          selectedSystemId={selectedSystemId}
          governedSystemId={governedSystemId}
          city={simState.city}
          demographics={demographics}
          urbanEffects={simState.urbanEffects}
          diplomacy={simState.diplomacy}
          weather={simState.weather}
          toolMode={toolMode}
          lastCelebrationEvent={simState.lastCelebrationEvent}
          onPlaceBuilding={handlePlaceCityBuilding}
          onBatchPlaceBuildings={handleBatchPlaceCityBuildings}
          onUpgradeBuilding={handleUpgradeCityBuilding}
          onDemolishBuilding={handleDemolishCityBuilding}
          onBatchDemolishBuildings={handleBatchDemolishCityBuildings}
          onCancelTool={() => setToolMode({ kind: 'inspect' })}
        />
      </div>

      {/* 1. SINGLE THIN TRANSLUCENT FLOATING TOP BAR (RESPECTS MOBILE SAFE AREA) */}
      <header className="absolute safe-top-hud z-20 pointer-events-none">
        <div className="landscape-topbar-inner pointer-events-auto mx-auto max-w-[1440px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700/85 shadow-2xl">
          {/* Group 1: City Name + Clickable Stage Badge + Clickable Regime Emblem */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <span className="text-xs sm:text-sm font-bold text-white tracking-tight truncate max-w-[120px] sm:max-w-[165px]">
              {config.name}
            </span>

            {/* Discreet Clickable City Stage Badge + Compact Checklist Popover */}
            <div ref={stagePopoverRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsStagePopoverOpen((prev) => !prev)}
                title="Ver progresso para o próximo estágio da cidade e desbloqueios"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  progression.isDevelopedPowerhouse
                    ? 'bg-amber-500/18 border-amber-400/55 text-amber-200 hover:bg-amber-500/25'
                    : isStagePopoverOpen
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700/85 text-slate-200'
                }`}
              >
                <Crown
                  className={`w-3 h-3 shrink-0 ${
                    progression.isDevelopedPowerhouse ? 'text-amber-300' : 'text-sky-400'
                  }`}
                />
                <span className="hidden md:inline whitespace-nowrap">
                  {progression.stageName}
                </span>
                <span className="md:hidden font-mono">Est.{progression.stageIndex + 1}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isStagePopoverOpen && (
                <div className="absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-24px)] rounded-xl bg-slate-950/98 border border-slate-700/95 p-3.5 shadow-2xl space-y-2.5 z-40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-sky-400 font-semibold">
                        Estágio {progression.stageIndex + 1}/5
                      </div>
                      <div className="text-sm font-bold text-white leading-tight">
                        {progression.stageName}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-emerald-300">
                      {Math.round(progression.overallProgressPct)}%
                    </span>
                  </div>

                  {progression.nextStageName ? (
                    <>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Próximo: {progression.nextStageName}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 transition-all duration-300"
                            style={{ width: `${progression.overallProgressPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        {progression.requirements.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center justify-between gap-2 text-[11px] rounded-lg bg-slate-900/80 border border-slate-800 px-2.5 py-1.5"
                          >
                            <span className="inline-flex items-center gap-1.5 text-slate-200 min-w-0">
                              <CheckCircle2
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  req.met ? 'text-emerald-400' : 'text-slate-600'
                                }`}
                              />
                              <span className="truncate">{req.label}</span>
                            </span>
                            <span
                              className={`font-mono tabular-nums text-[10px] font-semibold whitespace-nowrap ${
                                req.met ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {req.currentLabel} / {req.targetLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-lg bg-amber-500/12 border border-amber-500/40 px-2.5 py-2 text-[11px] text-amber-200 leading-relaxed">
                      Estágio máximo alcançado! Sua cidade é referência internacional com bônus
                      diplomático (+10 relações) e investimentos externos.
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsRegimeSwitchOpen(true)}
              title="Clique para trocar o sistema econômico da cidade"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/90 text-[11px] font-semibold text-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: regimeMeta.color }}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{regimeMeta.shortName}</span>
              <RefreshCw className="w-3 h-3 text-slate-400" />
            </button>

            {simState.activeTransition && simState.activeTransition.monthsRemaining > 0 && (
              <span
                title={`Transição para ${SYSTEM_METADATA[simState.activeTransition.to].name} em andamento`}
                className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-[10px] font-mono tabular-nums font-semibold text-amber-300 whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                Transição {simState.activeTransition.monthsRemaining}m
              </span>
            )}
          </div>

          {/* Group 2: 4 Essential Compact Indicators */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            {/* 2a. Cash / Physical Resources */}
            {isCommunismNoMoney ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/55 border border-rose-500/35 text-[11px] font-mono tabular-nums shrink-0">
                <span className="inline-flex items-center gap-0.5 text-slate-200" title="Materiais">
                  <Hammer className="w-3 h-3 text-slate-400" />
                  {Math.round(simState.city.physicalResources.materials)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-sky-300" title="Água Potável">
                  <Droplets className="w-3 h-3 text-sky-400" />
                  {Math.round(simState.city.physicalResources.water)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-lime-300" title="Alimentos">
                  <Wheat className="w-3 h-3 text-lime-400" />
                  {Math.round(simState.city.physicalResources.food)}
                </span>
                <span className="hidden sm:inline-flex items-center gap-0.5 text-amber-300" title="Trabalho Coletivo">
                  <Users className="w-3 h-3 text-amber-400" />
                  {Math.round(simState.city.physicalResources.labor)}
                </span>
                {simState.city.physicalResources.materials < 18 && (
                  <button
                    type="button"
                    onClick={handleIssueCityBond}
                    title="Organizar mutirão de emergência (+recursos físicos)"
                    className="ml-0.5 px-1.5 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 text-[10px] font-sans font-semibold cursor-pointer"
                  >
                    +Mutirão
                  </button>
                )}
              </div>
            ) : (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums shrink-0 ${
                  simState.city.treasuryM < 140
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                    : 'bg-slate-900/90 border-slate-800 text-emerald-300'
                }`}
                title="Caixa disponível para obras e serviços"
              >
                <Coins className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-semibold">
                  {config.currencySymbol} {formatNumberBR(simState.city.treasuryM, 0)}M
                </span>
                {simState.city.treasuryM < 250 && (
                  <button
                    type="button"
                    onClick={handleIssueCityBond}
                    title="Emitir títulos públicos (+400M no caixa, eleva um pouco a dívida)"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-[10px] font-sans font-semibold cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    400M
                  </button>
                )}
              </div>
            )}

            {/* 2b. Net Energy Balance (+MW surplus in green, -MW deficit in red; generated/consumed in tooltip) */}
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums shrink-0 ${
                energyDeficit
                  ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                  : 'bg-slate-900/90 border-slate-800 text-emerald-300'
              }`}
              title={`Gerado: ${Math.round(cityMetrics.energyGenerated)} MW / Consumido: ${Math.round(cityMetrics.energyConsumed)} MW`}
            >
              <Zap
                className={`w-3.5 h-3.5 shrink-0 ${
                  energyDeficit ? 'text-rose-400' : 'text-emerald-400'
                }`}
              />
              <span className="font-semibold">
                {energyNet >= 0 ? `+${energyNet}` : energyNet} MW
              </span>
            </div>

            {/* 2c. Exact Demographic Population */}
            <div
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono tabular-nums text-slate-100 shrink-0"
              title={`População exata: ${formatNumberBR(demographics.totalPopulation, 0)} hab. (${demographics.lastFlow.netDelta >= 0 ? '+' : ''}${formatNumberBR(demographics.lastFlow.netDelta, 0)}/mês) · Moradias: ${formatNumberBR(demographics.housingCapacityPeople, 0)} · Desemprego PEA: ${formatPercentBR(demographics.unemploymentRatePct, 1)}`}
            >
              <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="font-semibold">
                {formatNumberBR(demographics.totalPopulation, 0)}
              </span>
              <span className="hidden lg:inline text-[10px] text-slate-400">hab.</span>
            </div>

            {/* 2d. Humor da População Button (with hunger/thirst/housing alert) */}
            <button
              type="button"
              onClick={() => toggleDrawer('pulse')}
              title="Abrir Pulso da População (fome, sede, moradia e classes sociais)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                activeDrawer === 'pulse'
                  ? 'bg-sky-500/20 border-sky-400 text-white'
                  : popNeeds.hasAnyCriticalAlert
                    ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/50 text-rose-100'
                    : `${mood.bgClass} hover:bg-slate-800 ${mood.borderClass} ${mood.colorClass}`
              }`}
            >
              <span className="text-sm leading-none" aria-hidden="true">
                {mood.emoji}
              </span>
              <span className="hidden sm:inline whitespace-nowrap">{mood.label}</span>
              {popNeeds.hasAnyCriticalAlert && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold leading-none animate-pulse">
                  ! {popNeeds.alertSummary}
                </span>
              )}
            </button>
          </div>

          {/* Group 3: Discreet Weather Icon + Compact Time Controls (Always Starts Paused) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div
              title={`Clima: ${simState.weather.label} (${simState.weather.effectSummary})`}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold whitespace-nowrap ${
                simState.weather.kind === 'drought'
                  ? 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                  : simState.weather.kind === 'rainy'
                    ? 'bg-sky-500/15 border-sky-500/45 text-sky-200'
                    : 'bg-slate-900/90 border-slate-800 text-amber-300'
              }`}
            >
              {simState.weather.kind === 'rainy' ? (
                <CloudRain className="w-3.5 h-3.5 text-sky-400" />
              ) : simState.weather.kind === 'drought' ? (
                <Flame className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span className="hidden 2xl:inline">{simState.weather.label}</span>
            </div>

            <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-slate-300 px-1 whitespace-nowrap">
              {currentDateLabel} · M{simState.currentMonth}
            </span>

            <button
              type="button"
              onClick={handleStepForward}
              disabled={isCompleted || isBlockedByModal}
              title="Avançar 1 mês manualmente"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-[11px] font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <StepForward className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">+1 Mês</span>
            </button>

            <button
              type="button"
              disabled={isBlockedByModal}
              onClick={() => {
                if (isCompleted) {
                  handleRestart();
                } else {
                  setViewMonth(simState.currentMonth);
                  setIsPlaying((p) => !p);
                }
              }}
              title={isPlaying ? 'Pausar tempo' : 'Iniciar passagem do tempo'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg disabled:opacity-40 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                isPlaying
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {isPlaying ? 'Pausar' : isCompleted ? 'Reiniciar' : 'Play'}
              </span>
            </button>

            <button
              type="button"
              onClick={cycleSpeed}
              title="Alterar velocidade do tempo (1x, 2x, 5x)"
              className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono tabular-nums font-semibold text-sky-300 cursor-pointer"
            >
              {speed}x
            </button>

            <button
              type="button"
              onClick={toggleSoundMuted}
              title={isMuted ? 'Ativar efeitos sonoros' : 'Silenciar som'}
              aria-label={isMuted ? 'Ativar som' : 'Silenciar som'}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isMuted
                  ? 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
              )}
            </button>
          </div>
        </div>

        {/* Discreet Shared URL / Completion Notice */}
        {(sharedNoticeVisible || isCompleted) && (
          <div className="pointer-events-auto mx-auto max-w-xl mt-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-950/92 border border-emerald-500/45 text-[11px] text-emerald-100 shadow-lg">
            {isCompleted ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  Mandato encerrado ({config.horizonMonths}m · {completedMissionsCount}/3 metas).
                </span>
                <button
                  type="button"
                  onClick={() => setIsReportOpen(true)}
                  className="px-2.5 py-0.5 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Ver Boletim Final
                </button>
              </>
            ) : (
              <>
                <span>
                  Cenário compartilhado carregado: <strong>{config.name}</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => setSharedNoticeVisible(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Dispensar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* 2. DISCREET RIGHT-SIDE VERTICAL ICON RAIL */}
      <nav
        aria-label="Painéis da cidade"
        className="absolute safe-right-rail top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5"
      >
        <RailButton
          icon={<Heart className="w-4 h-4" />}
          label="Pulso"
          active={activeDrawer === 'pulse'}
          badge={popNeeds.hasAnyCriticalAlert ? '!' : undefined}
          badgeDanger={popNeeds.hasAnyCriticalAlert}
          onClick={() => toggleDrawer('pulse')}
        />
        <RailButton
          icon={<Globe className="w-4 h-4" />}
          label="Mundo"
          active={activeDrawer === 'world'}
          badge={
            dipSummary.sanctionedCount > 0
              ? '!'
              : dipSummary.activeTradeCount > 0
                ? `${dipSummary.activeTradeCount}`
                : undefined
          }
          badgeDanger={dipSummary.sanctionedCount > 0}
          onClick={() => toggleDrawer('world')}
        />
        <RailButton
          icon={<Landmark className="w-4 h-4" />}
          label="Governo"
          active={activeDrawer === 'government'}
          badge={`${Math.round(simState.politicalCapital)}`}
          onClick={() => toggleDrawer('government')}
        />
        <RailButton
          icon={<BarChart3 className="w-4 h-4" />}
          label="Gráficos"
          active={activeDrawer === 'charts'}
          onClick={() => toggleDrawer('charts')}
        />
        <RailButton
          icon={<Target className="w-4 h-4" />}
          label="Metas"
          active={activeDrawer === 'missions'}
          badge={`${completedMissionsCount}/3`}
          onClick={() => toggleDrawer('missions')}
        />
        <RailButton
          icon={<SlidersHorizontal className="w-4 h-4" />}
          label="Lab"
          active={activeDrawer === 'lab'}
          onClick={() => toggleDrawer('lab')}
        />
        {!pwaInstall.isInstalled && (
          <RailButton
            icon={<Smartphone className="w-4 h-4 text-sky-400" />}
            label="Baixar App"
            active={isInstallModalOpen}
            onClick={handleClickInstallApp}
          />
        )}
      </nav>

      {/* 3. FLOATING RIGHT-SIDE DRAWERS (OPEN OVER 3D MAP WITHOUT HIDING IT) */}
      {/* 3a. Pulso da População Drawer */}
      {activeDrawer === 'pulse' && (
        <aside className="fixed safe-drawer-bounds w-[388px] max-w-[calc(100vw-88px)] z-30 rounded-2xl bg-slate-950/94 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col">
          <PopulationPulsePanel
            city={simState.city}
            config={config}
            snapshot={focusedSnapshot}
            prevSnapshot={focusedPrevSnapshot}
            demographics={demographics}
            urbanEffects={simState.urbanEffects}
            progression={progression}
            governedSystemId={governedSystemId}
            onClose={() => setActiveDrawer(null)}
          />
        </aside>
      )}

      {/* 3a2. Mundo & Diplomacia Drawer */}
      {activeDrawer === 'world' && (
        <aside className="fixed safe-drawer-bounds w-[380px] max-w-[calc(100vw-88px)] z-30 rounded-2xl bg-slate-950/94 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col">
          <DiplomacyDrawer
            diplomacy={simState.diplomacy}
            config={config}
            politicalCapital={simState.politicalCapital}
            hasCurrency={!isCommunismNoMoney}
            isDevelopedPowerhouse={progression.isDevelopedPowerhouse}
            onToggleDeal={handleToggleTradeDeal}
            onNegotiateLiftSanctions={handleNegotiateLiftSanctions}
            onClose={() => setActiveDrawer(null)}
          />
        </aside>
      )}

      {/* 3b. Gráficos & Relatório + Gazeta Drawer */}
      {activeDrawer === 'charts' && (
        <aside className="fixed safe-drawer-bounds w-[min(680px,calc(100vw-88px))] z-30 rounded-2xl bg-slate-950/95 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-zinc-900/75 shrink-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Gráficos &amp; Relatório</h2>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                · {currentDateLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {simState.currentMonth >= 3 && (
                <button
                  type="button"
                  onClick={() => setIsReportOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  Boletim Final
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label="Fechar gráficos"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Compact Plain-Language KPI Strip with ? Help Tooltips */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <MiniKpi
                label="PIB por pessoa"
                helpTerm="gdp"
                value={formatCurrencyBR(
                  focusedSnapshot.gdpPerCapitaAnnual,
                  config.currencySymbol,
                  focusedSnapshot.isPpcEquivalent
                )}
                sub={formatCompactBillionsBR(
                  focusedSnapshot.gdpTotalBillions,
                  config.currencySymbol,
                  focusedSnapshot.isPpcEquivalent
                )}
              />
              <MiniKpi
                label="Renda típica"
                helpTerm="gdp"
                value={formatCurrencyBR(
                  focusedSnapshot.medianMonthlyIncome,
                  config.currencySymbol,
                  focusedSnapshot.isPpcEquivalent
                )}
                sub="por mês"
              />
              <MiniKpi
                label="Desigualdade"
                helpTerm="gini"
                value={`Gini ${formatNumberBR(focusedSnapshot.gini, 3)}`}
                sub={`Pobreza ${formatPercentBR(focusedSnapshot.povertyRatePct, 1)}`}
              />
              {focusedSnapshot.hasCurrency ? (
                <>
                  <MiniKpi
                    label="Inflação (IPCA)"
                    helpTerm="inflation"
                    value={formatPercentBR(focusedSnapshot.inflationAnnualPct ?? 0, 1)}
                    sub="ao ano"
                    alert={(focusedSnapshot.inflationAnnualPct ?? 0) > 10}
                  />
                  <MiniKpi
                    label="Taxa de Juros"
                    helpTerm="interest"
                    value={formatPercentBR(focusedSnapshot.interestRateAnnualPct ?? 0, 1)}
                    sub="ao ano"
                  />
                  <MiniKpi
                    label="Dívida Pública"
                    helpTerm="debt"
                    value={formatPercentBR(focusedSnapshot.debtToGdpPct ?? 0, 0)}
                    sub="do PIB"
                    alert={(focusedSnapshot.debtToGdpPct ?? 0) > 105}
                  />
                </>
              ) : (
                <div className="col-span-2 sm:col-span-3 rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-200">
                  Regime sem moeda ativo — valores mostrados em equivalência de poder de compra ({config.currencySymbol} PPC).
                </div>
              )}
            </div>

            {/* Interactive Timeline Scrubber */}
            {simState.currentMonth > 0 && (
              <div className="flex items-center gap-2.5 rounded-lg bg-slate-900/80 border border-slate-800 px-3 py-2 text-[11px]">
                <span className="text-slate-400 whitespace-nowrap">Linha do tempo:</span>
                <input
                  type="range"
                  min={0}
                  max={simState.currentMonth}
                  value={clampedViewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  aria-label="Navegar pelos meses simulados"
                  className="flex-1 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-sky-300 font-semibold whitespace-nowrap">
                  M{clampedViewMonth}/{simState.currentMonth}
                </span>
              </div>
            )}

            {/* Sub-tabs: Charts vs Gazette */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChartsSubTab('charts')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    chartsSubTab === 'charts'
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Gráficos
                </button>
                <button
                  type="button"
                  onClick={() => setChartsSubTab('gazette')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    chartsSubTab === 'gazette'
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Newspaper className="w-3.5 h-3.5" />
                  Gazeta ({simState.news.length})
                </button>
              </div>

              {chartsSubTab === 'gazette' && mode === 'comparative' && (
                <div className="flex items-center gap-1">
                  {(['all', ...simState.activeSystemIds] as Array<'all' | EconomicSystemId>).map(
                    (id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setGazetteFilter(id)}
                        className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                          gazetteFilter === id
                            ? 'bg-slate-800 text-white font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {id === 'all' ? 'Todos' : SYSTEM_METADATA[id].shortName}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {chartsSubTab === 'charts' ? (
              <DashboardCharts
                config={config}
                activeSystemIds={simState.activeSystemIds}
                histories={historiesBySystem}
              />
            ) : (
              <div className="space-y-2">
                {filteredNews.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-lg bg-slate-900/75 border border-slate-800 px-3 py-2.5 flex items-start gap-2.5"
                  >
                    <div className="pt-0.5 shrink-0">
                      {item.severity === 'critical' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      ) : item.severity === 'warning' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      ) : item.severity === 'positive' ? (
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Info className="w-3.5 h-3.5 text-sky-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono tabular-nums">
                        <span>M{item.month}</span>
                        <span>·</span>
                        <span>{item.dateLabel}</span>
                        <span>·</span>
                        <span className="font-sans text-slate-400">
                          {item.systemId === 'all'
                            ? 'Geral'
                            : SYSTEM_METADATA[item.systemId].shortName}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-slate-100">{item.headline}</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{item.summary}</p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* 3c. Metas do Mandato Drawer */}
      {activeDrawer === 'missions' && (
        <aside className="fixed safe-drawer-bounds w-[364px] max-w-[calc(100vw-88px)] z-30 rounded-2xl bg-slate-950/95 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-zinc-900/75 shrink-0">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">
                Metas da Cidade ({completedMissionsCount}/3)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              aria-label="Fechar metas"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {/* Political Capital Summary */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
                  Capital Político
                  <HelpTooltip term="politicalCapital" />
                </span>
                <span className="font-mono tabular-nums font-bold text-sky-300">
                  {Math.round(simState.politicalCapital)}/100 CP
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    simState.politicalCapital >= 40
                      ? 'bg-sky-400'
                      : simState.politicalCapital >= 20
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, simState.politicalCapital))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Regime: {regimeMeta.name}</span>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('government')}
                  className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                >
                  Abrir Governo →
                </button>
              </div>
            </div>

            {simState.lowStabilityStreak > 0 && !simState.observerMode && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/45 p-3 flex items-start gap-2 text-xs text-rose-200">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Risco de queda do governo:</strong> aprovação abaixo de 20% por{' '}
                  {simState.lowStabilityStreak}/3 meses seguidos. Melhore água, comida ou impostos!
                </span>
              </div>
            )}

            {simState.activeTransition && simState.activeTransition.monthsRemaining > 0 && (
              <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 p-3 text-xs text-amber-100 space-y-1">
                <div className="font-semibold flex items-center justify-between">
                  <span>Transição de Regime em Curso</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {simState.activeTransition.monthsRemaining}m restantes
                  </span>
                </div>
                <p className="text-[11px] text-amber-200/85 leading-relaxed">
                  {simState.activeTransition.label} — a economia está se adaptando às novas regras.
                </p>
              </div>
            )}

            {/* 3 Mission Cards */}
            <div className="space-y-2.5">
              {simState.missions.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 border space-y-2 ${
                    m.completed
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-slate-900/75 border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-100 leading-snug">
                      {m.title}
                    </div>
                    {m.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {Math.round(m.progressPct)}%
                      </span>
                    )}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        m.completed ? 'bg-emerald-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${m.progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>{m.description}</span>
                    {m.requiredMonths ? (
                      <span className="font-mono tabular-nums text-slate-300 shrink-0">
                        {m.streakMonths ?? 0}/{m.requiredMonths}m
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* 3d. Ajuda & Modo Laboratório Drawer (Single Source of Shock Launcher) */}
      {activeDrawer === 'lab' && (
        <aside className="fixed safe-drawer-bounds w-[364px] max-w-[calc(100vw-88px)] z-30 rounded-2xl bg-slate-950/95 border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-zinc-900/75 shrink-0">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Ajuda &amp; Laboratório</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer(null)}
              aria-label="Fechar laboratório"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Primary Experimentation Tools (ONLY Shock Button in UI!) */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Ferramentas de Laboratório
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setIsShockModalOpen(true)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" />
                    Disparar Choque Econômico
                  </span>
                  <span className="text-[10px] text-amber-300/80">Ao vivo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsRegimeSwitchOpen(true)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-sky-400" />
                    Mudar Sistema Econômico
                  </span>
                  <span className="text-[10px] text-slate-400">{regimeMeta.shortName}</span>
                </button>

                <button
                  type="button"
                  onClick={handleIssueCityBond}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Coins className="w-4 h-4 text-emerald-400" />
                    {isCommunismNoMoney
                      ? 'Organizar Mutirão de Recursos'
                      : `Emitir Títulos (+${config.currencySymbol} 400M)`}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {isCommunismNoMoney ? 'Planejamento' : '+Dívida'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsSandboxOpen(true)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-xs font-semibold text-sky-200 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                    Criar País Customizado (Sandbox)
                  </span>
                  <span className="text-[10px] text-sky-300/80">Avançado</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleSandboxUnlockAll(!simState.sandboxUnlockAll)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    simState.sandboxUnlockAll
                      ? 'bg-amber-500/18 border-amber-500/50 text-amber-200'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {simState.sandboxUnlockAll ? (
                      <Unlock className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-400" />
                    )}
                    Tudo desbloqueado (Construção Livre)
                  </span>
                  <span className="text-[10px] font-mono">
                    {simState.sandboxUnlockAll ? 'ATIVO' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>

            {/* Scenario Preset & Simulation Mode */}
            <div className="space-y-2.5 rounded-xl bg-slate-900/75 border border-slate-800 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Cenário &amp; Comparação
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">País base (preset):</span>
                <select
                  value={PRESET_COUNTRIES.some((p) => p.id === config.id) ? config.id : 'custom'}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') handleSelectPreset(e.target.value);
                  }}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                >
                  {PRESET_COUNTRIES.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                  {!PRESET_COUNTRIES.some((p) => p.id === config.id) && (
                    <option value="custom">Customizado: {config.name}</option>
                  )}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('comparative')}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    mode === 'comparative'
                      ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  4 Sistemas
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('sandbox')}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    mode === 'sandbox'
                      ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  Sandbox Único
                </button>
              </div>
            </div>

            {/* Plain-Language Quick Glossary */}
            <div className="space-y-2 rounded-xl bg-slate-900/75 border border-slate-800 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Glossário Sem Economês (clique no ?)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {glossaryItems.map((g) => (
                  <div
                    key={g.term}
                    className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/90 text-[11px] text-slate-200"
                  >
                    <span className="truncate">{g.label}</span>
                    <HelpTooltip term={g.term} />
                  </div>
                ))}
              </div>
            </div>

            {/* Utilities Row */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={handleQuickShare}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span>{copiedLink ? 'Copiado!' : 'Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMethodologyOpen(true)}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                <span>Modelo</span>
              </button>

              <button
                type="button"
                onClick={() => handleRestart()}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-800 hover:border-rose-500/40 text-[11px] text-slate-200 hover:text-rose-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                <span>Reiniciar</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* VOZ DAS RUAS + DISCREET OFFLINE INDICATOR (BOTTOM LEFT, RESPECTS SAFE AREA) */}
      <div className="absolute safe-bottom-widget z-20 pointer-events-auto flex flex-col items-start gap-1.5">
        {!isOnline && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-[10px] font-semibold text-amber-200 shadow-lg">
            <WifiOff className="w-3 h-3 text-amber-300" />
            <span>Modo Offline · Progresso salvo no aparelho</span>
          </div>
        )}
        <StreetVoiceWidget voices={simState.streetVoices} />
      </div>

      {/* 4. CENTERED FLOATING BOTTOM CONSTRUCTION DOCK (RESPECTS MOBILE SAFE AREA) */}
      <div className="absolute safe-bottom-dock left-1/2 -translate-x-1/2 z-20 w-[min(96vw,1060px)] pointer-events-none">
        <div className="pointer-events-auto">
          <CityBuildBar
            city={simState.city}
            config={config}
            governedSystemId={governedSystemId}
            progression={progression}
            sandboxUnlockAll={simState.sandboxUnlockAll}
            mode={mode}
            activeTab={activeBuildTab}
            toolMode={toolMode}
            onSelectTab={setActiveBuildTab}
            onSelectTool={setToolMode}
            onToggleSandboxUnlockAll={handleToggleSandboxUnlockAll}
          />
        </div>
      </div>

      {/* LIVE GOVERNMENT DRAWER */}
      <GovernmentDrawer
        isOpen={activeDrawer === 'government'}
        config={config}
        governedSystemId={governedSystemId}
        snapshot={governedLatestSnap}
        politicalCapital={simState.politicalCapital}
        lastPcRegen={simState.lastPcRegen}
        activeEffects={governedActiveEffects}
        observerMode={simState.observerMode}
        onToggleObserverMode={handleToggleObserver}
        onApplyReform={handleApplyGovernmentReform}
        onClose={() => setActiveDrawer(null)}
      />

      {/* ONBOARDING WELCOME MODAL (OVER PAUSED 3D ISLAND) */}
      {showWelcome && (
        <WelcomeRegimeModal
          initialCityName={config.name}
          initialRegime={selectedSystemId === 'sandbox' ? 'mixed' : selectedSystemId}
          savedSummary={savedSummary}
          onContinueSavedCity={savedSummary ? handleContinueSavedCity : undefined}
          onStartCity={handleStartFromWelcome}
        />
      )}

      {/* PWA INSTALL MODAL (iOS 2-STEP GUIDE / ANDROID FALLBACK) */}
      <PWAInstallModal
        isOpen={isInstallModalOpen}
        isIOS={pwaInstall.isIOS}
        isInstallable={pwaInstall.isInstallable}
        isInPreviewIframe={pwaInstall.isInPreviewIframe}
        onTriggerNativeInstall={async () => {
          const accepted = await pwaInstall.install();
          if (accepted) setIsInstallModalOpen(false);
        }}
        onClose={() => setIsInstallModalOpen(false)}
      />

      {/* MID-GAME REGIME SWITCH MODAL (WITH 6-MONTH TRANSITION RISKS) */}
      <RegimeSwitchModal
        isOpen={isRegimeSwitchOpen}
        currentRegime={governedSystemId}
        cityName={config.name}
        onConfirmSwitch={handleConfirmRegimeSwitch}
        onClose={() => setIsRegimeSwitchOpen(false)}
      />

      {/* FOREIGN DIPLOMACY PROPOSAL / PRESSURE MODAL */}
      <DiplomacyEventModal
        event={simState.diplomacy.pendingEvent}
        diplomacy={simState.diplomacy}
        dateLabel={formatDateLabel(config.startYear, config.startMonth, simState.currentMonth)}
        onChoose={handleResolveDiplomacy}
      />

      {/* LIVE SHOCK LAUNCHER MODAL */}
      {isShockModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shock-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800 bg-zinc-900/60">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <h2 id="shock-modal-title" className="text-base font-semibold text-slate-100">
                  Disparar Choque Econômico ao Vivo
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsShockModalOpen(false)}
                aria-label="Fechar choques"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">
                  O choque começa no próximo mês simulado (Mês {simState.currentMonth + 1}).
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400">Intensidade:</span>
                  {[0.7, 1.0, 1.5].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setShockIntensity(lvl)}
                      className={`px-2.5 py-1 rounded-md font-mono text-xs cursor-pointer ${
                        shockIntensity === lvl
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-slate-900 text-slate-300 border border-slate-800'
                      }`}
                    >
                      {lvl.toFixed(1)}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHOCK_CATALOG.map((sh) => (
                  <button
                    key={sh.type}
                    type="button"
                    onClick={() => handleTriggerShock(sh.type)}
                    className="text-left rounded-xl p-3.5 bg-zinc-900/60 hover:bg-zinc-900 border border-slate-800 hover:border-slate-600 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{sh.name}</span>
                      <span
                        className={`text-[11px] font-mono ${
                          sh.category === 'positive'
                            ? 'text-emerald-400'
                            : sh.category === 'structural'
                              ? 'text-sky-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {sh.defaultDurationMonths}m
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{sh.shortDescription}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DILEMMA CARD MODAL */}
      <DilemmaModal
        dilemma={simState.pendingDilemma}
        config={config}
        currentMonth={simState.currentMonth}
        dateLabel={formatDateLabel(config.startYear, config.startMonth, simState.currentMonth)}
        politicalCapital={simState.politicalCapital}
        onChoose={handleResolveDilemma}
      />

      {/* GAME OVER / COLLAPSE / IMPEACHMENT MODAL */}
      <GameOverModal
        gameOver={simState.gameOver}
        observerMode={simState.observerMode}
        config={config}
        onContinueObserver={handleContinueObserver}
        onRestart={() => handleRestart()}
      />

      {/* SANDBOX CREATOR MODAL */}
      {isSandboxOpen && (
        <SandboxCreator
          isOpen={isSandboxOpen}
          initialConfig={config}
          onClose={() => setIsSandboxOpen(false)}
          onApply={handleApplySandbox}
        />
      )}

      {/* METHODOLOGY MODAL */}
      <MethodologyModal
        isOpen={isMethodologyOpen}
        onClose={() => setIsMethodologyOpen(false)}
      />

      {/* FINAL REPORT MODAL */}
      <FinalReportModal
        isOpen={isReportOpen}
        config={config}
        activeSystemIds={simState.activeSystemIds}
        histories={historiesBySystem}
        onClose={() => setIsReportOpen(false)}
      />

      {/* MOBILE PORTRAIT -> LANDSCAPE ROTATION PROMPT OVERLAY */}
      <RotateDeviceOverlay />
    </div>
  );
}

interface RailButtonProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: string;
  badgeDanger?: boolean;
  onClick: () => void;
}

const RailButton: React.FC<RailButtonProps> = ({
  icon,
  label,
  active,
  badge,
  badgeDanger,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`landscape-rail-btn relative w-[56px] py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer shadow-lg shrink-0 ${
      active
        ? 'bg-sky-500/25 border-sky-400 text-white'
        : 'bg-slate-950/90 hover:bg-slate-900 border-slate-700/85 text-slate-300 hover:text-white'
    }`}
  >
    {icon}
    <span className="text-[10px] font-semibold leading-none">{label}</span>
    {badge && (
      <span
        className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center ${
          badgeDanger
            ? 'bg-rose-500 text-white animate-pulse'
            : 'bg-slate-800 border border-slate-600 text-sky-300'
        }`}
      >
        {badge}
      </span>
    )}
  </button>
);

interface MiniKpiProps {
  label: string;
  helpTerm: HelpTermKey;
  value: string;
  sub: string;
  alert?: boolean;
}

const MiniKpi: React.FC<MiniKpiProps> = ({ label, helpTerm, value, sub, alert }) => (
  <div
    className={`rounded-lg p-2.5 border ${
      alert
        ? 'bg-rose-500/10 border-rose-500/40'
        : 'bg-slate-900/75 border-slate-800'
    }`}
  >
    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
      <span className="truncate">{label}</span>
      <HelpTooltip term={helpTerm} />
    </div>
    <div
      className={`text-sm font-mono tabular-nums font-semibold mt-0.5 truncate ${
        alert ? 'text-rose-200' : 'text-white'
      }`}
    >
      {value}
    </div>
    <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">{sub}</div>
  </div>
);
