import React, { useEffect, useState } from 'react';
import {
  X,
  Landmark,
  ShieldAlert,
  TrendingUp,
  Scale,
  Coins,
  Building2,
  Lock,
  HeartHandshake,
} from 'lucide-react';
import {
  ActiveDilemmaEffect,
  CountryConfig,
  EconomicSystemId,
  MonthlySnapshot,
  PublicBudgetWeights,
} from '../types/economy';
import { SYSTEM_METADATA } from '../engine/presets';
import {
  clamp,
  computeEffectiveTaxBurden,
  formatNumberBR,
  formatPercentBR,
  normalizeBudget,
} from '../engine/mathUtils';
import { HelpTooltip } from './HelpTooltip';

export interface GovernmentReformPayload {
  policyPatch: Partial<CountryConfig['policies']>;
  costPc: number;
  description: string;
  immediateEffects?: {
    debtDeltaPct?: number;
    stabilityDelta?: number;
  };
}

interface GovernmentDrawerProps {
  isOpen: boolean;
  config: CountryConfig;
  governedSystemId: EconomicSystemId;
  snapshot: MonthlySnapshot;
  politicalCapital: number;
  lastPcRegen: number;
  activeEffects: ActiveDilemmaEffect[];
  observerMode: boolean;
  onToggleObserverMode: (enabled: boolean) => void;
  onApplyReform: (payload: GovernmentReformPayload) => void;
  onClose: () => void;
}

const COSTS = {
  taxReform: 15,
  budgetReform: 12,
  privatize: 20,
  nationalize: 25,
  priceControls: 15,
  tariff: 10,
  interestIntervention: 15,
  restoreTaylor: 10,
  pensionReform: 15,
};

