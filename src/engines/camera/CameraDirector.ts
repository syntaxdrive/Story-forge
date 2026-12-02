import gsap from 'gsap';
import type {
  CameraEvent,
  CameraPresetType,
  SceneDefinition,
  Vec3,
} from '@/src/types/studio';
import { ENVIRONMENT_PRESETS } from '@/src/assets/environments/environmentPresets';
import { evaluateCharacterPose } from '@/src/engines/animation/AnimationEngine';
import { clamp, deterministicNoise1D, lerp } from '@/src/utils/math';

export interface EvaluatedCameraFrame {
  position: Vec3;
  target: Vec3;
  fov: number;
  activePreset: CameraPresetType;
}

export const CAMERA_PRESET_LABELS: Record<CameraPresetType, string> = {
  establishing: 'Establishing Shot',
  punch_in: 'Punch In',
  punch_out: 'Punch Out',
  dolly_in: 'Dolly In',
  tracking: 'Tracking Follow',
  orbit: 'Orbit Sweep',
  reaction_closeup: 'Reaction Close-Up',
  whip_pan: 'Whip Pan',
  camera_shake: 'Camera Shake',
};

const easeInOutPower2 = gsap.parseEase('power2.inOut');
const easeOutPower3 = gsap.parseEase('power3.out');

interface ResolvedTargetSubject {
  target: Vec3;
  rotY: number;
  hasCharacterOrientation: boolean;
}

function resolveTargetSubject(
  scene: SceneDefinition,
  event: CameraEvent | undefined,
  localTime: number,
): ResolvedTargetSubject {
  if (event?.targetInstanceId) {
    const char = scene.characters.find((c) => c.id === event.targetInstanceId);
    if (char) {
      const pose = evaluateCharacterPose(char, scene.animationEvents, localTime);
      return {
        target: [pose.position[0], pose.position[1] + 1.32, pose.position[2]],
        rotY: pose.rotationY,
        hasCharacterOrientation: true,
      };
    }
    const prop = scene.props.find((p) => p.id === event.targetInstanceId);
    if (prop) {
      return {
        target: [prop.transform.position[0], prop.transform.position[1] + 0.65, prop.transform.position[2]],
        rotY: prop.transform.rotation[1],
        hasCharacterOrientation: false,
      };
    }
  }
  if (event?.customTarget) {
    return {
      target: event.customTarget,
      rotY: 0,
      hasCharacterOrientation: false,
    };
  }
  if (scene.characters.length > 0) {
    const first = scene.characters[0];
    const pose = evaluateCharacterPose(first, scene.animationEvents, localTime);
    return {
      target: [pose.position[0], pose.position[1] + 1.32, pose.position[2]],
      rotY: pose.rotationY,
      hasCharacterOrientation: true,
    };
  }
  return {
    target: ENVIRONMENT_PRESETS[scene.environmentPreset].defaultTarget,
    rotY: 0,
    hasCharacterOrientation: false,
  };
}

