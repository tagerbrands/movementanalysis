import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { drawBrandLogoOnCanvas } from './brandLogo';
import { CanvasJpegAsset } from './exportChart';
import { sanitizeFileName } from './numberFormat';

export type CameraPreset3D = 'overview' | 'side' | 'top' | 'follow';

const _cBlue = new THREE.Color('#0076E0');
const _cTeal = new THREE.Color('#008387');
const _cPurple = new THREE.Color('#663366');
const _cMagenta = new THREE.Color('#E5007D');

export function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Smooth brand gradient: #0076E0 -> #663366 -> #E5007D */
export function sampleBrandGradient(t: number, out: THREE.Color): THREE.Color {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0.5) {
    return out.lerpColors(_cBlue, _cPurple, clamped * 2);
  }
  return out.lerpColors(_cPurple, _cMagenta, (clamped - 0.5) * 2);
}

/** Smooth surface height gradient using existing palette: #0076E0 -> #008387 -> #663366 -> #E5007D */
export function sampleWaterfallGradient(t: number, out: THREE.Color): THREE.Color {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.35) {
    return out.lerpColors(_cBlue, _cTeal, c / 0.35);
  }
  if (c < 0.68) {
    return out.lerpColors(_cTeal, _cPurple, (c - 0.35) / 0.33);
  }
  return out.lerpColors(_cPurple, _cMagenta, (c - 0.68) / 0.32);
}

export function createTextSprite(
  text: string,
  colorHex: string,
  maxAnisotropy: number,
  isDark = false,
  scaleX = 0.96
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = text.length > 24 ? `${text.slice(0, 23)}…` : text;
    ctx.fillStyle = isDark ? 'rgba(23, 26, 35, 0.92)' : 'rgba(255, 255, 255, 0.92)';
    const metrics = ctx.measureText(label);
    const pillW = Math.min(canvas.width - 16, metrics.width + 30);
    ctx.beginPath();
    ctx.roundRect((canvas.width - pillW) / 2, 20, pillW, 56, 10);
    ctx.fill();
    ctx.fillStyle = colorHex;
    ctx.fillText(label, canvas.width / 2, 48);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scaleX, scaleX * (96 / 512), 1);
  return sprite;
}

export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const geom = (child as THREE.Mesh).geometry;
    if (geom) geom.dispose();
    const mat = (child as THREE.Mesh).material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const sm = m as THREE.SpriteMaterial;
        if (sm.map) sm.map.dispose();
        m.dispose();
      }
    }
  });
}

export interface StudioSceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  renderer: THREE.WebGLRenderer;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
  requestRender: () => void;
  flyTo: (position: THREE.Vector3, target: THREE.Vector3) => void;
  cancelTransition: () => void;
  captureSnapshot: () => CanvasJpegAsset | null;
  dispose: () => void;
}

export interface StudioSceneOptions {
  mount: HTMLDivElement;
  initialPosition: [number, number, number];
  initialTarget?: [number, number, number];
  minDistance?: number;
  maxDistance?: number;
  backgroundHex?: string;
  onBeforeFrame?: (dt: number) => boolean;
}

/**
 * Sets up a reusable, properly damped, on-demand WebGL studio scene with
 * procedural RoomEnvironment reflections and software-WebGL pacing.
 */
