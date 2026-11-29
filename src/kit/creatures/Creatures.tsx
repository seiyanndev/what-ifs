import { random, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Part, Sphere } from "../characters/Costume";

// ---------------------------------------------------------------------------
// Creatures: toy dinosaurs + a small early mammal, in the same figurine style (toon, ink, 3D eyes).
// Everything is a pure function of the frame. Poses blend: pass `pose`, `prevPose`, `mix` (0..1) and
// `t` (seconds since the pose started). Dinosaurs face +X (side profile); the mammal faces +Z (camera).
// ---------------------------------------------------------------------------

type V3 = [number, number, number];
export type CreaturePose = "idle" | "lookUp" | "stare" | "roar" | "walk" | "useStick" | "hide" | "worried" | "scared" | "sniff" | "happy";
export const CREATURE_POSES: CreaturePose[] = ["idle", "lookUp", "stare", "roar", "walk", "useStick", "hide", "worried", "scared", "sniff", "happy"];

type P = { pitch: number; yaw: number; jaw: number; lookY: number; lid: number; worried: number; tail: number; bob: number; crouch: number; arm: number; tremble: number; walk: number; ears: number };
const ZERO: P = { pitch: 0, yaw: 0, jaw: 0, lookY: 0, lid: 0, worried: 0, tail: 1, bob: 1, crouch: 0, arm: 0, tremble: 0, walk: 0, ears: 0 };
const POSES: Record<CreaturePose, Partial<P>> = {
  idle: {},
  lookUp: { pitch: 0.6, lookY: 0.9, worried: 0.7, tail: 0.4, lid: -0.15 },
  stare: { yaw: 1, lid: 0.22, tail: 0.6, bob: 0.5 },
  roar: { pitch: 0.3, jaw: 1, tail: 1.6, lid: 0.3 },
  walk: { walk: 1, tail: 1.3 },
  useStick: { arm: 1, pitch: -0.3, lookY: -0.7, tail: 0.7 },
  hide: { crouch: 1, tremble: 1, worried: 1, lookY: 0.2, tail: 0.15, ears: -1, lid: -0.25 },
  worried: { worried: 1, lookY: 0.75, pitch: 0.45, tremble: 0.35, lid: -0.1, ears: -0.4 },
  scared: { worried: 1, jaw: 0.45, lid: -0.35, tremble: 0.8, crouch: 0.4, ears: -1 },
  sniff: { pitch: 0.15, tail: 0.8, ears: 0.4 },
  happy: { lid: 0.35, jaw: 0.35, tail: 1.8, bob: 1.6, ears: 0.6 },
};
const poseParams = (pose: CreaturePose = "idle", prev: CreaturePose | undefined, mix = 1): P => {
  const a = { ...ZERO, ...POSES[prev ?? pose] };
  const b = { ...ZERO, ...POSES[pose] };
  const m = Math.max(0, Math.min(1, mix));
  const e = m * m * (3 - 2 * m);
  return Object.fromEntries(Object.keys(ZERO).map((k) => [k, a[k as keyof P] + (b[k as keyof P] - a[k as keyof P]) * e])) as P;
};

const blinkAt = (frame: number, seed: string) => {
  const period = 95 + Math.floor(random(`${seed}-bp`) * 55);
  const f = (frame + Math.floor(random(`${seed}-bo`) * period)) % period;
  return f < 6 ? Math.sin((Math.PI * f) / 6) : 0;
};

