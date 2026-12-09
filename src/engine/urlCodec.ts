import { CountryConfig } from '../types/economy';
import { clamp, normalizeBudget, normalizeSectors } from './mathUtils';
import { PRESET_COUNTRIES } from './presets';

const HASH_PREFIX = '#cenario=';

function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Utf8(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeScenarioToHash(config: CountryConfig): string {
  const payload = JSON.stringify(config);
  return `${HASH_PREFIX}${toBase64Utf8(payload)}`;
}

export function buildShareableUrl(config: CountryConfig): string {
  const hash = encodeScenarioToHash(config);
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return `${base}${hash}`;
}

export function decodeScenarioFromHash(hash: string): CountryConfig | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  try {
    const raw = fromBase64Utf8(hash.slice(HASH_PREFIX.length));
    const parsed = JSON.parse(raw) as Partial<CountryConfig>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.name !== 'string') {
      return null;
    }

    const fallback = PRESET_COUNTRIES[0];
    return {
      ...fallback,
      ...parsed,
      id: typeof parsed.id === 'string' ? parsed.id : `shared-${Date.now()}`,
      name: parsed.name.slice(0, 60) || fallback.name,
      flagColor: typeof parsed.flagColor === 'string' ? parsed.flagColor : fallback.flagColor,
      currencySymbol:
        typeof parsed.currencySymbol === 'string' && parsed.currencySymbol.trim()
          ? parsed.currencySymbol.slice(0, 6)
          : fallback.currencySymbol,
      currencyName:
        typeof parsed.currencyName === 'string' && parsed.currencyName.trim()
          ? parsed.currencyName.slice(0, 30)
          : fallback.currencyName,
      populationMillions: clamp(parsed.populationMillions ?? fallback.populationMillions, 1, 300),
      initialGdpPerCapitaAnnual: clamp(
        parsed.initialGdpPerCapitaAnnual ?? fallback.initialGdpPerCapitaAnnual,
        4000,
        500000
      ),
      investmentRatePct: clamp(parsed.investmentRatePct ?? fallback.investmentRatePct, 5, 45),
      initialGini: clamp(parsed.initialGini ?? fallback.initialGini, 0.15, 0.7),
      humanCapitalIndex: clamp(parsed.humanCapitalIndex ?? fallback.humanCapitalIndex, 20, 100),
      institutionalEfficiency: clamp(
        parsed.institutionalEfficiency ?? fallback.institutionalEfficiency,
        0,
        100
      ),
      povertyLineMonthly: clamp(parsed.povertyLineMonthly ?? fallback.povertyLineMonthly, 100, 10000),
      initialInflationAnnualPct: clamp(
        parsed.initialInflationAnnualPct ?? fallback.initialInflationAnnualPct,
        0,
        60
      ),
      initialExchangeRate: clamp(parsed.initialExchangeRate ?? fallback.initialExchangeRate, 0.2, 100),
      horizonMonths: clamp(parsed.horizonMonths ?? fallback.horizonMonths, 24, 120),
      sectors: normalizeSectors(parsed.sectors ?? fallback.sectors),
      policies: {
        ...fallback.policies,
        ...(parsed.policies ?? {}),
        taxBurdenPct: clamp(parsed.policies?.taxBurdenPct ?? fallback.policies.taxBurdenPct, 0, 90),
        consumptionTaxPct: clamp(
          parsed.policies?.consumptionTaxPct ?? fallback.policies.consumptionTaxPct,
          0,
          40
        ),
        incomeTaxPct: clamp(parsed.policies?.incomeTaxPct ?? fallback.policies.incomeTaxPct, 0, 50),
        corporateTaxPct: clamp(
          parsed.policies?.corporateTaxPct ?? fallback.policies.corporateTaxPct,
          0,
          45
        ),
        publicBudget: normalizeBudget(
          parsed.policies?.publicBudget ?? fallback.policies.publicBudget
        ),
        importTariffPct: clamp(
          parsed.policies?.importTariffPct ?? fallback.policies.importTariffPct,
          0,
          40
        ),
        manualInterestOverridePct:
          typeof parsed.policies?.manualInterestOverridePct === 'number'
            ? clamp(parsed.policies.manualInterestOverridePct, 0, 40)
            : null,
        stateOwnershipPct: clamp(
          parsed.policies?.stateOwnershipPct ?? fallback.policies.stateOwnershipPct,
          0,
          100
        ),
        universalBasicIncomePct: clamp(
          parsed.policies?.universalBasicIncomePct ?? fallback.policies.universalBasicIncomePct,
          0,
          25
        ),
        tradeOpenness: clamp(parsed.policies?.tradeOpenness ?? fallback.policies.tradeOpenness, 0, 100),
        initialInterestRatePct: clamp(
          parsed.policies?.initialInterestRatePct ?? fallback.policies.initialInterestRatePct,
          0,
          40
        ),
        initialDebtToGdpPct: clamp(
          parsed.policies?.initialDebtToGdpPct ?? fallback.policies.initialDebtToGdpPct,
          0,
          200
        ),
      },
      scheduledShocks: Array.isArray(parsed.scheduledShocks)
        ? parsed.scheduledShocks.slice(0, 20)
        : [],
    };
  } catch {
    return null;
  }
}
