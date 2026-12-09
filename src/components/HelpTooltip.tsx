import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

export type HelpTermKey =
  | 'inflation'
  | 'interest'
  | 'taxes'
  | 'gini'
  | 'debt'
  | 'energy'
  | 'water'
  | 'food'
  | 'housing'
  | 'employment'
  | 'happiness'
  | 'politicalCapital'
  | 'supply'
  | 'stateOwnership'
  | 'priceControls'
  | 'tariff'
  | 'gdp'
  | 'unemploymentPea'
  | 'dependencyRatio'
  | 'brainDrain'
  | 'qualification'
  | 'pension'
  | 'security'
  | 'costOfLiving';

interface GlossaryEntry {
  title: string;
  whatIs: string;
  cityImpact: string;
}

export const HELP_GLOSSARY: Record<HelpTermKey, GlossaryEntry> = {
  inflation: {
    title: 'Inflação (Alta de Preços)',
    whatIs: 'É o ritmo com que o preço da comida, do aluguel e dos produtos sobe ao longo do ano.',
    cityImpact:
      'Se ficar alta, o salário dos moradores compra menos, a pobreza sobe e a felicidade despenca. Fazendas e juros equilibrados ajudam a segurá-la.',
  },
  interest: {
    title: 'Taxa de Juros',
    whatIs: 'É o custo do dinheiro emprestado para empresas construírem e famílias comprarem.',
    cityImpact:
      'Juros altos seguram a inflação, mas esfriam o comércio e deixam a evolução dos prédios mais lenta. Juros baixos demais podem disparar os preços.',
  },
  taxes: {
    title: 'Impostos',
    whatIs: 'É a parte da renda, do consumo e do lucro das empresas que vai para o caixa público.',
    cityImpact:
      'Enche o caixa para você construir hospitais, escolas e estradas, mas impostos altos demais desanimam empresas e encarecem as compras no mercado.',
  },
  gini: {
    title: 'Desigualdade (Índice de Gini)',
    whatIs: 'Mede a distância entre o que ganham os mais pobres e os mais ricos (0 = todos iguais, 1 = máxima desigualdade).',
    cityImpact:
      'Quanto maior, mais pessoas ficam na pobreza e surgem assentamentos precários nas bordas da ilha. Educação, saúde e impostos progressivos reduzem o Gini.',
  },
  debt: {
    title: 'Dívida Pública',
    whatIs: 'É o total que o governo pegou emprestado em relação ao tamanho anual da economia (PIB).',
    cityImpact:
      'Emitir títulos traz dinheiro rápido para obras, mas dívida acima de 100% encarece os juros e pode provocar crise fiscal e inflação alta.',
  },
  energy: {
    title: 'Energia Elétrica',
    whatIs: 'A eletricidade gerada por usinas solares, eólicas e pela Prefeitura frente ao consumo dos prédios.',
    cityImpact:
      'Se faltar energia, fábricas param a produção, a arrecadação cai, prédios não evoluem e surgem alertas de apagão no mapa.',
  },
  water: {
    title: 'Água Potável',
    whatIs: 'Abastecimento de água tratada e saneamento disponível para cada morador da cidade.',
    cityImpact:
      'A sede derruba rapidamente a felicidade e a saúde da população. Construa ou expanda Estações de Água conforme os bairros crescem.',
  },
  food: {
    title: 'Alimentos / Fome',
    whatIs: 'A quantidade de comida produzida por fazendas, pesca e cooperativas frente à população.',
    cityImpact:
      'Se faltar comida, surgem fome, preços mais altos no mercado e queda forte na aprovação popular.',
  },
  housing: {
    title: 'Moradia',
    whatIs: 'O número de lares disponíveis nos bairros residenciais, conjuntos habitacionais ou vilas.',
    cityImpact:
      'Se a população e os empregos crescerem mais rápido que as moradias, famílias ficam sem teto e surgem assentamentos precários nas bordas.',
  },
  employment: {
    title: 'Emprego',
    whatIs: 'A proporção de moradores em idade ativa que tem trabalho nas lojas, fábricas, fazendas e serviços.',
    cityImpact:
      'Mais empregos geram renda, reduzem a pobreza e enchem o caixa da cidade com impostos.',
  },
  happiness: {
    title: 'Humor & Felicidade Popular',
    whatIs: 'Resumo de quão satisfeitos os moradores estão com água, comida, moradia, preços e serviços públicos.',
    cityImpact:
      'Felicidade alta aumenta seu Capital Político e evita protestos. Se ficar abaixo de 20% por 3 meses seguidos, você perde o mandato.',
  },
  politicalCapital: {
    title: 'Capital Político (CP)',
    whatIs: 'É a força política do seu governo para aprovar reformas de impostos, orçamento ou leis.',
    cityImpact:
      'Regenera todo mês conforme a felicidade popular (+2 a +6 CP). Se a população estiver satisfeita, você aprova reformas com mais facilidade.',
  },
  supply: {
    title: 'Abastecimento das Lojas',
    whatIs: 'Indica se produtos e alimentos estão chegando normalmente às prateleiras da cidade.',
    cityImpact:
      'Tabelamento de preços, falta de energia ou gargalos logísticos derrubam o abastecimento, geram filas e irritam os moradores.',
  },
  stateOwnership: {
    title: 'Participação Estatal',
    whatIs: 'Quanto das empresas e grandes obras pertence ao governo em vez da iniciativa privada.',
    cityImpact:
      'Mais Estado reduz desigualdade e protege empregos, mas em excesso pode aumentar a burocracia. Privatizar traz dinheiro rápido e reduz dívida.',
  },
  priceControls: {
    title: 'Controle de Preços (Tabelamento)',
    whatIs: 'Lei que congela os preços nos mercados para segurar a inflação artificialmente.',
    cityImpact:
      'Alivia os preços por pouco tempo, mas faz produtores reduzirem a oferta, criando filas e desabastecimento na cidade.',
  },
  tariff: {
    title: 'Tarifa de Importação',
    whatIs: 'Imposto cobrado sobre produtos que vêm de fora do país.',
    cityImpact:
      'Protege indústrias locais e arrecada um pouco mais, mas deixa produtos importados mais caros e pode puxar a inflação para cima.',
  },
  gdp: {
    title: 'Tamanho da Economia (PIB)',
    whatIs: 'A soma de tudo o que a cidade e o país produzem em bens e serviços ao longo de um ano.',
    cityImpact:
      'Quando o PIB cresce, sobra mais renda para os moradores, mais caixa para obras e a cidade evolui visualmente.',
  },
  unemploymentPea: {
    title: 'Desemprego (sobre a PEA)',
    whatIs:
      'Mede quantas pessoas que podem e querem trabalhar (PEA = Empregados + Desempregados) estão sem vaga. Estudantes e aposentados ficam de fora dessa conta.',
    cityImpact:
      'Desemprego alto derruba a renda, reduz a arrecadação da previdência, aumenta a insegurança e faz moradores irem embora.',
  },
  dependencyRatio: {
    title: 'Razão de Dependência (Previdência)',
    whatIs:
      'Mostra quantos trabalhadores ativos existem para sustentar cada aposentado na cidade.',
    cityImpact:
      'Com poucos trabalhadores por aposentado, a previdência pública entra em déficit (ou consome mais comida e água no Comunismo). Mais empregos e jovens equilibram a conta.',
  },
  brainDrain: {
    title: 'Fuga de Cérebros',
    whatIs:
      'Acontece quando profissionais qualificados (médicos, engenheiros, cientistas) deixam a cidade em busca de melhores salários e estabilidade em países estrangeiros.',
    cityImpact:
      'Você perde o investimento feito nas escolas e universidades. Crie Polos Tecnológicos, hospitais e mantenha boa felicidade para reter talentos.',
  },
  qualification: {
    title: 'Mão de Obra Qualificada',
    whatIs:
      'Trabalhadores formados por Escolas e Universidades, capazes de operar hospitais, tribunais, usinas limpas e polos tecnológicos.',
    cityImpact:
      'Sem profissionais qualificados, prédios avançados operam com produtividade reduzida e mostram alerta de capelo no mapa 3D.',
  },
  pension: {
    title: 'Previdência & Aposentadoria',
    whatIs:
      'O sistema que garante o sustento dos moradores idosos que já saíram do mercado de trabalho.',
    cityImpact:
      'No Capitalismo é privada (risco social se a desigualdade for alta); na Economia Mista e Socialismo é pública e impacta o caixa; no Comunismo é garantida em comida, água e energia.',
  },
  security: {
    title: 'Segurança Pública',
    whatIs:
      'Nível de tranquilidade nas ruas, fortemente ligado ao emprego, redução da pobreza, escolas e presença de Delegacia & Tribunal.',
    cityImpact:
      'Segurança baixa derruba a felicidade dos moradores, assusta investidores estrangeiros e exibe alertas nos bairros no mapa 3D.',
  },
  costOfLiving: {
    title: 'Custo de Vida & Aluguel',
    whatIs:
      'Mede o quanto o preço das moradias pesa no bolso das famílias conforme a cidade enriquece e lota.',
    cityImpact:
      'Se a ocupação das casas passar de 92%, o aluguel dispara e famílias mais pobres podem acabar em assentamentos precários. Construa mais moradias e transporte público.',
  },
};

