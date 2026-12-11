use serde::Serialize;
use std::collections::HashSet;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub fn bind_address_local_only() -> &'static str {
    "127.0.0.1"
}

#[derive(Clone)]
struct EmbeddedStageSnapshot {
    live_state: serde_json::Value,
    stage_state: serde_json::Value,
    playlist: serde_json::Value,
    updated_at: u64,
}

impl Default for EmbeddedStageSnapshot {
    fn default() -> Self {
        Self {
            live_state: serde_json::json!({
                "item": null,
                "slideIndex": 0,
                "isBlackScreen": false,
                "isClearScreen": false
            }),
            stage_state: serde_json::json!({
                "countdownSeconds": 300,
                "countdownRunning": false,
                "countdownLabel": "Ibadah Segera Dimulai",
                "serviceTimerSeconds": 0,
                "serviceTimerRunning": false,
                "stageMessage": "",
                "showClock": true,
                "showNextSlide": true,
                "showNotes": true
            }),
            playlist: serde_json::json!([]),
            updated_at: now_millis(),
        }
    }
}

struct EmbeddedServerHandle {
    port: u16,
    snapshot: Arc<Mutex<EmbeddedStageSnapshot>>,
}

static SERVER_HANDLE: OnceLock<EmbeddedServerHandle> = OnceLock::new();

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn is_usable_lan_ipv4(ip: &str) -> bool {
    let trimmed = ip.trim();
    if trimmed.is_empty()
        || trimmed == "127.0.0.1"
        || trimmed == "0.0.0.0"
        || trimmed.starts_with("169.254.")
    {
        return false;
    }
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() != 4 {
        return false;
    }
    parts.iter().all(|p| p.parse::<u8>().is_ok())
}

pub fn detect_lan_ipv4_addresses() -> Vec<String> {
    let mut ips = Vec::new();
    let mut seen = HashSet::new();

    // 1. Primary OS routing table check via UDP connect (does not transmit any packet)
    for target in ["8.8.8.8:80", "1.1.1.1:80", "192.168.1.1:80", "192.168.0.1:80"] {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(target).is_ok() {
                if let Ok(SocketAddr::V4(addr)) = sock.local_addr() {
                    let s = addr.ip().to_string();
                    if is_usable_lan_ipv4(&s) && seen.insert(s.clone()) {
                        ips.push(s);
                    }
                }
            }
        }
    }

    // 2. Windows ipconfig fallback (works even on isolated hotspot/LAN without internet gateway)
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("ipconfig");
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        if let Ok(out) = cmd.output() {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                let lower = line.to_ascii_lowercase();
                if lower.contains("ipv4") || lower.contains("ip address") {
                    if let Some((_, rhs)) = line.rsplit_once(':') {
                        let candidate = rhs
                            .trim()
                            .trim_end_matches("(Preferred)")
                            .trim()
                            .to_string();
                        if is_usable_lan_ipv4(&candidate) && seen.insert(candidate.clone()) {
                            ips.push(candidate);
                        }
                    }
                }
            }
        }
    }

    if ips.is_empty() {
        ips.push("127.0.0.1".to_string());
    }
    ips
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LanStageServerInfo {
    pub port: u16,
    pub lan_ips: Vec<String>,
    pub enabled: bool,
    pub local_url: String,
    pub lan_url: String,
}

pub fn get_server_info() -> LanStageServerInfo {
    let port = SERVER_HANDLE.get().map(|h| h.port).unwrap_or(3000);
    let lan_ips = detect_lan_ipv4_addresses();
    let primary_ip = lan_ips
        .first()
        .cloned()
        .unwrap_or_else(|| "127.0.0.1".to_string());
    LanStageServerInfo {
        port,
        lan_ips,
        enabled: true,
        local_url: format!("http://127.0.0.1:{}/?view=stage", port),
        lan_url: format!("http://{}:{}/?view=stage", primary_ip, port),
    }
}

