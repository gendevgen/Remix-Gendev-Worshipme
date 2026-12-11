import React from 'react';
import { VideoKaraokeDeck } from '@/src/components/VideoKaraokeDeck';

export function MediaPlayerPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 gw-glass-panel rounded-2xl px-5 py-4">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold text-white">
            Video &amp; YouTube Karaoke
          </h1>
          <p className="text-xs text-violet-200/75 mt-0.5">
            Pemutar video folder lokal, audio ibadah, dan karaoke YouTube (tayang video murni di satu Live Output)
          </p>
        </div>
      </div>

      <VideoKaraokeDeck />
    </div>
  );
}
