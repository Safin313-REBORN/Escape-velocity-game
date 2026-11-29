import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export interface SectorProps {
  sector: string;
  levels: string;
  tip: string;
  accent: string;
  mechanic: "gravity" | "repel" | "hole" | "orbit" | "portal" | "windmill";
}

export const SectorGuide: React.FC<SectorProps> = ({ sector, levels, tip, accent, mechanic }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = interpolate(frame, [0, 104], [0, 1], { extrapolateRight: "clamp" });
  const titleIn = spring({ frame, fps, config: { damping: 16 } });

  // Probe trajectory along a curved cubic-like path
  const px = interpolate(progress, [0, 0.45, 1], [115, 320, 525]);
  const py =
    mechanic === "repel"
      ? interpolate(progress, [0, 0.45, 1], [250, 120, 210])
      : mechanic === "portal"
      ? progress < 0.48
        ? interpolate(progress, [0, 0.48], [240, 165])
        : interpolate(progress, [0.48, 1], [120, 210])
      : interpolate(progress, [0, 0.45, 1], [245, 110, 185]);

  const probeX =
    mechanic === "portal"
      ? progress < 0.48
        ? interpolate(progress, [0, 0.48], [115, 250])
        : interpolate(progress, [0.48, 1], [390, 525])
      : px;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #06070d 0%, #0c0b14 100%)",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: "#f1eadb",
        overflow: "hidden",
      }}
    >
      {/* Subtle sector nebula glow */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          background: `radial-gradient(circle at 65% 45%, ${accent}22, transparent 58%)`,
        }}
      />

      {/* SVG Scene */}
      <svg width={640} height={360} style={{ position: "absolute", inset: 0 }}>
        {/* Trajectory dotted arc */}
        {mechanic !== "portal" ? (
          <path
            d={
              mechanic === "repel"
                ? "M 115 250 Q 320 90 525 210"
                : "M 115 245 Q 320 80 525 185"
            }
            fill="none"
            stroke="rgba(241,234,219,0.28)"
            strokeWidth={2.5}
            strokeDasharray="4 8"
          />
        ) : (
          <>
            <line x1={115} y1={240} x2={250} y2={165} stroke="rgba(120,180,255,0.45)" strokeWidth={2.5} strokeDasharray="4 8" />
            <line x1={390} y1={120} x2={525} y2={210} stroke="rgba(255,140,60,0.45)" strokeWidth={2.5} strokeDasharray="4 8" />
          </>
        )}

        {/* Start Planet */}
        <defs>
          <radialGradient id="startP" cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#85d4ea" />
            <stop offset="60%" stopColor="#2b5c8c" />
            <stop offset="100%" stopColor="#091424" />
          </radialGradient>
        </defs>
        <circle cx={100} cy={255} r={34} fill="url(#startP)" />

        {/* Center Mechanic Visual */}
        {mechanic === "gravity" && (
          <g>
            <circle cx={320} cy={205} r={42} fill="#cb5a3d" opacity={0.9} />
            <ellipse cx={320} cy={205} rx={72} ry={18} fill="none" stroke="rgba(255,184,114,0.45)" strokeWidth={4} transform="rotate(-15 320 205)" />
          </g>
        )}
        {mechanic === "repel" && (
          <g>
            <circle cx={320} cy={120} r={26} fill="#2a303b" stroke="#46e3c8" strokeWidth={2.5} />
            <circle cx={320} cy={120} r={26 + ((frame * 1.4) % 34)} fill="none" stroke="#46e3c8" strokeWidth={1.5} opacity={0.5} />
          </g>
        )}
        {mechanic === "hole" && (
          <g transform="translate(320, 190) rotate(-15)">
            <ellipse cx={0} cy={0} rx={58} ry={17} fill="none" stroke="#ff9a4a" strokeWidth={2.5} opacity={0.7} />
            <ellipse cx={0} cy={0} rx={44} ry={12} fill="none" stroke="#ffd6a0" strokeWidth={2} opacity={0.85} />
            <circle cx={0} cy={0} r={20} fill="#000" stroke="#ffd6a0" strokeWidth={1.5} />
          </g>
        )}
        {mechanic === "orbit" && (
          <g>
            <circle cx={320} cy={185} r={22} fill="#000" stroke="#ff9a4a" strokeWidth={2} />
            <ellipse cx={320} cy={185} rx={95} ry={58} fill="none" stroke="rgba(241,234,219,0.2)" strokeDasharray="3 7" />
            <circle cx={320 + Math.cos(frame * 0.08) * 95} cy={185 + Math.sin(frame * 0.08) * 58} r={14} fill="#c4e5f1" />
          </g>
        )}
        {mechanic === "portal" && (
          <g>
            <line x1={320} y1={40} x2={320} y2={320} stroke="#ff5b2e" strokeWidth={3} strokeDasharray="6 10" opacity={0.7} />
            <circle cx={250} cy={165} r={22} fill="#04050a" stroke="#78b4ff" strokeWidth={3} />
            <circle cx={390} cy={120} r={22} fill="#04050a" stroke="#ff8c3c" strokeWidth={3} />
          </g>
        )}
        {mechanic === "windmill" && (
          <g transform={`translate(320, 185) rotate(${frame * 2.5})`}>
            {[0, 120, 240].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <circle cx={42} cy={0} r={8} fill="#ff5b2e" />
                <circle cx={72} cy={0} r={8} fill="#ff5b2e" />
              </g>
            ))}
          </g>
        )}

        {/* Exit Wormhole */}
        <g transform={`translate(525, 195) rotate(${frame * 3})`}>
          <circle cx={0} cy={0} r={26} fill="none" stroke="#46e3c8" strokeWidth={2.5} strokeDasharray="8 6" />
          <circle cx={0} cy={0} r={14} fill="#46e3c8" opacity={0.35} />
          <circle cx={0} cy={0} r={6} fill="#f1eadb" />
        </g>

        {/* Animated Probe */}
        <g transform={`translate(${probeX}, ${py})`}>
          <circle cx={0} cy={0} r={9} fill="#f1eadb" />
          <circle cx={-4} cy={0} r={4} fill="#ff5b2e" />
        </g>
      </svg>

      {/* Top Left Label */}
      <div
        style={{
          position: "absolute",
          top: 22,
          left: 26,
          transform: `translateY(${(1 - titleIn) * 14}px)`,
          opacity: titleIn,
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.22em", color: accent, textTransform: "uppercase" }}>
          SECTOR {sector} · LEVELS {levels}
        </div>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", marginTop: 2 }}>{sector}</div>
      </div>

      {/* Bottom Tip Pill */}
      <div
        style={{
          position: "absolute",
          bottom: 20,
          left: "50%",
          transform: "translateX(-50%)",
          padding: "8px 18px",
          borderRadius: 999,
          background: "rgba(14,15,24,0.84)",
          border: "1px solid rgba(241,234,219,0.18)",
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        {tip}
      </div>
    </AbsoluteFill>
  );
};
