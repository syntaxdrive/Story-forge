import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CharacterDefinition,
  EnvironmentPresetId,
  LightingMoodId,
  SceneDefinition,
  SelectionTarget,
  TransformData,
  TransformGizmoMode,
} from '@/src/types/studio';
import { buildBlockCharacterRig, type CharacterRigHandles } from '@/src/assets/characters/BlockCharacterBuilder';
import { buildPropMeshGroup } from '@/src/assets/props/PropBuilder';
import { buildLowPolyTown, type LowPolyTownHandles } from '@/src/assets/environments/LowPolyTownBuilder';
import { LIGHTING_MOODS } from '@/src/assets/environments/environmentPresets';
import { createStudioLightingRig, type StudioLightingRig } from '@/src/engines/scene/lighting';
import { disposeObject3D } from '@/src/engines/scene/materials';
import { evaluateCharacterPose } from '@/src/engines/animation/AnimationEngine';
import { evaluateCameraAtTime } from '@/src/engines/camera/CameraDirector';

const _vec2 = new THREE.Vector2();
const _vec3 = new THREE.Vector3();

export interface SceneEngineCallbacks {
  onSelectEntity: (selection: SelectionTarget) => void;
  onCommitTransform: (
    kind: 'character' | 'prop',
    sceneId: string,
    instanceId: string,
    transform: TransformData,
  ) => void;
  onContextLost?: (lost: boolean) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SceneEngine {
  private container: HTMLElement;
  private callbacks: SceneEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orbitControls: OrbitControls;
  private transformControls: TransformControls;
  private lightingRig: StudioLightingRig;
  private envMapTexture: THREE.Texture;

  private townHandles: LowPolyTownHandles | null = null;
  private currentEnvPreset: EnvironmentPresetId | null = null;
  private currentMood: LightingMoodId | null = null;
  private currentSceneId = '';

  private characterRigs = new Map<string, { rig: CharacterRigHandles; defHash: string }>();
  private propMeshes = new Map<string, { group: THREE.Group; hash: string }>();
  private selectionRing: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingGizmo = false;
  private cameraDirectorEnabled = true;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  private resizeObserver: ResizeObserver;
  private latestSceneData: SceneDefinition | null = null;
  private latestCharacterLibrary: CharacterDefinition[] = [];
  private latestLocalTime = 0;
  private exportRestoreState: {
    width: number;
    height: number;
    pixelRatio: number;
    cameraDirectorEnabled: boolean;
  } | null = null;

  constructor(container: HTMLElement, callbacks: SceneEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Procedural Studio RoomEnvironment for crisp PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMapTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMapTexture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 220);
    this.camera.position.set(10, 6.5, 13);

    this.lightingRig = createStudioLightingRig(this.scene, this.isSoftwareGl);
    this.lightingRig.applyMood(this.scene, 'daylight');

    // Selection ground ring indicator
    const ringGeo = new THREE.RingGeometry(0.58, 0.72, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.y = 0.03;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // OrbitControls
    this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbitControls.enableDamping = !this.isSoftwareGl;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.maxPolarAngle = Math.PI * 0.485;
    this.orbitControls.minDistance = 2;
    this.orbitControls.maxDistance = 65;
    this.orbitControls.target.set(0, 1.3, 0);
    this.orbitControls.addEventListener('change', () => {
      if (!this.cameraDirectorEnabled) {
        this.requestRender();
      }
    });

    // TransformControls
    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setSize(0.85);
    const gizmoHelper = this.transformControls.getHelper();
    this.scene.add(gizmoHelper);

    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: unknown }).value);
      this.isDraggingGizmo = dragging;
      this.orbitControls.enabled = !dragging;
      if (!dragging) {
        this.commitActiveGizmoTransform();
      }
      this.requestRender();
    });

    this.transformControls.addEventListener('change', () => {
      if (this.isDraggingGizmo && this.transformControls.object) {
        const obj = this.transformControls.object;
        if (obj.userData.entityKind === 'character' || obj.userData.entityKind === 'prop') {
          obj.position.y = Math.max(0, obj.position.y);
          this.selectionRing.position.set(obj.position.x, 0.03, obj.position.z);
        }
      }
      this.requestRender();
    });

    // Pointer selection & WebGL context handlers
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.requestRender();
  }

  public getCanvasElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public setCameraDirectorEnabled(enabled: boolean): void {
    this.cameraDirectorEnabled = enabled;
    this.orbitControls.enabled = !enabled && !this.isDraggingGizmo;
    if (enabled && this.latestSceneData) {
      this.applyCameraAtTime(this.latestSceneData, this.latestLocalTime);
    }
    this.requestRender();
  }

  public setTransformMode(mode: TransformGizmoMode): void {
    this.transformControls.setMode(mode);
    this.requestRender();
  }

  public syncSceneAndEvaluate(
    sceneData: SceneDefinition,
    characterLibrary: CharacterDefinition[],
    localTime: number,
    selection: SelectionTarget,
    immediateRender = false,
  ): void {
    this.latestSceneData = sceneData;
    this.latestCharacterLibrary = characterLibrary;
    this.latestLocalTime = localTime;
    this.currentSceneId = sceneData.id;

    // 1. Rebuild town only if environmentPreset changed
    if (this.currentEnvPreset !== sceneData.environmentPreset || !this.townHandles) {
      if (this.townHandles) {
        this.scene.remove(this.townHandles.root);
        disposeObject3D(this.townHandles.root);
      }
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.townHandles = buildLowPolyTown(sceneData.environmentPreset, maxAniso);
      this.scene.add(this.townHandles.root);
      this.currentEnvPreset = sceneData.environmentPreset;
      this.currentMood = null; // force lighting re-apply
    }

    // 2. Apply lighting mood when changed
    if (this.currentMood !== sceneData.lightingMood) {
      this.lightingRig.applyMood(this.scene, sceneData.lightingMood);
      const moodSpec = LIGHTING_MOODS[sceneData.lightingMood] ?? LIGHTING_MOODS.daylight;
      this.townHandles?.setLampAndWindowEmissive(
        moodSpec.streetLampEmissive,
        moodSpec.windowEmissive,
      );
      this.currentMood = sceneData.lightingMood;
    }

    // 3. Reconcile Character Rigs
    const activeCharIds = new Set(sceneData.characters.map((c) => c.id));
    for (const [id, entry] of this.characterRigs.entries()) {
      if (!activeCharIds.has(id)) {
        if (this.transformControls.object === entry.rig.root) {
          this.transformControls.detach();
        }
        this.scene.remove(entry.rig.root);
        disposeObject3D(entry.rig.root);
        this.characterRigs.delete(id);
      }
    }

    for (const charInst of sceneData.characters) {
      const def =
        characterLibrary.find((d) => d.id === charInst.characterId) ?? characterLibrary[0];
      if (!def) continue;

      const appearanceHash = JSON.stringify(def.appearance);
      let entry = this.characterRigs.get(charInst.id);
      if (!entry) {
        const rig = buildBlockCharacterRig(charInst.id, def.appearance);
        this.scene.add(rig.root);
        entry = { rig, defHash: appearanceHash };
        this.characterRigs.set(charInst.id, entry);
      } else if (entry.defHash !== appearanceHash) {
        entry.rig.updateAppearance(def.appearance);
        entry.defHash = appearanceHash;
      }

      entry.rig.root.visible = charInst.visible;

      // Skip overwriting active gizmo object during user drag
      const beingDragged =
        this.isDraggingGizmo && this.transformControls.object === entry.rig.root;

      if (!beingDragged) {
        const pose = evaluateCharacterPose(charInst, sceneData.animationEvents, localTime);
        const rig = entry.rig;
        rig.root.position.set(...pose.position);
        rig.root.rotation.set(
          charInst.transform.rotation[0],
          pose.rotationY,
          charInst.transform.rotation[2],
        );
        rig.root.scale.set(...pose.scale);

        rig.hips.position.y = 0.72 * rig.hips.scale.y + pose.hipsOffsetY * rig.hips.scale.y;
        rig.torso.rotation.x = pose.torsoTiltX;
        rig.headGroup.rotation.set(pose.headPitch, pose.headYaw, 0);
        rig.leftArmPivot.rotation.set(pose.leftArmX, 0, pose.leftArmZ);
        rig.rightArmPivot.rotation.set(pose.rightArmX, 0, pose.rightArmZ);
        rig.leftLegPivot.rotation.x = pose.leftLegX;
        rig.rightLegPivot.rotation.x = pose.rightLegX;
        rig.setExpression(
          pose.expressionOverride ?? def.appearance.faceExpression,
          pose.mouthOpen,
        );
      }
    }

    // 4. Reconcile Props
    const activePropIds = new Set(sceneData.props.map((p) => p.id));
    for (const [id, entry] of this.propMeshes.entries()) {
      if (!activePropIds.has(id)) {
        if (this.transformControls.object === entry.group) {
          this.transformControls.detach();
        }
        this.scene.remove(entry.group);
        disposeObject3D(entry.group);
        this.propMeshes.delete(id);
      }
    }

    for (const prop of sceneData.props) {
      const propHash = `${prop.kind}:${prop.color}`;
      let entry = this.propMeshes.get(prop.id);
      if (!entry || entry.hash !== propHash) {
        if (entry) {
          if (this.transformControls.object === entry.group) {
            this.transformControls.detach();
          }
          this.scene.remove(entry.group);
          disposeObject3D(entry.group);
        }
        const group = buildPropMeshGroup(prop.id, prop.kind, prop.color);
        this.scene.add(group);
        entry = { group, hash: propHash };
        this.propMeshes.set(prop.id, entry);
      }

      const beingDragged =
        this.isDraggingGizmo && this.transformControls.object === entry.group;
      if (!beingDragged) {
        entry.group.position.set(...prop.transform.position);
        entry.group.rotation.set(...prop.transform.rotation);
        entry.group.scale.set(...prop.transform.scale);
      }
    }

    // 5. Update Selection Ring & Gizmo attachment
    this.syncSelectionAttachment(selection);

    // 6. Camera Director evaluation (when enabled)
    if (this.cameraDirectorEnabled) {
      this.applyCameraAtTime(sceneData, localTime);
    }

    if (immediateRender) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.requestRender();
    }
  }

  public beginExportSession(width: number, height: number): void {
    if (this.exportRestoreState) return;
    this.exportRestoreState = {
      width: Math.max(1, this.container.clientWidth),
      height: Math.max(1, this.container.clientHeight),
      pixelRatio: this.renderer.getPixelRatio(),
      cameraDirectorEnabled: this.cameraDirectorEnabled,
    };
    this.cameraDirectorEnabled = true;
    this.transformControls.detach();
    this.transformControls.getHelper().visible = false;
    this.selectionRing.visible = false;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public renderExportFrame(
    sceneData: SceneDefinition,
    characterLibrary: CharacterDefinition[],
    localTime: number,
  ): HTMLCanvasElement {
    this.syncSceneAndEvaluate(sceneData, characterLibrary, localTime, null, true);
    return this.renderer.domElement;
  }

  public endExportSession(restoreSelection: SelectionTarget): void {
    if (!this.exportRestoreState) return;
    const prev = this.exportRestoreState;
    this.exportRestoreState = null;

    this.cameraDirectorEnabled = prev.cameraDirectorEnabled;
    this.transformControls.getHelper().visible = true;

    this.renderer.setPixelRatio(prev.pixelRatio);
    this.renderer.setSize(prev.width, prev.height, false);
    this.camera.aspect = prev.width / prev.height;
    this.camera.updateProjectionMatrix();

    if (this.latestSceneData) {
      this.syncSceneAndEvaluate(
        this.latestSceneData,
        this.latestCharacterLibrary,
        this.latestLocalTime,
        restoreSelection,
        false,
      );
    } else {
      this.requestRender();
    }
  }

  private applyCameraAtTime(sceneData: SceneDefinition, localTime: number): void {
    const isVertical = this.camera.aspect < 0.85;
    const camFrame = evaluateCameraAtTime(sceneData, localTime, isVertical);
    this.camera.position.set(...camFrame.position);
    if (Math.abs(this.camera.fov - camFrame.fov) > 0.05) {
      this.camera.fov = camFrame.fov;
      this.camera.updateProjectionMatrix();
    }
    _vec3.set(...camFrame.target);
    this.camera.lookAt(_vec3);
    this.orbitControls.target.copy(_vec3);
  }

  private syncSelectionAttachment(selection: SelectionTarget): void {
    if (!selection || selection.kind === 'scene' || selection.sceneId !== this.currentSceneId) {
      if (this.transformControls.object) {
        this.transformControls.detach();
      }
      this.transformControls.getHelper().visible = false;
      this.selectionRing.visible = false;
      return;
    }

    let targetObj: THREE.Object3D | null = null;
    if (selection.kind === 'character') {
      targetObj = this.characterRigs.get(selection.id)?.rig.root ?? null;
    } else if (selection.kind === 'prop') {
      targetObj = this.propMeshes.get(selection.id)?.group ?? null;
    }

    if (targetObj) {
      if (this.transformControls.object !== targetObj) {
        this.transformControls.attach(targetObj);
      }
      this.transformControls.getHelper().visible = true;
      this.selectionRing.visible = true;
      this.selectionRing.position.set(targetObj.position.x, 0.03, targetObj.position.z);
    } else {
      if (this.transformControls.object) {
        this.transformControls.detach();
      }
      this.transformControls.getHelper().visible = false;
      this.selectionRing.visible = false;
    }
  }

  private commitActiveGizmoTransform(): void {
    const obj = this.transformControls.object;
    if (!obj || !this.currentSceneId) return;
    const instanceId = obj.userData.instanceId as string | undefined;
    const entityKind = obj.userData.entityKind as 'character' | 'prop' | undefined;
    if (!instanceId || !entityKind) return;

    this.callbacks.onCommitTransform(entityKind, this.currentSceneId, instanceId, {
      position: [
        Number(obj.position.x.toFixed(3)),
        Number(obj.position.y.toFixed(3)),
        Number(obj.position.z.toFixed(3)),
      ],
      rotation: [
        Number(obj.rotation.x.toFixed(3)),
        Number(obj.rotation.y.toFixed(3)),
        Number(obj.rotation.z.toFixed(3)),
      ],
      scale: [
        Number(obj.scale.x.toFixed(3)),
        Number(obj.scale.y.toFixed(3)),
        Number(obj.scale.z.toFixed(3)),
      ],
    });
  }

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (this.isDraggingGizmo) return;
    const dist = Math.hypot(
      event.clientX - this.pointerDownPos.x,
      event.clientY - this.pointerDownPos.y,
    );
    if (dist > 5) return; // User was orbiting, not clicking

    const rect = this.renderer.domElement.getBoundingClientRect();
    _vec2.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _vec2.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_vec2, this.camera);

    const pickables: THREE.Object3D[] = [];
    for (const entry of this.characterRigs.values()) {
      if (entry.rig.root.visible) pickables.push(entry.rig.root);
    }
    for (const entry of this.propMeshes.values()) {
      pickables.push(entry.group);
    }

    const hits = this.raycaster.intersectObjects(pickables, true);
    if (hits.length > 0) {
      let hitObj: THREE.Object3D | null = hits[0].object;
      while (hitObj && !hitObj.userData.instanceId) {
        hitObj = hitObj.parent;
      }
      if (hitObj?.userData.instanceId && this.currentSceneId) {
        const kind = hitObj.userData.entityKind === 'prop' ? 'prop' : 'character';
        this.callbacks.onSelectEntity({
          kind,
          sceneId: this.currentSceneId,
          id: String(hitObj.userData.instanceId),
        });
        return;
      }
    }
    if (this.currentSceneId) {
      this.callbacks.onSelectEntity({ kind: 'scene', id: this.currentSceneId });
    }
  };

  private handleResize(): void {
    if (this.disposed || this.exportRestoreState) return;
    const rawW = this.container.clientWidth;
    const rawH = this.container.clientHeight;
    if (rawW < 2 || rawH < 2) return;
    this.camera.aspect = rawW / rawH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rawW, rawH);
    if (this.cameraDirectorEnabled && this.latestSceneData) {
      this.applyCameraAtTime(this.latestSceneData, this.latestLocalTime);
    }
    this.requestRender();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost?.(false);
    this.requestRender();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      if (!this.cameraDirectorEnabled) {
        this.orbitControls.update();
      }
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public renderImmediateSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.transformControls.detach();
    this.transformControls.dispose();
    this.orbitControls.dispose();

    if (this.townHandles) {
      disposeObject3D(this.townHandles.root);
    }
    for (const entry of this.characterRigs.values()) {
      disposeObject3D(entry.rig.root);
    }
    for (const entry of this.propMeshes.values()) {
      disposeObject3D(entry.group);
    }
    disposeObject3D(this.selectionRing);

    this.lightingRig.dispose();
    this.envMapTexture.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
