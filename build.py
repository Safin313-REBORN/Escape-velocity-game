#!/usr/bin/env python3
"""Bundles src/style.css, src/sim.js, src/levels.js, and src/game.js into a self-contained index.html."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

def shrink_css(text: str) -> str:
    text = re.sub(r"/\*[\s\S]*?\*/", "", text)
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())

def shrink_js(text: str) -> str:
    # Strip full-line // comments and blank lines safely without touching URLs inside strings
    text = re.sub(r"/\*[\s\S]*?\*/", "", text)
    lines = []
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("//"):
            continue
        lines.append(s)
    return "\n".join(lines)

css = shrink_css((SRC / "style.css").read_text(encoding="utf-8"))
sim = shrink_js((SRC / "sim.js").read_text(encoding="utf-8"))
levels = shrink_js((SRC / "levels.js").read_text(encoding="utf-8"))
arcade = shrink_js((SRC / "arcade.js").read_text(encoding="utf-8"))
game = shrink_js((SRC / "game.js").read_text(encoding="utf-8"))

HTML = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Escape Velocity — Gravity Slingshot &amp; 3D Space Arcade</title>
<meta name="description" content="Play Escape Velocity: a free 20-level gravity-slingshot puzzle game and 10-mode 3D Space Arcade by Safin Studio.">
<link rel="canonical" href="https://safin313-reborn.github.io/Escape-velocity-game/">
<link rel="icon" type="image/svg+xml" href="favicon.svg">
<meta property="og:type" content="website">
<meta property="og:title" content="Escape Velocity — Gravity Slingshot & 3D Space Arcade">
<meta property="og:description" content="Slingshot a stranded probe around 3D worlds, black holes, and portals—plus 10 Space Arcade modes.">
<meta property="og:url" content="https://safin313-reborn.github.io/Escape-velocity-game/">
<meta property="og:image" content="https://safin313-reborn.github.io/Escape-velocity-game/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Escape Velocity gravity-slingshot space game preview">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
{{"@context":"https://schema.org","@graph":[{{"@type":"VideoGame","name":"Escape Velocity","url":"https://safin313-reborn.github.io/Escape-velocity-game/","image":"https://safin313-reborn.github.io/Escape-velocity-game/og-image.png","genre":["Puzzle","Space Shooter","Arcade"],"gamePlatform":"Web Browser","applicationCategory":"Game","offers":{{"@type":"Offer","price":"0","priceCurrency":"USD"}}}},{{"@type":"Organization","name":"Safin Studio","url":"https://safin313-reborn.github.io/Escape-velocity-game/","sameAs":["https://github.com/Safin313-REBORN/Escape-velocity-game"],"address":{{"@type":"PostalAddress","addressLocality":"Dhaka","addressCountry":"BD"}}}}]}}
</script>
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
      <label class="boot-label" for="pilot-input">Pilot Callsign (Optional)</label>
      <div class="pin-wrap" style="display:flex;gap:8px;align-items:center">
        <input class="boot-input" id="pilot-input" type="text" maxlength="16" placeholder="ORBIT-01" autocomplete="nickname" style="flex:1">
        <button type="button" class="btn" id="toggle-pin" style="padding:10px 14px;font-size:12px" aria-label="Toggle callsign visibility">Hide</button>
      </div>
      <label class="consent-row">
        <input type="checkbox" id="boot-consent">
        <span>I am 13+ (or have guardian consent) and agree to save my callsign locally per the <a href="privacy.html" style="color:var(--teal)">Privacy Policy</a>.</span>
      </label>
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
    <video id="title-reel-vid" src="videos/cradle.mp4" autoplay loop muted playsinline aria-label="Sector preview video"><track kind="captions" label="English" default src="data:text/vtt,WEBVTT%0A%0A00:00.000%20--%3E%2000:05.000%0ADrag%20to%20aim%20and%20slingshot%20around%20planets."></video>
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
    <span>&copy; 2026 <b style="color:var(--ink)">SAFIN STUDIO</b> · <a href="mailto:251-15-858@diu.edu.bd">251-15-858@diu.edu.bd</a></span>
    <span style="display:flex;gap:14px;flex-wrap:wrap">
      <a href="https://github.com/Safin313-REBORN/Escape-velocity-game" target="_blank" rel="noopener">GitHub</a>
      <a href="showcase.html">Showcase</a>
      <a href="privacy.html">Privacy</a>
      <a href="terms.html">Terms</a>
      <a href="cookies.html">Cookies</a>
      <a href="refunds.html">Refunds</a>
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
      <button class="btn" id="opt-backup">Export Save Backup</button>
      <button class="btn" id="opt-logout">Log Out Pilot</button>
      <button class="btn" id="opt-reset" style="color:var(--ember)">Reset Save Data</button>
      <button class="btn primary" id="opt-close">Done</button>
    </div>
  </div>
</section>

<section id="confirm-modal" class="screen" aria-label="Confirm action">
  <div class="panel">
    <div class="sub">Confirm</div>
    <h3>Delete all local data?</h3>
    <p id="confirm-msg" style="margin-top:8px;color:var(--dim);font-size:14px">This removes your saved stars, callsign, and preferences from this browser.</p>
    <div class="row" style="justify-content:center;margin-top:16px">
      <button class="btn" id="confirm-cancel">Cancel</button>
      <button class="btn primary" id="confirm-yes">Delete</button>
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
  <div class="grid" id="guide-grid" style="max-width:1360px;width:100%;margin:0 auto;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))"></div>
</section>

<section id="howto-modal" class="screen" aria-label="How to Play briefing">
  <div class="howto-box">
    <div class="kicker" id="howto-cat" style="margin-bottom:4px">Briefing</div>
    <h3 id="howto-title" style="font-size:28px;letter-spacing:-.02em">How to Play</h3>
    <video id="howto-video" autoplay loop muted playsinline aria-describedby="howto-text"><track kind="captions" label="English" default src="data:text/vtt,WEBVTT%0A%0A00:00.000%20--%3E%2000:05.000%0AFollow%20the%20on-screen%20briefing%20controls."></video>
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

<div id="consent-banner" role="dialog" aria-label="Browser storage consent">
  <span>We use local browser storage only to save your game progress and settings—no tracking cookies. <a href="cookies.html" style="color:var(--teal)">Cookie Policy</a></span>
  <div class="row">
    <button class="btn" id="consent-essential" style="padding:8px 16px;font-size:12px">Essential Only</button>
    <button class="btn primary" id="consent-accept" style="padding:8px 16px;font-size:12px">Accept</button>
  </div>
</div>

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
