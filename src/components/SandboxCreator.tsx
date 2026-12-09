import React, { useState } from 'react';
import {
  X,
  Wand2,
  Share2,
  Plus,
  Trash2,
  Check,
  Play,
  Layers,
} from 'lucide-react';
import {
  CountryConfig,
  GameMode,
  ScheduledShock,
  SectorWeights,
  ShockType,
} from '../types/economy';
import { PRESET_COUNTRIES, SHOCK_CATALOG, cloneCountryConfig } from '../engine/presets';
import { parseLocalScenarioText } from '../engine/scenarioParser';
import { buildShareableUrl } from '../engine/urlCodec';
import { clamp, formatCurrencyBR, formatNumberBR, normalizeSectors } from '../engine/mathUtils';

interface SandboxCreatorProps {
  isOpen: boolean;
  initialConfig: CountryConfig;
  onClose: () => void;
  onApply: (config: CountryConfig, targetMode: GameMode) => void;
}

const FLAG_SWATCHES = [
  '#10b981',
  '#38bdf8',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#84cc16',
  '#f97316',
];

export const SandboxCreator: React.FC<SandboxCreatorProps> = ({
  isOpen,
  initialConfig,
  onClose,
  onApply,
}) => {
  const [draft, setDraft] = useState<CountryConfig>(() => cloneCountryConfig(initialConfig));
  const [freeText, setFreeText] = useState('');
  const [recognizedItems, setRecognizedItems] = useState<string[]>([]);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // New shock form state
  const [newShockType, setNewShockType] = useState<ShockType>('ai_boom');
  const [newShockMonth, setNewShockMonth] = useState(12);
  const [newShockDuration, setNewShockDuration] = useState(12);
  const [newShockIntensity, setNewShockIntensity] = useState(1.0);

  if (!isOpen) return null;

  const updateField = <K extends keyof CountryConfig>(key: K, value: CountryConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updatePolicy = <K extends keyof CountryConfig['policies']>(
    key: K,
    value: CountryConfig['policies'][K]
  ) => {
    setDraft((prev) => ({
      ...prev,
      policies: { ...prev.policies, [key]: value },
    }));
  };

  const updateSector = (key: keyof SectorWeights, rawValue: number) => {
    const val = clamp(rawValue, 0, 100);
    setDraft((prev) => {
      const others = (['agro', 'industry', 'services', 'tech'] as Array<keyof SectorWeights>).filter(
        (k) => k !== key
      );
      const remaining = 100 - val;
      const currentOthersSum = others.reduce((acc, k) => acc + prev.sectors[k], 0);
      const next: SectorWeights = { ...prev.sectors, [key]: val };

      if (currentOthersSum <= 0) {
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
            const v = Math.round((prev.sectors[k] / currentOthersSum) * remaining);
            next[k] = v;
            allocated += v;
          }
        });
      }

      return { ...prev, sectors: normalizeSectors(next) };
    });
  };

  const handleInterpretLocal = () => {
    const result = parseLocalScenarioText(freeText, draft);
    setDraft(result.config);
    setRecognizedItems(result.recognized);
  };

  const handleAddShock = () => {
    const shock: ScheduledShock = {
      id: `sched-${newShockType}-${Date.now()}`,
      month: clamp(Math.round(newShockMonth), 1, draft.horizonMonths),
      type: newShockType,
      durationMonths: clamp(Math.round(newShockDuration), 1, 36),
      intensity: clamp(newShockIntensity, 0.5, 2.0),
    };
    setDraft((prev) => ({
      ...prev,
      scheduledShocks: [...prev.scheduledShocks, shock].sort((a, b) => a.month - b.month),
    }));
  };

  const handleRemoveShock = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      scheduledShocks: prev.scheduledShocks.filter((s) => s.id !== id),
    }));
  };

  const handleShareScenario = async () => {
    const cleanConfig = { ...draft, sectors: normalizeSectors(draft.sectors) };
    const url = buildShareableUrl(cleanConfig);
    window.history.replaceState(null, '', url.slice(url.indexOf('#')));
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback: hash is already updated in URL bar
    }
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2600);
  };

  const handleLaunch = (mode: GameMode) => {
    const cleanConfig: CountryConfig = {
      ...draft,
      id: draft.id.startsWith('custom-') ? draft.id : `custom-${Date.now()}`,
      name: draft.name.trim() || 'Nova República',
      currencySymbol: draft.currencySymbol.trim() || 'R$',
      currencyName: draft.currencyName.trim() || 'Real',
      sectors: normalizeSectors(draft.sectors),
    };
    onApply(cleanConfig, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sandbox-creator-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-[min(94vw,900px)] max-h-[88dvh] flex flex-col rounded-2xl bg-slate-950 border border-slate-700/90 shadow-2xl overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-zinc-900/75 shrink-0">
          <div className="min-w-0">
            <h2 id="sandbox-creator-title" className="text-sm sm:text-base font-bold text-slate-100 truncate">
              Criador de País — Sandbox Livre
            </h2>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Configure qualquer nação, leis e choques ou descreva em português para interpretação 100% local.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShareScenario}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedUrl ? 'Link copiado!' : 'Compartilhar'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar criador"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400 mr-1">Base rápida:</span>
            {PRESET_COUNTRIES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDraft(cloneCountryConfig(preset));
                  setRecognizedItems([]);
                }}
                className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 transition-colors cursor-pointer"
              >
                {preset.name}
              </button>
            ))}
          </div>

          {/* 1. Local Natural Language Parser (Zero AI) */}
          <div className="rounded-xl bg-zinc-900/70 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Descrição em Texto Livre (Interpretador Local pt-BR)
                </h3>
                <p className="text-xs text-slate-400">
                  Processamento instantâneo por regras e léxico no navegador — sem API ou custo.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInterpretLocal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Interpretar Localmente</span>
              </button>
            </div>
            <textarea
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              rows={2}
              placeholder='Ex.: "República de 15 milhões, foco em tecnologia, imposto 10%, 80% privado, juros baixos, renda básica 4%"'
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            {recognizedItems.length > 0 && (
              <div className="text-xs text-slate-300 pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-emerald-400 font-medium">Reconhecido:</span>
                {recognizedItems.map((item, idx) => (
                  <span key={idx} className="text-slate-200">
                    {item}
                    {idx < recognizedItems.length - 1 ? ' ·' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 2. Identity & Demographics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Identidade */}
            <div className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-4">
              <h3 className="text-sm font-semibold text-slate-100">Identidade e Moeda</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs text-slate-400">Nome do país</span>
                  <input
                    type="text"
                    value={draft.name}
                    maxLength={60}
                    onChange={(e) => updateField('name', e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Símbolo da moeda</span>
                  <input
                    type="text"
                    value={draft.currencySymbol}
                    maxLength={6}
                    onChange={(e) => updateField('currencySymbol', e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Nome da moeda</span>
                  <input
                    type="text"
                    value={draft.currencyName}
                    maxLength={28}
                    onChange={(e) => updateField('currencyName', e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">Cor da bandeira</span>
                <div className="flex flex-wrap items-center gap-2">
                  {FLAG_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateField('flagColor', hex)}
                      aria-label={`Selecionar cor ${hex}`}
                      className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
                        draft.flagColor === hex ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={draft.flagColor}
                    onChange={(e) => updateField('flagColor', e.target.value)}
                    className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
                    aria-label="Cor personalizada da bandeira"
                  />
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Horizonte da simulação</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {draft.horizonMonths / 12} anos ({draft.horizonMonths} meses)
                  </span>
                </div>
                <input
                  type="range"
                  min={24}
                  max={120}
                  step={12}
                  value={draft.horizonMonths}
                  onChange={(e) => updateField('horizonMonths', Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </div>

            {/* Demografia e Base Econômica */}
            <div className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Demografia e Base Econômica</h3>

              <SliderRow
                label="População"
                valueText={`${formatNumberBR(draft.populationMillions, 1)} milhões`}
                min={1}
                max={300}
                step={1}
                value={draft.populationMillions}
                onChange={(v) => updateField('populationMillions', v)}
              />
              <SliderRow
                label="PIB per capita anual inicial"
                valueText={formatCurrencyBR(draft.initialGdpPerCapitaAnnual, draft.currencySymbol)}
                min={5000}
                max={300000}
                step={1000}
                value={draft.initialGdpPerCapitaAnnual}
                onChange={(v) => updateField('initialGdpPerCapitaAnnual', v)}
              />
              <SliderRow
                label="Taxa de investimento (FBCF)"
                valueText={`${formatNumberBR(draft.investmentRatePct, 1)}% do PIB`}
                min={5}
                max={45}
                step={0.5}
                value={draft.investmentRatePct}
                onChange={(v) => updateField('investmentRatePct', v)}
              />
              <SliderRow
                label="Índice de Gini inicial"
                valueText={draft.initialGini.toFixed(3)}
                min={0.15}
                max={0.7}
                step={0.005}
                value={draft.initialGini}
                onChange={(v) => updateField('initialGini', v)}
              />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <SliderRow
                  label="Capital humano"
                  valueText={`${Math.round(draft.humanCapitalIndex)}/100`}
                  min={20}
                  max={100}
                  step={1}
                  value={draft.humanCapitalIndex}
                  onChange={(v) => updateField('humanCapitalIndex', v)}
                />
                <SliderRow
                  label="Eficiência institucional"
                  valueText={`${Math.round(draft.institutionalEfficiency)}/100`}
                  min={0}
                  max={100}
                  step={1}
                  value={draft.institutionalEfficiency}
                  onChange={(v) => updateField('institutionalEfficiency', v)}
                />
              </div>
              <SliderRow
                label="Linha de pobreza mensal"
                valueText={`${formatCurrencyBR(draft.povertyLineMonthly, draft.currencySymbol)}/mês`}
                min={200}
                max={3500}
                step={20}
                value={draft.povertyLineMonthly}
                onChange={(v) => updateField('povertyLineMonthly', v)}
              />
            </div>
          </div>

          {/* 3. Sector Matrix (Normalized 100%) */}
          <div className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">
                Matriz Setorial (normalizada automaticamente para 100%)
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Total: {draft.sectors.agro + draft.sectors.industry + draft.sectors.services + draft.sectors.tech}%
              </span>
            </div>

            {/* Proportional stacked visual bar */}
            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-800">
              <div style={{ width: `${draft.sectors.agro}%` }} className="bg-lime-500 transition-all" />
              <div style={{ width: `${draft.sectors.industry}%` }} className="bg-amber-500 transition-all" />
              <div style={{ width: `${draft.sectors.services}%` }} className="bg-sky-500 transition-all" />
              <div style={{ width: `${draft.sectors.tech}%` }} className="bg-violet-500 transition-all" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              <SliderRow
                label="Agropecuária"
                valueText={`${draft.sectors.agro}%`}
                min={0}
                max={85}
                step={1}
                value={draft.sectors.agro}
                onChange={(v) => updateSector('agro', v)}
              />
              <SliderRow
                label="Indústria"
                valueText={`${draft.sectors.industry}%`}
                min={0}
                max={85}
                step={1}
                value={draft.sectors.industry}
                onChange={(v) => updateSector('industry', v)}
              />
              <SliderRow
                label="Serviços"
                valueText={`${draft.sectors.services}%`}
                min={0}
                max={85}
                step={1}
                value={draft.sectors.services}
                onChange={(v) => updateSector('services', v)}
              />
              <SliderRow
                label="Tecnologia"
                valueText={`${draft.sectors.tech}%`}
                min={0}
                max={85}
                step={1}
                value={draft.sectors.tech}
                onChange={(v) => updateSector('tech', v)}
              />
            </div>
          </div>

          {/* 4. Laws & Policies Builder */}
          <div className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-4">
            <h3 className="text-sm font-semibold text-slate-100">
              Construtor de Leis e Políticas Econômicas
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <SliderRow
                label="Carga tributária"
                valueText={`${formatNumberBR(draft.policies.taxBurdenPct, 1)}% do PIB`}
                min={0}
                max={90}
                step={1}
                value={draft.policies.taxBurdenPct}
                onChange={(v) => updatePolicy('taxBurdenPct', v)}
              />
              <SliderRow
                label="Grau de estatização"
                valueText={`${Math.round(draft.policies.stateOwnershipPct)}% estatal`}
                min={0}
                max={100}
                step={1}
                value={draft.policies.stateOwnershipPct}
                onChange={(v) => updatePolicy('stateOwnershipPct', v)}
              />
              <SliderRow
                label="Renda Básica Universal"
                valueText={`${formatNumberBR(draft.policies.universalBasicIncomePct, 1)}% do PIB`}
                min={0}
                max={25}
                step={0.5}
                value={draft.policies.universalBasicIncomePct}
                onChange={(v) => updatePolicy('universalBasicIncomePct', v)}
              />
              <SliderRow
                label="Abertura comercial"
                valueText={`${Math.round(draft.policies.tradeOpenness)}/100`}
                min={0}
                max={100}
                step={1}
                value={draft.policies.tradeOpenness}
                onChange={(v) => updatePolicy('tradeOpenness', v)}
              />
              <SliderRow
                label="Taxa básica de juros inicial"
                valueText={`${formatNumberBR(draft.policies.initialInterestRatePct, 2)}% a.a.`}
                min={0}
                max={40}
                step={0.25}
                value={draft.policies.initialInterestRatePct}
                onChange={(v) => updatePolicy('initialInterestRatePct', v)}
              />
              <SliderRow
                label="Dívida pública líquida inicial"
                valueText={`${formatNumberBR(draft.policies.initialDebtToGdpPct, 1)}% do PIB`}
                min={0}
                max={200}
                step={1}
                value={draft.policies.initialDebtToGdpPct}
                onChange={(v) => updatePolicy('initialDebtToGdpPct', v)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <ToggleCard
                label="Existência de moeda"
                description={draft.policies.hasCurrency ? 'Economia monetária ativa' : 'Sem moeda (valores em PPC)'}
                checked={draft.policies.hasCurrency}
                onToggle={() => updatePolicy('hasCurrency', !draft.policies.hasCurrency)}
              />
              <ToggleCard
                label="Controle de preços"
                description={draft.policies.priceControls ? 'Tabelamento ativo (risco de filas)' : 'Preços livres de mercado'}
                checked={draft.policies.priceControls}
                onToggle={() => updatePolicy('priceControls', !draft.policies.priceControls)}
              />
              <ToggleCard
                label="Autonomia do Banco Central"
                description={draft.policies.centralBankAutonomy ? 'Regra de Taylor independente' : 'Juros subordinados ao governo'}
                checked={draft.policies.centralBankAutonomy}
                onToggle={() => updatePolicy('centralBankAutonomy', !draft.policies.centralBankAutonomy)}
              />
            </div>
          </div>

          {/* 5. Scheduled Shocks Editor */}
          <div className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              Agenda de Choques Personalizados
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <label className="sm:col-span-5 block space-y-1">
                <span className="text-xs text-slate-400">Evento</span>
                <select
                  value={newShockType}
                  onChange={(e) => {
                    const type = e.target.value as ShockType;
                    setNewShockType(type);
                    const found = SHOCK_CATALOG.find((s) => s.type === type);
                    if (found) setNewShockDuration(found.defaultDurationMonths);
                  }}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100"
                >
                  {SHOCK_CATALOG.map((s) => (
                    <option key={s.type} value={s.type}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs text-slate-400">Mês (1–{draft.horizonMonths})</span>
                <input
                  type="number"
                  min={1}
                  max={draft.horizonMonths}
                  value={newShockMonth}
                  onChange={(e) => setNewShockMonth(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs font-mono text-slate-100"
                />
              </label>

              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs text-slate-400">Duração (m)</span>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={newShockDuration}
                  onChange={(e) => setNewShockDuration(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs font-mono text-slate-100"
                />
              </label>

              <label className="sm:col-span-1 block space-y-1">
                <span className="text-xs text-slate-400">Força</span>
                <input
                  type="number"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={newShockIntensity}
                  onChange={(e) => setNewShockIntensity(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-2 text-xs font-mono text-slate-100"
                />
              </label>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddShock}
                  className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agendar</span>
                </button>
              </div>
            </div>

            {draft.scheduledShocks.length > 0 ? (
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg overflow-hidden">
                {draft.scheduledShocks.map((sh) => {
                  const def = SHOCK_CATALOG.find((c) => c.type === sh.type);
                  return (
                    <div
                      key={sh.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-950/60 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sky-400">Mês {sh.month}</span>
                        <span className="text-slate-600">·</span>
                        <span className="font-medium text-slate-200">{def?.name ?? sh.type}</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">
                          {sh.durationMonths} meses (intensidade {sh.intensity.toFixed(1)}x)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveShock(sh.id)}
                        aria-label="Remover choque"
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Nenhum choque agendado. Você também pode disparar choques manualmente ao vivo durante a simulação.
              </p>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3 border-t border-slate-800 bg-zinc-900/70 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleLaunch('comparative')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Comparar nos 4 Sistemas</span>
            </button>
            <button
              type="button"
              onClick={() => handleLaunch('sandbox')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Simular no Modo Sandbox</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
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
      <span className="text-slate-400 truncate">{label}</span>
      <span className="font-mono tabular-nums text-slate-200 whitespace-nowrap">{valueText}</span>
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

interface ToggleCardProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleCard: React.FC<ToggleCardProps> = ({ label, description, checked, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    className={`flex items-center justify-between gap-3 p-3 rounded-lg border text-left transition-colors cursor-pointer ${
      checked
        ? 'bg-sky-500/10 border-sky-500/40 text-slate-100'
        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
    }`}
  >
    <div className="min-w-0">
      <div className="text-xs font-semibold truncate">{label}</div>
      <div className="text-[11px] text-slate-400 truncate mt-0.5">{description}</div>
    </div>
    <span
      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded shrink-0 ${
        checked ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400'
      }`}
    >
      {checked ? 'SIM' : 'NÃO'}
    </span>
  </button>
);
