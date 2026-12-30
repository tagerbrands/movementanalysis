import { useEffect, useMemo, useRef } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ColorMode3D, ColumnMeta, DetectedPeak } from '../types/data';
import { formatTooltipNumber } from '../utils/numberFormat';
import { useAppSettings } from '../utils/i18n';

interface TrajectoryPoint3D {
  t: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  cycleIndex: number; // -1 if outside detected cycles
}

interface Plot3DProps {
  columns: ColumnMeta[];
  xColId: string;
  yColId: string;
  zColId: string;
  onAxisChange: (axis: 'x' | 'y' | 'z', colId: string) => void;
  timeValues: (number | null)[] | null;
  rowCount: number;
  intervalMin: number;
  intervalMax: number;
  peaks: DetectedPeak[];
  colorMode: ColorMode3D;
  onColorModeChange: (mode: ColorMode3D) => void;
  playbackX: number;
  trailDuration: number;
  /** Registers a snapshot function so PDF export can capture the live 3D view synchronously */
  onSnapshotReady?: (
    capture: (() => { dataUrl: string; width: number; height: number } | null) | null
  ) => void;
}

const MAX_PLOT_POINTS = 2500;
const CYCLE_PALETTE = [
  '#663366',
  '#E5007D',
  '#0076E0',
  '#0099CC',
  '#008387',
  '#339933',
  '#39B54A',
  '#EE7425',
];

const _colorTemp = new THREE.Color();
const _cStart = new THREE.Color('#663366');
const _cMid = new THREE.Color('#0099CC');
const _cEnd = new THREE.Color('#EE7425');
const _cTrailBase = new THREE.Color('#e2e8f0');
const _cTrailHead = new THREE.Color('#008387');

function detectSoftwareGl(): boolean {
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

function createTextSprite(
  text: string,
  colorHex: string,
  maxAnisotropy: number,
  isDark = false
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '600 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = text.length > 22 ? `${text.slice(0, 21)}…` : text;
    ctx.fillStyle = isDark ? 'rgba(23, 26, 35, 0.9)' : 'rgba(255, 255, 255, 0.88)';
    const metrics = ctx.measureText(label);
    const pillW = Math.min(canvas.width - 16, metrics.width + 28);
    ctx.beginPath();
    ctx.roundRect((canvas.width - pillW) / 2, 20, pillW, 56, 10);
    ctx.fill();
    ctx.fillStyle = colorHex;
    ctx.fillText(label, canvas.width / 2, 48);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.95, 0.18, 1);
  return sprite;
}

function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).geometry) {
      (child as THREE.Mesh).geometry.dispose();
    }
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

function sampleColorForPoint(
  pt: TrajectoryPoint3D,
  frac: number,
  colorMode: ColorMode3D,
  out: THREE.Color
): void {
  if (colorMode === 'cycle' && pt.cycleIndex >= 0) {
    out.set(CYCLE_PALETTE[pt.cycleIndex % CYCLE_PALETTE.length]);
    return;
  }
  if (colorMode === 'cycle') {
    out.set('#94a3b8');
    return;
  }
  // Smooth blue -> teal -> amber time gradient
  if (frac <= 0.5) {
    out.lerpColors(_cStart, _cMid, frac * 2);
  } else {
    out.lerpColors(_cMid, _cEnd, (frac - 0.5) * 2);
  }
}

