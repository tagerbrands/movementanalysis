import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, Eye, Layers } from 'lucide-react';
import * as THREE from 'three';
import { CycleAnalysisResult } from '../types/data';
import { CanvasJpegAsset } from '../utils/exportChart';
import { useAppSettings } from '../utils/i18n';
import { formatTooltipNumber } from '../utils/numberFormat';
import {
  CameraPreset3D,
  createStudioScene,
  createTextSprite,
  disposeObject,
  downloadBranded3DSnapshotJpg,
  sampleWaterfallGradient,
  StudioSceneHandle,
} from '../utils/threeHelpers';

export interface Waterfall3DProps {
  result: CycleAnalysisResult;
  yLabel: string;
  inverted?: boolean;
  playbackX: number;
  intervalMin: number;
  intervalMax: number;
  onBackToTrajectory: () => void;
  backLabel?: string;
  onSnapshotReady?: (capture: (() => CanvasJpegAsset | null) | null) => void;
  onSnapshotCaptured?: (asset: CanvasJpegAsset) => void;
}

const _tmpColor = new THREE.Color();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();

const HALF_X = 1.5;
const HALF_Y = 0.85;
const HALF_Z = 1.15;
const FLOOR_Y = -HALF_Y - 0.14;
const MAX_WATERFALL_CYCLES = 60;

function phaseToX(idx: number): number {
  return -HALF_X + (idx / 100) * (HALF_X * 2);
}

/** Fills missing gaps linearly inside a 101-point cycle so the surface grid stays watertight */
function interpolateCycleValues(values: (number | null)[], fallback: number): number[] {
  const out = new Array<number>(101);
  let lastValidIdx = -1;
  let lastValidVal = fallback;

  for (let i = 0; i <= 100; i++) {
    const v = values[i];
    if (v !== null && Number.isFinite(v)) {
      if (lastValidIdx >= 0 && i - lastValidIdx > 1) {
        for (let k = lastValidIdx + 1; k < i; k++) {
          const frac = (k - lastValidIdx) / (i - lastValidIdx);
          out[k] = lastValidVal + (v - lastValidVal) * frac;
        }
      } else if (lastValidIdx === -1 && i > 0) {
        for (let k = 0; k < i; k++) out[k] = v;
      }
      out[i] = v;
      lastValidIdx = i;
      lastValidVal = v;
    }
  }
  if (lastValidIdx === -1) {
    out.fill(fallback);
  } else if (lastValidIdx < 100) {
    for (let k = lastValidIdx + 1; k <= 100; k++) out[k] = lastValidVal;
  }
  return out;
}

