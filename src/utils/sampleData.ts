import { LoadedWorkbook, ParsedSheet } from '../types/data';
import { buildParsedSheet } from './fileParser';

/**
 * Generates a realistic multi-sheet sample IMU workbook:
 * - Sheet 1 ("IMU Loopanalyse"): 3-axis ACC & GYRO signals over 20 s at 100 Hz,
 *   ideal for testing Euclidean norm vectors, peak detection, 0-100% cycle overlay,
 *   Poincaré stability analysis, rotatable 3D trajectory, and synchronized playback.
 * - Sheet 2 ("Belastingmeting"): Includes deliberate duplicate "X[s]" columns
 *   to verify unique column IDs and smart left-neighbor time-axis pairing.
 */
export function createSampleWorkbook(): LoadedWorkbook {
  const cache = new Map<string, ParsedSheet>();
  const sheetNames = ['IMU Loopanalyse', 'Belastingmeting'];

  const loadSheet = (sheetName: string): ParsedSheet => {
    const cached = cache.get(sheetName);
    if (cached) return cached;

    if (sheetName === 'IMU Loopanalyse') {
      const rows: unknown[][] = [
        [
          'Tijd [s]',
          'ACC_X [m/s²]',
          'ACC_Y [m/s²]',
          'ACC_Z [m/s²]',
          'GYRO_X [deg/s]',
          'GYRO_Y [deg/s]',
          'GYRO_Z [deg/s]',
        ],
      ];

      // Simulate ~18 cyclic strides over 20 s with slight realistic variability & 1 outlier stride
      const totalSamples = 2001; // 20.00 s at 100 Hz
      let phase = 0;
      const dt = 0.01;

      for (let i = 0; i < totalSamples; i++) {
        const t = i * dt;
        // Slight stride-frequency drift + brief hesitation around t = 11.5 s (creates an outlier cycle)
        const hesitation = Math.exp(-Math.pow((t - 11.8) / 0.85, 2)) * 0.36;
        const instantFreq = 0.96 + 0.04 * Math.sin(t * 0.55) + 0.025 * Math.cos(t * 1.15) - hesitation;
        phase += 2 * Math.PI * Math.max(0.45, instantFreq) * dt;

        // Subtle amplitude modulation across strides
        const amp = 1 + 0.08 * Math.sin(t * 0.42) + 0.04 * Math.cos(t * 1.3);

        // Realistic foot/shank IMU gait-like acceleration profile
        const impact = Math.pow(Math.max(0, Math.sin(phase)), 6);
        const accX = amp * (3.2 * Math.sin(phase + 0.25) + 5.6 * impact - 1.1 * Math.sin(2 * phase));
        const accY =
          9.81 + amp * (2.6 * Math.cos(phase - 0.15) + 9.4 * impact + 1.4 * Math.sin(3 * phase - 0.5));
        const accZ = amp * (2.2 * Math.sin(phase - 0.9) + 1.8 * Math.cos(2 * phase + 0.4));

        // Coupled gyroscope signals
        const gyroX = amp * (115 * Math.sin(phase + 0.6) + 38 * Math.sin(2 * phase - 0.2));
        const gyroY = amp * (82 * Math.cos(phase - 0.4) + 24 * Math.cos(3 * phase));
        const gyroZ = amp * (145 * Math.cos(phase + 0.2) - 42 * Math.sin(2 * phase + 0.5));

        rows.push([
          Number(t.toFixed(3)),
          Number(accX.toFixed(3)),
          Number(accY.toFixed(3)),
          Number(accZ.toFixed(3)),
          Number(gyroX.toFixed(2)),
          Number(gyroY.toFixed(2)),
          Number(gyroZ.toFixed(2)),
        ]);
      }

      const sheet = buildParsedSheet(sheetName, rows);
      cache.set(sheetName, sheet);
      return sheet;
    }

    // Sheet 2: Belastingmeting (deliberate duplicate X[s] columns)
    const rows: unknown[][] = [
      ['X[s]', 'Kracht [N]', 'X[s]', 'Temperatuur [°C]', 'Verplaatsing [mm]'],
    ];

    const totalSamples = 6001; // 60 seconds at 100 Hz
    for (let i = 0; i < totalSamples; i++) {
      const t = Number((i * 0.01).toFixed(3));
      const envelope = 0.65 + 0.35 * Math.sin((t / 60) * Math.PI * 2 - Math.PI / 2);
      const force =
        180 +
        envelope * (145 * Math.sin(t * 0.85) + 42 * Math.sin(t * 2.7 + 0.6)) +
        18 * Math.exp(-Math.pow((t - 28.5) / 1.4, 2)) * 9.5 +
        Math.sin(t * 17.3) * 4.5 +
        Math.cos(t * 31.7) * 2.2;

      const tTemp = Number((t + 10).toFixed(3));
      const temp = 21.4 + 4.8 * (1 - Math.exp(-t / 24)) + 0.18 * Math.sin(t * 0.32);
      const displacement =
        12.5 + 8.2 * Math.sin(t * 0.85 - 0.35) + 1.4 * Math.sin(t * 2.7) + 0.25 * Math.cos(t * 11.2);

      rows.push([
        t,
        Number(force.toFixed(2)),
        tTemp,
        Number(temp.toFixed(3)),
        Number(displacement.toFixed(3)),
      ]);
    }

    const sheet = buildParsedSheet(sheetName, rows);
    cache.set(sheetName, sheet);
    return sheet;
  };

  return {
    fileName: 'voorbeeld_imu_meting.xlsx',
    fileType: 'sample',
    sheetNames,
    loadSheet,
  };
}
