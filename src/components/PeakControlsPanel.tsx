import { DescriptiveStats, PeakAnalysisResult } from '../types/data';
import { useAppSettings } from '../utils/i18n';
import { formatInteger, formatTooltipNumber } from '../utils/numberFormat';

interface PeakControlsPanelProps {
  peaksEnabled: boolean;
  analysis: PeakAnalysisResult;
}

function fmt(val: number | null): string {
  return val === null || !Number.isFinite(val) ? '—' : formatTooltipNumber(val);
}

function StatsBlock({
  title,
  stats,
  extraRow,
}: {
  title: string;
  stats: DescriptiveStats;
  extraRow?: { label: string; value: string; emphasize?: boolean };
}) {
  const { t } = useAppSettings();

  return (
    <div className="min-w-0">
      <h4 className="text-xs font-semibold text-[#663366] mb-2.5">{title}</h4>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-xs">
        <dt className="text-slate-500">{t.count}</dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">
          {formatInteger(stats.count)}
        </dd>

        {extraRow && (
          <>
            <dt className={extraRow.emphasize ? 'font-medium text-slate-700' : 'text-slate-500'}>
              {extraRow.label}
            </dt>
            <dd
              className={`font-mono tabular-nums text-right ${
                extraRow.emphasize ? 'font-semibold text-[#E5007D]' : 'text-slate-900'
              }`}
            >
              {extraRow.value}
            </dd>
          </>
        )}

        <dt className="text-slate-500">{t.mean}</dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">{fmt(stats.mean)}</dd>

        <dt className="text-slate-500">{t.median}</dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">{fmt(stats.median)}</dd>

        <dt className="text-slate-500">{t.standardDeviation}</dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">{fmt(stats.sd)}</dd>

        <dt className="text-slate-500">{t.minMax}</dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">
          {stats.min !== null && stats.max !== null ? `${fmt(stats.min)} / ${fmt(stats.max)}` : '—'}
        </dd>
      </dl>
    </div>
  );
}

export function PeakControlsPanel({
  peaksEnabled,
  analysis,
}: PeakControlsPanelProps) {
  const { t } = useAppSettings();

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-baseline gap-2.5 pb-4 border-b border-slate-100">
        <h3 className="text-base font-semibold text-[#663366]">
          {t.statsHeading}
        </h3>
        <span className="text-xs text-slate-500 font-mono tabular-nums">
          {peaksEnabled
            ? t.statsPeaksSummary(analysis.peaks.length, fmt(analysis.intervalDuration))
            : t.statsPeaksDisabled}
        </span>
      </div>

      {/* Descriptive statistics & global frequency */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
        <StatsBlock
          title={t.peaksTitle}
          stats={analysis.peakStats}
          extraRow={{
            label: t.globalFrequency,
            value: analysis.frequencyHz !== null ? `${fmt(analysis.frequencyHz)} Hz` : '—',
            emphasize: true,
          }}
        />

        <div className="md:border-l md:border-slate-100 md:pl-8">
          <StatsBlock
            title={t.signalActiveIntervalTitle}
            stats={analysis.signalStats}
          />
        </div>

        <div className="md:border-l md:border-slate-100 md:pl-8">
          <StatsBlock
            title={t.intervalsTitle}
            stats={analysis.intervalStats}
          />
        </div>
      </div>

      <p className="text-xs text-slate-400">
        {t.statsFootnotePrefix}
        <span className="text-[#E5007D] font-medium">{t.markerPositive}</span>
        {' · '}
        <span className="text-[#EE7425] font-medium">{t.markerNegative}</span>
        {t.statsFootnoteSuffix}
      </p>
    </div>
  );
}
