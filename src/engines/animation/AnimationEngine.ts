import gsap from 'gsap';
import type {
  AnimationClipEvent,
  FaceExpression,
  SceneCharacterInstance,
  Vec3,
} from '@/src/types/studio';
import { clamp, lerp } from '@/src/utils/math';

export interface EvaluatedCharacterPose {
  position: Vec3;
  rotationY: number;
  scale: Vec3;
  hipsOffsetY: number;
  torsoTiltX: number;
  headYaw: number;
  headPitch: number;
  leftArmX: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmZ: number;
  leftLegX: number;
  rightLegX: number;
  mouthOpen: number;
  expressionOverride: FaceExpression | null;
}

const easePower2InOut = gsap.parseEase('power2.inOut');

function shortestAngleLerp(from: number, to: number, t: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * clamp(t, 0, 1);
}

function computeTargetAngle(fromX: number, fromZ: number, target: Vec3, fallback: number): number {
  const dx = target[0] - fromX;
  const dz = target[2] - fromZ;
  if (Math.hypot(dx, dz) < 0.02) return fallback;
  return Math.atan2(dx, dz);
}

/**
 * Deterministically evaluates a character's full world position, orientation, and
 * limb pose at an arbitrary local scene timestamp `localTime` (in seconds).
 * No mutable simulation state or intervals are used; scrubbing backward or forward
 * always reproduces the exact same pose.
 */