interface HelpTooltipProps {
  term: HelpTermKey;
  align?: 'left' | 'right' | 'center';
  placement?: 'top' | 'bottom';
  className?: string;
}

export const HelpTooltip: React.FC<HelpTooltipProps> = ({
  term,
  align = 'center',
  placement = 'bottom',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const entry = HELP_GLOSSARY[term];

  useEffect(() => {
    if (!pinned) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setPinned(false);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [pinned]);

  if (!entry) return null;

  const alignClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  const posClass = placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';

  return (
    <span
      ref={wrapperRef}
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => {
            const next = !prev;
            setOpen(next);
            return next;
          });
        }}
        aria-label={`Ajuda sobre ${entry.title}`}
        className="inline-flex items-center justify-center text-slate-400 hover:text-sky-300 transition-colors cursor-pointer p-0.5 rounded-full focus:outline-none focus:text-sky-300"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${posClass} ${alignClass} z-50 w-64 sm:w-72 rounded-xl bg-slate-950 border border-slate-700/95 p-3 shadow-2xl text-left space-y-2 pointer-events-auto`}
        >
          <div className="text-xs font-bold text-sky-300 leading-snug">{entry.title}</div>
          <div className="space-y-1.5 text-[11px] leading-relaxed">
            <p className="text-slate-200">
              <strong className="text-slate-400 font-semibold">O que é: </strong>
              {entry.whatIs}
            </p>
            <p className="text-slate-300">
              <strong className="text-emerald-400/90 font-semibold">Na sua cidade: </strong>
              {entry.cityImpact}
            </p>
          </div>
        </div>
      )}
    </span>
  );
};
