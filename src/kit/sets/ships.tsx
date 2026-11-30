import { random, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { Part, Sphere } from "../characters/Costume";
import { SKIN_TONES, extruded, lathe, roundedBox, ToonMaterial } from "../look";
import { useSet } from "./context";

// ---------------------------------------------------------------------------
// Ships & sea pieces for open-ocean scenes. Bows point to +X. Motion is driven by `sceneT`
// (seconds since the scene started, passed by SceneView), so everything stays deterministic.
// ---------------------------------------------------------------------------

type V3 = [number, number, number];
type At = { position?: V3; rotation?: number; scale?: number };

const smooth = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/** Integrate a path that runs straight along +X, then yaws by `turn` degrees over `turnDur` s from `turnAt`. */
const travelPath = (t: number, speed: number, turnAt: number, turn: number, turnDur: number, stopAt: number) => {
  let x = 0;
  let z = 0;
  let yaw = 0;
  const dt = 1 / 30;
  for (let s = 0; s < t; s += dt) {
    yaw = ((turn * Math.PI) / 180) * smooth((s - turnAt) / turnDur);
    const v = s > stopAt ? Math.max(0, speed * (1 - (s - stopAt) * 1.6)) : speed;
    x += Math.cos(yaw) * v * dt;
    z -= Math.sin(yaw) * v * dt;
  }
  return { x, z, yaw };
};

/**
 * Early-1900s ocean liner (generic): black hull with a red waterline, white band and decks, four buff
 * funnels with black tops, two masts, lit portholes at night, lifeboats on the boat deck.
 * Driven by `sceneT`: `speed` (units/s), `turnAt`/`turn`/`turnDur` (swerve), `hitAt` (scrape jolt, slows),
 * `sinkFrom`/`sinkDur` (bow-down list and sink). About 7 units long.
 */
export const Liner: React.FC<
  At & { sceneT?: number; speed?: number; turnAt?: number; turn?: number; turnDur?: number; hitAt?: number; sinkFrom?: number; sinkDur?: number; funnels?: number; lifeboats?: number; hull?: string; funnel?: string; smoke?: boolean }
> = ({ position = [0, 0, 0], rotation = 0, scale = 1, sceneT = 0, speed = 0, turnAt = 999, turn = 0, turnDur = 1.6, hitAt = 999, sinkFrom = 999, sinkDur = 6, funnels = 4, lifeboats = 7, hull = "#23202b", funnel = "#d9a441", smoke = true }) => {
  const frame = useCurrentFrame();
  const { night } = useSet();
  const p = travelPath(sceneT, speed, turnAt, turn, turnDur, hitAt);
  const jolt = sceneT > hitAt ? Math.sin((sceneT - hitAt) * 38) * 0.04 * Math.exp(-(sceneT - hitAt) * 2.5) : 0;
  const sink = smooth((sceneT - sinkFrom) / sinkDur);
  const roll = Math.sin(frame * 0.05) * 0.012 + jolt;
  const pitch = Math.sin(frame * 0.04 + 1) * 0.008 - sink * 0.32;
  const L = 7;
  const win = night ? "#ffd27a" : "#2b2a35";
  const fx = Array.from({ length: funnels }, (_, i) => 1.6 - i * (3.2 / Math.max(1, funnels - 1)));
  const deck = 1.12;
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <group position={[p.x, -0.32 - sink * 1.5, p.z]} rotation={[roll, p.yaw, pitch]}>
        {/* hull: side profile extruded across the beam (raked bow, counter stern) */}
        <Part
          geometry={extruded("liner-hull", [[-3.35, 0.35], [-3.15, 0.0], [3.0, 0.0], [3.55, 1.0], [-3.45, 1.0]], 0.84, 0.04)}
          position={[0, 0, -0.42]}
          color={hull}
          ink="set"
        />
        <Part geometry={roundedBox(6.25, 0.2, 0.86, 0.04)} position={[-0.05, 0.1, 0]} color="#a8322d" ink={false} />
        <Part geometry={roundedBox(6.7, 0.14, 0.87, 0.04)} position={[0.05, 0.93, 0]} color="#f1ede2" ink={false} />
        {/* portholes on both sides */}
        {[-1, 1].flatMap((sd) =>
          Array.from({ length: 24 }, (_, i) => (
            <mesh key={`${sd}${i}`} position={[-2.9 + i * 0.25, 0.62, sd * 0.44]}>
              <sphereGeometry args={[0.032, 6, 5]} />
              <meshBasicMaterial color={win} />
            </mesh>
          )),
        )}
        {/* superstructure decks */}
        <Part geometry={roundedBox(4.7, 0.34, 0.74, 0.05)} position={[-0.2, deck - 0.02, 0]} color="#f1ede2" ink="set" />
        <Part geometry={roundedBox(3.9, 0.28, 0.64, 0.05)} position={[-0.25, deck + 0.29, 0]} color="#f6f2e8" ink="set" />
        <Part geometry={roundedBox(0.5, 0.36, 0.68, 0.05)} position={[2.05, deck + 0.34, 0]} color="#f6f2e8" ink="set" />
        {[-1, 1].flatMap((sd) =>
          Array.from({ length: 14 }, (_, i) => (
            <mesh key={`w${sd}${i}`} position={[-2.2 + i * 0.3, deck + 0.02, sd * 0.375]}>
              <boxGeometry args={[0.12, 0.08, 0.01]} />
              <meshBasicMaterial color={win} />
            </mesh>
          )),
        )}
        {/* lifeboats along the boat deck (fewer than needed — that's the point) */}
        {[-1, 1].flatMap((sd) =>
          Array.from({ length: lifeboats }, (_, i) => (
            <Part key={`lb${sd}${i}`} geometry={roundedBox(0.3, 0.1, 0.14, 0.04)} position={[-1.7 + i * (3.2 / Math.max(1, lifeboats - 1)), deck + 0.5, sd * 0.3]} color="#f8f6f0" ink={false} />
          )),
        )}
        {/* funnels: buff with black tops, raked back */}
        {fx.map((x, i) => (
          <group key={i} position={[x, deck + 0.42, 0]} rotation={[0, 0, 0.12]}>
            <Part geo={<cylinderGeometry args={[0.16, 0.18, 0.95, 18]} />} position={[0, 0.47, 0]} color={funnel} ink="set" />
            <Part geo={<cylinderGeometry args={[0.165, 0.165, 0.2, 18]} />} position={[0, 0.88, 0]} color="#1e1b24" ink={false} />
            {smoke && i < funnels - 1 && sink < 0.5
              ? Array.from({ length: 5 }, (_, k) => {
                  const u = ((frame / 30) * 0.5 + k / 5 + i * 0.27) % 1;
                  return (
                    <mesh key={k} position={[-u * 1.1, 1.05 + u * 0.9, Math.sin(k * 3 + i) * 0.05]} scale={0.12 + u * 0.3}>
                      <sphereGeometry args={[1, 10, 8]} />
                      <ToonMaterial color={night ? "#5d5a68" : "#d6d2cc"} ramp="soft" rim={0.2} transparent opacity={0.7 * (1 - u)} depthWrite={false} />
                    </mesh>
                  );
                })
              : null}
          </group>
        ))}
        {/* masts + rigging line */}
        {[2.85, -2.75].map((x) => (
          <Part key={x} geo={<cylinderGeometry args={[0.025, 0.035, 2.4, 8]} />} position={[x, 2.0, 0]} color="#b48a5a" ink={false} />
        ))}
        <mesh position={[0.05, 3.05, 0]} rotation={[0, 0, Math.PI / 2 + 0.06]}>
          <cylinderGeometry args={[0.006, 0.006, 5.6, 4]} />
          <meshBasicMaterial color="#2b1b2b" />
        </mesh>
        {night ? <pointLight position={[0, 1.4, 1.2]} intensity={2.2} distance={5} color="#ffcf7a" /> : null}
      </group>
      {/* bow wave */}
      {speed > 0 && sink < 0.2 ? (
        <mesh position={[p.x + (L / 2) * Math.cos(p.yaw), 0.02, p.z - (L / 2) * Math.sin(p.yaw)]} rotation={[-Math.PI / 2, 0, p.yaw]}>
          <ringGeometry args={[0.3, 0.55 + 0.08 * Math.sin(frame / 4), 20, 1, -1.2, 2.4]} />
          <meshBasicMaterial color="#f2fbff" transparent opacity={0.8} />
        </mesh>
      ) : null}
    </group>
  );
};

