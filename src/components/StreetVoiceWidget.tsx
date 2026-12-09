import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MessageCircle, X } from 'lucide-react';
import { StreetVoiceMessage } from '../types/economy';

interface StreetVoiceWidgetProps {
  voices: StreetVoiceMessage[];
  variant?: 'desktop' | 'mobile';
}

function getMoodStyle(mood: StreetVoiceMessage['mood']): {
  dot: string;
  border: string;
  emoji: string;
} {
  switch (mood) {
    case 'happy':
      return { dot: 'bg-emerald-400', border: 'border-emerald-500/40', emoji: '🙂' };
    case 'angry':
      return { dot: 'bg-rose-400', border: 'border-rose-500/45', emoji: '😠' };
    case 'worried':
      return { dot: 'bg-amber-400', border: 'border-amber-500/45', emoji: '😟' };
    default:
      return { dot: 'bg-sky-400', border: 'border-slate-700/85', emoji: '💬' };
  }
}

export const StreetVoiceWidget: React.FC<StreetVoiceWidgetProps> = ({
  voices,
  variant = 'desktop',
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedList, setExpandedList] = useState(false);

  // Mobile 1-line toast state: shows briefly on new voice, auto-fades into tiny icon pill
  const [mobileBannerOpen, setMobileBannerOpen] = useState(true);
  const [mobileUnread, setMobileUnread] = useState(false);
  const lastSeenVoiceIdRef = useRef<string | null>(null);

  const latest = voices[0];

  useEffect(() => {
    if (variant !== 'mobile' || !latest) return;
    if (latest.id !== lastSeenVoiceIdRef.current) {
      lastSeenVoiceIdRef.current = latest.id;
      setMobileBannerOpen(true);
      setMobileUnread(false);
      const timer = window.setTimeout(() => {
        setMobileBannerOpen(false);
      }, 6500);
      return () => window.clearTimeout(timer);
    }
  }, [variant, latest]);

  if (!latest) return null;

  const style = getMoodStyle(latest.mood);

  // =========================================================================
  // MOBILE VARIANT: Thin 1-line truncated banner right below top bar, or
  // compact icon pill with unread dot that opens/closes on tap.
  // =========================================================================
  if (variant === 'mobile') {
    if (!mobileBannerOpen) {
      return (
        <button
          type="button"
          onClick={() => {
            setMobileBannerOpen(true);
            setMobileUnread(false);
          }}
          title="Ler última Voz das Ruas"
          aria-label="Abrir Voz das Ruas"
          className="relative inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-slate-950/88 hover:bg-slate-900 border border-slate-700/85 text-[11px] font-semibold text-slate-200 shadow-lg cursor-pointer shrink-0 z-30"
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
          <MessageCircle className="w-3 h-3 text-sky-400 shrink-0" />
          <span className="whitespace-nowrap">Voz</span>
          {mobileUnread && (
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-hidden="true" />
          )}
        </button>
      );
    }

    return (
      <div
        role="status"
        className={`z-30 h-7 max-w-full rounded-full bg-slate-950/92 border ${style.border} px-2.5 flex items-center gap-1.5 shadow-xl text-[11px] text-slate-200`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
        <span className="shrink-0 leading-none" aria-hidden="true">
          {style.emoji}
        </span>
        <span className="font-semibold text-white shrink-0 hidden sm:inline">
          {latest.citizenName}:
        </span>
        <span className="truncate text-slate-300">“{latest.text}”</span>
        <button
          type="button"
          onClick={() => setMobileBannerOpen(false)}
          aria-label="Dispensar Voz das Ruas"
          className="p-0.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  // =========================================================================
  // DESKTOP VARIANT: Full collapsible card tucked neatly in bottom-left
  // =========================================================================
  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        title="Abrir Voz das Ruas"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-slate-700/85 text-[11px] font-semibold text-slate-200 shadow-lg cursor-pointer"
      >
        <span className={`w-2 h-2 rounded-full ${style.dot}`} />
        <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
        <span>Voz das Ruas</span>
      </button>
    );
  }

  return (
    <div
      className={`w-[290px] max-w-full rounded-2xl bg-slate-950/92 border ${style.border} shadow-2xl overflow-hidden`}
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/85 bg-zinc-900/70">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
          <span className={`w-2 h-2 rounded-full ${style.dot}`} />
          <span>Voz das Ruas</span>
          <span className="text-[10px] text-slate-400 font-normal">· ao vivo</span>
        </div>
        <div className="flex items-center gap-1">
          {voices.length > 1 && (
            <button
              type="button"
              onClick={() => setExpandedList((v) => !v)}
              title={expandedList ? 'Mostrar apenas último comentário' : 'Ver histórico recente'}
              className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
            >
              {expandedList ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Recolher Voz das Ruas"
            className="px-1.5 py-0.5 rounded text-[10px] text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      </div>

      {/* Latest or Expanded Feed */}
      <div className={`px-3 py-2 space-y-2 ${expandedList ? 'max-h-[160px] overflow-y-auto' : ''}`}>
        {(expandedList ? voices.slice(0, 5) : [latest]).map((v) => {
          const st = getMoodStyle(v.mood);
          return (
            <div key={v.id} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span className="font-semibold text-slate-200 truncate">
                  {st.emoji} {v.citizenName}{' '}
                  <span className="font-normal text-slate-400">· {v.neighborhood}</span>
                </span>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">M{v.month}</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">“{v.text}”</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
