import { AbsoluteFill } from "remotion";
import { Dinosaur, Mammal, type CreaturePose, type DinoSpecies } from "../kit/creatures";
import { OrbitCamera, Stage } from "../kit/look";

const FONT = { fontFamily: "Helvetica, Arial, sans-serif", fontWeight: 800, color: "#3a2a4a" } as const;
const ROWS: { species: DinoSpecies | "mammal"; poses: CreaturePose[] }[] = [
  { species: "trex", poses: ["idle", "lookUp", "roar", "stare"] },
  { species: "raptor", poses: ["idle", "useStick", "lookUp", "stare"] },
  { species: "sauropod", poses: ["idle", "lookUp", "stare", "happy"] },
  { species: "mammal", poses: ["idle", "hide", "worried", "scared"] },
];

/** Review sheet: every creature in its main poses (props: { frame } via the still's --frame). */
export const CreatureSheet: React.FC = () => {
  const sx = 4.2;
  const sy = 4.0;
  return (
    <Stage
      timeOfDay="day"
      background="radial-gradient(ellipse at 50% 40%, #fbf3e4 0%, #e9dcc6 100%)"
      shadowSize={14}
      overlay={
        <AbsoluteFill>
          <div style={{ ...FONT, position: "absolute", top: 18, width: "100%", textAlign: "center", fontSize: 44 }}>CREATURES</div>
          {ROWS.map((r, ri) =>
            r.poses.map((p, ci) => (
              <div key={`${ri}${ci}`} style={{ ...FONT, position: "absolute", left: `${12.5 + ci * 25}%`, top: `${8 + ri * 23.5}%`, transform: "translateX(-50%)", fontSize: 20 }}>
                {r.species.toUpperCase()} · {p}
              </div>
            )),
          )}
        </AbsoluteFill>
      }
    >
      <OrbitCamera target={[0, -0.3, 0]} distance={58} azimuth={0} elevation={6} fov={17} />
      {ROWS.map((r, ri) =>
        r.poses.map((p, ci) => {
          const pos: [number, number, number] = [(ci - 1.5) * sx, (1.5 - ri) * sy - 1.6, 0];
          return r.species === "mammal" ? (
            <Mammal key={`${ri}${ci}`} position={[pos[0], pos[1] + 0.3, pos[2]]} scale={4.5} pose={p} t={1} seed={`m${ci}`} />
          ) : (
            <Dinosaur key={`${ri}${ci}`} species={r.species} position={[pos[0] - 0.4, pos[1], pos[2]]} rotation={0.35} scale={r.species === "sauropod" ? 0.8 : r.species === "raptor" ? 1.5 : 1} pose={p} t={1} seed={`d${ri}${ci}`} />
          );
        }),
      )}
    </Stage>
  );
};