/** Modern cruise ship: navy hull, tall white decks with rows of lit windows, blue funnel, glowing orange lifeboats. */
export const CruiseShip: React.FC<At & { sceneT?: number; speed?: number }> = ({ position = [0, 0, 0], rotation = 0, scale = 1, sceneT = 0, speed = 0 }) => {
  const frame = useCurrentFrame();
  const { night } = useSet();
  const glow = 0.7 + 0.3 * Math.sin(frame / 10);
  const win = night ? "#ffe3a0" : "#3a4a6a";
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <group position={[sceneT * speed, -0.3, 0]} rotation={[Math.sin(frame * 0.04) * 0.008, 0, 0]}>
        <Part geometry={extruded("cruise-hull", [[-3.4, 0.4], [-3.25, 0.0], [3.1, 0.0], [3.6, 1.05], [-3.45, 1.05]], 1.0, 0.05)} position={[0, 0, -0.5]} color="#1f3a6a" ink="set" />
        {[0, 1, 2, 3].map((k) => (
          <Part key={k} geometry={roundedBox(5.8 - k * 0.55, 0.34, 0.92 - k * 0.06, 0.06)} position={[-0.25 - k * 0.12, 1.22 + k * 0.34, 0]} color="#f7f8fb" ink="set" />
        ))}
        {[0, 1, 2, 3].flatMap((k) =>
          Array.from({ length: 22 - k * 2 }, (_, i) => (
            <mesh key={`${k}-${i}`} position={[-3.0 + k * 0.2 + i * 0.25, 1.22 + k * 0.34, 0.47 - k * 0.03]}>
              <boxGeometry args={[0.14, 0.12, 0.01]} />
              <meshBasicMaterial color={win} />
            </mesh>
          )),
        )}
        {/* the point: a lifeboat for everyone, glowing orange along the side */}
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={`b${i}`} position={[-2.75 + i * 0.47, 1.0, 0.53]}>
            <capsuleGeometry args={[0.09, 0.26, 4, 10]} />
            <ToonMaterial color="#ff7a1a" emissive="#ff8a2a" emissiveIntensity={glow} rim={0} />
          </mesh>
        ))}
        <Part geo={<cylinderGeometry args={[0.28, 0.34, 0.6, 18]} />} position={[-1.3, 2.75, 0]} rotation={[0, 0, 0.18]} color="#2f6fd6" ink="set" />
        {night ? <pointLight position={[0, 1.6, 1.4]} intensity={4} distance={6} color="#ffb05a" /> : null}
      </group>
    </group>
  );
};

