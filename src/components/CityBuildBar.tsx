import React, { useState } from 'react';
import {
  Anchor,
  BookOpen,
  Building2,
  Bus,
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

function getBuildingIcon(type: CityBuildingType): React.ReactNode {
  switch (type) {
    case 'road':
      return <Route className="w-4 h-4" />;
    case 'park':
      return <Trees className="w-4 h-4" />;
    case 'port_bridge':
      return <Anchor className="w-4 h-4" />;
    case 'public_transit':
      return <Bus className="w-4 h-4" />;
    case 'solar_plant':
      return <Sun className="w-4 h-4" />;
    case 'wind_park':
      return <Wind className="w-4 h-4" />;
    case 'modern_farm':
    case 'collective_farm':
      return <Wheat className="w-4 h-4" />;
    case 'water_station':
      return <Droplets className="w-4 h-4" />;
    case 'zone_residential':
    case 'state_housing':
      return <Home className="w-4 h-4" />;
    case 'zone_commercial':
      return <Store className="w-4 h-4" />;
    case 'zone_industrial':
    case 'state_factory':
      return <Factory className="w-4 h-4" />;
    case 'zone_tech':
    case 'tech_park':
      return <Cpu className="w-4 h-4" />;
    case 'agro_coop':
      return <Sprout className="w-4 h-4" />;
    case 'dist_center':
      return <Warehouse className="w-4 h-4" />;
    case 'coop_village':
      return <Users className="w-4 h-4" />;
    case 'comm_workshop':
      return <Wrench className="w-4 h-4" />;
    case 'school':
      return <BookOpen className="w-4 h-4" />;
    case 'hospital':
      return <Hospital className="w-4 h-4" />;
    case 'university':
      return <GraduationCap className="w-4 h-4" />;
    case 'police_court':
      return <Scale className="w-4 h-4" />;
    case 'senior_center':
      return <HeartHandshake className="w-4 h-4" />;
    default:
      return <Building2 className="w-4 h-4" />;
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
  const regime = getActiveBuildRegime(governedSystemId, config);
  const isResourceRegime = regime === 'communist';
  const items = getBuildableItemsForTab(activeTab, regime);

  const zonesTabLabel =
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

  const tabs: Array<{ id: CityBuildTab; label: string; icon: React.ReactNode }> = [
    { id: 'infra', label: 'Infraestrutura', icon: <Route className="w-3.5 h-3.5" /> },
    { id: 'resources', label: 'Água, Energia & Comida', icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'zones', label: zonesTabLabel, icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'services', label: 'Serviços', icon: <Landmark className="w-3.5 h-3.5" /> },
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

  return (
    <section
      aria-label="Barra de construção da cidade"
      className="landscape-buildbar rounded-2xl border border-slate-700/85 bg-slate-950/92 px-3 py-2 space-y-2 shadow-2xl"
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

      {/* Top Row: Category Tabs + Right Tools */}
      <div className="landscape-buildbar-tabs flex flex-nowrap items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5 overflow-x-auto no-scrollbar">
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-800 text-white border border-slate-600/80'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Controls: Sandbox Unlock Toggle + Inspect / Demolish / Cancel */}
        <div className="flex items-center gap-1.5">
          {(mode === 'sandbox' || sandboxUnlockAll) && (
            <button
              type="button"
              onClick={() => onToggleSandboxUnlockAll(!sandboxUnlockAll)}
              title="Desbloquear todos os prédios sem esperar a evolução de estágio"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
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
              <span className="hidden md:inline">Tudo desbloqueado</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTool({ kind: 'inspect' })}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              toolMode.kind === 'inspect'
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/50'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            <MousePointerClick className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Inspecionar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onSelectTool(
                toolMode.kind === 'demolish' ? { kind: 'inspect' } : { kind: 'demolish' }
              )
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              toolMode.kind === 'demolish'
                ? 'bg-rose-500/25 text-rose-200 border-rose-500/60'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-rose-300'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Demolir</span>
          </button>

          {toolMode.kind !== 'inspect' && (
            <button
              type="button"
              onClick={() => onSelectTool({ kind: 'inspect' })}
              title="Cancelar ferramenta ativa (ESC)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ESC</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Row: Compact Building Cards with Progressive Locks & Instant-Impact Tags */}
      <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {items.map((def) => {
          const unlockInfo = getBuildingUnlockInfo(def.type, progression, sandboxUnlockAll);
          const isLocked = !unlockInfo.unlocked;
          const isSelected =
            !isLocked && toolMode.kind === 'build' && toolMode.buildingType === def.type;
          const hasCurrency = !isResourceRegime;
          const affordable = canAffordBuilding(city, def, hasCurrency).ok;
          const costStr = formatCostCompact(def, hasCurrency, config.currencySymbol);

          return (
            <button
              key={def.type}
              type="button"
              onClick={() => {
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
              }}
              title={isLocked ? unlockInfo.hint : def.description}
              className={`landscape-build-card group relative text-left min-w-[172px] max-w-[205px] shrink-0 rounded-xl px-2.5 py-1.5 border transition-all flex items-start gap-2 ${
                isLocked
                  ? 'bg-slate-950/75 border-slate-800/80 opacity-55 hover:opacity-80 cursor-not-allowed'
                  : isSelected
                    ? 'bg-slate-800/95 border-emerald-400/80 ring-1 ring-emerald-400/35 cursor-pointer'
                    : affordable
                      ? 'bg-slate-900/90 border-slate-800 hover:border-slate-600 hover:bg-slate-900 cursor-pointer'
                      : 'bg-slate-950/70 border-slate-800/70 opacity-65 hover:opacity-90 cursor-pointer'
              }`}
            >
              {/* Stylized Colored Vector Icon Badge */}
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

              {/* Card Copy */}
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
          );
        })}

        {/* Compact Regime Hint */}
        <div className="hidden 2xl:flex items-center gap-2 ml-auto px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/70 max-w-[205px] shrink-0">
          <Hammer className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <p className="text-[10px] leading-snug text-slate-400">{regimeBadgeText}</p>
        </div>
      </div>
    </section>
  );
};