export default function Waterfall3D({
  result,
  yLabel,
  inverted = false,
  playbackX,
  intervalMin,
  intervalMax,
  onBackToTrajectory,
  backLabel,
  onSnapshotReady,
  onSnapshotCaptured,
}: Waterfall3DProps) {
  const { t, isDark, lang } = useAppSettings();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const studioRef = useRef<StudioSceneHandle | null>(null);
  const surfaceGroupRef = useRef<THREE.Group | null>(null);
  const labelsGroupRef = useRef<THREE.Group | null>(null);
  const scanLineRef = useRef<THREE.Line | null>(null);
  const scanCurtainRef = useRef<THREE.Mesh | null>(null);
  const markerGroupRef = useRef<THREE.Group | null>(null);
  const activePresetRef = useRef<CameraPreset3D>('overview');
  const [activePreset, setActivePreset] = useState<CameraPreset3D>('overview');
  const [snapshotNotice, setSnapshotNotice] = useState(false);

  // Build watertight cycle matrix (rows = cycles along Z, cols = 0..100% phase along X)
  const surfaceModel = useMemo(() => {
    const allKept = result.cycles.filter((c) => !c.isOutlier);
    if (allKept.length < 2) {
      return {
        valid: false,
        cycles: [],
        grid: [] as number[][],
        allKeptCount: allKept.length,
        yMin: 0,
        yMax: 1,
      };
    }

    const stride =
      allKept.length > MAX_WATERFALL_CYCLES
        ? Math.ceil(allKept.length / MAX_WATERFALL_CYCLES)
        : 1;
    const sampled = allKept.filter((_, i) => i % stride === 0);
    if (sampled[sampled.length - 1] !== allKept[allKept.length - 1]) {
      sampled.push(allKept[allKept.length - 1]);
    }

    let yMin = Infinity;
    let yMax = -Infinity;
    let validPointCount = 0;
    for (const c of sampled) {
      for (const v of c.values) {
        if (v !== null && Number.isFinite(v)) {
          if (v < yMin) yMin = v;
          if (v > yMax) yMax = v;
          validPointCount++;
        }
      }
    }

    if (sampled.length < 2 || validPointCount < 10 || !Number.isFinite(yMin) || !Number.isFinite(yMax)) {
      return {
        valid: false,
        cycles: [],
        grid: [] as number[][],
        allKeptCount: allKept.length,
        yMin: 0,
        yMax: 1,
      };
    }

    if (yMax - yMin < 1e-9) {
      yMin -= 1;
      yMax += 1;
    }

    const midFallback = (yMin + yMax) / 2;
    const grid = sampled.map((c) => interpolateCycleValues(c.values, midFallback));

    return {
      valid: true,
      cycles: sampled,
      grid,
      allKeptCount: allKept.length,
      yMin,
      yMax,
    };
  }, [result.cycles]);

  const yToWorld = useCallback(
    (y: number) => {
      const mid = (surfaceModel.yMin + surfaceModel.yMax) / 2;
      const half = Math.max((surfaceModel.yMax - surfaceModel.yMin) / 2, 1e-9);
      return ((y - mid) / half) * HALF_Y;
    },
    [surfaceModel.yMin, surfaceModel.yMax]
  );

  const cycleIdxToZ = useCallback(
    (rowIdx: number, rowCount: number) => {
      if (rowCount <= 1) return 0;
      // Front-to-back ordering: earliest cycle near +HALF_Z or back -HALF_Z -> earliest in back (-HALF_Z)
      return -HALF_Z + (rowIdx / (rowCount - 1)) * (HALF_Z * 2);
    },
    []
  );

  // Compute live playback scanline & marker coordinate on the waterfall surface
  const scanInfo = useMemo(() => {
    if (!surfaceModel.valid) return null;
    const cycles = surfaceModel.cycles;
    let rowIdx = 0;
    let phaseFrac = 0;
    let matched = false;

    for (let i = 0; i < cycles.length; i++) {
      const c = cycles[i];
      if (playbackX >= c.startX && playbackX <= c.endX && c.duration > 0) {
        rowIdx = i;
        phaseFrac = Math.max(0, Math.min(1, (playbackX - c.startX) / c.duration));
        matched = true;
        break;
      }
    }

    if (!matched) {
      if (playbackX < cycles[0].startX) {
        rowIdx = 0;
        phaseFrac = 0;
      } else if (playbackX > cycles[cycles.length - 1].endX) {
        rowIdx = cycles.length - 1;
        phaseFrac = 1;
      } else {
        const span = Math.max(intervalMax - intervalMin, 1e-9);
        const frac = Math.max(0, Math.min(1, (playbackX - intervalMin) / span));
        rowIdx = Math.min(cycles.length - 1, Math.floor(frac * cycles.length));
        phaseFrac = (frac * cycles.length) % 1;
      }
    }

    const phaseIdx = Math.max(0, Math.min(100, Math.round(phaseFrac * 100)));
    const rawVal = surfaceModel.grid[rowIdx][phaseIdx];
    const z = cycleIdxToZ(rowIdx, cycles.length);

    return {
      rowIdx,
      cycleNumber: cycles[rowIdx].cycleIndex,
      phaseIdx,
      rawVal,
      x: phaseToX(phaseIdx),
      y: yToWorld(rawVal),
      z,
    };
  }, [surfaceModel, playbackX, intervalMin, intervalMax, cycleIdxToZ, yToWorld]);

  const scanPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  useEffect(() => {
    if (scanInfo) {
      scanPosRef.current.set(scanInfo.x, scanInfo.y, scanInfo.z);
    }
  }, [scanInfo]);

  // Mount Three.js scene once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !surfaceModel.valid) return;

    const studio = createStudioScene({
      mount,
      initialPosition: [3.2, 2.25, 3.35],
      initialTarget: [0, -0.08, 0],
      minDistance: 1.6,
      maxDistance: 13,
      backgroundHex: isDark ? '#171a23' : '#ffffff',
    });

    // Subtle floor grid beneath landscape
    const gridHelper = new THREE.GridHelper(3.4, 12, '#cbd5e1', '#e2e8f0');
    gridHelper.scale.set(1, 1, 0.78);
    gridHelper.position.y = FLOOR_Y;
    studio.scene.add(gridHelper);

    // Axis hairlines
    const makeAxis = (a: THREE.Vector3, b: THREE.Vector3, color: string) => {
      const g = new THREE.BufferGeometry().setFromPoints([a, b]);
      return new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
    };
    studio.scene.add(
      makeAxis(
        new THREE.Vector3(-HALF_X, FLOOR_Y + 0.01, HALF_Z + 0.06),
        new THREE.Vector3(HALF_X + 0.14, FLOOR_Y + 0.01, HALF_Z + 0.06),
        '#0076E0'
      )
    );
    studio.scene.add(
      makeAxis(
        new THREE.Vector3(-HALF_X, FLOOR_Y + 0.01, HALF_Z + 0.06),
        new THREE.Vector3(-HALF_X, HALF_Y + 0.18, HALF_Z + 0.06),
        '#663366'
      )
    );
    studio.scene.add(
      makeAxis(
        new THREE.Vector3(-HALF_X, FLOOR_Y + 0.01, HALF_Z + 0.06),
        new THREE.Vector3(-HALF_X, FLOOR_Y + 0.01, -HALF_Z - 0.16),
        '#008387'
      )
    );

    const surfaceGroup = new THREE.Group();
    const labelsGroup = new THREE.Group();
    studio.scene.add(surfaceGroup);
    studio.scene.add(labelsGroup);

    // Pre-allocated synchronized scanline ridge (101 points)
    const scanLineGeo = new THREE.BufferGeometry();
    scanLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(101 * 3), 3));
    const scanLine = new THREE.Line(
      scanLineGeo,
      new THREE.LineBasicMaterial({
        color: '#E5007D',
        transparent: true,
        opacity: 0.98,
      })
    );
    scanLine.visible = false;
    studio.scene.add(scanLine);

    // Subtle translucent curtain beneath the active cycle slice
    const curtainGeo = new THREE.BufferGeometry();
    curtainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(101 * 2 * 3), 3));
    const cIndices: number[] = [];
    for (let i = 0; i < 100; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      cIndices.push(a, c, b, b, c, d);
    }
    curtainGeo.setIndex(cIndices);
    const scanCurtain = new THREE.Mesh(
      curtainGeo,
      new THREE.MeshBasicMaterial({
        color: '#E5007D',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scanCurtain.visible = false;
    studio.scene.add(scanCurtain);

    // Playback marker sphere + halo on surface
    const markerGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.056, 20, 20),
      new THREE.MeshStandardMaterial({
        color: '#E5007D',
        emissive: '#E5007D',
        emissiveIntensity: 0.42,
        roughness: 0.18,
        metalness: 0.35,
      })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 18, 18),
      new THREE.MeshBasicMaterial({
        color: '#E5007D',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    markerGroup.add(halo);
    markerGroup.add(core);
    markerGroup.visible = false;
    studio.scene.add(markerGroup);

    studio.controls.addEventListener('start', () => {
      if (activePresetRef.current === 'follow') {
        activePresetRef.current = 'overview';
        setActivePreset('overview');
      }
    });

    studioRef.current = studio;
    surfaceGroupRef.current = surfaceGroup;
    labelsGroupRef.current = labelsGroup;
    scanLineRef.current = scanLine;
    scanCurtainRef.current = scanCurtain;
    markerGroupRef.current = markerGroup;

    onSnapshotReady?.(() => studio.captureSnapshot());
    studio.requestRender();

    return () => {
      onSnapshotReady?.(null);
      studio.dispose();
      studioRef.current = null;
      surfaceGroupRef.current = null;
      labelsGroupRef.current = null;
      scanLineRef.current = null;
      scanCurtainRef.current = null;
      markerGroupRef.current = null;
    };
  }, [surfaceModel.valid]);

  // Rebuild waterfall surface mesh & ridge contours when data/theme changes
  useEffect(() => {
    const studio = studioRef.current;
    const surfaceGroup = surfaceGroupRef.current;
    const labelsGroup = labelsGroupRef.current;
    if (!studio || !surfaceGroup || !labelsGroup || !surfaceModel.valid) return;

    while (surfaceGroup.children.length > 0) {
      const c = surfaceGroup.children[0];
      surfaceGroup.remove(c);
      disposeObject(c);
    }
    while (labelsGroup.children.length > 0) {
      const c = labelsGroup.children[0];
      labelsGroup.remove(c);
      disposeObject(c);
    }

    studio.scene.background = new THREE.Color(isDark ? '#171a23' : '#ffffff');

    // Axis labels
    const labelX = createTextSprite(
      '0% – 100%',
      isDark ? '#5eb0ff' : '#0076E0',
      studio.maxAnisotropy,
      isDark,
      0.86
    );
    labelX.position.set(0, FLOOR_Y - 0.08, HALF_Z + 0.28);
    labelsGroup.add(labelX);

    const displayY = inverted ? `${yLabel} (×−1)` : yLabel;
    const labelY = createTextSprite(
      displayY,
      isDark ? '#dfa6df' : '#663366',
      studio.maxAnisotropy,
      isDark,
      0.96
    );
    labelY.position.set(-HALF_X - 0.04, HALF_Y + 0.3, HALF_Z + 0.06);
    labelsGroup.add(labelY);

    const labelZ = createTextSprite(
      `${t.waterfallCycleAxis} 1–${surfaceModel.allKeptCount}`,
      isDark ? '#2dd4bf' : '#008387',
      studio.maxAnisotropy,
      isDark,
      0.92
    );
    labelZ.position.set(-HALF_X - 0.14, FLOOR_Y - 0.04, -HALF_Z - 0.26);
    labelsGroup.add(labelZ);

    const rows = surfaceModel.grid.length;
    const cols = 101;
    const ySpan = Math.max(surfaceModel.yMax - surfaceModel.yMin, 1e-9);

    const positions = new Float32Array(rows * cols * 3);
    const colors = new Float32Array(rows * cols * 3);
    const indices: number[] = [];

    for (let r = 0; r < rows; r++) {
      const z = cycleIdxToZ(r, rows);
      const rowVals = surfaceModel.grid[r];
      for (let c = 0; c < cols; c++) {
        const vi = r * cols + c;
        const val = rowVals[c];
        const x = phaseToX(c);
        const y = yToWorld(val);
        positions[vi * 3] = x;
        positions[vi * 3 + 1] = y;
        positions[vi * 3 + 2] = z;

        const normH = (val - surfaceModel.yMin) / ySpan;
        sampleWaterfallGradient(normH, _tmpColor);
        colors[vi * 3] = _tmpColor.r;
        colors[vi * 3 + 1] = _tmpColor.g;
        colors[vi * 3 + 2] = _tmpColor.b;
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const surfGeo = new THREE.BufferGeometry();
    surfGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    surfGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    surfGeo.setIndex(indices);
    surfGeo.computeVertexNormals();

    const surfMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.45,
      metalness: 0.08,
      transparent: true,
      opacity: isDark ? 0.92 : 0.88,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    surfaceGroup.add(new THREE.Mesh(surfGeo, surfMat));

    // Crisp waterfall contour ridge lines along every cycle (subtle dark/light contrast)
    const ridgeStep = rows > 28 ? Math.ceil(rows / 24) : 1;
    const ridgeMat = new THREE.LineBasicMaterial({
      color: isDark ? '#e2e8f0' : '#334155',
      transparent: true,
      opacity: isDark ? 0.24 : 0.2,
    });
    for (let r = 0; r < rows; r += ridgeStep) {
      const z = cycleIdxToZ(r, rows);
      const rPos = new Float32Array(cols * 3);
      const rowVals = surfaceModel.grid[r];
      for (let c = 0; c < cols; c++) {
        rPos[c * 3] = phaseToX(c);
        rPos[c * 3 + 1] = yToWorld(rowVals[c]) + 0.005;
        rPos[c * 3 + 2] = z;
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
      surfaceGroup.add(new THREE.Line(rGeo, ridgeMat));
    }

    studio.requestRender();
  }, [surfaceModel, yLabel, inverted, isDark, t.waterfallCycleAxis, cycleIdxToZ, yToWorld]);

  // Synchronized scanline + curtain + marker riding on top of active cycle slice
  useEffect(() => {
    const studio = studioRef.current;
    const scanLine = scanLineRef.current;
    const scanCurtain = scanCurtainRef.current;
    const marker = markerGroupRef.current;
    if (!studio || !scanLine || !scanCurtain || !marker) return;

    if (!scanInfo || !surfaceModel.valid) {
      scanLine.visible = false;
      scanCurtain.visible = false;
      marker.visible = false;
      studio.requestRender();
      return;
    }

    const rowVals = surfaceModel.grid[scanInfo.rowIdx];
    const lineAttr = scanLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const curtainAttr = scanCurtain.geometry.getAttribute('position') as THREE.BufferAttribute;

    for (let i = 0; i <= 100; i++) {
      const x = phaseToX(i);
      const y = yToWorld(rowVals[i]) + 0.018;
      lineAttr.setXYZ(i, x, y, scanInfo.z);
      curtainAttr.setXYZ(i * 2, x, FLOOR_Y + 0.01, scanInfo.z);
      curtainAttr.setXYZ(i * 2 + 1, x, y, scanInfo.z);
    }
    lineAttr.needsUpdate = true;
    curtainAttr.needsUpdate = true;
    scanLine.visible = true;
    scanCurtain.visible = true;

    marker.visible = true;
    marker.position.set(scanInfo.x, scanInfo.y + 0.02, scanInfo.z);

    if (activePresetRef.current === 'follow') {
      _tmpVecA.set(scanInfo.x, scanInfo.y, scanInfo.z);
      _tmpVecB.set(scanInfo.x + 1.45, scanInfo.y + 1.05, scanInfo.z + 2.05);
      studio.flyTo(_tmpVecB, _tmpVecA);
    } else {
      studio.requestRender();
    }
  }, [scanInfo, surfaceModel, yToWorld]);

  const applyPreset = (preset: CameraPreset3D) => {
    const studio = studioRef.current;
    if (!studio) return;
    activePresetRef.current = preset;
    setActivePreset(preset);

    if (preset === 'overview') {
      studio.flyTo(new THREE.Vector3(3.2, 2.25, 3.35), new THREE.Vector3(0, -0.08, 0));
    } else if (preset === 'side') {
      studio.flyTo(new THREE.Vector3(0, 0.2, 4.45), new THREE.Vector3(0, -0.08, 0));
    } else if (preset === 'top') {
      studio.flyTo(new THREE.Vector3(0, 4.5, 0.08), new THREE.Vector3(0, 0, 0));
    } else if (preset === 'follow') {
      const p = scanPosRef.current;
      studio.flyTo(
        new THREE.Vector3(p.x + 1.45, p.y + 1.05, p.z + 2.05),
        new THREE.Vector3(p.x, p.y, p.z)
      );
    }
  };

  const handleSnapshot = () => {
    const studio = studioRef.current;
    if (!studio) return;
    const asset = studio.captureSnapshot();
    if (!asset) return;
    onSnapshotCaptured?.(asset);
    const displayY = inverted ? `${yLabel} (×−1)` : yLabel;
    downloadBranded3DSnapshotJpg({
      asset,
      title: `${displayY} — ${t.mode3DWaterfall}`,
      subtitle: `${t.appTitle}  ·  ${t.waterfallCyclesLabel(surfaceModel.allKeptCount)}  ·  0–100%`,
      fileNameBase: `${lang === 'en' ? 'waterfall_3d' : 'waterval_3d'}_${yLabel}`,
    });
    setSnapshotNotice(true);
    window.setTimeout(() => setSnapshotNotice(false), 3200);
  };

  if (!surfaceModel.valid) {
    return (
      <div className="flex h-[360px] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-slate-200 bg-slate-50/50 px-6 text-center">
        <Layers className="h-7 w-7 text-[#663366]/60" aria-hidden="true" />
        <p className="text-sm font-semibold text-[#663366]">{t.waterfallInsufficientTitle}</p>
        <p className="max-w-md text-xs text-slate-500">{t.waterfallInsufficientBody}</p>
        <button
          type="button"
          onClick={onBackToTrajectory}
          className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-[#663366]/35 bg-[#f5edf5]/70 px-3.5 py-1.5 text-xs font-medium text-[#663366] transition-colors hover:bg-[#f5edf5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {backLabel ?? t.backTo2D}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Camera presets & snapshot toolbar above viewport */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-0.5">
          {(
            [
              { id: 'overview', label: t.camOverview },
              { id: 'side', label: t.camSide },
              { id: 'top', label: t.camTop },
              { id: 'follow', label: t.camFollow },
            ] as { id: CameraPreset3D; label: string }[]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                activePreset === p.id
                  ? 'bg-[#663366] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.id === 'follow' && <Eye className="h-3 w-3" aria-hidden="true" />}
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {snapshotNotice && (
            <span className="text-[11px] font-medium text-[#008387]">
              {t.waterfallSnapshotSaved}
            </span>
          )}
          <button
            type="button"
            onClick={handleSnapshot}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#0076E0]/40 bg-white px-3 py-1.5 text-xs font-medium text-[#0076E0] transition-colors hover:bg-[#ebf5fe] whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            {t.snapshotJpg}
          </button>
        </div>
      </div>

      {/* Isolated WebGL viewport */}
      <div className="relative h-[400px] sm:h-[440px] w-full overflow-hidden rounded-md border border-slate-200 bg-white">
        <div
          ref={mountRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label={t.waterfallAria}
        />
      </div>

      {/* Readout footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span>{t.waterfallControlsHint}</span>
          <span
            className="inline-block h-2 w-16 rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #0076E0 0%, #008387 35%, #663366 68%, #E5007D 100%)',
            }}
            aria-hidden="true"
          />
          <span className="text-slate-400">
            {t.waterfallCyclesLabel(surfaceModel.allKeptCount)}
          </span>
        </div>
        {scanInfo && (
          <span className="font-mono tabular-nums text-slate-700">
            {t.waterfallScanActive(scanInfo.cycleNumber, scanInfo.phaseIdx)} ·{' '}
            {formatTooltipNumber(scanInfo.rawVal)}
          </span>
        )}
      </div>
    </div>
  );
}
