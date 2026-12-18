import type { Server as HttpServer } from 'node:http';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { WebSocketServer, WebSocket } from 'ws';
import type { LiveState, PlaylistItem, StageState } from '../src/types/index.js';
import { DEFAULT_TYPOGRAPHY } from '../src/utils/dynamicLyrics.js';
import { hashToken } from './db.js';

export interface PresentationHub {
  getLiveState: () => LiveState;
  getStageState: () => StageState;
  getPlaylist: () => PlaylistItem[];
  getPairingCode: () => string;
  regeneratePairingCode: () => string;
  updateLiveState: (updater: (prev: LiveState) => LiveState) => LiveState;
  updateStageState: (updater: (prev: StageState) => StageState) => StageState;
  setPlaylist: (items: PlaylistItem[]) => PlaylistItem[];
  replaceState: (next: {
    liveState?: Partial<LiveState>;
    stageState?: Partial<StageState>;
    playlist?: PlaylistItem[];
  }) => { liveState: LiveState; stageState: StageState; playlist: PlaylistItem[] };
  broadcast: (event: string, payload: unknown) => void;
  verifyRemoteToken: (authHeader?: string) => boolean;
}

export function createPresentationHub(httpServer: HttpServer, db: DatabaseSync): PresentationHub {
  let liveState: LiveState = {
    item: null,
    slideIndex: 0,
    progressiveStep: 0,
    typography: { ...DEFAULT_TYPOGRAPHY },
    isBlackScreen: false,
    isClearScreen: false,
    isLogoScreen: false,
    isLiveLocked: false,
    isEmergencyScreen: false,
    emergencyMessage: 'Selamat Datang di Ibadah — Harap Menyiapkan Hati',
    alertMessage: '',
    alertVisible: false,
    activeMediaUrl: null,
    activeMediaType: null,
    activeMediaTitle: null,
    youtubeVideoId: null,
    activeMediaSeekSec: null,
    activeMediaSeekNonce: 0,
    activeMediaRate: 1,
    activeMediaLoop: false,
    mediaIsPlaying: false,
    mediaVolume: 1,
    updatedAt: new Date().toISOString(),
  };

  let stageState: StageState = {
    countdownSeconds: 300,
    countdownRunning: false,
    countdownLabel: 'Ibadah Segera Dimulai',
    serviceTimerSeconds: 0,
    serviceTimerRunning: false,
    stageMessage: '',
    showClock: true,
    showNextSlide: true,
    showNotes: true,
  };

  let playlist: PlaylistItem[] = [];

  // Crash recovery load from SQLite
  const saved = db.prepare('SELECT live_json, stage_json, playlist_json FROM presentation_state WHERE id = ?').get('active') as
    | { live_json: string; stage_json: string; playlist_json: string }
    | undefined;

  if (saved) {
    try {
      const parsedLive = JSON.parse(saved.live_json);
      const parsedStage = JSON.parse(saved.stage_json);
      const parsedPlaylist = JSON.parse(saved.playlist_json);
      if (parsedLive && typeof parsedLive === 'object' && !Array.isArray(parsedLive)) {
        liveState = { ...liveState, ...parsedLive };
      }
      if (parsedStage && typeof parsedStage === 'object' && !Array.isArray(parsedStage)) {
        stageState = { ...stageState, ...parsedStage };
      }
      if (Array.isArray(parsedPlaylist)) {
        playlist = parsedPlaylist;
      }
    } catch {
      // Ignore malformed recovery snapshot
    }
  } else {
    // Seed initial playlist item from starter song so operator has ready content immediately
    const firstSong = db.prepare('SELECT * FROM songs LIMIT 1').get() as
      | { id: string; title: string; artist: string; notes: string; raw_lyrics: string; slides_json: string }
      | undefined;
    if (firstSong) {
      playlist = [
        {
          id: `pl-${firstSong.id}`,
          type: 'song',
          sourceId: firstSong.id,
          title: firstSong.title,
          subtitle: firstSong.artist,
          rawLyrics: firstSong.raw_lyrics,
          slides: JSON.parse(firstSong.slides_json),
          backgroundUrl: '/src/assets/images/bg_worship_light_rays_1795844114752.jpg',
          backgroundType: 'image',
          operatorNotes: firstSong.notes,
        },
      ];
    }
  }

  let pairingCode = String(crypto.randomInt(100000, 999999));

  const persistSnapshot = () => {
    try {
      db.prepare(
        `INSERT INTO presentation_state (id, live_json, stage_json, playlist_json, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           live_json = excluded.live_json,
           stage_json = excluded.stage_json,
           playlist_json = excluded.playlist_json,
           updated_at = excluded.updated_at`
      ).run(
        'active',
        JSON.stringify(liveState),
        JSON.stringify(stageState),
        JSON.stringify(playlist),
        new Date().toISOString()
      );
    } catch (err) {
      console.error('Failed to persist presentation snapshot:', err);
    }
  };

  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const pathname = new URL(request.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore malformed upgrade URLs
    }
  });

  const broadcast = (event: string, payload: unknown) => {
    const msg = JSON.stringify({ event, payload, ts: Date.now() });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
  };

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        event: 'state:init',
        payload: { liveState, stageState, playlist },
        ts: Date.now(),
      })
    );

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw));
        if (parsed?.event === 'ping') {
          ws.send(JSON.stringify({ event: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed WS message
      }
    });
  });

  // Server-side 1s tick for Stage Countdown & Service Timer so all connected displays stay in sync
  const stageTickTimer = setInterval(() => {
    let changed = false;
    if (stageState.countdownRunning && stageState.countdownSeconds > 0) {
      stageState = { ...stageState, countdownSeconds: stageState.countdownSeconds - 1 };
      if (stageState.countdownSeconds === 0) {
        stageState.countdownRunning = false;
      }
      changed = true;
    }
    if (stageState.serviceTimerRunning) {
      stageState = { ...stageState, serviceTimerSeconds: stageState.serviceTimerSeconds + 1 };
      changed = true;
    }
    if (changed) {
      broadcast('stage:update', stageState);
    }
  }, 1000);

  httpServer.on('close', () => {
    clearInterval(stageTickTimer);
    wss.close();
  });

  const verifyRemoteToken = (authHeader?: string): boolean => {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return false;
    const hashed = hashToken(token);
    const device = db
      .prepare('SELECT id FROM remote_devices WHERE token_hash = ? AND is_authorized = 1')
      .get(hashed) as { id: string } | undefined;
    if (!device) return false;
    db.prepare('UPDATE remote_devices SET last_seen = ? WHERE id = ?').run(
      new Date().toISOString(),
      device.id
    );
    return true;
  };

  return {
    getLiveState: () => liveState,
    getStageState: () => stageState,
    getPlaylist: () => playlist,
    getPairingCode: () => pairingCode,
    regeneratePairingCode: () => {
      pairingCode = String(crypto.randomInt(100000, 999999));
      return pairingCode;
    },
    updateLiveState: (updater) => {
      liveState = updater(liveState);
      liveState.updatedAt = new Date().toISOString();
      persistSnapshot();
      broadcast('live:update', liveState);
      return liveState;
    },
    updateStageState: (updater) => {
      stageState = updater(stageState);
      persistSnapshot();
      broadcast('stage:update', stageState);
      return stageState;
    },
    setPlaylist: (items) => {
      playlist = items;
      persistSnapshot();
      broadcast('playlist:update', playlist);
      return playlist;
    },
    replaceState: (next) => {
      if (next.liveState && typeof next.liveState === 'object') {
        liveState = { ...liveState, ...next.liveState, updatedAt: new Date().toISOString() };
      }
      if (next.stageState && typeof next.stageState === 'object') {
        stageState = { ...stageState, ...next.stageState };
      }
      if (Array.isArray(next.playlist)) {
        playlist = next.playlist;
      }
      persistSnapshot();
      broadcast('state:init', { liveState, stageState, playlist });
      return { liveState, stageState, playlist };
    },
    broadcast,
    verifyRemoteToken,
  };
}
