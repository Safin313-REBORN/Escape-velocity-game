import React from "react";
import {
  AbsoluteFill,
  Easing,
  Series,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const BG = "linear-gradient(180deg, #06070d 0%, #0b0d18 55%, #07080f 100%)";
const INK = "#f4efe6";
const DIM = "#9ca3b8";
const EMBER = "#ff5b2e";
const TEAL = "#46e3c8";
const GOLD = "#f0b84b";
const BLUE = "#78b4ff";
const VIOLET = "#b87aff";

const SECTORS = [
  {
    name: "Cradle",
    levels: "Levels 01–03",
    subtitle: "Gravity Slingshots & Solar Hazards",
    accent: TEAL,
    tip: "Drag back from the probe, read the live dotted trajectory, and sling around planetary gravity wells without grazing burning suns.",
    controls: "DRAG to aim · RELEASE to launch · Collect optional gold energy cores",
    mechanic: "gravity" as const,
  },
  {
    name: "Drift",
    levels: "Levels 04–06",
    subtitle: "Minefields & Teal Repulsors",
    accent: BLUE,
    tip: "Thread narrow corridors between proximity mines and bounce off glowing teal repulsor worlds to redirect your velocity vector.",
    controls: "Bank off repulsors · Chain landings on safe worlds to reset launches",
    mechanic: "repel" as const,
  },
  {
    name: "Deep",
    levels: "Levels 07–09",
    subtitle: "Event Horizons & Rotating Rings",
    accent: VIOLET,
    tip: "Use intense black-hole curvature for tight high-speed bends while timing your entry through rotating orbital barrier rings.",
    controls: "Skim the accretion disk · Never cross the event horizon",
    mechanic: "hole" as const,
  },
  {
    name: "Beyond",
    levels: "Level 10",
    subtitle: "Moving Moons & Orbital Mastery",
    accent: GOLD,
    tip: "Every moon is in live orbital motion. Predict where a planet will be—not where it is—to chain landings into the exit ring.",
    controls: "Lead moving targets · Hold SPACE to slow time while lining up",
    mechanic: "orbit" as const,
  },
  {
    name: "Rift",
    levels: "Levels 11–15",
    subtitle: "Momentum Portals & Pinball Walls",
    accent: TEAL,
    tip: "Dive into a blue Rift portal and emerge from the linked orange exit with your full speed and angle preserved.",
    controls: "Portal entry preserves momentum · Ricochet off rift bumpers",
    mechanic: "portal" as const,
  },
  {
    name: "Void",
    levels: "Levels 16–20",
    subtitle: "Time Dilation & Spinning Windmills",
    accent: EMBER,
    tip: "Thread multi-blade spinning windmills and twin singularities in the final sector using 0.18x slow-motion precision.",
    controls: "HOLD SPACE (0.18x slow-mo) · HOLD SHIFT (fast-forward)",
    mechanic: "windmill" as const,
  },
];

const ARCADE_MODES = [
  {
    title: "Starfighter 3D",
    cat: "3D Space Shooter",
    accent: EMBER,
    desc: "Pilot a 3D interceptor through escalating enemy waves. Strafe, fire twin plasma bolts, and preserve your 3-point hull.",
    ctrl: "A/D or Arrows to steer · Space / Auto-fire plasma",
    shape: "ship",
  },
  {
    title: "Warp Tunnel 3D",
    cat: "3D Endless Runner",
    accent: TEAL,
    desc: "Race down a high-speed 3D hyperspace ring tunnel, dodging red hazard gates and threading boost rings.",
    ctrl: "Move Mouse / Arrows to bank around tunnel walls",
    shape: "tunnel",
  },
  {
    title: "Nebula Racer 3D",
    cat: "3D Time Trial",
    accent: GOLD,
    desc: "Carve through floating 3D nebula checkpoints on a 45-second clock to build your speed multiplier.",
    ctrl: "Steer through gold rings · Chain checkpoints for x2–x5",
    shape: "racer",
  },
  {
    title: "Boss Duel",
    cat: "Action Boss Fight",
    accent: EMBER,
    desc: "Face a 40-HP orbital dreadnought with rotating shield arcs and radial bullet patterns.",
    ctrl: "Dodge radial salvos · Target exposed core gaps",
    shape: "boss",
  },
  {
    title: "Asteroid Breaker",
    cat: "Classic Arcade",
    accent: BLUE,
    desc: "360-degree thrust and inertia combat. Shatter drifting boulders into smaller fragments before they overwhelm your ship.",
    ctrl: "Rotate · Thrust · Fire · Screen-wrap physics",
    shape: "asteroids",
  },
  {
    title: "Orbital Defense",
    cat: "Tower Defense",
    accent: TEAL,
    desc: "Protect your central colony world's 5-layer shield by rotating an orbital defense turret against incoming meteors.",
    ctrl: "Aim 360° with mouse/keys · Intercept incoming threats",
    shape: "defense",
  },
  {
    title: "Solar Lander",
    cat: "Flight Simulation",
    accent: GOLD,
    desc: "Manage thruster fuel and vertical velocity (VY) to touch down gently on the narrow landing pad.",
    ctrl: "Up/W main thruster · Left/Right attitude control",
    shape: "lander",
  },
  {
    title: "Sector Command",
    cat: "Real-Time Strategy",
    accent: VIOLET,
    desc: "Capture neutral and hostile star systems by dispatching fleet waves across orbital supply lines.",
    ctrl: "Select home worlds · Send fleets to capture all 4 worlds",
    shape: "rts",
  },
  {
    title: "Quantum Breakout",
    cat: "Brick Breaker",
    accent: TEAL,
    desc: "Deflect a high-velocity energy orb through 35 layered shield bricks with multi-angle paddle control.",
    ctrl: "Move paddle · Catch rebounds · Clear all 35 shields",
    shape: "breakout",
  },
  {
    title: "Star Match",
    cat: "Memory Puzzle",
    accent: GOLD,
    desc: "Watch the 4-node cosmic harmonic sequence and echo it back accurately across escalating rounds.",
    ctrl: "Watch signal · Click/tap matching colored nodes",
    shape: "match",
  },
];

const Starfield: React.FC = () => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 9000], [0, -180]);
  return (
    <svg
      width="1280"
      height="720"
      style={{ position: "absolute", inset: 0, opacity: 0.55 }}
    >
      {Array.from({ length: 48 }).map((_, i) => {
        const x = ((i * 197 + 43) % 1280);
        const y = ((i * 113 + 71) % 720);
        const r = (i % 3) * 0.7 + 0.8;
        const o = 0.25 + ((i * 17) % 60) / 100;
        return (
          <circle
            key={i}
            cx={((x + drift * (0.2 + (i % 4) * 0.15)) % 1280 + 1280) % 1280}
            cy={y}
            r={r}
            fill={i % 7 === 0 ? TEAL : i % 11 === 0 ? GOLD : INK}
            opacity={o}
          />
        );
      })}
    </svg>
  );
};

