#!/usr/bin/env python3
"""Bundles src/style.css, src/sim.js, src/levels.js, and src/game.js into a self-contained index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

css = (SRC / "style.css").read_text(encoding="utf-8")
sim = (SRC / "sim.js").read_text(encoding="utf-8")
levels = (SRC / "levels.js").read_text(encoding="utf-8")
arcade = (SRC / "arcade.js").read_text(encoding="utf-8")
game = (SRC / "game.js").read_text(encoding="utf-8")

HTML = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Escape Velocity</title>
<meta name="description" content="A gravity-slingshot puzzle game. Launch a probe through orbiting worlds, black holes and mine fields to reach the wormhole. BCSS Game Jam 2026 - Out of This World.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;600;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
<style>
{css}
</style>
</head>
<body data-screen="boot">
<canvas id="game" aria-label="Escape Velocity game board"></canvas>

<section id="boot" class="screen on" aria-label="Probe boot and pilot sign-in">
  <div class="boot-box">
    <div class="boot-ring" aria-hidden="true"></div>
    <div class="kicker" style="margin-bottom:8px">Probe Link · 120 Hz Core</div>
    <h2 id="boot-status" style="font-size:26px;letter-spacing:-.02em">Initializing telemetry...</h2>
    <div class="boot-bar"><div class="boot-fill" id="boot-fill"></div></div>
    <form class="boot-form" id="boot-form">
      <label class="boot-label" for="pilot-input">Pilot Callsign</label>
      <input class="boot-input" id="pilot-input" type="text" maxlength="16" placeholder="ORBIT-01" autocomplete="nickname">
      <div class="boot-actions">
        <button type="submit" class="btn primary" id="boot-enter">Enter Sector</button>
        <button type="button" class="btn" id="boot-guest">Guest</button>
      </div>
    </form>
  </div>
</section>

<section id="hub" class="screen" aria-label="Game type selection">
  <div class="lv-head">
    <div>
      <div class="kicker" style="margin:0 0 8px">Pilot <span id="hub-pilot">GUEST</span> · 11 Game Modes</div>
      <h2>Select Game Type</h2>
    </div>
    <div class="row">
      <button class="btn" id="hub-options">Options</button>
      <button class="btn" id="hub-switch">Switch pilot</button>
      <button class="btn" id="hub-back">Back</button>
    </div>
  </div>
  <div class="sec-tabs" id="hub-tabs" role="tablist" aria-label="Filter by game category"></div>
  <div class="grid" id="hub-grid"></div>
</section>

<section id="title" class="screen">
  <button class="title-reel" id="title-reel-btn" aria-label="Open sector video guides">
    <video id="title-reel-vid" src="videos/cradle.mp4" autoplay loop muted playsinline></video>
    <div class="title-reel-cap"><span>Sector Preview</span><span style="color:var(--ink)">Watch Guides →</span></div>
  </button>
  <div class="t-wrap">
    <div class="kicker">BCSS Game Jam 2026 · Out of This World</div>
    <h1>Escape<span>Velocity</span></h1>
    <div class="menu-stack" role="navigation" aria-label="Main Menu">
      <button class="btn primary" id="btn-start">Start Game</button>
      <button class="btn" id="btn-levels">Load Game</button>
      <button class="btn" id="btn-account">Account / User</button>
      <button class="btn" id="btn-guide">How to Play</button>
      <button class="btn" id="btn-options">Settings</button>
      <button class="btn" id="btn-exit">Exit</button>
    </div>
    <div class="pilot-chip"><span>PILOT: <b id="pilot-name" style="color:var(--ink)">GUEST</b></span><button type="button" id="btn-switch-pilot">Switch pilot</button></div>
  </div>
  <div class="title-footer">
    <span>CREATED BY <b style="color:var(--ink)">SAFIN</b> · BCSS GAME JAM 2026</span>
    <span style="display:flex;gap:18px">
      <a href="https://github.com/Safin313-REBORN/Escape-velocity-game" target="_blank" rel="noopener">GitHub (@Safin313-REBORN)</a>
      <a href="showcase.html">Interactive Showcase</a>
    </span>
  </div>
</section>

<section id="levels" class="screen">
  <div class="lv-head">
    <div>
      <div class="kicker" style="margin:0 0 8px">Mission select</div>
      <h2>Twenty sectors. One way out.</h2>
      <div class="lv-summary" id="lv-summary">STARS 0 / 60 · CORES 0 / 0</div>
    </div>
    <div class="row">
      <button class="btn" id="levels-guide">How to Play Videos</button>
      <button class="btn" id="btn-rand-sector">Random Sector</button>
      <button class="btn" id="unlockAll">Unlock all levels</button>
      <button class="btn" id="levels-back">Back</button>
    </div>
  </div>
  <div class="sec-tabs" id="sec-tabs" role="tablist" aria-label="Filter by sector"></div>
  <div class="grid" id="grid"></div>
</section>

<div id="hud" aria-live="polite">
  <div class="hud-l">
    <div id="hud-sector"></div>
    <div id="hud-name"></div>
    <div class="stats">
      <span>LAUNCHES <b id="hud-launches">0</b> / PAR <b id="hud-par">2</b></span>
      <span>CORES <b id="hud-cores">0/0</b></span>
      <span id="hud-timer-wrap" style="display:none">TIME <b id="hud-timer">0.0s</b></span>
    </div>
  </div>
  <div class="hud-r">
    <button class="ibtn" id="btn-restart" title="Restart (R)" aria-label="Restart level">&#8635;</button>
    <button class="ibtn" id="btn-mute" title="Mute (M)" aria-label="Toggle sound" aria-pressed="false">&#9835;</button>
    <button class="ibtn" id="btn-pause" title="Pause (Esc)" aria-label="Pause">II</button>
  </div>
</div>

<div id="sector-card"></div>
<div id="hint"></div>
<div id="toast"></div>
<div class="keys">DRAG aim &middot; SPACE slow &middot; SHIFT fast &middot; R retry</div>

<section id="win" class="screen">
  <div class="panel">
    <div class="sub" id="win-sector"></div>
    <h3 id="win-title"></h3>
    <div id="win-stars"><i></i><i></i><i></i></div>
    <div class="res">
      <div>LAUNCHES<b id="win-launches"></b></div>
      <div>CORES<b id="win-cores"></b></div>
    </div>
    <p id="win-msg"></p>
    <div class="stack">
      <button class="btn primary" id="win-next">Next sector (N)</button>
      <button class="btn primary" id="win-final">You escaped! Back to sectors</button>
      <button class="btn" id="win-retry">Replay for stars</button>
      <button class="btn" id="win-levels">All sectors</button>
    </div>
  </div>
</section>

<section id="pause" class="screen">
  <div class="panel">
    <div class="sub">Paused</div>
    <h3>Hold position</h3>
    <div class="stack">
      <button class="btn primary" id="pause-resume">Resume</button>
      <button class="btn" id="pause-assist">Trajectory: Long</button>
      <button class="btn" id="pause-options">Options</button>
      <button class="btn" id="pause-restart">Restart level</button>
      <button class="btn" id="pause-levels">All sectors</button>
    </div>
  </div>
</section>

<section id="options" class="screen">
  <div class="panel">
    <div class="sub">Settings</div>
    <h3>Options</h3>
    <div class="stack">
      <button class="btn" id="opt-assist">Trajectory: Long</button>
      <button class="btn" id="opt-slow">Aim Slow-Mo: 0.18x</button>
      <button class="btn" id="opt-music">Music: On</button>
      <button class="btn" id="opt-sfx">Sound FX: On</button>
      <button class="btn" id="opt-shake">Screen Shake: On</button>
      <button class="btn" id="opt-reset" style="color:var(--ember)">Reset Save Data</button>
      <button class="btn primary" id="opt-close">Done</button>
    </div>
  </div>
</section>

<div id="sandbox-bar" role="toolbar" aria-label="Sandbox tools">
  <button class="sb-tool on" data-tool="launch">Launch</button>
  <button class="sb-tool" data-tool="rock">+ Rock</button>
  <button class="sb-tool" data-tool="sun">+ Sun</button>
  <button class="sb-tool" data-tool="hole">+ Black Hole</button>
  <button class="sb-tool" data-tool="repel">+ Repulsor</button>
  <button class="sb-tool" id="sb-newseed">New Seed</button>
  <button class="sb-tool" id="sb-exit">Exit</button>
</div>

<section id="sector-guide" class="screen" aria-label="How-to-play videos for all sectors and games">
  <div class="lv-head" style="max-width:1360px;width:100%;margin:0 auto 18px">
    <div>
      <div class="kicker" style="margin:0 0 8px">How to Play · Video &amp; Control Guides</div>
      <h2>Every Sector &amp; Game. Visualized.</h2>
    </div>
    <div class="row">
      <button class="btn" id="guide-back">Back</button>
    </div>
  </div>
  <div class="sec-tabs" id="guide-tabs" style="max-width:1360px;width:100%;margin:0 auto 20px"></div>
  <div class="grid" id="guide-grid" style="max-width:1360px;width:100%;margin:0 auto;grid-template-columns:repeat(auto-fill,minmax(300px,1fr))"></div>
</section>

<section id="howto-modal" class="screen" aria-label="How to Play briefing">
  <div class="howto-box">
    <div class="kicker" id="howto-cat" style="margin-bottom:4px">Briefing</div>
    <h3 id="howto-title" style="font-size:28px;letter-spacing:-.02em">How to Play</h3>
    <video id="howto-video" autoplay loop muted playsinline></video>
    <p class="howto-text" id="howto-text"></p>
    <div class="howto-ctrl" id="howto-ctrl"></div>
    <div class="row">
      <button class="btn primary" id="howto-start" style="flex:1;justify-content:center">Let's Start</button>
      <button class="btn" id="howto-back">Back</button>
    </div>
  </div>
</section>

<section id="arcade" class="screen" aria-label="Space Arcade games">
  <canvas id="arcade-canvas" style="position:fixed;inset:0;touch-action:none;cursor:crosshair"></canvas>
  <div style="position:fixed;top:14px;left:18px;right:18px;display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;pointer-events:none;z-index:10">
    <div style="pointer-events:auto">
      <div class="kicker" style="margin-bottom:4px">Space Arcade</div>
      <div id="arc-title" style="font-weight:700;font-size:20px">Starfighter Shooter</div>
      <div class="stats"><span>SCORE <b id="arc-score">0</b></span><span>BEST <b id="arc-best">0</b></span><span id="arc-meta" style="color:var(--teal)">WAVE 1</span></div>
    </div>
    <div class="sec-tabs" id="arc-tabs" style="pointer-events:auto;margin:0">
      <button class="sec-tab on" data-arc="shooter">Starfighter</button>
      <button class="sec-tab" data-arc="tunnel3d">Warp 3D</button>
      <button class="sec-tab" data-arc="racer3d">Racer 3D</button>
      <button class="sec-tab" data-arc="boss">Boss Duel</button>
      <button class="sec-tab" data-arc="asteroids">Asteroids</button>
      <button class="sec-tab" data-arc="defense">Defense</button>
      <button class="sec-tab" data-arc="lander">Lander</button>
      <button class="sec-tab" data-arc="rts">RTS</button>
      <button class="sec-tab" data-arc="breakout">Breakout</button>
      <button class="sec-tab" data-arc="match">Match</button>
    </div>
    <div class="row" style="pointer-events:auto">
      <button class="btn" id="arc-diff" style="padding:10px 14px">Diff: Pilot</button>
      <button class="btn" id="arc-livery" style="padding:10px 14px">Plane: Ember</button>
      <button class="btn" id="arc-restart" style="padding:10px 18px">Restart</button>
      <button class="btn primary" id="arc-exit" style="padding:10px 18px">Back</button>
    </div>
  </div>
</section>

<script>
{sim}
{levels}
{arcade}
{game}
</script>
</body>
</html>
"""

(ROOT / "index.html").write_text(HTML, encoding="utf-8")
print(f"Built index.html ({len(HTML)} bytes)")
