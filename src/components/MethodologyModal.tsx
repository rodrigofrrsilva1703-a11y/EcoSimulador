import React from 'react';
import { X, BookOpen } from 'lucide-react';

interface MethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MethodologyModal: React.FC<MethodologyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-[min(94vw,680px)] max-h-[88dvh] flex flex-col rounded-2xl bg-slate-950 border border-slate-700/90 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-zinc-900/75 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="methodology-title" className="text-sm sm:text-base font-bold text-slate-100 truncate">
                Metodologia Matemática — EconLab 3D
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Motor macroeconômico determinístico 100% local, calibrado exatamente no Mês 0.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar metodologia"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm text-slate-300 leading-relaxed">
          {/* 1. Cobb-Douglas & Solow */}
          <section className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-100">
              1. Função de Produção Cobb-Douglas e Acumulação de Solow
            </h3>
            <p className="text-xs text-slate-400">
              No Mês 0, a Produtividade Total dos Fatores (<code className="font-mono text-sky-300">A₀</code>) é calibrada analiticamente para que todos os sistemas partam exatamente do mesmo PIB per capita, renda mediana, Índice de Gini e taxa de pobreza iniciais.
            </p>
            <div className="rounded-lg bg-slate-950 border border-slate-800 px-3.5 py-2.5 font-mono text-xs text-sky-300 space-y-1">
              <div>Y_t = A_t · (K_t · u_K)^α · (L_t · h_t)^(1 − α), &nbsp; com α = 0,35</div>
              <div>K_(t+1) = (1 − δ_m) · K_t + I_t, &nbsp; com δ_m base = 6% / 12 = 0,5% ao mês</div>
            </div>
            <p className="text-xs text-slate-400">
              A depreciação efetiva <code className="font-mono text-slate-200">δ_m</code>, o investimento <code className="font-mono text-slate-200">I_t</code>, o capital humano <code className="font-mono text-slate-200">h_t</code> e as taxas de utilização (<code className="font-mono text-slate-200">u_K</code>, <code className="font-mono text-slate-200">L_t</code>) evoluem mensalmente segundo os incentivos e fricções de cada modelo.
            </p>
          </section>

          {/* 2. Log-Normal exact math */}
          <section className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-100">
              2. Distribuição de Renda Log-Normal Exata (Aproximação de Acklam)
            </h3>
            <p className="text-xs text-slate-400">
              A partir da renda média mensal domiciliar (<code className="font-mono text-sky-300">μ</code>) e do Índice de Gini (<code className="font-mono text-sky-300">G ∈ [0,01; 0,95]</code>), o motor calcula a mediana e a taxa de pobreza sem simulações aleatórias ruidosas:
            </p>
            <div className="rounded-lg bg-slate-950 border border-slate-800 px-3.5 py-2.5 font-mono text-xs text-emerald-300 space-y-1">
              <div>σ = √2 · Φ⁻¹((1 + G) / 2) &nbsp; (Inversa Normal via algoritmo de Acklam)</div>
              <div>Renda Mediana = μ · exp(−0,5 · σ²) &nbsp; (converge para μ quando G → 0)</div>
              <div>Pobreza (%) = 100 · Φ((ln(LinhaPobreza) − (ln(μ) − 0,5 · σ²)) / σ)</div>
            </div>
          </section>

          {/* 3. Regras por sistema */}
          <section className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              3. Regras Estruturais por Sistema Econômico
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1">
                <div className="font-semibold text-amber-400">Capitalismo 100% (Laissez-Faire)</div>
                <p className="text-slate-400">
                  Alto incentivo à inovação (<code className="font-mono">A</code>) e investimento privado elevado. Sem antitruste nem tributação redistributiva, há concentração progressiva (<code className="font-mono">r &gt; g</code>), formação de monopólios a partir do Ano 2 e maior volatilidade cíclica/bolhas.
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1">
                <div className="font-semibold text-emerald-400">Socialismo 100% (Planificado)</div>
                <p className="text-slate-400">
                  Reduz rapidamente o Gini inicial e expande serviços básicos e emprego formal, mas sofre perda de eficiência alocativa crescente com a escala populacional <code className="font-mono">ln(N)</code> (Problema do Cálculo Econômico de Mises/Hayek), depreciação mais rápida de <code className="font-mono">K</code> e risco de filas/desabastecimento.
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1">
                <div className="font-semibold text-rose-400">Comunismo 100% (Sem Estado e Sem Moeda)</div>
                <p className="text-slate-400">
                  Valores exibidos em equivalência de poder de compra (<code className="font-mono">PPC</code>). Igualdade máxima e ausência de extração salarial, porém sujeito a fricção de coordenação descentralizada <code className="font-mono">f(ln N)</code> e efeito <em>free-rider</em> — penalidades visivelmente menores em populações pequenas (1M–2M) do que em 200M+.
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1">
                <div className="font-semibold text-sky-400">Economia Mista & Sandbox Paramétrico</div>
                <p className="text-slate-400">
                  Integra <strong>Regra de Taylor suavizada</strong> para juros, <strong>Curva de Phillips</strong> com expectativas e repasse cambial, câmbio reativo ao diferencial de juros e risco fiscal, e dinâmica da Dívida Líquida/PIB (<code className="font-mono">d_(t+1) = d_t·(1+r)/(1+g) − primário</code>), com redistribuição calibrada pela eficiência institucional.
                </p>
              </div>
            </div>
          </section>

          {/* 4. Privacidade e Custo Zero */}
          <section className="rounded-xl bg-zinc-900/50 border border-slate-800 p-4 space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-100">
              4. Execução 100% Local e Auditável
            </h3>
            <p className="text-xs text-slate-400">
              Nenhuma chamada externa, modelo de IA remoto ou servidor é utilizado. O interpretador de texto livre opera por regras lexicais em português no navegador, a cidade 3D é gerada proceduralmente via Three.js e o compartilhamento de cenários usa codificação Base64 diretamente na URL (<code className="font-mono">window.location.hash</code>).
            </p>
          </section>
        </div>

        <div className="flex justify-end px-4 py-2.5 sm:px-5 sm:py-3 border-t border-slate-800 bg-zinc-900/70 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