/** A cartoon eye facing +Z in its own frame: white ball, pupil that looks around, an upper lid and a brow. */
const Eye: React.FC<{ r: number; position: V3; rotation?: V3; lookX?: number; lookY: number; lid: number; worried: number; side: number; skin: string; brow?: string }> = ({
  r,
  position,
  rotation = [0, 0, 0],
  lookX = 0,
  lookY,
  lid,
  worried,
  side,
  skin,
  brow = "#3a2a2a",
}) => {
  const close = Math.max(0, Math.min(1, lid));
  const theta = Math.PI * Math.max(0.02, 0.16 + 0.84 * close + Math.min(0, lid) * 0.5);
  // pupil sits ON the eyeball surface wherever it looks
  const ox = lookX * r * 0.34;
  const oy = lookY * r * 0.36;
  const pz = Math.sqrt(Math.max(0, r * r - ox * ox - oy * oy));
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <sphereGeometry args={[r, 18, 14]} />
        <meshBasicMaterial color="#fbf8f2" />
      </mesh>
      <mesh position={[ox, oy, pz * 0.9]} scale={[1, 1.1, 0.4]}>
        <sphereGeometry args={[r * 0.48, 14, 10]} />
        <meshBasicMaterial color="#1d1420" />
      </mesh>
      <mesh position={[ox + r * 0.13, oy + r * 0.16, pz * 0.9 + r * 0.18]}>
        <sphereGeometry args={[r * 0.12, 8, 6]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* upper lid: a cap from the top pole down */}
      <mesh scale={1.07}>
        <sphereGeometry args={[r, 18, 10, 0, Math.PI * 2, 0, theta]} />
        <meshBasicMaterial color={skin} side={THREE.DoubleSide} />
      </mesh>
      {/* brow: inner end (toward the snout/centre) lifts when worried */}
      <mesh position={[0, r * 1.18 + worried * r * 0.12, r * 0.25]} rotation={[0, 0, Math.PI / 2 + side * (0.08 + worried * 0.45)]}>
        <capsuleGeometry args={[r * 0.13, r * 0.9, 4, 8]} />
        <meshBasicMaterial color={brow} />
      </mesh>
    </group>
  );
};

/** Yaw (radians, about local Y) that turns a +X-facing head toward the camera (world +Z) for a body rotated by `rot`. */
const yawToCamera = (rot: number) => Math.atan2(-Math.cos(rot), -Math.sin(rot));

export type DinoSpecies = "trex" | "raptor" | "sauropod";
export type CreatureProps = {
  position?: V3;
  rotation?: number;
  scale?: number;
  pose?: CreaturePose;
  prevPose?: CreaturePose;
  mix?: number;
  /** Seconds since the current pose started. */
  t?: number;
  /** Seconds spent walking so far (root travel along the facing direction). */
  walkT?: number;
  color?: string;
  seed?: string;
};

const SPECIES: Record<DinoSpecies, { color: string; belly: string; accent: string }> = {
  trex: { color: "#6fae5a", belly: "#d9e8a8", accent: "#e8a03a" },
  raptor: { color: "#c9874a", belly: "#f1dcb2", accent: "#2aa19a" },
  sauropod: { color: "#7fa8c9", belly: "#dfe9f2", accent: "#e8a03a" },
};