pub fn update_live_state(payload: &serde_json::Value) {
    if let Some(handle) = SERVER_HANDLE.get() {
        if let Ok(mut guard) = handle.snapshot.lock() {
            guard.live_state = payload.clone();
            guard.updated_at = now_millis();
        }
    }
}

pub fn update_stage_state(payload: &serde_json::Value) {
    if let Some(handle) = SERVER_HANDLE.get() {
        if let Ok(mut guard) = handle.snapshot.lock() {
            guard.stage_state = payload.clone();
            guard.updated_at = now_millis();
        }
    }
}

pub fn update_playlist_state(payload: &serde_json::Value) {
    if let Some(handle) = SERVER_HANDLE.get() {
        if let Ok(mut guard) = handle.snapshot.lock() {
            guard.playlist = payload.clone();
            guard.updated_at = now_millis();
        }
    }
}

fn bind_stage_listener(preferred_port: u16) -> Option<(TcpListener, u16)> {
    let mut candidates = vec![preferred_port];
    for p in 3000_u16..=3015_u16 {
        if p != preferred_port {
            candidates.push(p);
        }
    }
    for port in candidates {
        if let Ok(listener) = TcpListener::bind(("0.0.0.0", port)) {
            return Some((listener, port));
        }
    }
    if let Ok(listener) = TcpListener::bind(("0.0.0.0", 0)) {
        if let Ok(addr) = listener.local_addr() {
            return Some((listener, addr.port()));
        }
    }
    None
}

pub fn start_embedded_stage_server(preferred_port: u16) -> u16 {
    if let Some(existing) = SERVER_HANDLE.get() {
        return existing.port;
    }

    let Some((listener, bound_port)) = bind_stage_listener(preferred_port) else {
        eprintln!("Warning: could not bind embedded Stage Display HTTP server.");
        return preferred_port;
    };

    let snapshot = Arc::new(Mutex::new(EmbeddedStageSnapshot::default()));
    let handle = EmbeddedServerHandle {
        port: bound_port,
        snapshot: Arc::clone(&snapshot),
    };
    let _ = SERVER_HANDLE.set(handle);

    std::thread::spawn(move || {
        for stream_res in listener.incoming() {
            let Ok(stream) = stream_res else {
                continue;
            };
            let snap_clone = Arc::clone(&snapshot);
            std::thread::spawn(move || {
                handle_http_client(stream, bound_port, snap_clone);
            });
        }
    });

    bound_port
}

fn write_http_response(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    body: &[u8],
) {
    let header = format!(
        "HTTP/1.1 {}\r\n\
         Content-Type: {}\r\n\
         Content-Length: {}\r\n\
         Cache-Control: no-store, no-cache, must-revalidate\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Connection: close\r\n\r\n",
        status,
        content_type,
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

fn handle_http_client(
    mut stream: TcpStream,
    port: u16,
    snapshot: Arc<Mutex<EmbeddedStageSnapshot>>,
) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));

    let mut buf = [0u8; 8192];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };

    let req_text = String::from_utf8_lossy(&buf[..n]);
    let first_line = req_text.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let raw_target = parts.next().unwrap_or("/");
    let path_only = raw_target.split('?').next().unwrap_or("/");

    if method == "OPTIONS" {
        write_http_response(&mut stream, "204 No Content", "text/plain; charset=utf-8", b"");
        return;
    }

    match path_only {
        "/api/stage-snapshot" | "/api/stage" | "/api/health" => {
            let body = if let Ok(guard) = snapshot.lock() {
                serde_json::json!({
                    "ok": true,
                    "port": port,
                    "liveState": guard.live_state,
                    "stageState": guard.stage_state,
                    "playlist": guard.playlist,
                    "updatedAt": guard.updated_at,
                })
                .to_string()
            } else {
                serde_json::json!({ "ok": false }).to_string()
            };
            write_http_response(
                &mut stream,
                "200 OK",
                "application/json; charset=utf-8",
                body.as_bytes(),
            );
        }
        "/favicon.ico" => {
            write_http_response(&mut stream, "204 No Content", "image/x-icon", b"");
        }
        _ => {
            write_http_response(
                &mut stream,
                "200 OK",
                "text/html; charset=utf-8",
                EMBEDDED_STAGE_HTML.as_bytes(),
            );
        }
    }
}