/** Iceberg: jagged white-blue peaks above the waterline and a pale mass visible below. `h` ≈ height above water. */
export const Iceberg: React.FC<At & { h?: number; seed?: string }> = ({ position = [0, 0, 0], rotation = 0, scale = 1, h = 2.2, seed = "ice" }) => {
  const frame = useCurrentFrame();
  const bob = Math.sin(frame / 40) * 0.03;
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <group position={[0, bob, 0]}>
        {[
          [0, 0.55, 1.0, 1.25],
          [0.45, 0.4, 0.75, 0.8],
          [-0.5, 0.3, 0.7, 0.7],
        ].map(([x, y, r, sy], i) => (
          <Part key={i} geo={<dodecahedronGeometry args={[1, 0]} />} position={[x, y * h, (random(`${seed}z${i}`) - 0.5) * 0.4]} rotation={[random(`${seed}a${i}`) * 2, random(`${seed}b${i}`) * 3, 0]} scale={[r, (sy * h) / 2.2, r * 0.85]} color={i ? "#e6f4fb" : "#f6fbff"} ink="set" />
        ))}
        <Part geometry={lathe(`berg-peak-${seed}`, [[0.55, 0], [0.4, 0.5], [0.12, 0.85], [0, 1]], 6)} position={[0.05, h * 0.75, 0]} scale={[1, h * 0.55, 1]} color="#ffffff" ink="set" />
        {/* the hidden mass under the water */}
        <mesh position={[0, -0.6, 0]} scale={[1.8, 0.9, 1.4]}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color="#9fd6ea" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
};

