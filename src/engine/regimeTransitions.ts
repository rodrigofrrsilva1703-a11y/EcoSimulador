import {
  ActiveDilemmaEffect,
  ComparativeSystemId,
  EconomicSystemId,
} from '../types/economy';

export interface RegimeOnboardingOption {
  id: ComparativeSystemId;
  name: string;
  tagline: string;
  howYouPlay: string;
  economyFocus: string;
  accentColor: string;
  borderClass: string;
  badgeBgClass: string;
}

export const REGIME_ONBOARDING_OPTIONS: RegimeOnboardingOption[] = [
  {
    id: 'capitalism',
    name: 'Capitalismo',
    tagline: 'Mercado livre & iniciativa privada',
    howYouPlay:
      'Você constrói ruas, água, energia e serviços básicos, e as empresas privadas erguem e evoluem a cidade sozinhas.',
    economyFocus:
      'Crescimento rápido e comércio aquecido, mas exige atenção à desigualdade e ao custo de vida.',
    accentColor: '#10b981',
    borderClass: 'border-emerald-500/40 hover:border-emerald-400',
    badgeBgClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
  {
    id: 'socialism',
    name: 'Socialismo',
    tagline: 'Planejamento estatal direto',
    howYouPlay:
      'Você planeja e constrói diretamente moradias, fábricas, cooperativas e serviços usando o caixa público.',
    economyFocus:
      'Desigualdade bem menor e pleno emprego, exigindo cuidado com o caixa e o abastecimento das lojas.',
    accentColor: '#f59e0b',
    borderClass: 'border-amber-500/40 hover:border-amber-400',
    badgeBgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  {
    id: 'communism',
    name: 'Comunismo',
    tagline: 'Sem dinheiro · gestão física direta',
    howYouPlay:
      'Não existe dinheiro nem impostos: você organiza Materiais, Energia, Água, Comida e Trabalho diretamente.',
    economyFocus:
      'Máxima igualdade social e produção coletiva, com o desafio de coordenar recursos físicos sem gargalos.',
    accentColor: '#f43f5e',
    borderClass: 'border-rose-500/40 hover:border-rose-400',
    badgeBgClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  },
  {
    id: 'mixed',
    name: 'Economia Mista',
    tagline: 'Equilíbrio entre mercado e Estado',
    howYouPlay:
      'O setor privado constrói bairros e empresas enquanto você regula impostos, juros e investe em serviços públicos.',
    economyFocus:
      'Equilibra crescimento econômico com proteção social, permitindo testar reformas graduais.',
    accentColor: '#38bdf8',
    borderClass: 'border-sky-500/40 hover:border-sky-400',
    badgeBgClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  },
];

export interface RegimeTransitionProfile {
  from: EconomicSystemId;
  to: ComparativeSystemId;
  title: string;
  summary: string;
  durationMonths: number;
  risks: string[];
  benefits: string[];
  immediate: {
    stabilityDelta: number;
    supplyDelta: number;
    inflationDeltaPp: number;
    giniDelta: number;
    debtDeltaPct: number;
  };
  sixMonthEffect: Omit<ActiveDilemmaEffect, 'id'>;
}

export function getRegimeTransitionProfile(
  from: EconomicSystemId,
  to: ComparativeSystemId
): RegimeTransitionProfile {
  // Qualquer regime -> Comunismo (fim da moeda)
  if (to === 'communism') {
    return {
      from,
      to,
      title: 'Transição para Comunismo (Abolição da Moeda)',
      summary:
        'A moeda sai de circulação e toda a cidade passa a operar por alocação direta de Materiais, Energia, Água, Comida e Trabalho.',
      durationMonths: 6,
      risks: [
        'Fim imediato da moeda e corte de crédito externo durante 6 meses.',
        'Choque logístico inicial reduzindo o abastecimento enquanto cooperativas se organizam.',
        'Queda temporária no ritmo produtivo até a malha coletiva se estabilizar.',
      ],
      benefits: [
        'Queda acentuada da desigualdade e eliminação de dívidas financeiras.',
        'Barra de construção muda para obras comunitárias focadas em recursos físicos.',
      ],
      immediate: {
        stabilityDelta: -6,
        supplyDelta: -9,
        inflationDeltaPp: 0,
        giniDelta: -0.08,
        debtDeltaPct: 0,
      },
      sixMonthEffect: {
        label: 'Transição Logística (Sem Moeda)',
        remainingMonths: 6,
        tfpMonthlyDelta: -0.0022,
        inflationMonthlyDelta: 0,
        giniMonthlyDelta: -0.008,
        stabilityMonthlyDelta: -0.6,
        supplyMonthlyDelta: -1.2,
        investRateDeltaPct: -1.8,
      },
    };
  }

  // Comunismo -> qualquer sistema monetário
  if (from === 'communism') {
    return {
      from,
      to,
      title: `Reintrodução da Moeda (${to === 'capitalism' ? 'Capitalismo' : to === 'socialism' ? 'Socialismo' : 'Economia Mista'})`,
      summary:
        'A cidade volta a usar dinheiro, preços e orçamento público. O período de adaptação traz ajuste inicial nos preços e abertura de novos investimentos.',
      durationMonths: 6,
      risks: [
        'Choque inicial de preços ao reintroduzir a moeda (inflação sobe nos primeiros meses).',
        'Aumento da desigualdade conforme salários e lucros passam a variar.',
      ],
      benefits: [
        'Reativação rápida do caixa público, comércio e crédito para obras.',
        'Mais eficiência no abastecimento urbano após o ajuste inicial.',
      ],
      immediate: {
        stabilityDelta: -4,
        supplyDelta: -4,
        inflationDeltaPp: 5.5,
        giniDelta: 0.055,
        debtDeltaPct: 4,
      },
      sixMonthEffect: {
        label: 'Reintrodução Monetária (6 meses)',
        remainingMonths: 6,
        tfpMonthlyDelta: 0.0014,
        inflationMonthlyDelta: 0.55,
        giniMonthlyDelta: 0.005,
        stabilityMonthlyDelta: -0.4,
        supplyMonthlyDelta: 0.9,
        investRateDeltaPct: 1.5,
      },
    };
  }

  // Capitalismo ou Mista -> Socialismo
  if (to === 'socialism') {
    const fromCap = from === 'capitalism';
    return {
      from,
      to,
      title: 'Transição para Socialismo (Planejamento Estatal)',
      summary:
        'O Estado assume o comando das grandes obras e empresas estratégicas. Nos próximos 6 meses haverá saída de investidores privados e forte redistribuição.',
      durationMonths: 6,
      risks: [
        fromCap
          ? 'Fuga rápida de capitais privados e queda temporária do PIB nos próximos 6 meses.'
          : 'Desaceleração temporária do investimento privado durante a estatização.',
        'Risco de sanções comerciais e pressão temporária no abastecimento.',
      ],
      benefits: [
        'Queda rápida da desigualdade e da pobreza com moradia e emprego planejados.',
        'Você passa a construir fábricas, cooperativas e conjuntos habitacionais diretamente.',
      ],
      immediate: {
        stabilityDelta: fromCap ? -6 : -3,
        supplyDelta: fromCap ? -6 : -4,
        inflationDeltaPp: 2.2,
        giniDelta: -0.055,
        debtDeltaPct: 5.5,
      },
      sixMonthEffect: {
        label: 'Transição para Economia Planificada',
        remainingMonths: 6,
        tfpMonthlyDelta: fromCap ? -0.0024 : -0.0014,
        inflationMonthlyDelta: 0.25,
        giniMonthlyDelta: -0.006,
        stabilityMonthlyDelta: -0.4,
        supplyMonthlyDelta: -0.7,
        investRateDeltaPct: -2.2,
      },
    };
  }

  // Socialismo -> Capitalismo
  if (to === 'capitalism') {
    const fromSoc = from === 'socialism';
    return {
      from,
      to,
      title: 'Abertura para Capitalismo (Mercado Livre)',
      summary:
        'Empresas são liberadas e preços passam a flutuar livremente. O começo tem choque de preços e desigualdade maior, seguido por forte expansão privada.',
      durationMonths: 6,
      risks: [
        fromSoc
          ? 'Choque inicial de preços (inflação sobe) com o fim do tabelamento estatal.'
          : 'Aumento gradual da desigualdade com menos redistribuição pública.',
        'Queda temporária na aprovação popular durante o ajuste do custo de vida.',
      ],
      benefits: [
        'Forte atração de investimentos privados e evolução automática de prédios na cidade.',
        'Aumento da produtividade, inovação e abastecimento nas lojas.',
      ],
      immediate: {
        stabilityDelta: fromSoc ? -5 : -2,
        supplyDelta: fromSoc ? -2 : 2,
        inflationDeltaPp: fromSoc ? 4.8 : 1.5,
        giniDelta: fromSoc ? 0.045 : 0.025,
        debtDeltaPct: -3.5,
      },
      sixMonthEffect: {
        label: 'Abertura de Mercado (6 meses)',
        remainingMonths: 6,
        tfpMonthlyDelta: 0.0022,
        inflationMonthlyDelta: fromSoc ? 0.45 : 0.15,
        giniMonthlyDelta: 0.0045,
        stabilityMonthlyDelta: -0.35,
        supplyMonthlyDelta: 1.1,
        investRateDeltaPct: 2.4,
      },
    };
  }

  // Qualquer regime monetário -> Economia Mista
  return {
    from,
    to: 'mixed',
    title: 'Reforma para Economia Mista (Pacto Social)',
    summary:
      'Combina iniciativa privada livre com serviços públicos fortes e regulação equilibrada. Transição suave de 6 meses para ajustar impostos e orçamento.',
    durationMonths: 6,
    risks: [
      'Ajuste moderado no caixa e leve atrito político durante a reforma institucional.',
      'Crescimento um pouco mais contido que no mercado puro em troca de estabilidade.',
    ],
    benefits: [
      'Acesso total a reformas de impostos, juros e orçamento no Painel de Governo.',
      'Equilíbrio mais seguro entre empregos, abastecimento e redução da pobreza.',
    ],
    immediate: {
      stabilityDelta: 1.5,
      supplyDelta: 1,
      inflationDeltaPp: from === 'socialism' ? 1.8 : 0.4,
      giniDelta: from === 'capitalism' ? -0.02 : 0.015,
      debtDeltaPct: 1.0,
    },
    sixMonthEffect: {
      label: 'Pacto de Economia Mista (6 meses)',
      remainingMonths: 6,
      tfpMonthlyDelta: 0.0008,
      inflationMonthlyDelta: 0.1,
      giniMonthlyDelta: from === 'capitalism' ? -0.0025 : 0.001,
      stabilityMonthlyDelta: 0.45,
      supplyMonthlyDelta: 0.6,
      investRateDeltaPct: 0.8,
    },
  };
}