export function createStudioScene(options: StudioSceneOptions): StudioSceneHandle {
  const {
    mount,
    initialPosition,
    initialTarget = [0, 0, 0],
    minDistance = 1.6,
    maxDistance = 14,
    backgroundHex = '#ffffff',
    onBeforeFrame,
  } = options;

  const isSoftwareGl = detectSoftwareGl();
  const width = Math.max(mount.clientWidth, 320);
  const height = Math.max(mount.clientHeight, 320);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(backgroundHex);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  camera.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  mount.appendChild(renderer.domElement);

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  // Procedural studio reflections (zero external asset requests)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // Balanced warm/cool lighting rig
  const hemi = new THREE.HemisphereLight('#f0f9ff', '#cbd5e1', 1.15);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight('#fffbeb', 1.55);
  keyLight.position.set(4.5, 6.5, 4.5);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#dbeafe', 0.65);
  rimLight.position.set(-4, 3, -5);
  scene.add(rimLight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.08;
  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.target.set(initialTarget[0], initialTarget[1], initialTarget[2]);
  controls.update();

  // Smooth camera transition goal (cleared on arrival or user drag)
  let goalPos: THREE.Vector3 | null = null;
  let goalTarget: THREE.Vector3 | null = null;
  let lastTickMs = performance.now();

  let frameId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let disposed = false;

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  };

  const requestRender = () => {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const dt = Math.min((now - lastTickMs) / 1000, 0.08);
      lastTickMs = now;

      let keepAnimating = false;

      if (goalPos && goalTarget) {
        if (isSoftwareGl) {
          camera.position.copy(goalPos);
          controls.target.copy(goalTarget);
          goalPos = null;
          goalTarget = null;
        } else {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, lambda, dt);

          const posDist = camera.position.distanceTo(goalPos);
          const tgtDist = controls.target.distanceTo(goalTarget);
          if (posDist < 0.015 && tgtDist < 0.015) {
            camera.position.copy(goalPos);
            controls.target.copy(goalTarget);
            goalPos = null;
            goalTarget = null;
          } else {
            keepAnimating = true;
          }
        }
        controls.update();
      } else if (controls.enableDamping) {
        if (controls.update()) {
          keepAnimating = true;
        }
      }

      if (onBeforeFrame?.(dt)) {
        keepAnimating = true;
      }

      renderer.render(scene, camera);
      const done = () => {
        renderBusy = false;
        if (renderDirty || keepAnimating) {
          requestRender();
        }
      };
      if (isSoftwareGl) afterDraw(done);
      else done();
    });
  };

  controls.addEventListener('start', () => {
    goalPos = null;
    goalTarget = null;
  });
  controls.addEventListener('change', requestRender);

  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(mount.clientWidth, 1);
    const h = Math.max(mount.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    requestRender();
  });
  resizeObserver.observe(mount);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  return {
    scene,
    camera,
    controls,
    renderer,
    maxAnisotropy,
    isSoftwareGl,
    requestRender,
    flyTo(position: THREE.Vector3, target: THREE.Vector3) {
      goalPos = position.clone();
      goalTarget = target.clone();
      requestRender();
    },
    cancelTransition() {
      goalPos = null;
      goalTarget = null;
    },
    captureSnapshot() {
      if (disposed) return null;
      try {
        renderer.render(scene, camera);
        return {
          dataUrl: renderer.domElement.toDataURL('image/jpeg', 0.92),
          width: renderer.domElement.width,
          height: renderer.domElement.height,
        };
      } catch {
        return null;
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeObject(scene);
      renderer.dispose();
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
    },
  };
}

/**
 * Exports a live Three.js snapshot composed onto a clean white-background JPG
 * with the app's brand header stripe and metadata caption.
 */
export function downloadBranded3DSnapshotJpg(options: {
  asset: CanvasJpegAsset;
  title: string;
  subtitle: string;
  fileNameBase: string;
}): void {
  const { asset, title, subtitle, fileNameBase } = options;
  const img = new Image();
  img.onload = () => {
    const headerH = 126;
    const padX = 48;
    const padBottom = 42;
    const targetW = Math.max(1600, img.width + padX * 2);
    const drawW = targetW - padX * 2;
    const drawH = Math.round((drawW * img.height) / Math.max(1, img.width));
    const totalH = headerH + drawH + padBottom;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, totalH);

    // Top brand accent stripe
    ctx.fillStyle = '#663366';
    ctx.fillRect(0, 0, targetW * 0.72, 10);
    ctx.fillStyle = '#E5007D';
    ctx.fillRect(targetW * 0.72, 0, targetW * 0.16, 10);
    ctx.fillStyle = '#0076E0';
    ctx.fillRect(targetW * 0.88, 0, targetW * 0.12, 10);

    const logoSize = 40;
    drawBrandLogoOnCanvas(ctx, padX, 31, logoSize, 'onLight');

    ctx.fillStyle = '#663366';
    ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(title, padX + logoSize + 12, 34, targetW - padX * 2 - logoSize - 12);

    ctx.fillStyle = '#64748b';
    ctx.font = '400 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(subtitle, padX, 82, targetW - padX * 2);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX, headerH, drawW, drawH);
    ctx.drawImage(img, padX, headerH, drawW, drawH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${sanitizeFileName(fileNameBase)}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  img.src = asset.dataUrl;
}
