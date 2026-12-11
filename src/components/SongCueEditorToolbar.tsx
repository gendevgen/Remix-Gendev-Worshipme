import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { SongCueMarkers } from '@/src/types';
import { classifyCueMarkerLine, type ManualCueRole } from '@/src/utils/dynamicLyrics';
import {
  extractManualCuesFromRawLyrics,
  insertManualCueTagInLyrics,
} from '@/src/utils/lyricsTools';

interface SongCueEditorToolbarProps {
  rawLyrics: string;
  cues?: SongCueMarkers | null;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onChangeLyrics: (nextLyrics: string) => void;
  onChangeCues?: (nextCues: SongCueMarkers | null) => void;
  onNotify?: (msg: string) => void;
  compact?: boolean;
}

export function SongCueEditorToolbar({
  rawLyrics,
  cues,
  textareaRef,
  onChangeLyrics,
  onChangeCues,
  onNotify,
  compact = false,
}: SongCueEditorToolbarProps) {
  const manualFromLyrics = React.useMemo(
    () => extractManualCuesFromRawLyrics(rawLyrics),
    [rawLyrics]
  );

  const activeStart = manualFromLyrics.startText || cues?.startText || '';
  const activeReff = manualFromLyrics.reffText || cues?.reffText || '';
  const activeEnding = manualFromLyrics.endingText || cues?.endingText || '';
  const hasAnyCue = Boolean(activeStart || activeReff || activeEnding);

  const handleInsertRole = (role: ManualCueRole) => {
    const el = textareaRef.current;
    const isFocused = typeof document !== 'undefined' && el === document.activeElement;
    const selStart = el?.selectionStart ?? null;
    const useSmartFallback = !isFocused && (selStart === null || selStart === 0 || selStart === rawLyrics.length);

    const result = insertManualCueTagInLyrics(rawLyrics, role, selStart, useSmartFallback);
    onChangeLyrics(result.nextLyrics);

    // Sync live cue state immediately from updated lyrics
    if (onChangeCues) {
      const updatedFromText = extractManualCuesFromRawLyrics(result.nextLyrics);
      const next: SongCueMarkers = { ...(cues || {}), ...updatedFromText };
      if (!updatedFromText.startText && result.action === 'removed' && role === 'start') {
        delete next.startText;
        delete next.startSlideHint;
      }
      if (!updatedFromText.reffText && result.action === 'removed' && role === 'reff') {
        delete next.reffText;
        delete next.reffSlideHint;
      }
      if (!updatedFromText.endingText && result.action === 'removed' && role === 'ending') {
        delete next.endingText;
        delete next.endingSlideHint;
      }
      onChangeCues(
        next.startText || next.reffText || next.endingText ? next : null
      );
    }

    if (el) {
      window.requestAnimationFrame(() => {
        el.focus();
        try {
          el.setSelectionRange(result.nextCursorPos, result.nextCursorPos);
        } catch {
          // Ignore focus selection edge cases
        }
      });
    }

    const label = role === 'start' ? 'Awal (A)' : role === 'reff' ? 'Reff (R)' : 'Ending (E)';
    if (result.action === 'removed') {
      onNotify?.(`Penanda ${label} dihapus dari baris tersebut.`);
    } else {
      onNotify?.(`Penanda ${label} diletakkan (tidak akan tampil di Live).`);
    }
  };

  const handleClearAllCues = () => {
    // Remove explicit A/R/E / [Awal] / [Reff] / [Ending] standalone marker lines from editor text
    const stripped = rawLyrics
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((ln) => !classifyCueMarkerLine(ln).isHeaderOnly)
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (stripped !== rawLyrics) {
      onChangeLyrics(stripped);
    }
    onChangeCues?.(null);
    onNotify?.('Semua penanda manual Awal / Reff / Ending direset.');
  };

  return (
    <div className="rounded-xl border border-violet-400/20 bg-[#120C29]/90 px-2.5 py-2 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-violet-200/85 mr-0.5">
            {compact ? 'Cue Preview:' : 'Tandai Manual (Hanya Kontrol Preview):'}
          </span>
          <button
            type="button"
            onClick={() => handleInsertRole('start')}
            title="Letakkan penanda [Awal] di baris kursor (tidak tampil di Live)"
            className={`inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
              activeStart
                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100 hover:bg-sky-500/35'
                : 'border-violet-400/25 bg-[#1B133D] text-violet-200 hover:border-sky-400/50 hover:text-white'
            }`}
          >
            <span className="font-mono text-sky-300">A</span> Awal
          </button>
          <button
            type="button"
            onClick={() => handleInsertRole('reff')}
            title="Letakkan penanda [Reff] di baris kursor (tidak tampil di Live)"
            className={`inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
              activeReff
                ? 'border-amber-400/60 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35'
                : 'border-violet-400/25 bg-[#1B133D] text-violet-200 hover:border-amber-400/50 hover:text-white'
            }`}
          >
            <span className="font-mono text-amber-300">R</span> Reff
          </button>
          <button
            type="button"
            onClick={() => handleInsertRole('ending')}
            title="Letakkan penanda [Ending] di baris kursor (tidak tampil di Live)"
            className={`inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
              activeEnding
                ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                : 'border-violet-400/25 bg-[#1B133D] text-violet-200 hover:border-emerald-400/50 hover:text-white'
            }`}
          >
            <span className="font-mono text-emerald-300">E</span> Ending
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {hasAnyCue && (
            <button
              type="button"
              onClick={handleClearAllCues}
              title="Hapus semua penanda manual A/R/E"
              className="inline-flex items-center gap-1 h-6 px-1.5 rounded-md border border-violet-400/20 bg-[#1B133D]/70 text-[10px] text-violet-300 hover:text-white hover:border-rose-400/40 cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" /> Reset Cue
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-violet-200/75">
        <span>
          Arahkan kursor ke baris lalu klik tombol (atau ketik <code className="text-sky-300">[Awal]</code> / <code className="text-amber-300">[Reff]</code> / <code className="text-emerald-300">[Ending]</code>) — tidak pernah tampil di Live.
        </span>
      </div>

      {hasAnyCue && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 border-t border-violet-400/15 text-[10px]">
          {activeStart && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 max-w-[200px] truncate">
              <strong className="font-mono">A</strong>: {activeStart}
            </span>
          )}
          {activeReff && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 max-w-[200px] truncate">
              <strong className="font-mono">R</strong>: {activeReff}
            </span>
          )}
          {activeEnding && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 max-w-[200px] truncate">
              <strong className="font-mono">E</strong>: {activeEnding}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