/** Small wooden lifeboat bobbing on the water, with `people` figures (simple heads and shoulders) in it. */
export const Lifeboat: React.FC<At & { people?: number; seed?: string }> = ({ position = [0, 0, 0], rotation = 0, scale = 1, people = 3, seed = "lb" }) => {
  const frame = useCurrentFrame();
  const ph = random(`${seed}-ph`) * 6;
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <group position={[0, Math.sin(frame / 18 + ph) * 0.04, 0]} rotation={[Math.sin(frame / 22 + ph) * 0.05, 0, Math.sin(frame / 26 + ph) * 0.04]}>
        <Part geometry={extruded("lifeboat", [[-0.7, 0.28], [-0.55, 0.0], [0.55, 0.0], [0.72, 0.28]], 0.5, 0.04)} position={[0, -0.05, -0.25]} color="#f3efe4" ink="set" />
        <Part geometry={roundedBox(1.3, 0.05, 0.42, 0.02)} position={[0, 0.2, 0]} color="#8a5a36" ink={false} />
        {Array.from({ length: people }, (_, i) => {
          const x = -0.45 + (i + 0.5) * (0.9 / Math.max(1, people));
          const skin = SKIN_TONES[Math.floor(random(`${seed}-s${i}`) * SKIN_TONES.length)];
          return (
            <group key={i} position={[x, 0.22, (random(`${seed}-z${i}`) - 0.5) * 0.15]}>
              <Part geo={Sphere(10)} position={[0, 0.12, 0]} scale={[0.12, 0.13, 0.1]} color={random(`${seed}-c${i}`) < 0.5 ? "#3a3550" : "#7a3a3a"} ink={false} />
              <Part geo={Sphere(12)} position={[0, 0.3, 0]} scale={0.1} color={skin} ink="prop" />
            </group>
          );
        })}
      </group>
    </group>
  );
};

/** Lookout's crow's nest: a barrel basket on a tall mast, with a warning bell that swings when `ringAt` passes. */
export const CrowsNest: React.FC<At & { sceneT?: number; ringAt?: number }> = ({ position = [0, 0, 0], rotation = 0, scale = 1, sceneT = 0, ringAt = 999 }) => {
  const wood = "#8a5a36";
  const ring = sceneT > ringAt ? Math.sin((sceneT - ringAt) * 14) * 0.6 * Math.exp(-(sceneT - ringAt) * 0.6) : 0;
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <Part geo={<cylinderGeometry args={[0.09, 0.12, 6, 10]} />} position={[-0.45, -1.6, -0.55]} color="#b48a5a" ink="set" />
      <Part geo={<cylinderGeometry args={[0.07, 0.08, 2.6, 10]} />} position={[-0.45, 2.4, -0.55]} color="#b48a5a" ink="set" />
      <Part geometry={lathe("nest-basket", [[0.6, 0], [0.66, 0.05], [0.68, 1.05], [0.74, 1.12], [0.7, 1.18], [0.62, 1.12], [0.6, 0.06]], 24)} color={wood} ink="set" />
      {[0.3, 0.7].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.685, 0.018, 6, 32]} />
          <meshBasicMaterial color="#3a2a22" />
        </mesh>
      ))}
      {/* bell on a bracket */}
      <group position={[0.78, 1.55, 0.1]}>
        <Part geometry={roundedBox(0.3, 0.04, 0.04, 0.01)} position={[-0.12, 0.12, 0]} color="#3a2a22" ink={false} />
        <group rotation={[0, 0, ring]}>
          <Part geometry={lathe("bell", [[0.11, -0.16], [0.1, -0.12], [0.06, 0.02], [0.03, 0.08], [0, 0.09]], 18)} position={[0, -0.02, 0]} color="#d8a531" ink="prop" />
        </group>
      </group>
    </group>
  );
};

export const SHIP_ITEMS = { Liner, CruiseShip, Iceberg, Lifeboat, CrowsNest };
void THREE;