export function evaluateCameraAtTime(
  scene: SceneDefinition,
  localTime: number,
  isVertical = true,
): EvaluatedCameraFrame {
  const envSpec = ENVIRONMENT_PRESETS[scene.environmentPreset];
  const sorted = scene.cameraEvents
    .slice()
    .sort((a, b) => a.startTime - b.startTime);

  const activeIdx = sorted.findIndex(
    (ev) => localTime >= ev.startTime && localTime <= ev.startTime + ev.duration,
  );
  let resolvedIdx = activeIdx;
  if (resolvedIdx === -1) {
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].startTime < localTime) {
        resolvedIdx = i;
        break;
      }
    }
    if (resolvedIdx === -1 && sorted.length > 0) {
      resolvedIdx = 0;
    }
  }

  const activeEvent = resolvedIdx >= 0 ? sorted[resolvedIdx] : undefined;
  const prevEvent = resolvedIdx > 0 ? sorted[resolvedIdx - 1] : undefined;

  if (!activeEvent) {
    return {
      position: envSpec.defaultCameraPos,
      target: envSpec.defaultTarget,
      fov: 45,
      activePreset: 'establishing',
    };
  }

  const progress = clamp(
    (localTime - activeEvent.startTime) / Math.max(0.001, activeEvent.duration),
    0,
    1,
  );
  const intensity = clamp(activeEvent.intensity, 0.1, 3.0);
  const baseFov = clamp(activeEvent.fov || 45, 18, 95);
  const subject = resolveTargetSubject(scene, activeEvent, localTime);
  const [tx, ty, tz] = subject.target;

  // Forward unit vector in XZ plane pointing where the character faces (+Z at rotY=0)
  const fx = Math.sin(subject.rotY);
  const fz = Math.cos(subject.rotY);
  // Right-hand side of world-facing direction
  const rx = Math.cos(subject.rotY);
  const rz = -Math.sin(subject.rotY);

  const vDist = isVertical ? 1.15 : 1.0;

  switch (activeEvent.preset) {
    case 'establishing': {
      const sweep = easeInOutPower2(progress);
      const baseAngle = subject.hasCharacterOrientation ? subject.rotY : 0.15;
      const startAngle = baseAngle - 0.55 * intensity;
      const endAngle = baseAngle + 0.55 * intensity;
      const radius = (isVertical ? 9.2 : 10.6) * clamp(1 / Math.max(0.75, intensity * 0.75), 0.75, 1.3);
      const angle = lerp(startAngle, endAngle, sweep);
      return {
        position: [
          tx + Math.sin(angle) * radius,
          ty + lerp(3.4, 2.8, sweep),
          tz + Math.cos(angle) * radius,
        ],
        target: [tx, ty - 0.1, tz],
        fov: baseFov,
        activePreset: 'establishing',
      };
    }

    case 'punch_in': {
      const snap = easeOutPower3(clamp(progress * 2.6, 0, 1));
      const dist = lerp(6.2 * vDist, (3.2 * vDist) / Math.max(0.75, intensity * 0.8), snap);
      const side = lerp(1.6, 0.9, snap);
      return {
        position: [
          tx + fx * dist + rx * side,
          ty + lerp(0.85, 0.32, snap),
          tz + fz * dist + rz * side,
        ],
        target: [tx, ty + 0.08, tz],
        fov: lerp(baseFov, Math.max(26, baseFov - 9), snap),
        activePreset: 'punch_in',
      };
    }

    case 'punch_out': {
      const snap = easeOutPower3(clamp(progress * 2.2, 0, 1));
      const dist = lerp(3.1 * vDist, 8.4 * intensity * vDist, snap);
      const side = lerp(0.85, -1.8, snap);
      return {
        position: [
          tx + fx * dist + rx * side,
          ty + lerp(0.35, 2.25, snap),
          tz + fz * dist + rz * side,
        ],
        target: [tx, ty - 0.05, tz],
        fov: lerp(Math.max(28, baseFov - 8), baseFov + 4, snap),
        activePreset: 'punch_out',
      };
    }

    case 'dolly_in': {
      const t = easeInOutPower2(progress);
      const dist = lerp(7.0 * vDist, 3.1 * vDist, t);
      const side = lerp(1.6, 0.45, t);
      return {
        position: [
          tx + fx * dist + rx * side,
          ty + lerp(1.05, 0.28, t),
          tz + fz * dist + rz * side,
        ],
        target: [tx, ty + 0.08, tz],
        fov: baseFov,
        activePreset: 'dolly_in',
      };
    }

    case 'tracking': {
      const lateral = lerp(-1.9 * intensity, 1.9 * intensity, progress);
      const dist = 4.6 * vDist;
      return {
        position: [
          tx + fx * dist + rx * (1.1 + lateral),
          ty + 1.05,
          tz + fz * dist + rz * (1.1 + lateral),
        ],
        target: [tx, ty + 0.08, tz],
        fov: baseFov,
        activePreset: 'tracking',
      };
    }

    case 'orbit': {
      const baseAngle = subject.hasCharacterOrientation ? subject.rotY : 0;
      const angle = baseAngle - 0.65 * intensity + progress * Math.PI * 0.72 * intensity;
      const radius = 5.6 * vDist;
      return {
        position: [
          tx + Math.sin(angle) * radius,
          ty + 1.45,
          tz + Math.cos(angle) * radius,
        ],
        target: [tx, ty + 0.05, tz],
        fov: baseFov,
        activePreset: 'orbit',
      };
    }

    case 'reaction_closeup': {
      const subtle = easeInOutPower2(progress);
      const dist = lerp(2.65 * vDist, 2.25 * vDist, subtle);
      const side = lerp(0.55, 0.35, subtle);
      return {
        position: [
          tx + fx * dist + rx * side,
          ty + 0.32,
          tz + fz * dist + rz * side,
        ],
        target: [tx, ty + 0.24, tz],
        fov: Math.max(24, baseFov - 11),
        activePreset: 'reaction_closeup',
      };
    }

    case 'whip_pan': {
      const whip = easeInOutPower2(progress);
      const prevSubj = prevEvent
        ? resolveTargetSubject(scene, prevEvent, activeEvent.startTime)
        : { target: [tx - 5.5 * rx, ty, tz - 5.5 * rz] as Vec3, rotY: subject.rotY };

      const startTarget: Vec3 = prevSubj.target;
      const endTarget: Vec3 = [tx, ty + 0.1, tz];
      const curTarget: Vec3 = [
        lerp(startTarget[0], endTarget[0], whip),
        lerp(startTarget[1], endTarget[1], whip),
        lerp(startTarget[2], endTarget[2], whip),
      ];
      const dist = 4.6 * vDist;
      return {
        position: [
          curTarget[0] + fx * dist + rx * 0.85,
          curTarget[1] + 0.75,
          curTarget[2] + fz * dist + rz * 0.85,
        ],
        target: curTarget,
        fov: baseFov + Math.sin(progress * Math.PI) * 9,
        activePreset: 'whip_pan',
      };
    }

    case 'camera_shake': {
      const amp = 0.2 * intensity * (1 - progress * 0.3);
      const sx = deterministicNoise1D(localTime, 1.7) * amp;
      const sy = deterministicNoise1D(localTime, 4.3) * amp;
      const sz = deterministicNoise1D(localTime, 8.9) * amp * 0.5;
      const dist = 4.4 * vDist;
      return {
        position: [
          tx + fx * dist + rx * 0.95 + sx,
          ty + 0.7 + sy,
          tz + fz * dist + rz * 0.95 + sz,
        ],
        target: [tx + sx * 0.35, ty + 0.1 + sy * 0.35, tz],
        fov: baseFov,
        activePreset: 'camera_shake',
      };
    }
  }
}