export const GovernmentDrawer: React.FC<GovernmentDrawerProps> = ({
  isOpen,
  config,
  governedSystemId,
  snapshot,
  politicalCapital,
  lastPcRegen,
  activeEffects,
  observerMode,
  onToggleObserverMode,
  onApplyReform,
  onClose,
}) => {
  const [consTax, setConsTax] = useState(config.policies.consumptionTaxPct);
  const [incTax, setIncTax] = useState(config.policies.incomeTaxPct);
  const [corpTax, setCorpTax] = useState(config.policies.corporateTaxPct);
  const [budget, setBudget] = useState<PublicBudgetWeights>({ ...config.policies.publicBudget });
  const [tariff, setTariff] = useState(config.policies.importTariffPct);
  const [targetRate, setTargetRate] = useState<number>(
    config.policies.manualInterestOverridePct ??
      Number((snapshot.interestRateAnnualPct ?? config.policies.initialInterestRatePct).toFixed(2))
  );
  const [pensionContrib, setPensionContrib] = useState<number>(
    config.policies.pensionContributionPct ?? 14
  );
  const [retireAge, setRetireAge] = useState<number>(
    config.policies.retirementAge ?? 65
  );

  // Sync draft controls whenever drawer opens or underlying config resets
  useEffect(() => {
    if (!isOpen) return;
    setConsTax(config.policies.consumptionTaxPct);
    setIncTax(config.policies.incomeTaxPct);
    setCorpTax(config.policies.corporateTaxPct);
    setBudget({ ...config.policies.publicBudget });
    setTariff(config.policies.importTariffPct);
    setTargetRate(
      config.policies.manualInterestOverridePct ??
        Number((snapshot.interestRateAnnualPct ?? config.policies.initialInterestRatePct).toFixed(2))
    );
    setPensionContrib(config.policies.pensionContributionPct ?? 14);
    setRetireAge(config.policies.retirementAge ?? 65);
  }, [isOpen, config.id, config.policies, snapshot.interestRateAnnualPct]);

  if (!isOpen) return null;

  const updateBudgetSlider = (key: keyof PublicBudgetWeights, rawVal: number) => {
    const val = clamp(Math.round(rawVal), 5, 70);
    setBudget((prev) => {
      const others = (['health', 'education', 'infrastructure', 'security'] as Array<
        keyof PublicBudgetWeights
      >).filter((k) => k !== key);
      const remaining = 100 - val;
      const othersSum = others.reduce((acc, k) => acc + prev[k], 0);
      const next: PublicBudgetWeights = { ...prev, [key]: val };

      if (othersSum <= 0) {
        const share = Math.floor(remaining / 3);
        others.forEach((k, idx) => {
          next[k] = idx === 0 ? remaining - share * 2 : share;
        });
      } else {
        let allocated = 0;
        others.forEach((k, idx) => {
          if (idx === others.length - 1) {
            next[k] = Math.max(0, remaining - allocated);
          } else {
            const v = Math.round((prev[k] / othersSum) * remaining);
            next[k] = v;
            allocated += v;
          }
        });
      }
      return normalizeBudget(next);
    });
  };

  const taxDirty =
    consTax !== config.policies.consumptionTaxPct ||
    incTax !== config.policies.incomeTaxPct ||
    corpTax !== config.policies.corporateTaxPct;

  const budgetDirty =
    budget.health !== config.policies.publicBudget.health ||
    budget.education !== config.policies.publicBudget.education ||
    budget.infrastructure !== config.policies.publicBudget.infrastructure ||
    budget.security !== config.policies.publicBudget.security;

  const tariffDirty = tariff !== config.policies.importTariffPct;
  const pensionDirty =
    pensionContrib !== (config.policies.pensionContributionPct ?? 14) ||
    retireAge !== (config.policies.retirementAge ?? 65);
  const hasPublicPensionSystem = snapshot.hasCurrency && governedSystemId !== 'capitalism';
  const previewEffectiveTax = computeEffectiveTaxBurden(consTax, incTax, corpTax, tariff);
  const sysMeta = SYSTEM_METADATA[governedSystemId];
  const expectedNextRegen = clamp(Math.round(2 + (snapshot.socialStability / 100) * 4), 2, 6);

  const canAfford = (cost: number) => !observerMode && politicalCapital >= cost;

  const handleApproveTaxes = () => {
    if (!taxDirty || !canAfford(COSTS.taxReform)) return;
    const newBurden = computeEffectiveTaxBurden(consTax, incTax, corpTax, config.policies.importTariffPct);
    onApplyReform({
      policyPatch: {
        consumptionTaxPct: consTax,
        incomeTaxPct: incTax,
        corporateTaxPct: corpTax,
        taxBurdenPct: newBurden,
      },
      costPc: COSTS.taxReform,
      description: `Reforma tributária aprovada: Consumo ${consTax}%, Renda ${incTax}%, Empresas ${corpTax}% (carga efetiva ${formatPercentBR(newBurden, 1)}).`,
    });
  };

  const handleApproveBudget = () => {
    if (!budgetDirty || !canAfford(COSTS.budgetReform)) return;
    const cleanBudget = normalizeBudget(budget);
    onApplyReform({
      policyPatch: { publicBudget: cleanBudget },
      costPc: COSTS.budgetReform,
      description: `Orçamento público realocado: Saúde ${cleanBudget.health}%, Educação ${cleanBudget.education}%, Infraestrutura ${cleanBudget.infrastructure}%, Segurança/Inst. ${cleanBudget.security}%.`,
    });
  };

  const handlePrivatize = () => {
    if (!canAfford(COSTS.privatize) || config.policies.stateOwnershipPct <= 0) return;
    const nextState = clamp(config.policies.stateOwnershipPct - 10, 0, 100);
    onApplyReform({
      policyPatch: { stateOwnershipPct: nextState },
      costPc: COSTS.privatize,
      description: `Privatização de ativos estatais (-10% controle estatal, agora em ${nextState}%). Receita reduz Dívida/PIB em 2,4 p.p.`,
      immediateEffects: { debtDeltaPct: -2.4, stabilityDelta: -2.5 },
    });
  };

  const handleNationalize = () => {
    if (!canAfford(COSTS.nationalize) || config.policies.stateOwnershipPct >= 100) return;
    const nextState = clamp(config.policies.stateOwnershipPct + 10, 0, 100);
    onApplyReform({
      policyPatch: { stateOwnershipPct: nextState },
      costPc: COSTS.nationalize,
      description: `Estatização de setor estratégico (+10% controle estatal, agora em ${nextState}%). Custo eleva Dívida/PIB em 2,8 p.p.`,
      immediateEffects: { debtDeltaPct: 2.8, stabilityDelta: 1.5 },
    });
  };

  const handleTogglePriceControls = () => {
    if (!canAfford(COSTS.priceControls)) return;
    const nextVal = !config.policies.priceControls;
    onApplyReform({
      policyPatch: { priceControls: nextVal },
      costPc: COSTS.priceControls,
      description: nextVal
        ? 'Controle oficial de preços decretado (reprime IPCA no curto prazo com risco de desabastecimento).'
        : 'Controle de preços revogado; formação livre de preços restabelecida.',
    });
  };

  const handleApplyTariff = () => {
    if (!tariffDirty || !canAfford(COSTS.tariff)) return;
    const newBurden = computeEffectiveTaxBurden(
      config.policies.consumptionTaxPct,
      config.policies.incomeTaxPct,
      config.policies.corporateTaxPct,
      tariff
    );
    onApplyReform({
      policyPatch: { importTariffPct: tariff, taxBurdenPct: newBurden },
      costPc: COSTS.tariff,
      description: `Tarifa média de importação alterada para ${tariff}%.`,
    });
  };

  const handleApplyInterest = () => {
    if (!canAfford(COSTS.interestIntervention) || !snapshot.hasCurrency) return;
    const cleanRate = clamp(Number(targetRate.toFixed(2)), 0, 35);
    onApplyReform({
      policyPatch: { manualInterestOverridePct: cleanRate },
      costPc: COSTS.interestIntervention,
      description: `Intervenção monetária direta: taxa básica direcionada para ${formatPercentBR(cleanRate, 2)} a.a.`,
    });
  };

  const handleRestoreTaylor = () => {
    if (!canAfford(COSTS.restoreTaylor) || config.policies.manualInterestOverridePct === null) return;
    onApplyReform({
      policyPatch: { manualInterestOverridePct: null, centralBankAutonomy: true },
      costPc: COSTS.restoreTaylor,
      description: 'Taxa de juros devolvida à Regra de Taylor autônoma do Banco Central.',
    });
  };

  const handleApplyPensionReform = () => {
    if (!pensionDirty || !canAfford(COSTS.pensionReform) || !hasPublicPensionSystem) return;
    const ageRaised = retireAge > (config.policies.retirementAge ?? 65);
    onApplyReform({
      policyPatch: {
        pensionContributionPct: pensionContrib,
        retirementAge: retireAge,
      },
      costPc: COSTS.pensionReform,
      description: `Reforma da Previdência aprovada: contribuição de ${pensionContrib}% sobre a folha e idade mínima de ${retireAge} anos.`,
      immediateEffects: ageRaised ? { stabilityDelta: -2.2 } : { stabilityDelta: 1.0 },
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gov-drawer-title"
      onClick={onClose}
    >
      {/* Unified Centered Panel */}
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-[min(94vw,680px)] max-h-[88dvh] rounded-2xl bg-slate-950 border border-slate-700/90 flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-b border-slate-800 bg-zinc-900/75 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Landmark className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="gov-drawer-title" className="text-sm sm:text-base font-bold text-slate-100 truncate">
                Painel de Governo ao Vivo
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {config.name} · {sysMeta.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de governo"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Compact Political Capital Status Strip */}
        <div className="px-4 py-2 sm:px-5 sm:py-2.5 border-b border-slate-800 bg-slate-900/55 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1">
              <span>Capital Político</span>
              <HelpTooltip term="politicalCapital" align="left" />
            </span>
            <span className="font-mono tabular-nums text-sky-300 font-semibold">
              {Math.round(politicalCapital)} / 100 CP
              <span className="text-slate-400 font-normal ml-2">
                (+{lastPcRegen || expectedNextRegen}/mês)
              </span>
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                politicalCapital >= 40
                  ? 'bg-sky-400'
                  : politicalCapital >= 20
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
              }`}
              style={{ width: `${clamp(politicalCapital, 0, 100)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              Aprovação atual:{' '}
              <strong className="font-mono tabular-nums text-slate-200">
                {Math.round(snapshot.socialStability)}/100
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onToggleObserverMode(!observerMode)}
              className="text-sky-400 hover:text-sky-300 underline underline-offset-2 cursor-pointer"
            >
              {observerMode ? 'Reativar governo ativo' : 'Alternar para Modo Observador'}
            </button>
          </div>
        </div>

        {/* Scrollable Policy Controls (2 compact columns on landscape & wider screens) */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
          {observerMode && (
            <div className="sm:col-span-2 rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Modo Observador ativo: reformas ao vivo, cartas de dilema e risco de impeachment estão pausados.
              </span>
            </div>
          )}

          {/* 1. Granular Taxes */}
          <section className="rounded-xl bg-zinc-900/60 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-slate-100">Estrutura de Impostos</h3>
                <HelpTooltip term="taxes" align="left" />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Carga est.: {formatPercentBR(previewEffectiveTax, 1)}
              </span>
            </div>

            <div className="space-y-2.5">
              <PolicySlider
                label="Imposto sobre Consumo (regressivo)"
                valueText={`${consTax}%`}
                min={0}
                max={40}
                step={1}
                value={consTax}
                onChange={setConsTax}
              />
              <PolicySlider
                label="Imposto sobre Renda (progressivo)"
                valueText={`${incTax}%`}
                min={0}
                max={50}
                step={1}
                value={incTax}
                onChange={setIncTax}
              />
              <PolicySlider
                label="Imposto sobre Empresas (investimento)"
                valueText={`${corpTax}%`}
                min={0}
                max={45}
                step={1}
                value={corpTax}
                onChange={setCorpTax}
              />
            </div>

            <button
              type="button"
              onClick={handleApproveTaxes}
              disabled={!taxDirty || !canAfford(COSTS.taxReform)}
              className="w-full py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
            >
              <span>Aprovar Reforma Tributária</span>
              <span className="font-mono">{COSTS.taxReform} CP</span>
            </button>
          </section>

          {/* 2. Public Budget Allocation (100%) */}
          <section className="rounded-xl bg-zinc-900/60 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">Orçamento Público (100%)</h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Soma: {budget.health + budget.education + budget.infrastructure + budget.security}%
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-800">
              <div style={{ width: `${budget.health}%` }} className="bg-rose-400 transition-all" />
              <div style={{ width: `${budget.education}%` }} className="bg-sky-400 transition-all" />
              <div style={{ width: `${budget.infrastructure}%` }} className="bg-amber-400 transition-all" />
              <div style={{ width: `${budget.security}%` }} className="bg-emerald-400 transition-all" />
            </div>

            <div className="space-y-2.5">
              <PolicySlider
                label="Saúde (estabilidade & força de trabalho)"
                valueText={`${budget.health}%`}
                min={5}
                max={65}
                step={1}
                value={budget.health}
                onChange={(v) => updateBudgetSlider('health', v)}
              />
              <PolicySlider
                label="Educação (capital humano & inovação)"
                valueText={`${budget.education}%`}
                min={5}
                max={65}
                step={1}
                value={budget.education}
                onChange={(v) => updateBudgetSlider('education', v)}
              />
              <PolicySlider
                label="Infraestrutura (PTF & abastecimento)"
                valueText={`${budget.infrastructure}%`}
                min={5}
                max={65}
                step={1}
                value={budget.infrastructure}
                onChange={(v) => updateBudgetSlider('infrastructure', v)}
              />
              <PolicySlider
                label="Segurança e Instituições (eficiência)"
                valueText={`${budget.security}%`}
                min={5}
                max={65}
                step={1}
                value={budget.security}
                onChange={(v) => updateBudgetSlider('security', v)}
              />
            </div>

            <button
              type="button"
              onClick={handleApproveBudget}
              disabled={!budgetDirty || !canAfford(COSTS.budgetReform)}
              className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
            >
              <span>Aprovar Nova Alocação Orçamentária</span>
              <span className="font-mono">{COSTS.budgetReform} CP</span>
            </button>
          </section>

          {/* 3. State Actions & Import Tariffs */}
          <section className="rounded-xl bg-zinc-900/60 border border-slate-800 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-violet-400" />
                <h3 className="text-sm font-semibold text-slate-100">Ações de Estado & Comércio</h3>
                <HelpTooltip term="stateOwnership" align="left" />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Estatal: {Math.round(config.policies.stateOwnershipPct)}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handlePrivatize}
                disabled={!canAfford(COSTS.privatize) || config.policies.stateOwnershipPct <= 0}
                className="p-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-left transition-colors cursor-pointer disabled:cursor-not-allowed space-y-1"
              >
                <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-100">
                  <span>Privatizar Setor</span>
                  <span className="font-mono text-sky-400">{COSTS.privatize} CP</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  -10% estatal · -2,4% Dívida/PIB
                </p>
              </button>

              <button
                type="button"
                onClick={handleNationalize}
                disabled={!canAfford(COSTS.nationalize) || config.policies.stateOwnershipPct >= 100}
                className="p-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-left transition-colors cursor-pointer disabled:cursor-not-allowed space-y-1"
              >
                <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-100">
                  <span>Estatizar Setor</span>
                  <span className="font-mono text-sky-400">{COSTS.nationalize} CP</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  +10% estatal · +2,8% Dívida/PIB
                </p>
              </button>
            </div>

            <button
              type="button"
              onClick={handleTogglePriceControls}
              disabled={!canAfford(COSTS.priceControls)}
              className={`w-full p-3 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-between gap-2 ${
                config.policies.priceControls
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <div>
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <span>
                    Controle de Preços: {config.policies.priceControls ? 'ATIVO (Desligar)' : 'DESLIGADO (Ligar)'}
                  </span>
                  <HelpTooltip term="priceControls" align="left" />
                </div>
                <div className="text-[11px] text-slate-400">
                  Tabelamento segura inflação oficial mas gera filas e desabastecimento.
                </div>
              </div>
              <span className="font-mono text-xs text-sky-400 shrink-0">{COSTS.priceControls} CP</span>
            </button>

            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs text-slate-300">
                <span>Tarifa de Importação</span>
                <HelpTooltip term="tariff" align="left" />
              </div>
              <PolicySlider
                label="Alíquota sobre importados"
                valueText={`${tariff}%`}
                min={0}
                max={40}
                step={1}
                value={tariff}
                onChange={setTariff}
              />
              <button
                type="button"
                onClick={handleApplyTariff}
                disabled={!tariffDirty || !canAfford(COSTS.tariff)}
                className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
              >
                <span>Aplicar Nova Tarifa de Importação</span>
                <span className="font-mono text-sky-400">{COSTS.tariff} CP</span>
              </button>
            </div>
          </section>

          {/* 4. Monetary Policy & Interest Intervention */}
          {snapshot.hasCurrency && (
            <section className="rounded-xl bg-zinc-900/60 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-semibold text-slate-100">Juros & Política Monetária</h3>
                  <HelpTooltip term="interest" align="left" />
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-300">
                  Atual: {formatPercentBR(snapshot.interestRateAnnualPct ?? 0, 2)}
                </span>
              </div>

              <p className="text-[11px] text-slate-400">
                {config.policies.manualInterestOverridePct !== null
                  ? `Intervenção manual ativa (meta ${formatPercentBR(config.policies.manualInterestOverridePct, 2)} a.a.). Juros abaixo da inflação aquecem preços.`
                  : 'Modo automático: Banco Central segue a Regra de Taylor suavizada.'}
              </p>

              <PolicySlider
                label="Definir meta de taxa básica de juros"
                valueText={`${formatNumberBR(targetRate, 2)}% a.a.`}
                min={0}
                max={35}
                step={0.25}
                value={targetRate}
                onChange={setTargetRate}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleApplyInterest}
                  disabled={!canAfford(COSTS.interestIntervention)}
                  className="py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
                >
                  <span>Intervir nos Juros</span>
                  <span className="font-mono">{COSTS.interestIntervention} CP</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestoreTaylor}
                  disabled={
                    config.policies.manualInterestOverridePct === null ||
                    !canAfford(COSTS.restoreTaylor)
                  }
                  className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
                >
                  <span>Voltar à Taylor</span>
                  <span className="font-mono text-sky-400">{COSTS.restoreTaylor} CP</span>
                </button>
              </div>
            </section>
          )}

          {/* 5. Public Pension & Retirement Rules (Mixed / Socialism / Sandbox with Currency) */}
          {hasPublicPensionSystem && (
            <section className="rounded-xl bg-zinc-900/60 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <HeartHandshake className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Previdência &amp; Aposentadoria
                  </h3>
                  <HelpTooltip term="pension" align="left" />
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {config.policies.pensionContributionPct ?? 14}% · {config.policies.retirementAge ?? 65}a
                </span>
              </div>

              <p className="text-[11px] text-slate-400">
                Ajuste a contribuição previdenciária e a idade mínima para equilibrar o fundo público conforme a população envelhece.
              </p>

              <div className="space-y-2.5">
                <PolicySlider
                  label="Alíquota de Contribuição Previdenciária"
                  valueText={`${pensionContrib}%`}
                  min={6}
                  max={28}
                  step={1}
                  value={pensionContrib}
                  onChange={setPensionContrib}
                />
                <PolicySlider
                  label="Idade Mínima de Aposentadoria"
                  valueText={`${retireAge} anos`}
                  min={58}
                  max={70}
                  step={1}
                  value={retireAge}
                  onChange={setRetireAge}
                />
              </div>

              <button
                type="button"
                onClick={handleApplyPensionReform}
                disabled={!pensionDirty || !canAfford(COSTS.pensionReform)}
                className="w-full py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
              >
                <span>Aprovar Reforma da Previdência</span>
                <span className="font-mono">{COSTS.pensionReform} CP</span>
              </button>
            </section>
          )}

          {/* Active Long-Term Dilemma Modifiers */}
          {activeEffects.length > 0 && (
            <section className="rounded-xl bg-zinc-900/40 border border-slate-800 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Efeitos de Longo Prazo em Curso</span>
              </div>
              <div className="space-y-1.5">
                {activeEffects.map((eff) => (
                  <div
                    key={eff.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-300 bg-slate-950/70 border border-slate-800/80 rounded-lg px-3 py-2"
                  >
                    <span className="truncate">{eff.label}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                      {eff.remainingMonths}m restantes
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};

interface PolicySliderProps {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}

const PolicySlider: React.FC<PolicySliderProps> = ({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-300 truncate">{label}</span>
      <span className="font-mono tabular-nums text-slate-100 font-medium whitespace-nowrap">
        {valueText}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full cursor-pointer"
    />
  </label>
);
