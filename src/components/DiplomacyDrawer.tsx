import React from 'react';
import {
  AlertTriangle,
  Anchor,
  Check,
  Globe,
  Handshake,
  Lock,
  ShieldAlert,
  Ship,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CountryConfig,
  DiplomacyState,
  ForeignPowerId,
  TradeDealType,
} from '../types/economy';
import {
  FOREIGN_POWER_IDS,
  TRADE_DEAL_CATALOG,
  computeDiplomacyEffects,
} from '../engine/diplomacy';

interface DiplomacyDrawerProps {
  diplomacy: DiplomacyState;
  config: CountryConfig;
  politicalCapital: number;
  hasCurrency: boolean;
  isDevelopedPowerhouse?: boolean;
  onToggleDeal: (powerId: ForeignPowerId, deal: TradeDealType) => void;
  onNegotiateLiftSanctions: (powerId: ForeignPowerId) => void;
  onClose: () => void;
}

function getRelationLabel(rel: number, sanctioned: boolean) {
  if (sanctioned) return { label: 'Sanção Ativa', cls: 'text-rose-300 bg-rose-500/20 border-rose-500/45' };
  if (rel >= 72) return { label: 'Aliado', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40' };
  if (rel >= 48) return { label: 'Parceiro', cls: 'text-sky-300 bg-sky-500/15 border-sky-500/40' };
  if (rel >= 32) return { label: 'Tenso', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/40' };
  return { label: 'Hostil', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/40' };
}

export const DiplomacyDrawer: React.FC<DiplomacyDrawerProps> = ({
  diplomacy,
  config,
  politicalCapital,
  hasCurrency,
  isDevelopedPowerhouse = false,
  onToggleDeal,
  onNegotiateLiftSanctions,
  onClose,
}) => {
  const fx = computeDiplomacyEffects(diplomacy);

  return (
    <div className="flex flex-col h-full max-h-[88dvh] bg-slate-950 text-slate-100 overflow-hidden">
      {/* Fixed Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3 border-b border-slate-800 bg-zinc-900/75 shrink-0">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-bold text-white">Mundo &amp; Diplomacia</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar diplomacia"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Maritime Trade Status Summary */}
      <div className="px-4 py-2.5 border-b border-slate-800/80 bg-slate-900/65 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="inline-flex items-center gap-1.5">
          {fx.severeEmbargo ? (
            <>
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              <span className="text-rose-300 font-semibold">Porto sob embargo comercial</span>
            </>
          ) : fx.activeTradeCount > 0 ? (
            <>
              <Ship className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300 font-semibold">
                {fx.activeTradeCount} acordo(s) · Cargueiros ativos
              </span>
            </>
          ) : (
            <>
              <Anchor className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-400">Sem acordos ativos no porto</span>
            </>
          )}
        </div>

        <div className="inline-flex items-center gap-2 font-mono tabular-nums text-[10px]">
          {hasCurrency && fx.treasuryDeltaM !== 0 && (
            <span className={fx.treasuryDeltaM > 0 ? 'text-emerald-300' : 'text-amber-300'}>
              {fx.treasuryDeltaM > 0 ? '+' : ''}
              {config.currencySymbol} {fx.treasuryDeltaM}M/m
            </span>
          )}
          {fx.foodBonus !== 0 && (
            <span className={fx.foodBonus > 0 ? 'text-lime-300' : 'text-amber-300'}>
              {fx.foodBonus > 0 ? '+' : ''}
              {fx.foodBonus} Comida
            </span>
          )}
        </div>
      </div>

      {/* Stage 5 Developed Powerhouse Diplomatic Bonus */}
      {isDevelopedPowerhouse && (
        <div className="px-4 py-2 border-b border-amber-500/35 bg-amber-500/12 flex items-center gap-2 text-[11px] text-amber-200 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            <strong>Cidade Desenvolvida:</strong> +10 prestígio diplomático e bônus de turismo e
            investimentos estrangeiros.
          </span>
        </div>
      )}

      {/* 4 Foreign Powers List (2x2 compact grid in landscape & desktop) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        {FOREIGN_POWER_IDS.map((id) => {
          const power = diplomacy.powers[id];
          const status = getRelationLabel(power.relation, power.sanctioned);
          const availableDeals = (Object.keys(TRADE_DEAL_CATALOG) as TradeDealType[]).filter((d) =>
            TRADE_DEAL_CATALOG[d].allowedPowers.includes(id)
          );

          return (
            <div
              key={id}
              className={`rounded-xl border p-3 space-y-2.5 ${
                power.sanctioned
                  ? 'bg-rose-950/25 border-rose-500/45'
                  : 'bg-slate-900/75 border-slate-800'
              }`}
            >
              {/* Title + Relation Status */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: power.accentColor }}
                    />
                    <h3 className="text-xs font-bold text-white truncate">{power.name}</h3>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{power.blocLabel}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${status.cls}`}
                >
                  {status.label}
                </span>
              </div>

              {/* Relation Bar 0..100 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">Relação diplomática</span>
                  <span className="font-mono tabular-nums font-bold text-slate-200">
                    {Math.round(power.relation)}/100
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300 rounded-full"
                    style={{
                      width: `${Math.round(power.relation)}%`,
                      backgroundColor: power.sanctioned ? '#f43f5e' : power.accentColor,
                    }}
                  />
                </div>
              </div>

              {/* Plain-language summary */}
              <p className="text-[11px] text-slate-300 leading-relaxed">{power.description}</p>
              <p className="text-[10px] text-slate-400">{power.likesText}</p>

              {/* Sanction Negotiation Action */}
              {power.sanctioned && (
                <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 p-2 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-200">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>Sanção comercial encarecendo preços e travando exportações</span>
                  </div>
                  <button
                    type="button"
                    disabled={politicalCapital < 12}
                    onClick={() => onNegotiateLiftSanctions(id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Handshake className="w-3.5 h-3.5" />
                    <span>Negociar Fim das Sanções (-12 CP)</span>
                  </button>
                </div>
              )}

              {/* Trade Deals Buttons */}
              {availableDeals.length > 0 && (
                <div className="pt-1 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Acordos Comerciais
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {availableDeals.map((dealType) => {
                      const def = TRADE_DEAL_CATALOG[dealType];
                      const active = power.activeDeals.includes(dealType);
                      const locked = !active && (power.sanctioned || power.relation < def.minRelation);

                      return (
                        <button
                          key={dealType}
                          type="button"
                          disabled={locked}
                          onClick={() => onToggleDeal(id, dealType)}
                          title={
                            locked
                              ? power.sanctioned
                                ? 'Suspenda as sanções antes de assinar acordos'
                                : `Precisa de relação ≥ ${def.minRelation}`
                              : def.description
                          }
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-100 hover:bg-rose-500/15 hover:border-rose-500/40 cursor-pointer'
                              : locked
                                ? 'bg-slate-950/60 border-slate-800 text-slate-500 cursor-not-allowed'
                                : 'bg-slate-950/80 hover:bg-slate-800 border-slate-700/85 text-slate-200 cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold flex items-center gap-1.5">
                              {active ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : locked ? (
                                <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                              ) : (
                                <Handshake className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                              )}
                              <span className="truncate">{def.name}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {dealType === 'import_food'
                                ? `+${def.foodBonus} Comida · ${hasCurrency ? `${def.monthlyCashDeltaM}M/m` : 'Troca física'}`
                                : dealType === 'export_goods'
                                  ? `${hasCurrency ? `+${def.monthlyCashDeltaM}M/m` : '+Materiais'} · +Navios`
                                  : `+Inovação · ${hasCurrency ? `+${def.monthlyCashDeltaM}M/m` : '+Insumos'}`}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                              active
                                ? 'text-emerald-300'
                                : locked
                                  ? 'text-slate-500'
                                  : 'text-sky-300'
                            }`}
                          >
                            {active ? 'Ativo' : locked ? `Rel. ${def.minRelation}+` : 'Assinar'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