export function Plot3D({
  columns,
  xColId,
  yColId,
  zColId,
  onAxisChange,
  timeValues,
  rowCount,
  intervalMin,
  intervalMax,
  peaks,
  colorMode,
  onColorModeChange,
  playbackX,
  trailDuration,
  onSnapshotReady,
}: Plot3DProps) {
  const { t, isDark } = useAppSettings();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneStateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    trajectoryGroup: THREE.Group;
    labelsGroup: THREE.Group;
    markerGroup: THREE.Group;
    trailLine: THREE.Line;
    trailPositions: Float32Array;
    trailColors: Float32Array;
    requestRender: () => void;
    maxAnisotropy: number;
    dispose: () => void;
  } | null>(null);

  const numericCols = useMemo(() => columns.filter((c) => c.isNumeric), [columns]);
  const xCol = useMemo(() => columns.find((c) => c.id === xColId) ?? null, [columns, xColId]);
  const yCol = useMemo(() => columns.find((c) => c.id === yColId) ?? null, [columns, yColId]);
  const zCol = useMemo(() => columns.find((c) => c.id === zColId) ?? null, [columns, zColId]);

  // Build normalized 3D trajectory over the active interval
  const trajectoryData = useMemo(() => {
    const empty = {
      points: [] as TrajectoryPoint3D[],
      xMin: 0,
      xMax: 1,
      yMin: 0,
      yMax: 1,
      zMin: 0,
      zMax: 1,
    };

    if (!xCol || !yCol || !zCol || rowCount === 0) return empty;

    const raw: { t: number; x: number; y: number; z: number }[] = [];
    for (let r = 0; r < rowCount; r++) {
      const t = timeValues === null ? r : timeValues[r];
      const x = xCol.numericValues[r];
      const y = yCol.numericValues[r];
      const z = zCol.numericValues[r];
      if (
        t === null ||
        x === null ||
        y === null ||
        z === null ||
        !Number.isFinite(t) ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(z)
      ) {
        continue;
      }
      if (t >= intervalMin && t <= intervalMax) {
        raw.push({ t, x, y, z });
      }
    }

    if (raw.length < 2) return empty;

    // Uniform stride downsampling if > MAX_PLOT_POINTS
    const stride = raw.length > MAX_PLOT_POINTS ? Math.ceil(raw.length / MAX_PLOT_POINTS) : 1;
    const sampled: typeof raw = [];
    for (let i = 0; i < raw.length; i += stride) {
      sampled.push(raw[i]);
    }
    if (sampled[sampled.length - 1] !== raw[raw.length - 1]) {
      sampled.push(raw[raw.length - 1]);
    }

    let xMin = Infinity,
      xMax = -Infinity;
    let yMin = Infinity,
      yMax = -Infinity;
    let zMin = Infinity,
      zMax = -Infinity;

    for (let i = 0; i < sampled.length; i++) {
      const p = sampled[i];
      if (p.x < xMin) xMin = p.x;
      if (p.x > xMax) xMax = p.x;
      if (p.y < yMin) yMin = p.y;
      if (p.y > yMax) yMax = p.y;
      if (p.z < zMin) zMin = p.z;
      if (p.z > zMax) zMax = p.z;
    }

    const xMid = (xMin + xMax) / 2;
    const yMid = (yMin + yMax) / 2;
    const zMid = (zMin + zMax) / 2;
    const xHalf = Math.max((xMax - xMin) / 2, 1e-9);
    const yHalf = Math.max((yMax - yMin) / 2, 1e-9);
    const zHalf = Math.max((zMax - zMin) / 2, 1e-9);

    // Map cycle indices from detected peaks
    let peakCursor = 0;
    const points: TrajectoryPoint3D[] = sampled.map((p) => {
      let cycleIndex = -1;
      if (peaks.length >= 2) {
        while (peakCursor < peaks.length - 2 && p.t > peaks[peakCursor + 1].x) {
          peakCursor++;
        }
        if (p.t >= peaks[0].x && p.t <= peaks[peaks.length - 1].x) {
          cycleIndex = peakCursor;
        }
      }

      return {
        t: p.t,
        x: p.x,
        y: p.y,
        z: p.z,
        nx: ((p.x - xMid) / xHalf) * 0.92,
        ny: ((p.y - yMid) / yHalf) * 0.92,
        nz: ((p.z - zMid) / zHalf) * 0.92,
        cycleIndex,
      };
    });

    return { points, xMin, xMax, yMin, yMax, zMin, zMax };
  }, [xCol, yCol, zCol, timeValues, rowCount, intervalMin, intervalMax, peaks]);

  // Mount Three.js scene once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 320);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ffffff');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(2.9, 2.2, 3.1);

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

    // Studio environment reflection (procedural, zero 404s)
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool lighting rig for crisp sphere shading
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#cbd5e1', 1.1);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#fffbeb', 1.6);
    keyLight.position.set(4, 6, 4);
    scene.add(keyLight);

    // Subtle bounding wireframe cube (-1..+1)
    const boxGeo = new THREE.BoxGeometry(2, 2, 2);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const cage = new THREE.LineSegments(
      edgesGeo,
      new THREE.LineBasicMaterial({ color: '#e2e8f0' })
    );
    scene.add(cage);

    // Subtle floor grid offset below bottom face to avoid Z-fighting
    const grid = new THREE.GridHelper(2, 8, '#cbd5e1', '#f1f5f9');
    grid.position.y = -1.005;
    scene.add(grid);

    // Axis hairlines originating at (-1, -1, -1)
    const makeAxisLine = (end: THREE.Vector3, color: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-1, -1, -1),
        end,
      ]);
      return new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
    };
    scene.add(makeAxisLine(new THREE.Vector3(1.12, -1, -1), '#0076E0')); // X
    scene.add(makeAxisLine(new THREE.Vector3(-1, 1.12, -1), '#008387')); // Y
    scene.add(makeAxisLine(new THREE.Vector3(-1, -1, 1.12), '#EE7425')); // Z

    // Dynamic groups
    const trajectoryGroup = new THREE.Group();
    const labelsGroup = new THREE.Group();
    scene.add(trajectoryGroup);
    scene.add(labelsGroup);

    // Synchronized playback marker group (polished sphere + subtle translucent halo)
    const markerGroup = new THREE.Group();
    const coreSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 24, 24),
      new THREE.MeshStandardMaterial({
        color: '#008387',
        roughness: 0.25,
        metalness: 0.15,
      })
    );
    const haloSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 20),
      new THREE.MeshBasicMaterial({
        color: '#008387',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    markerGroup.add(haloSphere);
    markerGroup.add(coreSphere);
    markerGroup.visible = false;
    scene.add(markerGroup);

    // Pre-allocated playback trail buffer (zero GC during scrubbing/playback)
    const maxTrailVerts = 512;
    const trailPositions = new Float32Array(maxTrailVerts * 3);
    const trailColors = new Float32Array(maxTrailVerts * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    trailGeo.setDrawRange(0, 0);
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
      })
    );
    scene.add(trailLine);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 12;
    controls.target.set(0, 0, 0);

    // On-demand render coalescing + software WebGL pacing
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
        const dampingActive = controls.enableDamping && controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty || dampingActive) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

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

    const dispose = () => {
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
    };

    sceneStateRef.current = {
      scene,
      camera,
      controls,
      renderer,
      trajectoryGroup,
      labelsGroup,
      markerGroup,
      trailLine,
      trailPositions,
      trailColors,
      requestRender,
      maxAnisotropy,
      dispose,
    };

    onSnapshotReady?.(() => {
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
    });

    requestRender();

    return () => {
      onSnapshotReady?.(null);
      dispose();
      sceneStateRef.current = null;
    };
  }, []);

  // Update trajectory geometry & axis labels when axes/data/colorMode change
  useEffect(() => {
    const state = sceneStateRef.current;
    if (!state) return;

    const { trajectoryGroup, labelsGroup, maxAnisotropy, requestRender } = state;

    // Clear previous trajectory & labels cleanly
    while (trajectoryGroup.children.length > 0) {
      const child = trajectoryGroup.children[0];
      trajectoryGroup.remove(child);
      disposeObject(child);
    }
    while (labelsGroup.children.length > 0) {
      const child = labelsGroup.children[0];
      labelsGroup.remove(child);
      disposeObject(child);
    }

    // Add axis label sprites
    if (xCol) {
      const sx = createTextSprite(xCol.header, isDark ? '#5eb0ff' : '#0076E0', maxAnisotropy, isDark);
      sx.position.set(1.26, -1.02, -1);
      labelsGroup.add(sx);
    }
    if (yCol) {
      const sy = createTextSprite(yCol.header, isDark ? '#2dd4bf' : '#008387', maxAnisotropy, isDark);
      sy.position.set(-1, 1.24, -1);
      labelsGroup.add(sy);
    }
    if (zCol) {
      const sz = createTextSprite(zCol.header, '#EE7425', maxAnisotropy, isDark);
      sz.position.set(-1, -1.02, 1.26);
      labelsGroup.add(sz);
    }

    state.scene.background = new THREE.Color(isDark ? '#171a23' : '#ffffff');

    const pts = trajectoryData.points;
    if (pts.length >= 2) {
      const positions = new Float32Array(pts.length * 3);
      const colors = new Float32Array(pts.length * 3);
      const denom = Math.max(1, pts.length - 1);

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        positions[i * 3] = p.nx;
        positions[i * 3 + 1] = p.ny;
        positions[i * 3 + 2] = p.nz;

        sampleColorForPoint(p, i / denom, colorMode, _colorTemp);
        colors[i * 3] = _colorTemp.r;
        colors[i * 3 + 1] = _colorTemp.g;
        colors[i * 3 + 2] = _colorTemp.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: isDark ? 0.78 : 0.58,
        })
      );
      trajectoryGroup.add(line);
    }

    requestRender();
  }, [trajectoryData, xCol, yCol, zCol, colorMode, isDark]);

  // Synchronized playback dot + fading trail (imperative buffer update, zero React churn)
  const activePoint = useMemo(() => {
    const pts = trajectoryData.points;
    if (pts.length === 0) return null;
    // Binary search nearest point in time
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].t < playbackX) lo = mid + 1;
      else hi = mid;
    }
    return { index: lo, point: pts[lo] };
  }, [trajectoryData.points, playbackX]);

  useEffect(() => {
    const state = sceneStateRef.current;
    if (!state) return;

    const { markerGroup, trailLine, trailPositions, trailColors, requestRender } = state;
    const pts = trajectoryData.points;

    if (!activePoint || pts.length < 2) {
      markerGroup.visible = false;
      trailLine.geometry.setDrawRange(0, 0);
      requestRender();
      return;
    }

    const { index: endIdx, point } = activePoint;
    markerGroup.visible = true;
    markerGroup.position.set(point.nx, point.ny, point.nz);

    const trailStartTime = point.t - Math.max(trailDuration, 0);
    let startIdx = endIdx;
    while (startIdx > 0 && pts[startIdx - 1].t >= trailStartTime) {
      startIdx--;
    }

    // Clamp trail vertex count to pre-allocated buffer
    const maxVerts = trailPositions.length / 3;
    const rawCount = endIdx - startIdx + 1;
    const step = rawCount > maxVerts ? Math.ceil(rawCount / maxVerts) : 1;

    let writeCount = 0;
    const denom = Math.max(1, endIdx - startIdx);
    for (let i = startIdx; i <= endIdx && writeCount < maxVerts; i += step) {
      const p = pts[i];
      const frac = (i - startIdx) / denom;
      trailPositions[writeCount * 3] = p.nx;
      trailPositions[writeCount * 3 + 1] = p.ny;
      trailPositions[writeCount * 3 + 2] = p.nz;

      _colorTemp.lerpColors(_cTrailBase, _cTrailHead, frac);
      trailColors[writeCount * 3] = _colorTemp.r;
      trailColors[writeCount * 3 + 1] = _colorTemp.g;
      trailColors[writeCount * 3 + 2] = _colorTemp.b;
      writeCount++;
    }

    // Ensure final vertex lands precisely on the moving dot
    if (writeCount > 0 && writeCount < maxVerts) {
      const lastWrittenIdx = startIdx + (writeCount - 1) * step;
      if (lastWrittenIdx !== endIdx) {
        trailPositions[writeCount * 3] = point.nx;
        trailPositions[writeCount * 3 + 1] = point.ny;
        trailPositions[writeCount * 3 + 2] = point.nz;
        trailColors[writeCount * 3] = _cTrailHead.r;
        trailColors[writeCount * 3 + 1] = _cTrailHead.g;
        trailColors[writeCount * 3 + 2] = _cTrailHead.b;
        writeCount++;
      }
    }

    const posAttr = trailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = trailLine.geometry.getAttribute('color') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    trailLine.geometry.setDrawRange(0, writeCount);

    requestRender();
  }, [activePoint, trajectoryData.points, trailDuration]);

  const handleResetCamera = () => {
    const state = sceneStateRef.current;
    if (!state) return;
    state.camera.position.set(2.9, 2.2, 3.1);
    state.controls.target.set(0, 0, 0);
    state.controls.update();
    state.requestRender();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Controls bar above the 3D viewport (zero occlusion) */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {(
            [
              { axis: 'x', label: 'X', value: xColId, color: 'text-[#0076E0]' },
              { axis: 'y', label: 'Y', value: yColId, color: 'text-[#008387]' },
              { axis: 'z', label: 'Z', value: zColId, color: 'text-[#EE7425]' },
            ] as const
          ).map((item) => (
            <label key={item.axis} className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className={`font-mono font-semibold ${item.color}`}>{item.label}</span>
              <div className="relative">
                <select
                  value={item.value}
                  onChange={(e) => onAxisChange(item.axis, e.target.value)}
                  aria-label={`3D ${item.label}-as`}
                  className="appearance-none rounded-md border border-slate-300 bg-white pl-2.5 pr-7 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 max-w-[175px] truncate"
                >
                  {numericCols.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.displayLabel}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex rounded-md bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onColorModeChange('time')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                colorMode === 'time'
                  ? 'bg-[#663366] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.timeProgression}
            </button>
            <button
              type="button"
              onClick={() => onColorModeChange('cycle')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                colorMode === 'cycle'
                  ? 'bg-[#663366] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.perCycle}
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetCamera}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.resetCamera}
          </button>
        </div>
      </div>

      {/* Isolated Three.js WebGL mount container */}
      <div className="relative h-[400px] sm:h-[440px] w-full overflow-hidden rounded-md border border-slate-200 bg-white">
        <div
          ref={mountRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label={t.plot3DAria}
        />
        {numericCols.length < 3 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/90 text-sm text-slate-500">
            {t.plot3DNeed3Cols}
          </div>
        )}
      </div>

      {/* Readout footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span>
          {t.plot3DControlsHint}
        </span>
        {activePoint && (
          <span className="font-mono tabular-nums text-slate-700">
            X {formatTooltipNumber(activePoint.point.x)} · Y{' '}
            {formatTooltipNumber(activePoint.point.y)} · Z{' '}
            {formatTooltipNumber(activePoint.point.z)}
          </span>
        )}
      </div>
    </div>
  );
}

export default Plot3D;