export function evaluateCharacterPose(
  character: SceneCharacterInstance,
  sceneEvents: AnimationClipEvent[],
  localTime: number,
): EvaluatedCharacterPose {
  const events = sceneEvents
    .filter((ev) => ev.targetInstanceId === character.id)
    .slice()
    .sort((a, b) => a.startTime - b.startTime);

  let posX = character.transform.position[0];
  let posY = character.transform.position[1];
  let posZ = character.transform.position[2];
  let rotY = character.transform.rotation[1];

  // Default subtle idle pose
  let hipsOffsetY = Math.sin(localTime * 2.2) * 0.015;
  let torsoTiltX = 0;
  let headYaw = Math.sin(localTime * 0.9) * 0.05;
  let headPitch = Math.sin(localTime * 1.4) * 0.025;
  let leftArmX = Math.sin(localTime * 2.0) * 0.04;
  let leftArmZ = 0.07;
  let rightArmX = -Math.sin(localTime * 2.0) * 0.04;
  let rightArmZ = -0.07;
  let leftLegX = 0;
  let rightLegX = 0;
  let mouthOpen = 0;
  let expressionOverride: FaceExpression | null = null;

  for (const ev of events) {
    const start = ev.startTime;
    const end = ev.startTime + ev.duration;

    if (localTime < start) {
      break;
    }

    const rawProgress = clamp((localTime - start) / Math.max(0.001, ev.duration), 0, 1);
    const isActive = localTime >= start && localTime <= end;
    const turnBlend = clamp((localTime - start) / Math.min(0.32, Math.max(0.08, ev.duration * 0.35)), 0, 1);

    const hasMove = (ev.action === 'walk' || ev.action === 'run') && Boolean(ev.moveTo);
    if (hasMove && ev.moveTo) {
      const fromX = posX;
      const fromY = posY;
      const fromZ = posZ;
      const toX = ev.moveTo[0];
      const toY = ev.moveTo[1];
      const toZ = ev.moveTo[2];

      const eased = easePower2InOut(rawProgress);
      posX = lerp(fromX, toX, eased);
      posY = lerp(fromY, toY, eased);
      posZ = lerp(fromZ, toZ, eased);

      const dx = toX - fromX;
      const dz = toZ - fromZ;
      const travelAngle = Math.hypot(dx, dz) > 0.02 ? Math.atan2(dx, dz) : rotY;

      if (rawProgress < 0.94) {
        rotY = shortestAngleLerp(rotY, travelAngle, clamp(rawProgress * 4, 0, 1));
      } else if (ev.lookAtPosition) {
        const settleT = clamp((rawProgress - 0.94) / 0.06, 0, 1);
        rotY = shortestAngleLerp(
          travelAngle,
          computeTargetAngle(posX, posZ, ev.lookAtPosition, travelAngle),
          settleT,
        );
      } else if (typeof ev.faceAngleY === 'number') {
        const settleT = clamp((rawProgress - 0.94) / 0.06, 0, 1);
        rotY = shortestAngleLerp(travelAngle, ev.faceAngleY, settleT);
      } else {
        rotY = travelAngle;
      }

      if (isActive && rawProgress < 0.992) {
        const isRun = ev.action === 'run';
        const strideRate = ev.speed ?? (isRun ? 2.85 : 1.9);
        const stride = (localTime - start) * strideRate * Math.PI * 2;
        const swingAmp = isRun ? 0.96 : 0.66;
        const swing = Math.sin(stride) * swingAmp;
        leftLegX = swing;
        rightLegX = -swing;
        leftArmX = -swing * (isRun ? 0.92 : 0.75);
        rightArmX = swing * (isRun ? 0.92 : 0.75);
        hipsOffsetY = Math.abs(Math.sin(stride)) * (isRun ? 0.095 : 0.065);
        torsoTiltX = isRun ? 0.2 : 0.08;
        headPitch = isRun ? 0.08 : 0.04;
      }
      if (isActive && ev.expression) {
        expressionOverride = ev.expression;
      }
      continue;
    }

    // Smoothly orient character toward lookAtPosition or faceAngleY for non-locomotion actions
    let desiredAngle: number | null = null;
    if (ev.lookAtPosition) {
      desiredAngle = computeTargetAngle(posX, posZ, ev.lookAtPosition, rotY);
    } else if (typeof ev.faceAngleY === 'number') {
      desiredAngle = ev.faceAngleY;
    }

    if (desiredAngle !== null) {
      const orientT = ev.action === 'turn' ? easePower2InOut(rawProgress) : easePower2InOut(turnBlend);
      rotY = shortestAngleLerp(rotY, desiredAngle, orientT);
    }

    if (!isActive) {
      continue;
    }

    const t = localTime - start;

    if (ev.action === 'turn') {
      headYaw = Math.sin(rawProgress * Math.PI) * 0.16;
    } else if (ev.action === 'talk') {
      mouthOpen = Math.max(0, Math.sin(t * 14.5) * 0.52 + Math.sin(t * 23) * 0.34 + 0.24);
      headPitch = Math.sin(t * 4.4) * 0.075;
      headYaw = Math.sin(t * 2.3) * 0.11;
      rightArmX = -0.62 + Math.sin(t * 5.2) * 0.26;
      rightArmZ = -0.22 - Math.cos(t * 4.2) * 0.1;
      leftArmX = -0.34 + Math.cos(t * 4.5) * 0.18;
      leftArmZ = 0.16;
      torsoTiltX = 0.04;
    } else if (ev.action === 'wave') {
      rightArmX = -2.45;
      rightArmZ = -0.35 + Math.sin(t * 9.5) * 0.42;
      headYaw = Math.sin(t * 3.0) * 0.12;
      hipsOffsetY = Math.abs(Math.sin(t * 4.5)) * 0.03;
      expressionOverride = 'happy';
    } else if (ev.action === 'point') {
      const raise = easePower2InOut(clamp(t / 0.25, 0, 1));
      rightArmX = lerp(-0.1, -1.52, raise) + Math.sin(t * 4.2) * 0.05;
      rightArmZ = -0.14;
      leftArmX = 0.14;
      leftArmZ = 0.12;
      torsoTiltX = 0.09 * raise;
      headPitch = -0.04;
      // Add subtle speaking mouth if point overlaps voice
      mouthOpen = Math.max(0, Math.sin(t * 13.5) * 0.4 + 0.2);
      expressionOverride = 'determined';
    } else if (ev.action === 'react') {
      const pop = Math.sin(clamp(t * 3.2, 0, Math.PI));
      hipsOffsetY = pop * 0.11;
      torsoTiltX = -0.1 * pop;
      headPitch = -0.12;
      headYaw = Math.sin(t * 6.5) * 0.08;
      leftArmX = -0.95 - pop * 0.25;
      leftArmZ = 0.36;
      rightArmX = -1.05 - pop * 0.25;
      rightArmZ = -0.36;
      expressionOverride = 'surprised';
    } else if (ev.action === 'celebrate') {
      hipsOffsetY = Math.abs(Math.sin(t * 7.5)) * 0.14;
      leftArmX = -2.5 + Math.sin(t * 9.5) * 0.32;
      rightArmX = -2.5 - Math.sin(t * 9.5) * 0.32;
      leftArmZ = 0.25;
      rightArmZ = -0.25;
      headPitch = -0.06 + Math.sin(t * 7.5) * 0.05;
      expressionOverride = 'excited';
    } else if (ev.action === 'inspect') {
      const lean = easePower2InOut(clamp(t / 0.3, 0, 1));
      hipsOffsetY = -0.07 * lean;
      torsoTiltX = 0.26 * lean;
      headPitch = 0.22 * lean;
      rightArmX = -0.88 * lean + Math.sin(t * 3.2) * 0.08;
      leftArmX = -0.35 * lean;
      expressionOverride = 'determined';
    } else if (ev.action === 'idle') {
      hipsOffsetY = Math.sin(t * 2.4) * 0.02;
      headYaw = Math.sin(t * 1.1) * 0.09;
    }

    if (ev.expression) {
      expressionOverride = ev.expression;
    }
  }

  return {
    position: [posX, posY, posZ],
    rotationY: rotY,
    scale: character.transform.scale,
    hipsOffsetY,
    torsoTiltX,
    headYaw,
    headPitch,
    leftArmX,
    leftArmZ,
    rightArmX,
    rightArmZ,
    leftLegX,
    rightLegX,
    mouthOpen,
    expressionOverride,
  };
}