const EMBEDDED_STAGE_HTML: &str = r#"<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>GENDEV WORSHIPME — Stage Display</title>
  <style>
    :root {
      --bg: #000000;
      --panel: rgba(16, 16, 24, 0.86);
      --border: rgba(255, 255, 255, 0.12);
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #22d3ee;
      --violet: #a78bfa;
    }
    body.theme-cyan {
      --bg: #060d1a;
      --panel: rgba(10, 22, 42, 0.88);
      --border: rgba(34, 211, 238, 0.22);
      --text: #ecfeff;
    }
    body.theme-amber {
      --bg: #150d05;
      --panel: rgba(30, 18, 8, 0.88);
      --border: rgba(251, 191, 36, 0.22);
      --text: #fffbeb;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%;
      width: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      overflow-x: hidden;
    }
    .app {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      padding: 14px 18px;
      gap: 12px;
    }
    @media (min-width: 1024px) {
      .app { height: 100vh; overflow: hidden; }
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
    }
    .badge-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(34, 211, 238, 0.16);
      color: #67e8f9;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }
    .sub-info {
      font-size: 12px;
      color: #c4b5fd;
      font-weight: 600;
    }
    .song-title {
      font-size: clamp(20px, 2.5vw, 28px);
      font-weight: 800;
      color: #ffffff;
      margin-top: 4px;
      line-height: 1.15;
    }
    .timers {
      display: flex;
      align-items: center;
      gap: 18px;
      flex-wrap: wrap;
    }
    .timer-box { text-align: right; }
    .timer-label { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .timer-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: clamp(18px, 2.2vw, 26px);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .t-amber { color: #fbbf24; }
    .t-cyan { color: #67e8f9; }
    .t-white { color: #ffffff; }

    .toolbar {
      position: fixed;
      top: 10px;
      right: 12px;
      z-index: 50;
      display: flex;
      align-items: center;
      gap: 6px;
      background: rgba(0, 0, 0, 0.85);
      border: 1px solid rgba(255,255,255,0.2);
      padding: 5px 8px;
      border-radius: 12px;
      backdrop-filter: blur(8px);
      transition: opacity 0.25s ease;
    }
    .toolbar.hidden-idle { opacity: 0.12; }
    .toolbar:hover { opacity: 1 !important; }
    .btn {
      border: 1px solid rgba(255,255,255,0.14);
      background: rgba(255,255,255,0.1);
      color: #fff;
      font-size: 11px;
      font-weight: 600;
      padding: 5px 9px;
      border-radius: 8px;
      cursor: pointer;
    }
    .btn.active-violet { background: #7c3aed; border-color: #a78bfa; }
    .btn.active-cyan { background: #0891b2; border-color: #22d3ee; }

    .grid {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
    }
    @media (min-width: 1024px) {
      .grid {
        grid-template-columns: 3fr 6fr 3fr;
        overflow: hidden;
      }
      .grid.no-left { grid-template-columns: 8fr 4fr; }
      .grid.no-right { grid-template-columns: 3fr 9fr; }
      .grid.only-center { grid-template-columns: 1fr; }
    }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      min-height: 180px;
      overflow: hidden;
    }
    .card-header {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      padding-bottom: 9px;
      margin-bottom: 9px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .ch-violet { color: #c4b5fd; }
    .ch-cyan { color: #67e8f9; }
    .scroll-area {
      flex: 1;
      overflow-y: auto;
      padding-right: 4px;
    }
    .pl-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 500;
      color: #cbd5e1;
      background: rgba(255,255,255,0.04);
      margin-bottom: 6px;
      border: 1px solid transparent;
    }
    .pl-item.active {
      background: rgba(124, 58, 237, 0.38);
      border-color: rgba(167, 139, 250, 0.7);
      color: #ffffff;
      font-weight: 700;
    }
    .pl-num {
      font-family: ui-monospace, monospace;
      font-size: 11px;
      color: #a78bfa;
      margin-right: 6px;
    }
    .pl-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .live-pill {
      font-size: 9px;
      font-weight: 800;
      background: #8b5cf6;
      color: #fff;
      padding: 2px 6px;
      border-radius: 5px;
      flex-shrink: 0;
    }

    .center-card {
      background: rgba(0, 0, 0, 0.65);
      border: 1px solid rgba(255,255,255,0.16);
      justify-content: space-between;
    }
    .live-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 12px 4px;
    }
    .live-label {
      font-size: 11px;
      font-weight: 700;
      color: #22d3ee;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-bottom: 8px;
    }
    .live-text {
      font-size: clamp(26px, 3.6vw, 48px);
      font-weight: 800;
      line-height: 1.2;
      color: #ffffff;
      white-space: pre-line;
    }
    .live-ref {
      margin-top: 10px;
      font-size: 14px;
      font-weight: 600;
      color: #c4b5fd;
    }
    .status-warn { font-size: clamp(20px, 2.5vw, 30px); font-weight: 800; }
    .status-black { color: #fb7185; }
    .status-clear { color: #fbbf24; }
    .center-bottom {
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
      border-top: 1px solid var(--border);
      padding-top: 12px;
      margin-top: 8px;
    }
    @media (min-width: 768px) {
      .center-bottom { grid-template-columns: 1fr 1fr; }
    }
    .next-label { font-size: 11px; color: var(--muted); margin-bottom: 4px; font-weight: 600; }
    .next-text { font-size: 15px; color: #cbd5e1; white-space: pre-line; line-height: 1.35; }
    .notes-label { font-size: 11px; color: #a78bfa; margin-bottom: 4px; font-weight: 600; }
    .notes-text { font-size: 14px; color: #ddd6fe; white-space: pre-line; line-height: 1.35; }

    .full-lyrics-raw {
      font-size: 14px;
      line-height: 1.6;
      color: #e2e8f0;
      white-space: pre-line;
    }
    .lyric-slide-block {
      padding: 8px 10px;
      border-radius: 10px;
      margin-bottom: 8px;
      background: rgba(255,255,255,0.04);
      color: #cbd5e1;
      font-size: 13px;
      line-height: 1.45;
      white-space: pre-line;
    }
    .lyric-slide-block.active {
      background: rgba(6, 182, 212, 0.22);
      border: 1px solid rgba(34, 211, 238, 0.55);
      color: #ffffff;
      font-weight: 600;
    }
    .lyric-slide-tag {
      font-size: 10px;
      color: #22d3ee;
      margin-bottom: 2px;
      font-weight: 700;
    }
    .footer {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      border-top: 1px solid var(--border);
      padding-top: 8px;
      font-size: 11px;
      color: var(--muted);
    }
    .conn-dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      margin-right: 5px;
    }
    .conn-dot.err { background: #f43f5e; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <div id="toolbar" class="toolbar">
    <button id="btn-theme" class="btn" type="button">Tema: OLED</button>
    <button id="btn-playlist" class="btn active-violet" type="button">Playlist</button>
    <button id="btn-lyrics" class="btn active-cyan" type="button">Lirik Lengkap</button>
    <button id="btn-fs" class="btn" type="button">Layar Penuh</button>
  </div>

  <div class="app">
    <div class="topbar">
      <div style="min-width: 0; flex: 1;">
        <div class="badge-row">
          <span class="badge">STAGE DISPLAY (WL &amp; PEMUSIK)</span>
          <span id="item-meta" class="sub-info">SIAP</span>
        </div>
        <h1 id="song-title" class="song-title">Menunggu Tayangan Live dari Operator</h1>
      </div>
      <div class="timers">
        <div id="countdown-wrap" class="timer-box hidden">
          <div id="countdown-label" class="timer-label">Countdown</div>
          <div id="countdown-val" class="timer-val t-amber">05:00</div>
        </div>
        <div class="timer-box">
          <div class="timer-label">Durasi Ibadah</div>
          <div id="service-val" class="timer-val t-cyan">00:00:00</div>
        </div>
        <div id="clock-wrap" class="timer-box">
          <div class="timer-label">Waktu Lokal</div>
          <div id="clock-val" class="timer-val t-white">--:--:--</div>
        </div>
      </div>
    </div>

    <div id="main-grid" class="grid">
      <div id="panel-playlist" class="card">
        <div class="card-header ch-violet"><span>DAFTAR PLAYLIST (RUNDOWN)</span></div>
        <div id="playlist-list" class="scroll-area"></div>
      </div>

      <div class="card center-card">
        <div class="live-main">
          <div class="live-label">Lirik Live Saat Ini (Proyektor)</div>
          <div id="live-content"></div>
        </div>
        <div class="center-bottom">
          <div id="next-wrap">
            <div id="next-label" class="next-label">Slide Berikutnya</div>
            <div id="next-text" class="next-text">Akhir bagian ini</div>
          </div>
          <div id="notes-wrap">
            <div class="notes-label">Catatan Panggung / Operator</div>
            <div id="notes-text" class="notes-text">Tidak ada catatan khusus.</div>
          </div>
        </div>
      </div>

      <div id="panel-lyrics" class="card">
        <div class="card-header ch-cyan"><span>LIRIK LENGKAP (TEKS SAJA)</span></div>
        <div id="full-lyrics" class="scroll-area"></div>
      </div>
    </div>

    <div class="footer">
      <div><span id="conn-dot" class="conn-dot"></span><span id="conn-text">Terhubung ke Server Stage</span> · 💡 Gunakan tema OLED hitam untuk hemat daya &amp; kurangi silau panggung.</div>
      <div>GENDEV WORSHIPME STAGE DISPLAY</div>
    </div>
  </div>

  <script>
    (function() {
      var themes = ['oled', 'cyan', 'amber'];
      var themeIdx = 0;
      var showPlaylist = true;
      var showLyrics = true;
      var lastPlaylistSig = '';
      var lastCenterSig = '';
      var lastLyricsSig = '';
      var idleTimer = null;

      var toolbar = document.getElementById('toolbar');
      function resetIdle() {
        toolbar.classList.remove('hidden-idle');
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(function() { toolbar.classList.add('hidden-idle'); }, 3500);
      }
      document.addEventListener('mousemove', resetIdle);
      document.addEventListener('touchstart', resetIdle);
      resetIdle();

      function updateGridClasses() {
        var grid = document.getElementById('main-grid');
        var pLeft = document.getElementById('panel-playlist');
        var pRight = document.getElementById('panel-lyrics');
        pLeft.classList.toggle('hidden', !showPlaylist);
        pRight.classList.toggle('hidden', !showLyrics);
        grid.className = 'grid';
        if (!showPlaylist && !showLyrics) grid.classList.add('only-center');
        else if (!showPlaylist) grid.classList.add('no-left');
        else if (!showLyrics) grid.classList.add('no-right');
      }

      document.getElementById('btn-theme').onclick = function() {
        themeIdx = (themeIdx + 1) % themes.length;
        var mode = themes[themeIdx];
        document.body.className = mode === 'oled' ? '' : ('theme-' + mode);
        this.textContent = 'Tema: ' + mode.toUpperCase();
      };
      document.getElementById('btn-playlist').onclick = function() {
        showPlaylist = !showPlaylist;
        this.className = 'btn ' + (showPlaylist ? 'active-violet' : '');
        updateGridClasses();
      };
      document.getElementById('btn-lyrics').onclick = function() {
        showLyrics = !showLyrics;
        this.className = 'btn ' + (showLyrics ? 'active-cyan' : '');
        updateGridClasses();
      };
      document.getElementById('btn-fs').onclick = function() {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(function(){});
        } else {
          document.exitFullscreen && document.exitFullscreen().catch(function(){});
        }
      };

      function fmtHMS(sec) {
        sec = Math.max(0, Math.floor(Number(sec) || 0));
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
        return h > 0 ? (pad(h) + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
      }

      function updateClock() {
        var now = new Date();
        var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
        document.getElementById('clock-val').textContent =
          pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
      }
      updateClock();
      setInterval(updateClock, 1000);

      function clearEl(el) {
        while (el.firstChild) el.removeChild(el.firstChild);
      }

      function renderData(data) {
        var live = data.liveState || {};
        var stage = data.stageState || {};
        var playlist = Array.isArray(data.playlist) ? data.playlist : [];
        var item = live.item || null;
        var slides = (item && Array.isArray(item.slides)) ? item.slides : [];
        var slideIdx = Number(live.slideIndex) || 0;
        var curSlide = slides[slideIdx] || null;
        var nextSlide = slides[slideIdx + 1] || null;

        // Top bar
        var meta = item ? String(item.type || '').toUpperCase() : 'SIAP';
        if (item && item.type === 'song' && curSlide) {
          meta += ' · Slide ' + (slideIdx + 1) + '/' + slides.length;
        }
        document.getElementById('item-meta').textContent = meta;
        document.getElementById('song-title').textContent = (item && item.title) ? item.title : 'Menunggu Tayangan Live dari Operator';

        var cdSec = Number(stage.countdownSeconds) || 0;
        var cdWrap = document.getElementById('countdown-wrap');
        if (cdSec > 0) {
          cdWrap.classList.remove('hidden');
          document.getElementById('countdown-label').textContent = stage.countdownLabel || 'Countdown';
          document.getElementById('countdown-val').textContent = fmtHMS(cdSec);
        } else {
          cdWrap.classList.add('hidden');
        }
        document.getElementById('service-val').textContent = fmtHMS(stage.serviceTimerSeconds || 0);
        document.getElementById('clock-wrap').classList.toggle('hidden', stage.showClock === false);

        // Left Playlist (titles only)
        var plSig = JSON.stringify({ id: item ? item.id : null, titles: playlist.map(function(p){ return [p.id, p.title]; }) });
        if (plSig !== lastPlaylistSig) {
          lastPlaylistSig = plSig;
          var plBox = document.getElementById('playlist-list');
          clearEl(plBox);
          if (playlist.length === 0) {
            var empty = document.createElement('p');
            empty.style.cssText = 'color:#64748b;font-size:12px;text-align:center;padding:24px 0;';
            empty.textContent = 'Playlist kosong.';
            plBox.appendChild(empty);
          } else {
            playlist.forEach(function(pl, i) {
              var isAct = item && pl.id === item.id;
              var row = document.createElement('div');
              row.className = 'pl-item' + (isAct ? ' active' : '');
              var left = document.createElement('div');
              left.style.cssText = 'display:flex;align-items:center;min-width:0;';
              var num = document.createElement('span');
              num.className = 'pl-num';
              num.textContent = (i + 1 < 10 ? '0' : '') + (i + 1);
              var ttl = document.createElement('span');
              ttl.className = 'pl-title';
              ttl.textContent = pl.title || 'Tanpa Judul';
              left.appendChild(num);
              left.appendChild(ttl);
              row.appendChild(left);
              if (isAct) {
                var badge = document.createElement('span');
                badge.className = 'live-pill';
                badge.textContent = 'LIVE';
                row.appendChild(badge);
              }
              plBox.appendChild(row);
            });
          }
        }

        // Center Live
        var centerSig = JSON.stringify({ live: live, showNext: stage.showNextSlide, showNotes: stage.showNotes, msg: stage.stageMessage });
        if (centerSig !== lastCenterSig) {
          lastCenterSig = centerSig;
          var lc = document.getElementById('live-content');
          clearEl(lc);
          if (live.isBlackScreen) {
            var p = document.createElement('p');
            p.className = 'status-warn status-black';
            p.textContent = 'LAYAR PROYEKTOR HITAM (BLACK SCREEN)';
            lc.appendChild(p);
          } else if (live.isClearScreen) {
            var p2 = document.createElement('p');
            p2.className = 'status-warn status-clear';
            p2.textContent = 'TEKS PROYEKTOR DIBERSIHKAN (CLEAR SCREEN)';
            lc.appendChild(p2);
          } else if (curSlide) {
            var txt = document.createElement('p');
            txt.className = 'live-text';
            txt.textContent = curSlide.text || '';
            lc.appendChild(txt);
            if (curSlide.reference) {
              var rf = document.createElement('p');
              rf.className = 'live-ref';
              rf.textContent = 'Ref: ' + curSlide.reference + (curSlide.bibleVersion ? (' (' + curSlide.bibleVersion + ')') : '');
              lc.appendChild(rf);
            }
          } else {
            var idle = document.createElement('p');
            idle.style.cssText = 'font-size:20px;color:#64748b;';
            idle.textContent = 'Operator belum menekan GO LIVE.';
            lc.appendChild(idle);
          }

          document.getElementById('next-wrap').classList.toggle('hidden', stage.showNextSlide === false);
          document.getElementById('next-label').textContent =
            (item && item.type === 'song' && nextSlide) ? ('Slide Berikutnya · ' + (slideIdx + 2)) : 'Slide Berikutnya';
          document.getElementById('next-text').textContent = nextSlide ? (nextSlide.text || '') : 'Akhir bagian ini';

          document.getElementById('notes-wrap').classList.toggle('hidden', stage.showNotes === false);
          document.getElementById('notes-text').textContent =
            stage.stageMessage || (curSlide && curSlide.operatorNotes) || (item && item.operatorNotes) || 'Tidak ada catatan khusus.';
        }

        // Right Full Lyrics (text only)
        var lyrSig = JSON.stringify({
          id: item ? item.id : null,
          type: item ? item.type : null,
          raw: item ? item.rawLyrics : null,
          slides: slides,
          slideIdx: slideIdx
        });
        if (lyrSig !== lastLyricsSig) {
          lastLyricsSig = lyrSig;
          var fl = document.getElementById('full-lyrics');
          clearEl(fl);
          if (item && item.type === 'song') {
            if (item.rawLyrics) {
              var rawEl = document.createElement('div');
              rawEl.className = 'full-lyrics-raw';
              rawEl.textContent = item.rawLyrics;
              fl.appendChild(rawEl);
            } else if (slides.length > 0) {
              slides.forEach(function(s, idx) {
                var blk = document.createElement('div');
                blk.className = 'lyric-slide-block' + (idx === slideIdx ? ' active' : '');
                var tag = document.createElement('div');
                tag.className = 'lyric-slide-tag';
                tag.textContent = s.label || ('Slide ' + (idx + 1));
                var bd = document.createElement('div');
                bd.textContent = s.text || '';
                blk.appendChild(tag);
                blk.appendChild(bd);
                fl.appendChild(blk);
              });
            } else {
              var noLyr = document.createElement('p');
              noLyr.style.cssText = 'color:#64748b;text-align:center;padding:24px 0;font-size:12px;';
              noLyr.textContent = 'Tidak ada lirik teks untuk lagu ini.';
              fl.appendChild(noLyr);
            }
          } else {
            var sel = document.createElement('p');
            sel.style.cssText = 'color:#64748b;text-align:center;padding:24px 0;font-size:12px;';
            sel.textContent = 'Pilih lagu untuk melihat lirik lengkap.';
            fl.appendChild(sel);
          }
        }
      }

      async function poll() {
        try {
          var res = await fetch('/api/stage-snapshot', { cache: 'no-store' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          var json = await res.json();
          document.getElementById('conn-dot').className = 'conn-dot';
          document.getElementById('conn-text').textContent = 'Terhubung ke Server Stage';
          renderData(json);
        } catch (e) {
          document.getElementById('conn-dot').className = 'conn-dot err';
          document.getElementById('conn-text').textContent = 'Menghubungkan ulang ke Operator...';
        }
      }

      poll();
      setInterval(poll, 300);
    })();
  </script>
</body>
</html>
"#;
