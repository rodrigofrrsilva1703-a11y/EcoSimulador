import React, { useState } from 'react';
import {
  Anchor,
  BookOpen,
  Building2,
  Bus,
  ChevronDown,
  ChevronUp,
  Cpu,
  Droplets,
  Factory,
  GraduationCap,
  Hammer,
  HeartHandshake,
  Home,
  Hospital,
  Landmark,
  Lock,
  MousePointerClick,
  Route,
  Scale,
  Sprout,
  Store,
  Sun,
  Trash2,
  Trees,
  Unlock,
  Users,
  Warehouse,
  Wheat,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import {
  CityBuildTab,
  CityBuildingType,
  CityEconomyState,
  CityProgressionState,
  CityToolMode,
  CountryConfig,
  EconomicSystemId,
  GameMode,
} from '../types/economy';
import {
  BUILDING_BY_TYPE,
  canAffordBuilding,
  formatCostCompact,
  getActiveBuildRegime,
  getBuildableItemsForTab,
} from '../engine/cityGrid';
import { getBuildingUnlockInfo, STAGE_BY_ID } from '../engine/cityProgression';

interface CityBuildBarProps {
  city: CityEconomyState;
  config: CountryConfig;
  governedSystemId: EconomicSystemId;
  progression: CityProgressionState;
  sandboxUnlockAll: boolean;
  mode: GameMode;
  activeTab: CityBuildTab;
  toolMode: CityToolMode;
  onSelectTab: (tab: CityBuildTab) => void;
  onSelectTool: (tool: CityToolMode) => void;
  onToggleSandboxUnlockAll: (enabled: boolean) => void;
}

function getBuildingIcon(type: CityBuildingType, sizeClass = 'w-4 h-4'): React.ReactNode {
  switch (type) {
    case 'road':
      return <Route className={sizeClass} />;
    case 'park':
      return <Trees className={sizeClass} />;
    case 'port_bridge':
      return <Anchor className={sizeClass} />;
    case 'public_transit':
      return <Bus className={sizeClass} />;
    case 'solar_plant':
      return <Sun className={sizeClass} />;
    case 'wind_park':
      return <Wind className={sizeClass} />;
    case 'modern_farm':
    case 'collective_farm':
      return <Wheat className={sizeClass} />;
    case 'water_station':
      return <Droplets className={sizeClass} />;
    case 'zone_residential':
    case 'state_housing':
      return <Home className={sizeClass} />;
    case 'zone_commercial':
      return <Store className={sizeClass} />;
    case 'zone_industrial':
    case 'state_factory':
      return <Factory className={sizeClass} />;
    case 'zone_tech':
    case 'tech_park':
      return <Cpu className={sizeClass} />;
    case 'agro_coop':
      return <Sprout className={sizeClass} />;
    case 'dist_center':
      return <Warehouse className={sizeClass} />;
    case 'coop_village':
      return <Users className={sizeClass} />;
    case 'comm_workshop':
      return <Wrench className={sizeClass} />;
    case 'school':
      return <BookOpen className={sizeClass} />;
    case 'hospital':
      return <Hospital className={sizeClass} />;
    case 'university':
      return <GraduationCap className={sizeClass} />;
    case 'police_court':
      return <Scale className={sizeClass} />;
    case 'senior_center':
      return <HeartHandshake className={sizeClass} />;
    default:
      return <Building2 className={sizeClass} />;
  }
}

function getIconBadgeStyle(type: CityBuildingType): string {
  switch (type) {
    case 'road':
      return 'from-slate-500/30 to-zinc-600/20 text-slate-200 border-slate-500/40';
    case 'park':
      return 'from-emerald-500/30 to-green-600/20 text-emerald-300 border-emerald-500/40';
    case 'port_bridge':
      return 'from-cyan-500/30 to-sky-600/20 text-cyan-300 border-cyan-500/40';
    case 'public_transit':
      return 'from-sky-500/30 to-blue-600/20 text-sky-300 border-sky-500/40';
    case 'solar_plant':
      return 'from-amber-500/30 to-yellow-500/20 text-amber-300 border-amber-500/40';
    case 'wind_park':
      return 'from-sky-500/30 to-cyan-500/20 text-sky-300 border-sky-500/40';
    case 'modern_farm':
    case 'agro_coop':
    case 'collective_farm':
      return 'from-lime-500/30 to-emerald-600/20 text-lime-300 border-lime-500/40';
    case 'water_station':
      return 'from-blue-500/30 to-cyan-600/20 text-blue-300 border-blue-500/40';
    case 'zone_residential':
    case 'state_housing':
    case 'coop_village':
      return 'from-emerald-500/30 to-teal-600/20 text-emerald-300 border-emerald-500/40';
    case 'zone_commercial':
    case 'dist_center':
      return 'from-blue-500/30 to-indigo-600/20 text-sky-300 border-sky-500/40';
    case 'zone_industrial':
    case 'state_factory':
    case 'comm_workshop':
      return 'from-orange-500/30 to-amber-600/20 text-orange-300 border-orange-500/40';
    case 'zone_tech':
    case 'tech_park':
      return 'from-violet-500/30 to-fuchsia-600/20 text-violet-300 border-violet-500/40';
    case 'school':
      return 'from-amber-500/30 to-orange-500/20 text-amber-300 border-amber-500/40';
    case 'hospital':
      return 'from-rose-500/30 to-red-600/20 text-rose-300 border-rose-500/40';
    case 'university':
      return 'from-indigo-500/30 to-blue-600/20 text-indigo-300 border-indigo-500/40';
    case 'police_court':
      return 'from-slate-400/30 to-sky-600/20 text-slate-200 border-slate-400/40';
    case 'senior_center':
      return 'from-amber-400/30 to-emerald-600/20 text-amber-200 border-amber-400/40';
    default:
      return 'from-slate-500/30 to-slate-700/20 text-slate-200 border-slate-600/40';
  }
}

export const CityBuildBar: React.FC<CityBuildBarProps> = ({
  city,
  config,
  governedSystemId,
  progression,
  sandboxUnlockAll,
  mode,
  activeTab,
  toolMode,
  onSelectTab,
  onSelectTool,
  onToggleSandboxUnlockAll,
}) => {
  const [lockedHint, setLockedHint] = useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const regime = getActiveBuildRegime(governedSystemId, config);
  const isResourceRegime = regime === 'communist';
  const hasCurrency = !isResourceRegime;
  const items = getBuildableItemsForTab(activeTab, regime);

  const zonesTabLabel =
    regime === 'market'
      ? 'Zonas'
      : regime === 'socialist'
        ? 'Estatais'
        : 'Coletivas';

  const zonesTabDesktopLabel =
    regime === 'market'
      ? 'Zonas Privadas'
      : regime === 'socialist'
        ? 'Obras Estatais'
        : 'Produção Coletiva';

  const regimeBadgeText =
    regime === 'market'
      ? 'Mercado · Zonas evoluem automaticamente (Nv.1→3)'
      : regime === 'socialist'
        ? 'Planificado · Construção estatal direta'
        : 'Sem Moeda · Consumo direto de Recursos Físicos';

  const tabs: Array<{
    id: CityBuildTab;
    shortLabel: string;
    desktopLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'infra',
      shortLabel: 'Infra',
      desktopLabel: 'Infraestrutura',
      icon: <Route className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'resources',
      shortLabel: 'Recursos',
      desktopLabel: 'Água, Energia & Comida',
      icon: <Sun className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'zones',
      shortLabel: zonesTabLabel,
      desktopLabel: zonesTabDesktopLabel,
      icon: <Building2 className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'services',
      shortLabel: 'Serviços',
      desktopLabel: 'Serviços',
      icon: <Landmark className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  const getTagColorClass = (tag: string): string => {
    if (tag.startsWith('-')) return 'text-amber-300/90';
    if (tag.includes('Água')) return 'text-sky-300';
    if (tag.includes('Comida')) return 'text-lime-300';
    if (
      tag.includes('Felicidade') ||
      tag.includes('Moradia') ||
      tag.includes('Saúde') ||
      tag.includes('Idosos')
    )
      return 'text-emerald-300';
    if (tag.includes('Escolaridade') || tag.includes('Qualif')) return 'text-indigo-300';
    if (tag.includes('Energia')) return 'text-amber-300';
    return 'text-slate-300';
  };

  const activeBuildDef =
    toolMode.kind === 'build' ? BUILDING_BY_TYPE[toolMode.buildingType] : null;
  const activeBuildCost = activeBuildDef
    ? formatCostCompact(activeBuildDef, hasCurrency, config.currencySymbol)
    : null;
  const activeBuildAffordable = activeBuildDef
    ? canAffordBuilding(city, activeBuildDef, hasCurrency).ok
    : true;

  return (
    <div className="flex flex-col items-center gap-1 w-full">
      {/* Compact Active Tool Mini-Chip (Anchored cleanly directly above build bar, never blocks map center) */}
      {toolMode.kind !== 'inspect' && (
        <div className="pointer-events-auto inline-flex items-center gap-2 h-7 px-2.5 rounded-full bg-slate-950/94 border border-slate-700/90 shadow-xl text-[11px] max-w-[92vw]">
          {toolMode.kind === 'build' && activeBuildDef ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 truncate">
                {getBuildingIcon(activeBuildDef.type, 'w-3.5 h-3.5 shrink-0')}
                <span className="truncate">{activeBuildDef.shortName}</span>
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                  activeBuildAffordable ? 'text-slate-200' : 'text-rose-400'
                }`}
              >
                {activeBuildCost}
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300 whitespace-nowrap">
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Modo Demolir</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => onSelectTool({ kind: 'inspect' })}
            aria-label="Cancelar ferramenta"
            className="inline-flex items-center gap-0.5 pl-1.5 pr-1 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Cancelar</span>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Collapsed Mode: Single compact bottom pill so player sees 100% of the 3D island */}
      {isCollapsed ? (
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-slate-950/92 hover:bg-slate-900 border border-slate-700/90 text-xs font-bold text-white shadow-2xl cursor-pointer transition-colors"
          >
            <Hammer className="w-3.5 h-3.5 text-sky-400" />
            <span>Construir</span>
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      ) : (
        <section
          aria-label="Barra de construção da cidade"
          className="hud-buildbar-shell pointer-events-auto w-full rounded-2xl border border-slate-700/85 bg-slate-950/92 px-3 py-2 flex flex-col gap-1.5 shadow-2xl"
        >
          {/* Brief Inline Hint when clicking a locked item */}
          {lockedHint && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-[11px] text-amber-200">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">{lockedHint}</span>
              </span>
              <button
                type="button"
                onClick={() => setLockedHint(null)}
                className="text-amber-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Fechar dica"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Top Row: Single-Line Category Tabs + Compact Right Tools + Collapse Toggle */}
          <div className="hud-buildbar-tabs flex flex-nowrap items-center justify-between gap-1.5 border-b border-slate-800/80 pb-1.5 overflow-x-auto no-scrollbar">
            <div className="flex flex-nowrap items-center gap-1 shrink-0">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLockedHint(null);
                      onSelectTab(tab.id);
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 lg:px-2.5 lg:py-1 rounded-lg text-[11px] lg:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-800 text-white border border-slate-600/80'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
                    }`}
                  >
                    {tab.icon}
                    <span className="hidden lg:inline">{tab.desktopLabel}</span>
                    <span className="lg:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Controls: Sandbox Unlock + Inspect / Demolish / Collapse */}
            <div className="flex flex-nowrap items-center gap-1 shrink-0">
              {(mode === 'sandbox' || sandboxUnlockAll) && (
                <button
                  type="button"
                  onClick={() => onToggleSandboxUnlockAll(!sandboxUnlockAll)}
                  title="Desbloquear todos os prédios sem esperar a evolução de estágio"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 lg:py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    sandboxUnlockAll
                      ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {sandboxUnlockAll ? (
                    <Unlock className="w-3 h-3 text-amber-300" />
                  ) : (
                    <Lock className="w-3 h-3 text-slate-400" />
                  )}
                  <span className="hidden xl:inline">Tudo desbloqueado</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectTool({ kind: 'inspect' })}
                title="Inspecionar lotes"
                className={`inline-flex items-center gap-1 px-2 py-0.5 lg:py-1 rounded-lg text-[11px] lg:text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolMode.kind === 'inspect'
                    ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                }`}
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Inspecionar</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSelectTool(
                    toolMode.kind === 'demolish' ? { kind: 'inspect' } : { kind: 'demolish' }
                  )
                }
                title="Demolir construção"
                className={`inline-flex items-center gap-1 px-2 py-0.5 lg:py-1 rounded-lg text-[11px] lg:text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolMode.kind === 'demolish'
                    ? 'bg-rose-500/25 text-rose-200 border-rose-500/60'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-rose-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Demolir</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                title="Ocultar barra de construção"
                aria-label="Ocultar barra de construção"
                className="inline-flex items-center gap-0.5 px-2 py-0.5 lg:py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ocultar</span>
              </button>
            </div>
          </div>

          {/* Bottom Row: Compact Square Cards on Mobile, Detailed Cards on Desktop */}
          <div className="flex items-stretch gap-1.5 lg:gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {items.map((def) => {
              const unlockInfo = getBuildingUnlockInfo(def.type, progression, sandboxUnlockAll);
              const isLocked = !unlockInfo.unlocked;
              const isSelected =
                !isLocked && toolMode.kind === 'build' && toolMode.buildingType === def.type;
              const affordable = canAffordBuilding(city, def, hasCurrency).ok;
              const costStr = formatCostCompact(def, hasCurrency, config.currencySymbol);

              const handleSelectCard = () => {
                if (isLocked) {
                  setLockedHint(unlockInfo.hint);
                  return;
                }
                setLockedHint(null);
                onSelectTool(
                  isSelected
                    ? { kind: 'inspect' }
                    : { kind: 'build', buildingType: def.type }
                );
              };

              const cardStateClass = isLocked
                ? 'bg-slate-950/75 border-slate-800/80 opacity-55 hover:opacity-80 cursor-not-allowed'
                : isSelected
                  ? 'bg-slate-800/95 border-emerald-400/80 ring-1 ring-emerald-400/35 cursor-pointer'
                  : affordable
                    ? 'bg-slate-900/90 border-slate-800 hover:border-slate-600 hover:bg-slate-900 cursor-pointer'
                    : 'bg-slate-950/70 border-slate-800/70 opacity-65 hover:opacity-90 cursor-pointer';

              return (
                <React.Fragment key={def.type}>
                  {/* MOBILE COMPACT SQUARE CARD (w-[68px] h-[64px], or 66x52 in short landscape) */}
                  <button
                    type="button"
                    onClick={handleSelectCard}
                    title={isLocked ? unlockInfo.hint : `${def.shortName} · ${costStr}`}
                    className={`hud-build-card-mobile relative flex-col items-center justify-center gap-0.5 w-[68px] h-[64px] shrink-0 rounded-xl p-1 border text-center transition-all ${cardStateClass}`}
                  >
                    <div
                      className={`relative w-6 h-6 rounded-md bg-gradient-to-br border flex items-center justify-center shrink-0 ${
                        isLocked
                          ? 'from-slate-800 to-slate-900 text-slate-500 border-slate-700'
                          : getIconBadgeStyle(def.type)
                      }`}
                    >
                      {getBuildingIcon(def.type, 'w-3.5 h-3.5')}
                      {isLocked && (
                        <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-slate-950 border border-amber-500/60 flex items-center justify-center">
                          <Lock className="w-2 h-2 text-amber-400" />
                        </span>
                      )}
                    </div>
                    <span
                      className={`w-full text-[10px] font-semibold leading-none truncate ${
                        isLocked ? 'text-slate-400' : 'text-slate-100'
                      }`}
                    >
                      {def.shortName}
                    </span>
                    <span
                      className={`w-full text-[9px] font-mono tabular-nums font-semibold leading-none truncate ${
                        isLocked
                          ? 'text-amber-400'
                          : affordable
                            ? 'text-emerald-300'
                            : 'text-rose-400'
                      }`}
                    >
                      {isLocked
                        ? `Est.${STAGE_BY_ID[unlockInfo.requiredStageId].index + 1}`
                        : costStr}
                    </span>
                  </button>

                  {/* DESKTOP DETAILED CARD */}
                  <button
                    type="button"
                    onClick={handleSelectCard}
                    title={isLocked ? unlockInfo.hint : def.description}
                    className={`hud-build-card-desktop group relative text-left min-w-[168px] max-w-[200px] shrink-0 rounded-xl px-2.5 py-1.5 border transition-all items-start gap-2 ${cardStateClass}`}
                  >
                    <div
                      className={`relative w-8 h-8 rounded-lg bg-gradient-to-br border flex items-center justify-center shrink-0 mt-0.5 ${
                        isLocked
                          ? 'from-slate-800 to-slate-900 text-slate-500 border-slate-700'
                          : getIconBadgeStyle(def.type)
                      }`}
                    >
                      {getBuildingIcon(def.type)}
                      {isLocked && (
                        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-slate-950 border border-amber-500/60 flex items-center justify-center">
                          <Lock className="w-2.5 h-2.5 text-amber-400" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold truncate ${
                            isLocked ? 'text-slate-400' : 'text-slate-100'
                          }`}
                        >
                          {def.shortName}
                        </span>
                        {isLocked ? (
                          <span className="text-[9px] font-semibold text-amber-400 shrink-0">
                            Est.{STAGE_BY_ID[unlockInfo.requiredStageId].index + 1}
                          </span>
                        ) : def.requiresCoast ? (
                          <span className="text-[9px] font-medium text-cyan-300 shrink-0">
                            Costa
                          </span>
                        ) : def.requiresRoad ? (
                          <span className="text-[9px] font-medium text-slate-500 shrink-0">
                            Via
                          </span>
                        ) : null}
                      </div>

                      {isLocked ? (
                        <div className="text-[10px] text-amber-300/85 leading-tight line-clamp-2">
                          {unlockInfo.requiredStageName}
                        </div>
                      ) : (
                        <>
                          <div
                            className={`text-[11px] font-mono tabular-nums font-semibold truncate ${
                              affordable ? 'text-emerald-300' : 'text-rose-400'
                            }`}
                          >
                            {costStr}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] leading-tight">
                            {def.impactBadges.slice(0, 3).map((tag) => (
                              <span key={tag} className={`font-medium ${getTagColorClass(tag)}`}>
                                {tag}
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </button>
                </React.Fragment>
              );
            })}

            {/* Compact Regime Hint (Wide Desktop Only) */}
            <div className="hidden 2xl:flex items-center gap-2 ml-auto px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/70 max-w-[205px] shrink-0">
              <Hammer className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <p className="text-[10px] leading-snug text-slate-400">{regimeBadgeText}</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