const HudChrome: React.FC<{ chapter: string; totalFrames: number }> = ({
  chapter,
  totalFrames,
}) => {
  const frame = useCurrentFrame();
  const pct = Math.min(100, (frame / totalFrames) * 100);
  const secs = Math.floor(frame / 30);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        padding: "16px 40px 20px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        background: "linear-gradient(180deg, transparent, rgba(6,7,13,.88))",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: "'Space Mono', ui-monospace, monospace",
          fontSize: 14,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: DIM,
        }}
      >
        <span>
          ESCAPE VELOCITY · <strong style={{ color: TEAL }}>{chapter}</strong>
        </span>
        <span>{mm}:{ss} / 05:00</span>
      </div>
      <div
        style={{
          height: 4,
          width: "100%",
          borderRadius: 99,
          background: "rgba(255,255,255,0.12)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${EMBER}, ${TEAL})`,
          }}
        />
      </div>
    </div>
  );
};

const Act1Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reveal = spring({ frame, fps, config: { damping: 18 } });
  const ringRot = interpolate(frame, [0, 750], [0, 45]);

  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 80px" }}>
      <div
        style={{
          position: "absolute",
          right: 90,
          top: 130,
          width: 420,
          height: 420,
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 35% 32%, #6ec8ff 0%, #2b6fb8 55%, #0f1c3a 100%)",
          boxShadow: "0 0 110px rgba(70,227,200,0.22)",
          scale: interpolate(reveal, [0, 1], [0.82, 1]),
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: -44,
            borderRadius: "50%",
            border: "10px solid rgba(70,227,200,0.34)",
            rotate: `${ringRot}deg`,
          }}
        />
      </div>

      <div style={{ maxWidth: 680, zIndex: 2 }}>
        <div
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 16,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: TEAL,
            marginBottom: 18,
            opacity: interpolate(frame, [0, 25], [0, 1], { extrapolateRight: "clamp" }),
          }}
        >
          BCSS GAME JAM 2026 · OFFICIAL 5-MINUTE DEEP DIVE
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: 92,
            lineHeight: 0.96,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: INK,
            opacity: interpolate(frame, [8, 40], [0, 1], { extrapolateRight: "clamp" }),
            translate: `0px ${interpolate(frame, [8, 40], [24, 0], {
              extrapolateRight: "clamp",
              easing: Easing.bezier(0.16, 1, 0.3, 1),
            })}px`,
          }}
        >
          Escape <span style={{ color: EMBER }}>Velocity</span>
        </h1>
        <p
          style={{
            marginTop: 26,
            fontSize: 26,
            lineHeight: 1.45,
            color: DIM,
            opacity: interpolate(frame, [30, 70], [0, 1], { extrapolateRight: "clamp" }),
          }}
        >
          A deterministic 120 Hz gravity-slingshot puzzle campaign paired with 10 playable 3D &amp; classic Space Arcade modes—running 100% offline in a single self-contained web bundle.
        </p>

        <div
          style={{
            display: "flex",
            gap: 18,
            marginTop: 36,
            opacity: interpolate(frame, [80, 120], [0, 1], { extrapolateRight: "clamp" }),
          }}
        >
          {[
            ["20", "Hand-Crafted Sectors"],
            ["10", "Space Arcade Modes"],
            ["120 Hz", "Deterministic Physics"],
            ["0", "External Trackers"],
          ].map(([val, lbl]) => (
            <div
              key={lbl}
              style={{
                padding: "16px 22px",
                borderRadius: 16,
                border: "1px solid rgba(255,255,255,0.14)",
                background: "rgba(18,22,38,0.8)",
              }}
            >
              <div style={{ fontSize: 30, fontWeight: 800, color: TEAL }}>{val}</div>
              <div style={{ fontSize: 13, color: DIM, marginTop: 4 }}>{lbl}</div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Act2CorePhysics: React.FC = () => {
  const frame = useCurrentFrame();
  const step = Math.floor(frame / 300); // 4 sub-beats across 1200 frames (40s)
  const beats = [
    {
      kicker: "01 · AIM & SLINGSHOT",
      title: "Drag Back. Read the Future.",
      body: "Pull back from your stranded probe to set launch angle and velocity. The 120 Hz simulator projects a live dotted trajectory around every planet, sun, and black hole before you release.",
      badge: "Trajectory Assist: Long / Short / Off",
    },
    {
      kicker: "02 · TIME DILATION",
      title: "Slow Time to 0.18x Precision",
      body: "Hold Space at any moment to enter tactical slow-motion—ideal for threading moving moons or spinning windmills. Hold Shift or F to fast-forward long orbital arcs.",
      badge: "SPACE = 0.18x Slow-Mo · SHIFT / F = Fast-Forward",
    },
    {
      kicker: "03 · CHAIN LANDINGS & CORES",
      title: "Master Par & 3-Star Routes",
      body: "Touch down softly on intermediate planets to reset your launch vector, scoop up optional gold energy cores, and beat Par for a 3-star rating.",
      badge: "3 Stars = Under Par + Cores Collected",
    },
    {
      kicker: "04 · PROCEDURAL AUDIO & VISUALS",
      title: "Zero Static Bitmaps",
      body: "Every planet atmosphere, nebula cloud, particle wake, and ambient Web Audio chord is synthesized live at runtime—keeping the entire game under 171 KB.",
      badge: "Web Audio Synth + Canvas 3D Shaders",
    },
  ];
  const cur = beats[Math.min(3, step)];
  const localFrame = frame % 300;
  const arcX = interpolate(localFrame, [0, 300], [180, 1080]);
  const arcY = 470 - Math.sin((localFrame / 300) * Math.PI) * 190;

  return (
    <AbsoluteFill style={{ padding: "70px 80px", justifyContent: "space-between" }}>
      <div>
        <div
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 16,
            letterSpacing: "0.18em",
            color: EMBER,
            marginBottom: 14,
          }}
        >
          CORE GAMEPLAY MECHANICS · {cur.kicker}
        </div>
        <h2 style={{ margin: 0, fontSize: 60, fontWeight: 800, color: INK }}>{cur.title}</h2>
        <p style={{ marginTop: 18, fontSize: 25, lineHeight: 1.5, color: DIM, maxWidth: 960 }}>
          {cur.body}
        </p>
        <div
          style={{
            display: "inline-block",
            marginTop: 20,
            padding: "10px 18px",
            borderRadius: 99,
            border: `1px solid ${TEAL}`,
            color: TEAL,
            fontFamily: "'Space Mono', monospace",
            fontSize: 15,
          }}
        >
          {cur.badge}
        </div>
      </div>

      <svg width="1120" height="260" style={{ alignSelf: "center", marginBottom: 40 }}>
        <path
          d="M 180 210 Q 630 -40 1080 210"
          fill="none"
          stroke={TEAL}
          strokeWidth="3"
          strokeDasharray="10 10"
          opacity="0.55"
        />
        <circle cx="630" cy="145" r="44" fill="#2d74c4" stroke={BLUE} strokeWidth="3" />
        <circle cx="1080" cy="210" r="28" fill="none" stroke={TEAL} strokeWidth="5" />
        <circle cx={arcX} cy={arcY - 260} r="12" fill={EMBER} />
      </svg>
    </AbsoluteFill>
  );
};

const SectorScene: React.FC<(typeof SECTORS)[number]> = ({
  name,
  levels,
  subtitle,
  accent,
  tip,
  controls,
  mechanic,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18 } });
  const t = interpolate(frame, [0, 450], [0, 1], { extrapolateRight: "clamp" });
  const probeX = interpolate(t, [0, 0.5, 1], [140, 560, 980]);
  const probeY =
    mechanic === "repel"
      ? interpolate(t, [0, 0.5, 1], [230, 80, 190])
      : interpolate(t, [0, 0.5, 1], [230, 95, 175]);

  return (
    <AbsoluteFill style={{ padding: "64px 80px" }}>
      <div
        style={{
          fontFamily: "'Space Mono', monospace",
          fontSize: 16,
          letterSpacing: "0.2em",
          color: accent,
          textTransform: "uppercase",
        }}
      >
        CAMPAIGN SECTOR · {levels}
      </div>
      <h2
        style={{
          margin: "10px 0 8px",
          fontSize: 68,
          fontWeight: 800,
          color: INK,
          scale: interpolate(enter, [0, 1], [0.95, 1]),
        }}
      >
        {name} — <span style={{ color: accent }}>{subtitle}</span>
      </h2>
      <p style={{ fontSize: 24, lineHeight: 1.48, color: DIM, maxWidth: 980 }}>{tip}</p>

      <div
        style={{
          marginTop: 26,
          borderRadius: 24,
          border: "1px solid rgba(255,255,255,0.12)",
          background: "rgba(10,13,24,0.85)",
          padding: 24,
          position: "relative",
        }}
      >
        <svg width="1080" height="260">
          <path
            d="M 140 230 Q 560 10 980 175"
            fill="none"
            stroke={accent}
            strokeWidth="3"
            strokeDasharray="8 8"
            opacity="0.5"
          />
          <circle cx="140" cy="230" r="24" fill="#3a7bd5" />
          <circle
            cx="560"
            cy="150"
            r={mechanic === "hole" ? 36 : 42}
            fill={mechanic === "hole" ? "#050509" : accent}
            stroke={accent}
            strokeWidth="4"
            opacity="0.88"
          />
          {mechanic === "windmill" && (
            <g transform={`translate(760 150) rotate(${frame * 3})`}>
              <rect x="-65" y="-5" width="130" height="10" rx="5" fill={EMBER} />
              <rect x="-5" y="-65" width="10" height="130" rx="5" fill={EMBER} />
            </g>
          )}
          <circle cx="980" cy="175" r="26" fill="none" stroke={TEAL} strokeWidth="5" />
          <circle cx={probeX} cy={probeY} r="11" fill={INK} />
        </svg>
        <div
          style={{
            marginTop: 12,
            fontFamily: "'Space Mono', monospace",
            fontSize: 15,
            color: accent,
          }}
        >
          {controls}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Act4SpecialModes: React.FC = () => {
  const frame = useCurrentFrame();
  const cards = [
    {
      title: "Gauntlet Run",
      tag: "ENDURANCE MODE",
      color: EMBER,
      desc: "Chain sectors back-to-back in a single continuous survival run with cumulative launch efficiency tracking.",
    },
    {
      title: "Daily Sector",
      tag: "SEEDED CHALLENGE",
      color: TEAL,
      desc: "A deterministic date-seeded planetary system generated fresh every day—identical layout for every pilot worldwide.",
    },
    {
      title: "Gravity Sandbox",
      tag: "CREATIVE LAB",
      color: GOLD,
      desc: "Spawn custom rocks, suns, black holes, and teal repulsors anywhere on canvas, then test orbital dynamics with new seeds.",
    },
  ];
  return (
    <AbsoluteFill style={{ padding: "70px 80px" }}>
      <div
        style={{
          fontFamily: "'Space Mono', monospace",
          fontSize: 16,
          letterSpacing: "0.2em",
          color: TEAL,
        }}
      >
        CAMPAIGN VARIATIONS &amp; SANDBOX
      </div>
      <h2 style={{ margin: "10px 0 32px", fontSize: 58, fontWeight: 800, color: INK }}>
        Three Ways Beyond the Main Campaign
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 26 }}>
        {cards.map((c, idx) => {
          const delay = idx * 45;
          const op = interpolate(frame, [delay, delay + 35], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <div
              key={c.title}
              style={{
                padding: 30,
                borderRadius: 22,
                border: `1px solid ${c.color}`,
                background: "rgba(15,19,34,0.9)",
                opacity: op,
                translate: `0px ${interpolate(op, [0, 1], [24, 0])}px`,
              }}
            >
              <div
                style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 13,
                  letterSpacing: "0.16em",
                  color: c.color,
                }}
              >
                {c.tag}
              </div>
              <h3 style={{ margin: "14px 0 12px", fontSize: 32, color: INK }}>{c.title}</h3>
              <p style={{ fontSize: 20, lineHeight: 1.5, color: DIM }}>{c.desc}</p>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const ArcadeSlide: React.FC<(typeof ARCADE_MODES)[number] & { index: number }> = ({
  title,
  cat,
  accent,
  desc,
  ctrl,
  index,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 16 } });
  const pulse = 1 + Math.sin(frame * 0.14) * 0.06;

  return (
    <AbsoluteFill style={{ padding: "70px 80px", justifyContent: "center" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 48, alignItems: "center" }}>
        <div>
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 15,
              letterSpacing: "0.2em",
              color: accent,
              textTransform: "uppercase",
            }}
          >
            SPACE ARCADE {String(index + 1).padStart(2, "0")} / 10 · {cat}
          </div>
          <h2
            style={{
              margin: "12px 0 18px",
              fontSize: 64,
              fontWeight: 800,
              color: INK,
              scale: interpolate(s, [0, 1], [0.94, 1]),
            }}
          >
            {title}
          </h2>
          <p style={{ fontSize: 24, lineHeight: 1.5, color: DIM }}>{desc}</p>
          <div
            style={{
              marginTop: 26,
              padding: "12px 20px",
              borderRadius: 12,
              border: "1px solid rgba(255,255,255,0.14)",
              background: "rgba(18,22,38,0.85)",
              fontFamily: "'Space Mono', monospace",
              fontSize: 15,
              color: accent,
            }}
          >
            {ctrl}
          </div>
        </div>

        <div
          style={{
            height: 360,
            borderRadius: 24,
            border: `1px solid ${accent}`,
            background: "radial-gradient(circle at 50% 50%, rgba(70,227,200,0.12), rgba(10,12,22,0.95))",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width="260" height="260" style={{ scale: pulse }}>
            <circle cx="130" cy="130" r="88" fill="none" stroke={accent} strokeWidth="3" strokeDasharray="12 8" />
            <circle cx="130" cy="130" r="46" fill="none" stroke={INK} strokeWidth="2" opacity="0.5" />
            <polygon points="130,86 154,154 130,140 106,154" fill={accent} />
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Act6Closing: React.FC = () => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [0, 45], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: "0 100px" }}>
      <div style={{ opacity: op }}>
        <div
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 16,
            letterSpacing: "0.22em",
            color: TEAL,
            marginBottom: 16,
          }}
        >
          VERIFIED ARCHITECTURE · 20 / 20 SOLVER PROVEN
        </div>
        <h2 style={{ margin: 0, fontSize: 72, fontWeight: 800, color: INK }}>
          Play <span style={{ color: EMBER }}>Escape Velocity</span> Today
        </h2>
        <p style={{ marginTop: 22, fontSize: 25, color: DIM, maxWidth: 840, lineHeight: 1.5 }}>
          Built by Safin Studio (@Safin313-REBORN) for BCSS Game Jam 2026. Zero external trackers, offline-ready, local JSON save backups, and 11 complete game modes in one fast bundle.
        </p>
        <div
          style={{
            marginTop: 34,
            display: "inline-block",
            padding: "16px 34px",
            borderRadius: 99,
            background: EMBER,
            color: "#090a12",
            fontWeight: 800,
            fontSize: 22,
          }}
        >
          safin313-reborn.github.io/Escape-velocity-game
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const GameShowcase5Min: React.FC = () => {
  const { durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();

  const chapter =
    frame < 750
      ? "01 · TITLE & PREMISE"
      : frame < 1950
      ? "02 · CORE SLINGSHOT PHYSICS"
      : frame < 4650
      ? "03 · 6 CAMPAIGN SECTORS"
      : frame < 5550
      ? "04 · GAUNTLET, DAILY & SANDBOX"
      : frame < 7950
      ? "05 · 10 SPACE ARCADE MODES"
      : "06 · ARCHITECTURE & PLAY NOW";

  return (
    <AbsoluteFill
      style={{
        background: BG,
        fontFamily: "'Space Grotesk', system-ui, -apple-system, sans-serif",
        color: INK,
        overflow: "hidden",
      }}
    >
      <Starfield />
      <Series>
        <Series.Sequence durationInFrames={750}>
          <Act1Intro />
        </Series.Sequence>
        <Series.Sequence durationInFrames={1200}>
          <Act2CorePhysics />
        </Series.Sequence>
        {SECTORS.map((sec) => (
          <Series.Sequence key={sec.name} durationInFrames={450}>
            <SectorScene {...sec} />
          </Series.Sequence>
        ))}
        <Series.Sequence durationInFrames={900}>
          <Act4SpecialModes />
        </Series.Sequence>
        {ARCADE_MODES.map((mode, idx) => (
          <Series.Sequence key={mode.title} durationInFrames={240}>
            <ArcadeSlide {...mode} index={idx} />
          </Series.Sequence>
        ))}
        <Series.Sequence durationInFrames={1050}>
          <Act6Closing />
        </Series.Sequence>
      </Series>
      <HudChrome chapter={chapter} totalFrames={durationInFrames} />
    </AbsoluteFill>
  );
};
