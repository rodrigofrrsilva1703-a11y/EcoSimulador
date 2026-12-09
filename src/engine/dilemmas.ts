import {
  CountryConfig,
  DilemmaCard,
  MissionProgress,
  MonthlySnapshot,
} from '../types/economy';
import { clamp, formatNumberBR } from './mathUtils';

/**
 * Catálogo local de 16 dilemas econômicos realistas em pt-BR com 3 escolhas de trade-off real.
 * Nenhuma opção é "perfeita": toda decisão envolve ganhos e custos diretos e de longo prazo.
 */
export const DILEMMA_CATALOG: DilemmaCard[] = [
  {
    id: 'port_strike',
    category: 'Logística & Trabalho',
    title: 'Greve Geral nos Portos e Terminais',
    context:
      'Sindicatos portuários paralisaram o escoamento de cargas exigindo reajuste real de 14% e fim da automação de guindastes. Contêineres se acumulam no cais.',
    options: [
      {
        id: 'port_concede',
        title: 'Conceder reajuste e congelar automação',
        description: 'Encerra a greve imediatamente e acalma sindicatos, mas eleva custos portuários e despesas.',
        impactTags: [
          { label: 'Abastecimento +8%', tone: 'positive' },
          { label: 'Aprovação +6', tone: 'positive' },
          { label: 'Dívida +2,2% PIB', tone: 'negative' },
          { label: 'Produtividade -0,18%/mês (8m)', tone: 'negative' },
        ],
        immediate: { supplyDelta: 8, stabilityDelta: 6, debtDeltaPct: 2.2, politicalCapitalDelta: -5 },
        longTerm: {
          label: 'Custo portuário elevado',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.0018,
          inflationMonthlyDelta: 0.12,
          giniMonthlyDelta: -0.0004,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 0.4,
          investRateDeltaPct: -0.4,
        },
      },
      {
        id: 'port_automate',
        title: 'Aprovar modernização e abertura privada dos terminais',
        description: 'Enfrenta protestos intensos no curto prazo, mas destrava eficiência logística duradoura.',
        impactTags: [
          { label: 'Produtividade +0,28%/mês (10m)', tone: 'positive' },
          { label: 'Investimento +1,2% PIB', tone: 'positive' },
          { label: 'Aprovação -9', tone: 'negative' },
          { label: 'Capital Político -15', tone: 'negative' },
        ],
        immediate: { stabilityDelta: -9, supplyDelta: -5, politicalCapitalDelta: -15 },
        longTerm: {
          label: 'Portos automatizados',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0028,
          inflationMonthlyDelta: -0.1,
          giniMonthlyDelta: 0.0005,
          stabilityMonthlyDelta: -0.3,
          supplyMonthlyDelta: 1.2,
          investRateDeltaPct: 1.2,
        },
      },
      {
        id: 'port_mediate',
        title: 'Acordo parcial com fundo de requalificação',
        description: 'Reajuste moderado vinculado a metas de produtividade, com custo fiscal diluído.',
        impactTags: [
          { label: 'Abastecimento +4%', tone: 'positive' },
          { label: 'Dívida +1,0% PIB', tone: 'negative' },
          { label: 'Inflação +0,6 p.p.', tone: 'negative' },
          { label: 'Capital Político -8', tone: 'neutral' },
        ],
        immediate: { supplyDelta: 4, debtDeltaPct: 1.0, inflationDeltaPp: 0.6, politicalCapitalDelta: -8 },
        longTerm: {
          label: 'Transição portuária pactuada',
          remainingMonths: 6,
          tfpMonthlyDelta: 0.0009,
          inflationMonthlyDelta: 0.04,
          giniMonthlyDelta: -0.0002,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: 0.5,
          investRateDeltaPct: 0.2,
        },
      },
    ],
  },
  {
    id: 'housing_bubble',
    category: 'Crédito & Habitação',
    title: 'Bolha Imobiliária nas Metrópoles',
    context:
      'Os preços dos imóveis subiram 38% em dois anos impulsionados por crédito farto, elevando aluguéis nas periferias e o risco de inadimplência bancária.',
    requiresCurrency: true,
    options: [
      {
        id: 'housing_tighten',
        title: 'Restringir crédito imobiliário e tributar especulação',
        description: 'Desinfla a bolha preventivamente e alivia desigualdade, mas esfria a construção civil.',
        impactTags: [
          { label: 'Gini -0,012', tone: 'positive' },
          { label: 'Inflação -1,1 p.p.', tone: 'positive' },
          { label: 'PIB -0,9%', tone: 'negative' },
          { label: 'Investimento -1,5% PIB (8m)', tone: 'negative' },
        ],
        immediate: { giniDelta: -0.012, inflationDeltaPp: -1.1, gdpShockPct: -0.9, politicalCapitalDelta: -10 },
        longTerm: {
          label: 'Desaceleração da construção',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.0005,
          inflationMonthlyDelta: -0.15,
          giniMonthlyDelta: -0.0008,
          stabilityMonthlyDelta: 0.3,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: -1.5,
        },
      },
      {
        id: 'housing_subsidy',
        title: 'Lançar megaprograma habitacional subsidiado',
        description: 'Aumenta aprovação popular e reduz pobreza urbana, mas pressiona dívida e preços de materiais.',
        impactTags: [
          { label: 'Aprovação +9', tone: 'positive' },
          { label: 'Gini -0,014', tone: 'positive' },
          { label: 'Dívida +4,2% PIB', tone: 'negative' },
          { label: 'Inflação +1,6 p.p.', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 9, giniDelta: -0.014, debtDeltaPct: 4.2, inflationDeltaPp: 1.6, politicalCapitalDelta: 5 },
        longTerm: {
          label: 'Subsídio habitacional ativo',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0004,
          inflationMonthlyDelta: 0.14,
          giniMonthlyDelta: -0.0007,
          stabilityMonthlyDelta: 0.4,
          supplyMonthlyDelta: -0.2,
          investRateDeltaPct: 0.8,
        },
      },
      {
        id: 'housing_deregulate',
        title: 'Desregulamentar zoneamento para ampliar oferta',
        description: 'Atrai construtoras e reduz preços no médio prazo, mas gera atrito com bairros tradicionais.',
        impactTags: [
          { label: 'Investimento +1,4% PIB (9m)', tone: 'positive' },
          { label: 'Inflação -0,5 p.p.', tone: 'positive' },
          { label: 'Aprovação -5', tone: 'negative' },
          { label: 'Gini +0,006', tone: 'negative' },
        ],
        immediate: { stabilityDelta: -5, giniDelta: 0.006, inflationDeltaPp: -0.5, politicalCapitalDelta: -8 },
        longTerm: {
          label: 'Expansão da oferta urbana',
          remainingMonths: 9,
          tfpMonthlyDelta: 0.0014,
          inflationMonthlyDelta: -0.12,
          giniMonthlyDelta: 0.0002,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: 0.8,
          investRateDeltaPct: 1.4,
        },
      },
    ],
  },
  {
    id: 'imf_loan',
    category: 'Finanças Internacionais',
    title: 'Oferta de Linha de Crédito do FMI',
    context:
      'O Fundo Monetário Internacional oferece financiamento com juros baixos para estabilizar as contas públicas, em troca de metas rígidas de corte de gastos.',
    requiresCurrency: true,
    options: [
      {
        id: 'imf_accept',
        title: 'Aceitar empréstimo com ajuste fiscal rigoroso',
        description: 'Alivia a dívida e derruba inflação rapidamente, mas provoca forte desgaste social.',
        impactTags: [
          { label: 'Dívida -5,5% PIB', tone: 'positive' },
          { label: 'Inflação -1,8 p.p.', tone: 'positive' },
          { label: 'Aprovação -11', tone: 'negative' },
          { label: 'Gini +0,012', tone: 'negative' },
        ],
        immediate: { debtDeltaPct: -5.5, inflationDeltaPp: -1.8, stabilityDelta: -11, giniDelta: 0.012, politicalCapitalDelta: -12 },
        longTerm: {
          label: 'Austeridade pactuada',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.001,
          inflationMonthlyDelta: -0.18,
          giniMonthlyDelta: 0.0006,
          stabilityMonthlyDelta: -0.6,
          supplyMonthlyDelta: 0.4,
          investRateDeltaPct: 0.6,
        },
      },
      {
        id: 'imf_reject',
        title: 'Recusar acordo e defender soberania fiscal',
        description: 'Ganha apoio nacionalista e preserva programas sociais, mas mercados elevam prêmio de risco.',
        impactTags: [
          { label: 'Aprovação +7', tone: 'positive' },
          { label: 'Capital Político +8', tone: 'positive' },
          { label: 'Dívida +3,2% PIB', tone: 'negative' },
          { label: 'Inflação +1,5 p.p.', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 7, politicalCapitalDelta: 8, debtDeltaPct: 3.2, inflationDeltaPp: 1.5 },
        longTerm: {
          label: 'Prêmio de risco elevado',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.001,
          inflationMonthlyDelta: 0.16,
          giniMonthlyDelta: -0.0004,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: -0.4,
          investRateDeltaPct: -1.3,
        },
      },
      {
        id: 'imf_partial',
        title: 'Negociar linha preventiva sem corte social',
        description: 'Equilíbrio diplomático com metas graduais; exige esforço político e resultado moderado.',
        impactTags: [
          { label: 'Dívida -2,0% PIB', tone: 'positive' },
          { label: 'Inflação -0,6 p.p.', tone: 'positive' },
          { label: 'Capital Político -10', tone: 'negative' },
          { label: 'Aprovação -3', tone: 'negative' },
        ],
        immediate: { debtDeltaPct: -2.0, inflationDeltaPp: -0.6, politicalCapitalDelta: -10, stabilityDelta: -3 },
        longTerm: {
          label: 'Metas fiscais graduais',
          remainingMonths: 8,
          tfpMonthlyDelta: 0.0006,
          inflationMonthlyDelta: -0.08,
          giniMonthlyDelta: 0,
          stabilityMonthlyDelta: 0,
          supplyMonthlyDelta: 0.2,
          investRateDeltaPct: 0.3,
        },
      },
    ],
  },
  {
    id: 'big_tech_tax_break',
    category: 'Inovação & Indústria',
    title: 'Pedido de Isenção Fiscal de Big Tech',
    context:
      'Um consórcio global de semicondutores e IA quer instalar data centers bilionários no país, mas exige isenção tributária de 10 anos e energia subsidiada.',
    options: [
      {
        id: 'tech_grant',
        title: 'Conceder isenção total para atrair o polo',
        description: 'Dispara inovação e investimento tecnológico, mas sacrifica arrecadação e concentra renda.',
        impactTags: [
          { label: 'Produtividade +0,35%/mês (12m)', tone: 'positive' },
          { label: 'Investimento +2,2% PIB', tone: 'positive' },
          { label: 'Dívida +2,6% PIB', tone: 'negative' },
          { label: 'Gini +0,011', tone: 'negative' },
        ],
        immediate: { gdpShockPct: 1.1, debtDeltaPct: 2.6, giniDelta: 0.011, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Polo de IA e semicondutores',
          remainingMonths: 12,
          tfpMonthlyDelta: 0.0035,
          inflationMonthlyDelta: -0.05,
          giniMonthlyDelta: 0.0007,
          stabilityMonthlyDelta: -0.1,
          supplyMonthlyDelta: 0.4,
          investRateDeltaPct: 2.2,
        },
      },
      {
        id: 'tech_conditions',
        title: 'Exigir contrapartida em universidades e tributação mínima',
        description: 'Menos capital imediato, mas difunde conhecimento localmente e preserva a justiça fiscal.',
        impactTags: [
          { label: 'Produtividade +0,18%/mês (10m)', tone: 'positive' },
          { label: 'Aprovação +4', tone: 'positive' },
          { label: 'Capital Político -8', tone: 'negative' },
          { label: 'Investimento +0,6% PIB', tone: 'neutral' },
        ],
        immediate: { stabilityDelta: 4, politicalCapitalDelta: -8, gdpShockPct: 0.4 },
        longTerm: {
          label: 'Transferência tecnológica pactuada',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0018,
          inflationMonthlyDelta: 0,
          giniMonthlyDelta: -0.0003,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: 0.6,
        },
      },
      {
        id: 'tech_deny',
        title: 'Recusar privilégio e investir em estatal de nuvem',
        description: 'Protege a igualdade tributária e agrada setores nacionais, mas perde o aporte estrangeiro.',
        impactTags: [
          { label: 'Gini -0,006', tone: 'positive' },
          { label: 'Aprovação +5', tone: 'positive' },
          { label: 'Dívida +1,8% PIB', tone: 'negative' },
          { label: 'Investimento -0,8% PIB (8m)', tone: 'negative' },
        ],
        immediate: { giniDelta: -0.006, stabilityDelta: 5, debtDeltaPct: 1.8, politicalCapitalDelta: 4 },
        longTerm: {
          label: 'Nuvem soberana em maturação',
          remainingMonths: 8,
          tfpMonthlyDelta: 0.0002,
          inflationMonthlyDelta: 0.05,
          giniMonthlyDelta: -0.0004,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: 0,
          investRateDeltaPct: -0.8,
        },
      },
    ],
  },
  {
    id: 'labor_reform',
    category: 'Mercado de Trabalho',
    title: 'Pressão por Reforma Trabalhista',
    context:
      'Associações empresariais pedem flexibilização de contratos para reduzir informalidade; centrais sindicais ameaçam paralisações caso direitos sejam reduzidos.',
    options: [
      {
        id: 'labor_flex',
        title: 'Aprovar flexibilização ampla de contratos',
        description: 'Estimula contratações e investimento privado, mas eleva desigualdade e gera forte protesto.',
        impactTags: [
          { label: 'PIB +1,3%', tone: 'positive' },
          { label: 'Investimento +1,5% PIB (10m)', tone: 'positive' },
          { label: 'Gini +0,016', tone: 'negative' },
          { label: 'Aprovação -10 · CP -15', tone: 'negative' },
        ],
        immediate: { gdpShockPct: 1.3, giniDelta: 0.016, stabilityDelta: -10, politicalCapitalDelta: -15 },
        longTerm: {
          label: 'Contratos flexibilizados',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0018,
          inflationMonthlyDelta: -0.08,
          giniMonthlyDelta: 0.0009,
          stabilityMonthlyDelta: -0.4,
          supplyMonthlyDelta: 0.5,
          investRateDeltaPct: 1.5,
        },
      },
      {
        id: 'labor_expand',
        title: 'Ampliar direitos e reduzir jornada semanal',
        description: 'Gera forte ganho popular e redistribuição, mas eleva custos das empresas no curto prazo.',
        impactTags: [
          { label: 'Aprovação +10', tone: 'positive' },
          { label: 'Gini -0,015', tone: 'positive' },
          { label: 'PIB -1,1%', tone: 'negative' },
          { label: 'Inflação +1,2 p.p.', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 10, giniDelta: -0.015, gdpShockPct: -1.1, inflationDeltaPp: 1.2, politicalCapitalDelta: -8 },
        longTerm: {
          label: 'Custos trabalhistas mais altos',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.0012,
          inflationMonthlyDelta: 0.1,
          giniMonthlyDelta: -0.0008,
          stabilityMonthlyDelta: 0.5,
          supplyMonthlyDelta: -0.4,
          investRateDeltaPct: -1.2,
        },
      },
      {
        id: 'labor_flexicurity',
        title: 'Modelo de flexissegurança (contrato ágil + seguro robusto)',
        description: 'Combina dinamismo de contratação com proteção financiada pelo tesouro.',
        impactTags: [
          { label: 'Produtividade +0,15%/mês (9m)', tone: 'positive' },
          { label: 'Aprovação +2', tone: 'positive' },
          { label: 'Dívida +2,1% PIB', tone: 'negative' },
          { label: 'Capital Político -12', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 2, debtDeltaPct: 2.1, politicalCapitalDelta: -12 },
        longTerm: {
          label: 'Flexissegurança em operação',
          remainingMonths: 9,
          tfpMonthlyDelta: 0.0015,
          inflationMonthlyDelta: 0.02,
          giniMonthlyDelta: -0.0004,
          stabilityMonthlyDelta: 0.25,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: 0.7,
        },
      },
    ],
  },
  {
    id: 'energy_crisis',
    category: 'Infraestrutura',
    title: 'Crise Energética e Risco de Apagão',
    context:
      'Reservatórios atingiram níveis críticos e a demanda industrial cresceu acima da rede. Sem ação imediata, haverá racionamento severo.',
    options: [
      {
        id: 'energy_thermal',
        title: 'Acionar termelétricas emergenciais e repassar tarifa',
        description: 'Evita o apagão imediatamente, mas encarece a conta de luz e acelera a inflação.',
        impactTags: [
          { label: 'Abastecimento +9%', tone: 'positive' },
          { label: 'Inflação +2,4 p.p.', tone: 'negative' },
          { label: 'Aprovação -6', tone: 'negative' },
        ],
        immediate: { supplyDelta: 9, inflationDeltaPp: 2.4, stabilityDelta: -6, politicalCapitalDelta: -5 },
        longTerm: {
          label: 'Bandeira tarifária vermelha',
          remainingMonths: 6,
          tfpMonthlyDelta: -0.0008,
          inflationMonthlyDelta: 0.22,
          giniMonthlyDelta: 0.0005,
          stabilityMonthlyDelta: -0.4,
          supplyMonthlyDelta: 0.8,
          investRateDeltaPct: -0.3,
        },
      },
      {
        id: 'energy_subsidy',
        title: 'Subsidiar tarifas pelo Tesouro e acelerar renováveis',
        description: 'Segura inflação e gera expansão limpa futura, mas abre rombo fiscal considerável.',
        impactTags: [
          { label: 'Aprovação +5', tone: 'positive' },
          { label: 'Produtividade +0,20%/mês (10m)', tone: 'positive' },
          { label: 'Dívida +4,6% PIB', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 5, supplyDelta: 5, debtDeltaPct: 4.6, politicalCapitalDelta: -8 },
        longTerm: {
          label: 'Expansão solar e eólica',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.002,
          inflationMonthlyDelta: -0.06,
          giniMonthlyDelta: -0.0003,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 1.0,
          investRateDeltaPct: 1.1,
        },
      },
      {
        id: 'energy_ration',
        title: 'Decretar racionamento temporário para grandes indústrias',
        description: 'Preserva o caixa público e as residências, mas derruba a produção industrial no curto prazo.',
        impactTags: [
          { label: 'Dívida neutra', tone: 'positive' },
          { label: 'PIB -2,1%', tone: 'negative' },
          { label: 'Abastecimento -8%', tone: 'negative' },
        ],
        immediate: { gdpShockPct: -2.1, supplyDelta: -8, stabilityDelta: -4, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Racionamento industrial',
          remainingMonths: 5,
          tfpMonthlyDelta: -0.0025,
          inflationMonthlyDelta: 0.14,
          giniMonthlyDelta: 0,
          stabilityMonthlyDelta: -0.5,
          supplyMonthlyDelta: -1.1,
          investRateDeltaPct: -1.0,
        },
      },
    ],
  },
  {
    id: 'capital_flight',
    category: 'Setor Externo',
    title: 'Fuga de Capitais e Ataque Especulativo',
    context:
      'Fundos internacionais retiraram bilhões em poucos dias após incertezas globais, pressionando o câmbio e os títulos soberanos.',
    requiresCurrency: true,
    options: [
      {
        id: 'flight_hike',
        title: 'Sinalizar aperto monetário e compromisso fiscal duro',
        description: 'Estanca a fuga rapidamente e protege a moeda, mas freia crédito e atividade interna.',
        impactTags: [
          { label: 'Inflação -1,5 p.p.', tone: 'positive' },
          { label: 'Dívida -1,5% PIB', tone: 'positive' },
          { label: 'PIB -1,4%', tone: 'negative' },
          { label: 'Aprovação -6', tone: 'negative' },
        ],
        immediate: { inflationDeltaPp: -1.5, debtDeltaPct: -1.5, gdpShockPct: -1.4, stabilityDelta: -6, politicalCapitalDelta: -10 },
        longTerm: {
          label: 'Aperto de liquidez',
          remainingMonths: 7,
          tfpMonthlyDelta: -0.0006,
          inflationMonthlyDelta: -0.2,
          giniMonthlyDelta: 0.0005,
          stabilityMonthlyDelta: -0.3,
          supplyMonthlyDelta: 0.2,
          investRateDeltaPct: -1.6,
        },
      },
      {
        id: 'flight_controls',
        title: 'Impor controle de capitais e imposto sobre remessas',
        description: 'Segura reservas no curto prazo, mas afugenta investimentos estrangeiros por vários meses.',
        impactTags: [
          { label: 'Estabilidade imediata +3', tone: 'positive' },
          { label: 'Investimento -2,6% PIB (10m)', tone: 'negative' },
          { label: 'Abastecimento -5%', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 3, supplyDelta: -5, politicalCapitalDelta: -8 },
        longTerm: {
          label: 'Controles cambiais ativos',
          remainingMonths: 10,
          tfpMonthlyDelta: -0.0022,
          inflationMonthlyDelta: 0.18,
          giniMonthlyDelta: -0.0004,
          stabilityMonthlyDelta: -0.4,
          supplyMonthlyDelta: -0.9,
          investRateDeltaPct: -2.6,
        },
      },
      {
        id: 'flight_float',
        title: 'Deixar câmbio flutuar e apoiar exportadores',
        description: 'Gera choque inflacionário imediato, mas torna o país competitivo e acelera a recuperação.',
        impactTags: [
          { label: 'Produtividade +0,18%/mês (9m)', tone: 'positive' },
          { label: 'Inflação +2,3 p.p.', tone: 'negative' },
          { label: 'Aprovação -5', tone: 'negative' },
        ],
        immediate: { inflationDeltaPp: 2.3, stabilityDelta: -5, gdpShockPct: 0.4, politicalCapitalDelta: -4 },
        longTerm: {
          label: 'Câmbio competitivo',
          remainingMonths: 9,
          tfpMonthlyDelta: 0.0018,
          inflationMonthlyDelta: 0.06,
          giniMonthlyDelta: 0.0004,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: 0.4,
          investRateDeltaPct: 0.9,
        },
      },
    ],
  },
  {
    id: 'ai_automation_wave',
    category: 'Tecnologia & Emprego',
    title: 'Onda Acelerada de Automação por IA',
    context:
      'Empresas de serviços e finanças iniciaram demissões em massa substituindo funções repetitivas por sistemas autônomos de alta produtividade.',
    options: [
      {
        id: 'ai_tax_retrain',
        title: 'Criar taxa sobre automação para financiar requalificação',
        description: 'Amortece o impacto social e reduz desigualdade, desacelerando levemente a adoção.',
        impactTags: [
          { label: 'Gini -0,012', tone: 'positive' },
          { label: 'Aprovação +6', tone: 'positive' },
          { label: 'Produtividade +0,12%/mês (10m)', tone: 'positive' },
          { label: 'Investimento -0,7% PIB', tone: 'negative' },
        ],
        immediate: { giniDelta: -0.012, stabilityDelta: 6, politicalCapitalDelta: -10 },
        longTerm: {
          label: 'Requalificação digital',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0012,
          inflationMonthlyDelta: -0.05,
          giniMonthlyDelta: -0.0007,
          stabilityMonthlyDelta: 0.4,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: -0.7,
        },
      },
      {
        id: 'ai_free_adopt',
        title: 'Liberar adoção irrestrita para liderar produtividade',
        description: 'Gera salto forte no PIB e na inovação, mas amplia desigualdade e ansiedade social.',
        impactTags: [
          { label: 'PIB +1,8% · PTF +0,38%/mês', tone: 'positive' },
          { label: 'Gini +0,022', tone: 'negative' },
          { label: 'Aprovação -9', tone: 'negative' },
        ],
        immediate: { gdpShockPct: 1.8, giniDelta: 0.022, stabilityDelta: -9, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Hiperprodutividade com concentração',
          remainingMonths: 12,
          tfpMonthlyDelta: 0.0038,
          inflationMonthlyDelta: -0.14,
          giniMonthlyDelta: 0.0012,
          stabilityMonthlyDelta: -0.5,
          supplyMonthlyDelta: 0.9,
          investRateDeltaPct: 1.8,
        },
      },
      {
        id: 'ai_moratorium',
        title: 'Impor moratória regulatória e cotas humanas',
        description: 'Protege empregos atuais no curto prazo, mas faz o país perder competitividade externa.',
        impactTags: [
          { label: 'Aprovação +7', tone: 'positive' },
          { label: 'Produtividade -0,22%/mês (10m)', tone: 'negative' },
          { label: 'Investimento -1,5% PIB', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 7, giniDelta: -0.004, politicalCapitalDelta: -5 },
        longTerm: {
          label: 'Atraso tecnológico regulado',
          remainingMonths: 10,
          tfpMonthlyDelta: -0.0022,
          inflationMonthlyDelta: 0.08,
          giniMonthlyDelta: -0.0002,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: -0.4,
          investRateDeltaPct: -1.5,
        },
      },
    ],
  },
  {
    id: 'bank_bailout',
    category: 'Sistema Financeiro',
    title: 'Insolvência de Banco Sistêmico',
    context:
      'O terceiro maior banco do país expôs perdas bilionárias em crédito corporativo. Depositantes formam filas com medo de contágio.',
    requiresCurrency: true,
    options: [
      {
        id: 'bank_rescue',
        title: 'Resgatar o banco com recursos públicos',
        description: 'Evita pânico sistêmico e preserva crédito, mas infla a dívida e gera revolta popular.',
        impactTags: [
          { label: 'Abastecimento +4%', tone: 'positive' },
          { label: 'Dívida +6,0% PIB', tone: 'negative' },
          { label: 'Aprovação -11', tone: 'negative' },
          { label: 'Gini +0,010', tone: 'negative' },
        ],
        immediate: { supplyDelta: 4, debtDeltaPct: 6.0, stabilityDelta: -11, giniDelta: 0.01, politicalCapitalDelta: -12 },
        longTerm: {
          label: 'Risco moral bancário',
          remainingMonths: 8,
          tfpMonthlyDelta: 0.0002,
          inflationMonthlyDelta: 0.12,
          giniMonthlyDelta: 0.0004,
          stabilityMonthlyDelta: -0.3,
          supplyMonthlyDelta: 0.2,
          investRateDeltaPct: 0.2,
        },
      },
      {
        id: 'bank_liquidate',
        title: 'Deixar falir protegendo apenas pequenos poupadores',
        description: 'Aprovações sobem por punir má gestão, mas gera choque de crédito recessivo.',
        impactTags: [
          { label: 'Aprovação +6 · Dívida +1,2% PIB', tone: 'positive' },
          { label: 'PIB -2,4%', tone: 'negative' },
          { label: 'Investimento -2,2% PIB (8m)', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 6, debtDeltaPct: 1.2, gdpShockPct: -2.4, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Contração de crédito bancário',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.0008,
          inflationMonthlyDelta: -0.18,
          giniMonthlyDelta: -0.0005,
          stabilityMonthlyDelta: -0.2,
          supplyMonthlyDelta: -0.5,
          investRateDeltaPct: -2.2,
        },
      },
      {
        id: 'bank_nationalize',
        title: 'Estatizar temporariamente e fatiar ativos',
        description: 'Contém o pânico com custo intermediário, mas consome alto capital político.',
        impactTags: [
          { label: 'Estabilidade +1', tone: 'positive' },
          { label: 'Dívida +3,2% PIB', tone: 'negative' },
          { label: 'Capital Político -16', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 1, debtDeltaPct: 3.2, gdpShockPct: -0.6, politicalCapitalDelta: -16 },
        longTerm: {
          label: 'Reestruturação financeira estatal',
          remainingMonths: 8,
          tfpMonthlyDelta: 0.0003,
          inflationMonthlyDelta: 0.04,
          giniMonthlyDelta: -0.0003,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: 0.1,
          investRateDeltaPct: -0.4,
        },
      },
    ],
  },
  {
    id: 'transit_protests',
    category: 'Mobilidade & Custo de Vida',
    title: 'Protestos por Tarifa de Transporte e Alimentos',
    context:
      'Manifestações bloqueiam avenidas centrais exigindo tarifa zero no transporte urbano e redução do custo da cesta básica.',
    options: [
      {
        id: 'transit_subsidize',
        title: 'Criar vale-transporte universal e zerar imposto da cesta',
        description: 'Acalma as ruas e alivia a inflação de alimentos, mas pesa no déficit primário.',
        impactTags: [
          { label: 'Aprovação +10', tone: 'positive' },
          { label: 'Gini -0,011 · IPCA -1,0 p.p.', tone: 'positive' },
          { label: 'Dívida +3,5% PIB', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 10, giniDelta: -0.011, inflationDeltaPp: -1.0, debtDeltaPct: 3.5, politicalCapitalDelta: 4 },
        longTerm: {
          label: 'Subsídio ao transporte urbano',
          remainingMonths: 9,
          tfpMonthlyDelta: 0.0003,
          inflationMonthlyDelta: -0.06,
          giniMonthlyDelta: -0.0005,
          stabilityMonthlyDelta: 0.4,
          supplyMonthlyDelta: 0.2,
          investRateDeltaPct: -0.5,
        },
      },
      {
        id: 'transit_invest',
        title: 'Recusar subsídio permanente e licitar novos metrôs',
        description: 'Gera frustração imediata nas ruas, mas amplia produtividade urbana nos anos seguintes.',
        impactTags: [
          { label: 'Produtividade +0,22%/mês (12m)', tone: 'positive' },
          { label: 'Aprovação -8', tone: 'negative' },
          { label: 'Dívida +1,5% PIB', tone: 'negative' },
        ],
        immediate: { stabilityDelta: -8, debtDeltaPct: 1.5, politicalCapitalDelta: -10 },
        longTerm: {
          label: 'Expansão metroferroviária',
          remainingMonths: 12,
          tfpMonthlyDelta: 0.0022,
          inflationMonthlyDelta: -0.04,
          giniMonthlyDelta: -0.0004,
          stabilityMonthlyDelta: 0.3,
          supplyMonthlyDelta: 0.7,
          investRateDeltaPct: 1.1,
        },
      },
      {
        id: 'transit_freeze',
        title: 'Congelar tarifas por decreto por 12 meses',
        description: 'Resolve a tensão política sem gasto imediato do Tesouro, mas sucateia a frota.',
        impactTags: [
          { label: 'Aprovação +5', tone: 'positive' },
          { label: 'Abastecimento/Serviços -9%', tone: 'negative' },
          { label: 'Investimento -1,0% PIB (9m)', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 5, supplyDelta: -9, politicalCapitalDelta: -4 },
        longTerm: {
          label: 'Tarifas represadas',
          remainingMonths: 9,
          tfpMonthlyDelta: -0.0014,
          inflationMonthlyDelta: 0.1,
          giniMonthlyDelta: -0.0002,
          stabilityMonthlyDelta: -0.35,
          supplyMonthlyDelta: -0.8,
          investRateDeltaPct: -1.0,
        },
      },
    ],
  },
  {
    id: 'commodity_windfall',
    category: 'Comércio Exterior',
    title: 'Boom de Commodities e Risco de Doença Holandesa',
    context:
      'Uma disparada global nos preços de minérios e grãos gerou entrada recorde de divisas, valorizando a moeda local e sufocando a indústria manufatureira.',
    options: [
      {
        id: 'comm_sovereign_fund',
        title: 'Criar Fundo Soberano no exterior e poupar receitas',
        description: 'Protege a indústria e reduz dívida futura, mas frustra demandas por gasto imediato.',
        impactTags: [
          { label: 'Dívida -4,2% PIB', tone: 'positive' },
          { label: 'Produtividade +0,15%/mês (10m)', tone: 'positive' },
          { label: 'Aprovação -5', tone: 'negative' },
          { label: 'Capital Político -10', tone: 'negative' },
        ],
        immediate: { debtDeltaPct: -4.2, stabilityDelta: -5, politicalCapitalDelta: -10 },
        longTerm: {
          label: 'Fundo soberano anticíclico',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0015,
          inflationMonthlyDelta: -0.1,
          giniMonthlyDelta: -0.0002,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 0.4,
          investRateDeltaPct: 0.9,
        },
      },
      {
        id: 'comm_spend',
        title: 'Distribuir bônus social e cortar impostos de consumo',
        description: 'Eleva popularidade e renda imediata, mas aquece inflação quando o ciclo virar.',
        impactTags: [
          { label: 'Aprovação +9 · Gini -0,010', tone: 'positive' },
          { label: 'Inflação +1,8 p.p.', tone: 'negative' },
          { label: 'Investimento -0,8% PIB', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 9, giniDelta: -0.01, inflationDeltaPp: 1.8, gdpShockPct: 0.8, politicalCapitalDelta: 6 },
        longTerm: {
          label: 'Consumo aquecido por commodities',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.0008,
          inflationMonthlyDelta: 0.16,
          giniMonthlyDelta: -0.0003,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: -0.3,
          investRateDeltaPct: -0.8,
        },
      },
      {
        id: 'comm_industrialize',
        title: 'Taxar exportação bruta para financiar indústria local',
        description: 'Estimula cadeias industriais domésticas, mas reduz exportações no curto prazo.',
        impactTags: [
          { label: 'Investimento +1,3% PIB (10m)', tone: 'positive' },
          { label: 'PIB imediato -0,8%', tone: 'negative' },
          { label: 'Capital Político -12', tone: 'negative' },
        ],
        immediate: { gdpShockPct: -0.8, debtDeltaPct: -1.2, politicalCapitalDelta: -12 },
        longTerm: {
          label: 'Adensamento industrial',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0014,
          inflationMonthlyDelta: 0.04,
          giniMonthlyDelta: -0.0005,
          stabilityMonthlyDelta: 0.1,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: 1.3,
        },
      },
    ],
  },
  {
    id: 'pension_reform',
    category: 'Previdência & Demografia',
    title: 'Déficit Previdenciário Acelerado',
    context:
      'O envelhecimento populacional elevou os gastos com aposentadorias acima da arrecadação, ameaçando engolir o orçamento de saúde e infraestrutura.',
    options: [
      {
        id: 'pension_age',
        title: 'Elevar idade mínima e regra de contribuição',
        description: 'Garante solvência de longo prazo e confiança fiscal, com alto custo político.',
        impactTags: [
          { label: 'Dívida -4,8% PIB', tone: 'positive' },
          { label: 'Investimento +1,1% PIB (12m)', tone: 'positive' },
          { label: 'Aprovação -12 · CP -18', tone: 'negative' },
        ],
        immediate: { debtDeltaPct: -4.8, stabilityDelta: -12, politicalCapitalDelta: -18 },
        longTerm: {
          label: 'Previdência sustentável',
          remainingMonths: 12,
          tfpMonthlyDelta: 0.001,
          inflationMonthlyDelta: -0.1,
          giniMonthlyDelta: 0.0003,
          stabilityMonthlyDelta: -0.2,
          supplyMonthlyDelta: 0.2,
          investRateDeltaPct: 1.1,
        },
      },
      {
        id: 'pension_wealth_tax',
        title: 'Preservar regras e criar contribuição sobre grandes fortunas',
        description: 'Mantém apoio popular e reduz Gini, mas parte do capital migra para fora.',
        impactTags: [
          { label: 'Aprovação +6 · Gini -0,016', tone: 'positive' },
          { label: 'Dívida -1,5% PIB', tone: 'positive' },
          { label: 'Investimento -1,4% PIB (9m)', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 6, giniDelta: -0.016, debtDeltaPct: -1.5, politicalCapitalDelta: -10 },
        longTerm: {
          label: 'Tributação de patrimônio ativa',
          remainingMonths: 9,
          tfpMonthlyDelta: -0.0006,
          inflationMonthlyDelta: 0.02,
          giniMonthlyDelta: -0.0009,
          stabilityMonthlyDelta: 0.3,
          supplyMonthlyDelta: 0,
          investRateDeltaPct: -1.4,
        },
      },
      {
        id: 'pension_delay',
        title: 'Adiar reforma e cobrir rombo com emissão de títulos',
        description: 'Evita conflito político agora, mas acelera endividamento e inflação futura.',
        impactTags: [
          { label: 'Capital Político +6', tone: 'positive' },
          { label: 'Dívida +5,2% PIB', tone: 'negative' },
          { label: 'Inflação +1,4 p.p.', tone: 'negative' },
        ],
        immediate: { politicalCapitalDelta: 6, debtDeltaPct: 5.2, inflationDeltaPp: 1.4, stabilityDelta: 2 },
        longTerm: {
          label: 'Pressão previdenciária crescente',
          remainingMonths: 10,
          tfpMonthlyDelta: -0.0012,
          inflationMonthlyDelta: 0.14,
          giniMonthlyDelta: 0.0002,
          stabilityMonthlyDelta: -0.3,
          supplyMonthlyDelta: -0.2,
          investRateDeltaPct: -1.1,
        },
      },
    ],
  },
  {
    id: 'corruption_scandal',
    category: 'Instituições & Governança',
    title: 'Escândalo em Licitações de Obras Públicas',
    context:
      'Auditorias revelaram superfaturamento em grandes contratos estatais. A imprensa e a população cobram resposta imediata do governo.',
    options: [
      {
        id: 'corr_purge',
        title: 'Abrir investigação independente e digitalizar contratos',
        description: 'Gera turbulência política imediata, mas eleva eficiência institucional no médio prazo.',
        impactTags: [
          { label: 'Produtividade +0,24%/mês (10m)', tone: 'positive' },
          { label: 'Aprovação +6', tone: 'positive' },
          { label: 'Capital Político -16', tone: 'negative' },
          { label: 'PIB imediato -0,7%', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 6, politicalCapitalDelta: -16, gdpShockPct: -0.7 },
        longTerm: {
          label: 'Transparência institucional',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0024,
          inflationMonthlyDelta: -0.05,
          giniMonthlyDelta: -0.0005,
          stabilityMonthlyDelta: 0.45,
          supplyMonthlyDelta: 0.5,
          investRateDeltaPct: 0.9,
        },
      },
      {
        id: 'corr_freeze_works',
        title: 'Paralisar todas as obras sob suspeita por 6 meses',
        description: 'Corta desvios e economiza verba, mas trava infraestrutura e empregos.',
        impactTags: [
          { label: 'Dívida -1,8% PIB', tone: 'positive' },
          { label: 'PIB -1,5%', tone: 'negative' },
          { label: 'Abastecimento -4%', tone: 'negative' },
        ],
        immediate: { debtDeltaPct: -1.8, gdpShockPct: -1.5, supplyDelta: -4, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Obras paralisadas',
          remainingMonths: 6,
          tfpMonthlyDelta: -0.0014,
          inflationMonthlyDelta: 0.04,
          giniMonthlyDelta: 0.0004,
          stabilityMonthlyDelta: -0.2,
          supplyMonthlyDelta: -0.5,
          investRateDeltaPct: -1.4,
        },
      },
      {
        id: 'corr_shield',
        title: 'Abafar crise com acordo de cúpula no Congresso',
        description: 'Preserva capital político no curto prazo, mas corrói confiança pública e investimentos.',
        impactTags: [
          { label: 'Capital Político +8', tone: 'positive' },
          { label: 'Aprovação -11', tone: 'negative' },
          { label: 'Produtividade -0,18%/mês (10m)', tone: 'negative' },
        ],
        immediate: { politicalCapitalDelta: 8, stabilityDelta: -11 },
        longTerm: {
          label: 'Erosão institucional',
          remainingMonths: 10,
          tfpMonthlyDelta: -0.0018,
          inflationMonthlyDelta: 0.1,
          giniMonthlyDelta: 0.0008,
          stabilityMonthlyDelta: -0.55,
          supplyMonthlyDelta: -0.3,
          investRateDeltaPct: -1.0,
        },
      },
    ],
  },
  {
    id: 'trade_war',
    category: 'Geopolítica Comercial',
    title: 'Guerra Comercial e Sobretaxas Externas',
    context:
      'Grandes potências impuseram tarifas de 25% contra exportações do país, pressionando a balança comercial e a indústria exportadora.',
    options: [
      {
        id: 'trade_retaliate',
        title: 'Retaliar com tarifas recíprocas imediatas',
        description: 'Demonstra força política e protege produtores locais, mas encarece bens importados.',
        impactTags: [
          { label: 'Aprovação +5', tone: 'positive' },
          { label: 'Inflação +2,0 p.p.', tone: 'negative' },
          { label: 'Abastecimento -6%', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 5, inflationDeltaPp: 2.0, supplyDelta: -6, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Retaliação tarifária',
          remainingMonths: 8,
          tfpMonthlyDelta: -0.0012,
          inflationMonthlyDelta: 0.15,
          giniMonthlyDelta: 0.0003,
          stabilityMonthlyDelta: -0.1,
          supplyMonthlyDelta: -0.6,
          investRateDeltaPct: -0.6,
        },
      },
      {
        id: 'trade_diversify',
        title: 'Assinar novos acordos bilaterais e abrir mercados',
        description: 'Custa capital político e expõe setores menos competitivos, mas eleva eficiência.',
        impactTags: [
          { label: 'Produtividade +0,22%/mês (10m)', tone: 'positive' },
          { label: 'Abastecimento +5%', tone: 'positive' },
          { label: 'Capital Político -14', tone: 'negative' },
          { label: 'Aprovação -4', tone: 'negative' },
        ],
        immediate: { supplyDelta: 5, politicalCapitalDelta: -14, stabilityDelta: -4 },
        longTerm: {
          label: 'Novos corredores comerciais',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0022,
          inflationMonthlyDelta: -0.1,
          giniMonthlyDelta: 0.0003,
          stabilityMonthlyDelta: 0.15,
          supplyMonthlyDelta: 0.6,
          investRateDeltaPct: 1.0,
        },
      },
      {
        id: 'trade_credit',
        title: 'Conceder crédito subsidiado aos setores atingidos',
        description: 'Amortece demissões sem inflacionar importados, mas amplia a dívida pública.',
        impactTags: [
          { label: 'PIB protegido (+0,3%)', tone: 'positive' },
          { label: 'Aprovação +3', tone: 'positive' },
          { label: 'Dívida +3,4% PIB', tone: 'negative' },
        ],
        immediate: { gdpShockPct: 0.3, stabilityDelta: 3, debtDeltaPct: 3.4, politicalCapitalDelta: -5 },
        longTerm: {
          label: 'Crédito emergencial exportador',
          remainingMonths: 7,
          tfpMonthlyDelta: 0.0002,
          inflationMonthlyDelta: 0.06,
          giniMonthlyDelta: 0,
          stabilityMonthlyDelta: 0.15,
          supplyMonthlyDelta: 0.2,
          investRateDeltaPct: 0.4,
        },
      },
    ],
  },
  {
    id: 'health_outbreak',
    category: 'Saúde Pública',
    title: 'Surto Sanitário e Sobrecarga Hospitalar',
    context:
      'Uma epidemia sazonal severa lotou hospitais urbanos e elevou o absenteísmo no trabalho, exigindo resposta rápida do Ministério da Saúde.',
    options: [
      {
        id: 'health_emergency',
        title: 'Liberar crédito extraordinário e campanha massiva',
        description: 'Controla o surto rapidamente e protege o capital humano, mas eleva o déficit.',
        impactTags: [
          { label: 'Aprovação +8 · Estabilidade protegida', tone: 'positive' },
          { label: 'Dívida +3,8% PIB', tone: 'negative' },
          { label: 'Inflação +0,7 p.p.', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 8, debtDeltaPct: 3.8, inflationDeltaPp: 0.7, politicalCapitalDelta: -4 },
        longTerm: {
          label: 'Rede de saúde reforçada',
          remainingMonths: 8,
          tfpMonthlyDelta: 0.0008,
          inflationMonthlyDelta: 0.02,
          giniMonthlyDelta: -0.0006,
          stabilityMonthlyDelta: 0.4,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: -0.2,
        },
      },
      {
        id: 'health_reallocate',
        title: 'Remanejar verbas de infraestrutura sem emitir dívida',
        description: 'Mantém responsabilidade fiscal, mas atrasa obras e reduz investimento produtivo.',
        impactTags: [
          { label: 'Dívida controlada', tone: 'positive' },
          { label: 'Aprovação +2', tone: 'positive' },
          { label: 'Investimento -1,5% PIB (7m)', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 2, politicalCapitalDelta: -8 },
        longTerm: {
          label: 'Obras adiadas pela saúde',
          remainingMonths: 7,
          tfpMonthlyDelta: -0.0007,
          inflationMonthlyDelta: 0,
          giniMonthlyDelta: -0.0003,
          stabilityMonthlyDelta: 0.15,
          supplyMonthlyDelta: -0.2,
          investRateDeltaPct: -1.5,
        },
      },
      {
        id: 'health_private',
        title: 'Manter orçamento fixo e delegar à rede privada',
        description: 'Sem impacto fiscal imediato, mas agrava pobreza, desigualdade e revolta popular.',
        impactTags: [
          { label: 'Dívida neutra', tone: 'positive' },
          { label: 'Aprovação -11', tone: 'negative' },
          { label: 'Gini +0,014 · PIB -1,0%', tone: 'negative' },
        ],
        immediate: { stabilityDelta: -11, giniDelta: 0.014, gdpShockPct: -1.0, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Absenteísmo prolongado',
          remainingMonths: 6,
          tfpMonthlyDelta: -0.0016,
          inflationMonthlyDelta: 0.06,
          giniMonthlyDelta: 0.0007,
          stabilityMonthlyDelta: -0.6,
          supplyMonthlyDelta: -0.6,
          investRateDeltaPct: -0.4,
        },
      },
    ],
  },
  {
    id: 'green_transition',
    category: 'Clima & Energia',
    title: 'Pacto de Descarbonização Industrial',
    context:
      'Parceiros comerciais anunciaram taxas de carbono sobre produtos poluentes. Indústrias tradicionais pedem prazo; jovens cobram ação climática.',
    options: [
      {
        id: 'green_carbon_tax',
        title: 'Criar imposto de carbono com bônus verde às famílias',
        description: 'Acelera tecnologia limpa e reduz desigualdade, mas pressiona custos industriais no início.',
        impactTags: [
          { label: 'Produtividade +0,20%/mês (12m)', tone: 'positive' },
          { label: 'Gini -0,009', tone: 'positive' },
          { label: 'Inflação +1,2 p.p. · CP -12', tone: 'negative' },
        ],
        immediate: { giniDelta: -0.009, inflationDeltaPp: 1.2, gdpShockPct: -0.5, politicalCapitalDelta: -12 },
        longTerm: {
          label: 'Indústria de baixo carbono',
          remainingMonths: 12,
          tfpMonthlyDelta: 0.002,
          inflationMonthlyDelta: -0.04,
          giniMonthlyDelta: -0.0005,
          stabilityMonthlyDelta: 0.35,
          supplyMonthlyDelta: 0.3,
          investRateDeltaPct: 1.0,
        },
      },
      {
        id: 'green_subsidy_ind',
        title: 'Financiar modernização limpa das fábricas via Tesouro',
        description: 'Preserva competitividade industrial sem inflação imediata, mas eleva a dívida pública.',
        impactTags: [
          { label: 'Investimento +1,7% PIB (10m)', tone: 'positive' },
          { label: 'Aprovação +4', tone: 'positive' },
          { label: 'Dívida +3,6% PIB', tone: 'negative' },
        ],
        immediate: { stabilityDelta: 4, debtDeltaPct: 3.6, politicalCapitalDelta: -6 },
        longTerm: {
          label: 'Crédito verde industrial',
          remainingMonths: 10,
          tfpMonthlyDelta: 0.0016,
          inflationMonthlyDelta: 0.02,
          giniMonthlyDelta: 0,
          stabilityMonthlyDelta: 0.2,
          supplyMonthlyDelta: 0.5,
          investRateDeltaPct: 1.7,
        },
      },
      {
        id: 'green_postpone',
        title: 'Ignorar metas climáticas para manter energia barata',
        description: 'Mantém custos baixos agora, mas atrai sanções ambientais e perda de investimentos.',
        impactTags: [
          { label: 'PIB imediato +0,7%', tone: 'positive' },
          { label: 'Inflação -0,5 p.p.', tone: 'positive' },
          { label: 'Investimento -1,3% PIB (10m)', tone: 'negative' },
          { label: 'Aprovação -6', tone: 'negative' },
        ],
        immediate: { gdpShockPct: 0.7, inflationDeltaPp: -0.5, stabilityDelta: -6, politicalCapitalDelta: 4 },
        longTerm: {
          label: 'Sanções verdes externas',
          remainingMonths: 10,
          tfpMonthlyDelta: -0.0014,
          inflationMonthlyDelta: 0.06,
          giniMonthlyDelta: 0.0004,
          stabilityMonthlyDelta: -0.3,
          supplyMonthlyDelta: -0.4,
          investRateDeltaPct: -1.3,
        },
      },
    ],
  },
];

/**
 * Seleciona a próxima carta de dilema elegível (evitando repetições e respeitando regime monetário).
 */
export function pickNextDilemma(
  usedIds: string[],
  hasCurrency: boolean,
  seedNumber: number
): DilemmaCard | null {
  const pool = DILEMMA_CATALOG.filter((d) => {
    if (d.requiresCurrency && !hasCurrency) return false;
    return !usedIds.includes(d.id);
  });

  const candidates =
    pool.length > 0
      ? pool
      : DILEMMA_CATALOG.filter((d) => !(d.requiresCurrency && !hasCurrency));

  if (candidates.length === 0) return null;
  const idx = Math.abs(Math.floor(seedNumber)) % candidates.length;
  return candidates[idx];
}

/**
 * Sorteia 3 metas calibradas para o horizonte da partida com base nos valores iniciais do Mês 0.
 */
export function generateMissionsForCountry(
  config: CountryConfig,
  initialSnapshot: MonthlySnapshot
): MissionProgress[] {
  const povTarget = Math.max(3, Math.round(initialSnapshot.povertyRatePct * 0.68));
  const gdpGrowthTarget = initialSnapshot.gdpPerCapitaAnnual > 120000 ? 12 : 18;
  const giniDropTarget = Number(Math.max(0.025, Math.min(0.06, (initialSnapshot.gini - 0.22) * 0.22)).toFixed(3));
  const giniFinalTarget = Number(Math.max(0.18, initialSnapshot.gini - giniDropTarget).toFixed(3));

  const allPool: MissionProgress[] = [
    {
      id: 'mission-poverty',
      kind: 'poverty_below',
      title: `Reduzir pobreza abaixo de ${povTarget}%`,
      description: `Levar a taxa de pobreza de ${formatNumberBR(initialSnapshot.povertyRatePct, 1)}% para menos de ${povTarget}%.`,
      targetValue: povTarget,
      currentValue: initialSnapshot.povertyRatePct,
      progressPct: 0,
      completed: initialSnapshot.povertyRatePct <= povTarget,
      unitLabel: '%',
    },
    {
      id: 'mission-gdp',
      kind: 'gdp_growth_pct',
      title: `Crescer PIB per capita em +${gdpGrowthTarget}%`,
      description: `Expandir o PIB per capita real em pelo menos +${gdpGrowthTarget}% sobre o Mês 0.`,
      targetValue: gdpGrowthTarget,
      currentValue: 0,
      progressPct: 0,
      completed: false,
      unitLabel: '%',
    },
    {
      id: 'mission-stability',
      kind: 'stability_streak',
      title: 'Estabilidade acima de 65% por 12 meses',
      description: 'Manter a aprovação/estabilidade social >= 65/100 durante 12 meses consecutivos.',
      targetValue: 65,
      currentValue: initialSnapshot.socialStability,
      progressPct: 0,
      completed: false,
      streakMonths: 0,
      requiredMonths: 12,
      unitLabel: 'meses',
    },
    {
      id: 'mission-gini',
      kind: 'gini_reduction',
      title: `Reduzir Gini abaixo de ${giniFinalTarget.toFixed(3)}`,
      description: `Combater a desigualdade reduzindo o Índice de Gini em ${giniDropTarget.toFixed(3)} ponto.`,
      targetValue: giniFinalTarget,
      currentValue: initialSnapshot.gini,
      progressPct: 0,
      completed: initialSnapshot.gini <= giniFinalTarget,
      unitLabel: 'Gini',
    },
    {
      id: 'mission-innovation',
      kind: 'innovation_target',
      title: 'Elevar Índice de Inovação para 115',
      description: 'Impulsionar a produtividade total (PTF) até atingir 115 pontos no índice.',
      targetValue: 115,
      currentValue: 100,
      progressPct: 0,
      completed: false,
      unitLabel: 'pts',
    },
    {
      id: 'mission-supply',
      kind: 'supply_streak',
      title: 'Abastecimento >= 85% por 15 meses',
      description: 'Garantir abastecimento regular sem filas por 15 meses seguidos.',
      targetValue: 85,
      currentValue: initialSnapshot.supplyIndex,
      progressPct: 0,
      completed: false,
      streakMonths: 0,
      requiredMonths: 15,
      unitLabel: 'meses',
    },
  ];

  if (initialSnapshot.hasCurrency) {
    allPool.push({
      id: 'mission-inflation',
      kind: 'inflation_streak',
      title: 'Inflação abaixo de 6% a.a. por 12 meses',
      description: 'Ancorar a moeda mantendo o IPCA anualizado abaixo de 6% por 12 meses consecutivos.',
      targetValue: 6,
      currentValue: initialSnapshot.inflationAnnualPct ?? 0,
      progressPct: 0,
      completed: false,
      streakMonths: 0,
      requiredMonths: 12,
      unitLabel: 'meses',
    });
  }

  // Sorteio determinístico porém variado usando hora + nome do país
  const shuffled = [...allPool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Garante diversidade: sempre 3 metas distintas
  const chosen = shuffled.slice(0, 3);
  return chosen.map((m) => ({
    ...m,
    id: `${m.id}-${config.id}`,
  }));
}

/**
 * Atualiza o progresso das 3 missões a cada mês simulado do sistema governado.
 */
export function updateMissionsProgress(
  missions: MissionProgress[],
  initialSnapshot: MonthlySnapshot,
  curr: MonthlySnapshot
): MissionProgress[] {
  return missions.map((m) => {
    if (m.completed) return m;

    if (m.kind === 'poverty_below') {
      const startGap = Math.max(0.5, initialSnapshot.povertyRatePct - m.targetValue);
      const achieved = initialSnapshot.povertyRatePct - curr.povertyRatePct;
      const pct = clamp((achieved / startGap) * 100, 0, 100);
      const done = curr.povertyRatePct <= m.targetValue;
      return {
        ...m,
        currentValue: curr.povertyRatePct,
        progressPct: done ? 100 : pct,
        completed: done,
      };
    }

    if (m.kind === 'gdp_growth_pct') {
      const growthPct =
        ((curr.gdpPerCapitaAnnual / Math.max(1, initialSnapshot.gdpPerCapitaAnnual)) - 1) * 100;
      const pct = clamp((growthPct / Math.max(1, m.targetValue)) * 100, 0, 100);
      const done = growthPct >= m.targetValue;
      return {
        ...m,
        currentValue: growthPct,
        progressPct: done ? 100 : pct,
        completed: done,
      };
    }

    if (m.kind === 'stability_streak') {
      const req = m.requiredMonths ?? 12;
      const nextStreak = curr.socialStability >= m.targetValue ? (m.streakMonths ?? 0) + 1 : 0;
      const done = nextStreak >= req;
      return {
        ...m,
        currentValue: curr.socialStability,
        streakMonths: Math.min(req, nextStreak),
        progressPct: clamp((nextStreak / req) * 100, 0, 100),
        completed: done,
      };
    }

    if (m.kind === 'gini_reduction') {
      const startGap = Math.max(0.005, initialSnapshot.gini - m.targetValue);
      const achieved = initialSnapshot.gini - curr.gini;
      const pct = clamp((achieved / startGap) * 100, 0, 100);
      const done = curr.gini <= m.targetValue;
      return {
        ...m,
        currentValue: curr.gini,
        progressPct: done ? 100 : pct,
        completed: done,
      };
    }

    if (m.kind === 'innovation_target') {
      const span = Math.max(1, m.targetValue - 100);
      const pct = clamp(((curr.innovationIndex - 100) / span) * 100, 0, 100);
      const done = curr.innovationIndex >= m.targetValue;
      return {
        ...m,
        currentValue: curr.innovationIndex,
        progressPct: done ? 100 : pct,
        completed: done,
      };
    }

    if (m.kind === 'supply_streak') {
      const req = m.requiredMonths ?? 15;
      const nextStreak = curr.supplyIndex >= m.targetValue ? (m.streakMonths ?? 0) + 1 : 0;
      const done = nextStreak >= req;
      return {
        ...m,
        currentValue: curr.supplyIndex,
        streakMonths: Math.min(req, nextStreak),
        progressPct: clamp((nextStreak / req) * 100, 0, 100),
        completed: done,
      };
    }

    if (m.kind === 'inflation_streak') {
      const req = m.requiredMonths ?? 12;
      const inf = curr.inflationAnnualPct ?? 0;
      const nextStreak = curr.hasCurrency && inf < m.targetValue ? (m.streakMonths ?? 0) + 1 : 0;
      const done = nextStreak >= req;
      return {
        ...m,
        currentValue: inf,
        streakMonths: Math.min(req, nextStreak),
        progressPct: clamp((nextStreak / req) * 100, 0, 100),
        completed: done,
      };
    }

    return m;
  });
}