/** Toy dinosaur. `species`: trex (big biped, big head), raptor (small, feathered, clever hands; holds a stick in `useStick`), sauropod (long neck, four legs). */
export const Dinosaur: React.FC<CreatureProps & { species?: DinoSpecies }> = ({ position = [0, 0, 0], rotation = 0, scale = 1, pose = "idle", prevPose, mix = 1, t = 0, walkT = 0, color, species = "trex", seed = "dino" }) => {
  const frame = useCurrentFrame();
  const p = poseParams(pose, prevPose, mix);
  const sp = SPECIES[species];
  const skin = color ?? sp.color;
  const s = frame / 30;
  const ph = random(`${seed}-ph`) * 6;
  const breathe = Math.sin(s * 2.2 + ph) * 0.02 * p.bob;
  const stride = p.walk ? Math.sin(s * 7 + ph) : 0;
  const travel = walkT * (species === "sauropod" ? 0.35 : species === "raptor" ? 0.9 : 0.55);
  const tailSway = Math.sin(s * 2.4 + ph) * 0.18 * p.tail;
  const tremble = Math.sin(frame * 2.1) * 0.015 * p.tremble;
  const yawTarget = p.yaw * yawToCamera(rotation);
  const blink = blinkAt(frame, seed);
  const lid = Math.max(p.lid, blink);
  const roarJaw = pose === "roar" ? Math.min(1, t * 4) * (0.85 + 0.15 * Math.sin(s * 30)) : 1;
  const jaw = p.jaw * roarJaw;
  const stickTap = p.arm * (0.5 + 0.5 * Math.sin(s * 5.5 + ph));

  // ---- proportions per species ----
  const isRaptor = species === "raptor";
  const isSauro = species === "sauropod";
  const hip = isSauro ? 1.0 : isRaptor ? 0.72 : 1.05;
  const bodyS: V3 = isSauro ? [1.35, 0.78, 0.8] : isRaptor ? [0.62, 0.36, 0.34] : [0.95, 0.68, 0.6];
  const headS: V3 = isSauro ? [0.36, 0.22, 0.24] : isRaptor ? [0.36, 0.2, 0.22] : [0.6, 0.36, 0.4];
  const neckBase: V3 = isSauro ? [1.05, hip + 0.45, 0] : isRaptor ? [0.5, hip + 0.18, 0] : [0.7, hip + 0.55, 0];
  const neckLen = isSauro ? 1.7 : isRaptor ? 0.42 : 0.38;
  const neckTilt = (isSauro ? -0.55 : isRaptor ? -0.75 : -0.85) - p.pitch * 0.25;
  const eyeR = isSauro ? 0.11 : isRaptor ? 0.1 : 0.15;
  const crouch = p.crouch * 0.25;

  const legs: [number, number][] = isSauro
    ? [
        [0.75, 0.42],
        [0.75, -0.42],
        [-0.65, 0.42],
        [-0.65, -0.42],
      ]
    : [
        [0, 0.26 * (isRaptor ? 0.7 : 1)],
        [0, -0.26 * (isRaptor ? 0.7 : 1)],
      ];
  const legH = hip - 0.05 - crouch;

  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <group position={[travel + tremble, 0, 0]}>
        {/* legs */}
        {legs.map(([x, z], i) => {
          const swing = stride * (i % 2 ? -1 : 1) * 0.5;
          return (
            <group key={i} position={[x, legH, z]} rotation={[0, 0, swing]}>
              <Part geo={<capsuleGeometry args={[isSauro ? 0.2 : isRaptor ? 0.09 : 0.16, legH * 0.62, 6, 12]} />} position={[0, -legH * 0.45, 0]} color={skin} ink="character" />
              <Part geo={Sphere(14)} position={[isSauro ? 0.04 : 0.12, -legH + 0.06, 0]} scale={isSauro ? [0.26, 0.12, 0.24] : isRaptor ? [0.2, 0.06, 0.1] : [0.3, 0.1, 0.17]} color={skin} ink="character" />
            </group>
          );
        })}
        {/* body + belly */}
        <group position={[0, hip + 0.12 + breathe - crouch, 0]} rotation={[0, 0, isSauro ? 0 : 0.18 - p.crouch * 0.12]} scale={[1, 1 + breathe, 1]}>
          <Part geo={Sphere(26)} scale={bodyS} color={skin} ink="character" />
          <Part geo={Sphere(20)} position={[0.12, -bodyS[1] * 0.35, 0]} scale={[bodyS[0] * 0.72, bodyS[1] * 0.55, bodyS[2] * 0.88]} color={sp.belly} ink={false} />
          {/* back spikes / feathers */}
          {(isRaptor ? [-0.3, -0.12, 0.06] : [-0.45, -0.15, 0.15, 0.45].map((x) => x * (isSauro ? 1.3 : 1))).map((x, k) => (
            <Part key={k} geo={<coneGeometry args={[isRaptor ? 0.05 : 0.09, isRaptor ? 0.2 : 0.2, 8]} />} position={[x, bodyS[1] * 0.95 - Math.abs(x) * 0.15, 0]} rotation={[0, 0, isRaptor ? 0.5 : 0.15]} color={isRaptor ? sp.accent : sp.accent} ink={false} />
          ))}
        </group>
        {/* tail: three segments swaying */}
        <group position={[-bodyS[0] * 0.85, hip + 0.12 - crouch, 0]} rotation={[0, tailSway, isSauro ? 0.25 : 0.05 + p.crouch * 0.3]}>
          {[0, 1, 2].map((k) => (
            <group key={k} position={[-k * (isSauro ? 0.6 : isRaptor ? 0.32 : 0.45), -k * 0.04, 0]} rotation={[0, tailSway * 0.6 * k, 0]}>
              <Part geo={Sphere(16)} scale={[isSauro ? 0.45 : isRaptor ? 0.25 : 0.38, (isSauro ? 0.26 : isRaptor ? 0.12 : 0.22) * (1 - k * 0.27), (isSauro ? 0.24 : isRaptor ? 0.11 : 0.2) * (1 - k * 0.27)]} color={skin} ink="character" />
            </group>
          ))}
          {isRaptor ? <Part geo={<coneGeometry args={[0.08, 0.3, 8]} />} position={[-0.95, 0, 0]} rotation={[0, 0, Math.PI / 2]} color={sp.accent} ink={false} /> : null}
        </group>
        {/* arms (bipeds) */}
        {!isSauro
          ? [-1, 1].map((sd) => {
              const holding = isRaptor && sd === 1 && p.arm > 0.05;
              return (
                <group key={sd} position={[bodyS[0] * 0.55, hip + 0.18 - crouch, sd * bodyS[2] * 0.75]} rotation={[0, 0, -0.9 - (holding ? stickTap * 0.7 : 0) + (holding ? 0.4 : 0)]}>
                  <Part geo={<capsuleGeometry args={[isRaptor ? 0.045 : 0.06, isRaptor ? 0.28 : 0.2, 4, 8]} />} position={[0, -0.15, 0]} color={skin} ink="character" />
                  {holding ? (
                    <group position={[0.02, -0.33, 0]} rotation={[0, 0, 1.1]}>
                      <Part geo={<cylinderGeometry args={[0.025, 0.03, 1.1, 8]} />} position={[0, -0.35, 0]} color="#7a4d2e" ink="prop" />
                    </group>
                  ) : null}
                </group>
              );
            })
          : null}
        {/* neck + head */}
        <group position={[neckBase[0], neckBase[1] - crouch, 0]} rotation={[0, yawTarget * 0.35, 0]}>
          <group rotation={[0, 0, neckTilt + p.pitch * 0.25]}>
            <Part geo={<capsuleGeometry args={[isSauro ? 0.17 : isRaptor ? 0.08 : 0.2, neckLen, 6, 12]} />} position={[0, neckLen / 2, 0]} color={skin} ink="character" />
            <group position={[0, neckLen + 0.05, 0]} rotation={[0, 0, -neckTilt - (isSauro ? 0.9 : 0.25) + p.pitch * 0.75]}>
              <group rotation={[0, yawTarget * 0.65, 0]}>
                {/* skull */}
                <Part geo={Sphere(22)} position={[headS[0] * 0.55, 0.02, 0]} scale={headS} color={skin} ink="character" />
                {/* lower jaw hinged at the back */}
                <group position={[0, -headS[1] * 0.35, 0]} rotation={[0, 0, -jaw * 0.6]}>
                  <Part geo={Sphere(18)} position={[headS[0] * 0.6, -headS[1] * 0.22, 0]} scale={[headS[0] * 0.85, headS[1] * 0.38, headS[2] * 0.82]} color={sp.belly} ink="character" />
                  {jaw > 0.15 && !isSauro
                    ? [0.25, 0.5, 0.75].map((u) => (
                        <mesh key={u} position={[headS[0] * (0.25 + u), -headS[1] * 0.05, 0]} rotation={[0, 0, 0]}>
                          <coneGeometry args={[0.025, 0.07, 6]} />
                          <meshBasicMaterial color="#fffbea" />
                        </mesh>
                      ))
                    : null}
                </group>
                {jaw > 0.1 ? (
                  <mesh position={[headS[0] * 0.75, -headS[1] * 0.32, 0]} scale={[headS[0] * 0.6, headS[1] * 0.25 * jaw, headS[2] * 0.6]}>
                    <sphereGeometry args={[1, 14, 10]} />
                    <meshBasicMaterial color="#7a2a35" />
                  </mesh>
                ) : null}
                {/* nostril + smile line */}
                {[-1, 1].map((sd) => (
                  <mesh key={sd} position={[headS[0] * 1.42, headS[1] * 0.3, sd * headS[2] * 0.3]}>
                    <sphereGeometry args={[0.018, 6, 5]} />
                    <meshBasicMaterial color="#2b1b2b" />
                  </mesh>
                ))}
                {/* raptor crest feathers */}
                {isRaptor
                  ? [0, 1, 2].map((k) => <Part key={k} geo={<coneGeometry args={[0.035, 0.18, 6]} />} position={[0.05 - k * 0.07, headS[1] * 0.95, 0]} rotation={[0, 0, 0.6 + k * 0.15]} color={sp.accent} ink={false} />)
                  : null}
                {/* eyes: high on the head, angled forward so they read from the side and the front */}
                {[-1, 1].map((sd) => (
                  <Eye
                    key={sd}
                    r={eyeR}
                    position={[headS[0] * (isSauro ? 0.75 : 0.6), headS[1] * 0.5, sd * headS[2] * 0.82]}
                    rotation={[0, Math.PI / 2 - sd * 0.75, 0]}
                    lookY={p.lookY}
                    lookX={-sd * 0.85 * p.yaw}
                    lid={lid}
                    worried={p.worried}
                    side={-sd}
                    skin={skin}
                  />
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};

/** Small early mammal (shrew-like), facing the camera: big ears and eyes, twitchy nose, trembles when scared. */
export const Mammal: React.FC<CreatureProps> = ({ position = [0, 0, 0], rotation = 0, scale = 1, pose = "idle", prevPose, mix = 1, t = 0, color = "#9a6b4a", seed = "mammal" }) => {
  const frame = useCurrentFrame();
  const p = poseParams(pose, prevPose, mix);
  const s = frame / 30;
  const ph = random(`${seed}-ph`) * 6;
  const sniff = Math.sin(s * 14 + ph) * 0.03 * (pose === "sniff" || pose === "idle" ? 1 : 0.3);
  const tremble = Math.sin(frame * 2.3) * 0.012 * p.tremble;
  const crouch = p.crouch * 0.08;
  const blink = blinkAt(frame, seed);
  const lid = Math.max(p.lid, blink);
  const belly = "#e8d2b4";
  void t;
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <group position={[tremble, Math.sin(s * 3 + ph) * 0.006 * p.bob - crouch, 0]}>
        {/* body */}
        <Part geo={Sphere(22)} position={[0, 0.2, -0.05]} scale={[0.27, 0.22 - crouch * 0.6, 0.34]} color={color} ink="character" />
        <Part geo={Sphere(16)} position={[0, 0.15, 0.12]} scale={[0.18, 0.15, 0.14]} color={belly} ink={false} />
        {/* paws */}
        {[-1, 1].map((sd) => (
          <Part key={sd} geo={Sphere(10)} position={[sd * 0.11, 0.04, 0.18]} scale={[0.06, 0.04, 0.07]} color="#f0b8a8" ink={false} />
        ))}
        {/* tail */}
        <group position={[0, 0.12, -0.36]} rotation={[0.5 + Math.sin(s * 2 + ph) * 0.2 * p.tail, Math.sin(s * 1.7) * 0.4 * p.tail, 0]}>
          <Part geo={<capsuleGeometry args={[0.018, 0.32, 4, 6]} />} position={[0, 0, -0.16]} rotation={[Math.PI / 2, 0, 0]} color="#e8b0a0" ink={false} />
        </group>
        {/* head */}
        <group position={[0, 0.38 - crouch * 1.2, 0.16]} rotation={[-p.pitch * 0.7, 0, 0]}>
          <Part geo={Sphere(22)} scale={[0.19, 0.17, 0.18]} color={color} ink="character" />
          {/* snout + nose */}
          <Part geo={Sphere(14)} position={[0, -0.04, 0.15 + sniff]} scale={[0.09, 0.07, 0.1]} color={belly} ink={false} />
          <mesh position={[0, -0.025, 0.25 + sniff]}>
            <sphereGeometry args={[0.03, 10, 8]} />
            <meshBasicMaterial color="#e86a7a" />
          </mesh>
          {/* whiskers */}
          {[-1, 1].flatMap((sd) =>
            [-0.02, 0.015].map((dy) => (
              <mesh key={`${sd}${dy}`} position={[sd * 0.13, -0.04 + dy, 0.2 + sniff]} rotation={[0, 0, sd * dy * 6]}>
                <boxGeometry args={[0.16, 0.004, 0.004]} />
                <meshBasicMaterial color="#2b1b2b" />
              </mesh>
            )),
          )}
          {/* ears: perk up, flatten back when scared */}
          {[-1, 1].map((sd) => (
            <group key={sd} position={[sd * 0.13, 0.13, -0.02]} rotation={[-0.2 - p.ears * -0.0 + (p.ears < 0 ? p.ears * 0.9 : 0), 0, sd * (-0.45 - Math.max(0, p.ears) * 0.25)]}>
              <Part geo={Sphere(14)} position={[0, 0.07, 0]} scale={[0.08, 0.1, 0.025]} color={color} ink="character" />
              <Part geo={Sphere(12)} position={[0, 0.07, 0.012]} scale={[0.055, 0.075, 0.015]} color="#f0b8a8" ink={false} />
            </group>
          ))}
          {/* big eyes */}
          {[-1, 1].map((sd) => (
            <Eye key={sd} r={0.068} position={[sd * 0.085, 0.035, 0.15]} rotation={[0, sd * 0.3, 0]} lookY={p.lookY} lid={lid} worried={p.worried} side={-sd} skin={color} brow="#3a2418" />
          ))}
        </group>
      </group>
    </group>
  );
};
