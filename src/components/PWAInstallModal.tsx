import React from 'react';
import {
  Download,
  Info,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';

interface PWAInstallModalProps {
  isOpen: boolean;
  isIOS: boolean;
  isInstallable: boolean;
  isInPreviewIframe: boolean;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  isIOS,
  isInstallable,
  isInPreviewIframe,
  onTriggerNativeInstall,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[min(94vw,680px)] max-h-[88dvh] flex flex-col rounded-2xl bg-slate-950 border border-slate-700/90 shadow-2xl overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-zinc-900/75 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <h2 id="pwa-install-title" className="text-sm font-bold text-white truncate">
                {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar EconLab 3D no Celular'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Tela cheia, ícone próprio e funcionamento 100% offline
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar instruções de instalação"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
          {isInstallable ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                Seu navegador suporta instalação direta! Toque no botão abaixo para adicionar o{' '}
                <strong className="text-white">EconLab 3D</strong> à tela inicial do seu aparelho.
              </p>
              <button
                type="button"
                onClick={onTriggerNativeInstall}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer shadow-lg"
              >
                <Download className="w-4 h-4" />
                <span>Instalar Agora</span>
              </button>
            </div>
          ) : isIOS ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                No Safari do iPhone e iPad, siga estes 2 passos rápidos:
              </p>

              <div className="space-y-2.5">
                <div className="flex items-start gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center shrink-0">
                    <Share className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="text-xs leading-relaxed">
                    <div className="font-bold text-white">1. Toque em Compartilhar</div>
                    <p className="text-slate-400 mt-0.5">
                      Toque no botão <strong className="text-slate-200">Compartilhar</strong> (ícone
                      com seta para cima) na barra do Safari.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <PlusSquare className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-xs leading-relaxed">
                    <div className="font-bold text-white">2. Adicionar à Tela de Início</div>
                    <p className="text-slate-400 mt-0.5">
                      Role as opções e escolha{' '}
                      <strong className="text-slate-200">Adicionar à Tela de Início</strong> para
                      jogar em tela cheia e offline.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                Para instalar o <strong className="text-white">EconLab 3D</strong> no Android,
                Chrome ou Edge:
              </p>

              <div className="space-y-2.5">
                <div className="flex items-start gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center shrink-0">
                    <MoreVertical className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="text-xs leading-relaxed">
                    <div className="font-bold text-white">1. Abra o menu do navegador</div>
                    <p className="text-slate-400 mt-0.5">
                      Toque nos três pontos <strong className="text-slate-200">(⋮)</strong> no canto
                      superior ou no ícone de instalação na barra de endereços.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-xs leading-relaxed">
                    <div className="font-bold text-white">2. Instalar aplicativo</div>
                    <p className="text-slate-400 mt-0.5">
                      Escolha <strong className="text-slate-200">Instalar app</strong> ou{' '}
                      <strong className="text-slate-200">Adicionar à tela inicial</strong> para
                      jogar em tela cheia e offline.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Offline Benefit Strip */}
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-[11px] text-emerald-200">
            <WifiOff className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Sua cidade é salva automaticamente no aparelho e funciona mesmo sem internet.
            </span>
          </div>

          {/* Discreet Preview Notice */}
          {isInPreviewIframe && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200/90 leading-snug">
              <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Dica:</strong> dentro do preview incorporado, o navegador pode ocultar o
                botão nativo de instalação. A instalação funciona melhor ao abrir o jogo no link
                publicado (fora do iframe).
              </span>
            </div>
          )}

        </div>

        {/* Sticky Footer */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-t border-slate-800 bg-zinc-900/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
