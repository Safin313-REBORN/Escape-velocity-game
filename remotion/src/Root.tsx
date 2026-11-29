import { Composition } from "remotion";
import { SectorGuide, SectorProps } from "./SectorGuide";
import { GameShowcase5Min } from "./GameShowcase5Min";

const SECTORS: Array<{ id: string } & SectorProps> = [
  { id: "cradle", sector: "Cradle", levels: "01–03", tip: "Drag back · Sling around gravity · Avoid suns", accent: "#46e3c8", mechanic: "gravity" },
  { id: "drift", sector: "Drift", levels: "04–06", tip: "Thread mine gaps · Bounce off teal repulsors", accent: "#78b4ff", mechanic: "repel" },
  { id: "deep", sector: "Deep", levels: "07–09", tip: "Curve past black holes · Time rotating rings", accent: "#b87aff", mechanic: "hole" },
  { id: "beyond", sector: "Beyond", levels: "10", tip: "Chain moving moons · Thread the exit ring", accent: "#f0b84b", mechanic: "orbit" },
  { id: "rift", sector: "Rift", levels: "11–15", tip: "Enter blue portal · Exit orange with full speed", accent: "#46e3c8", mechanic: "portal" },
  { id: "void", sector: "Void", levels: "16–20", tip: "Hold Space for slow-mo · Dodge spinning mills", accent: "#ff5b2e", mechanic: "windmill" },
];

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {SECTORS.map((s) => (
        <Composition
          key={s.id}
          id={s.id}
          component={SectorGuide}
          durationInFrames={105}
          fps={30}
          width={640}
          height={360}
          defaultProps={{
            sector: s.sector,
            levels: s.levels,
            tip: s.tip,
            accent: s.accent,
            mechanic: s.mechanic,
          }}
        />
      ))}
      <Composition
        id="escape-velocity-5min"
        component={GameShowcase5Min}
        durationInFrames={9000}
        fps={30}
        width={1280}
        height={720}
      />
    </>
  );
};
