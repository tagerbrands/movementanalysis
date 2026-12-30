import { Info } from 'lucide-react';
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

function InfoLabel({
  label,
  tooltip,
  className = '',
}: {
  label: string;
  tooltip: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <span
        tabIndex={0}
        aria-label={tooltip}
        className="group/info relative inline-flex shrink-0 cursor-help items-center justify-center rounded-full text-slate-400 transition-colors hover:text-[#663366] focus:text-[#663366] focus:outline-none"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
        <span
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full left-0 z-30 mb-2 w-60 rounded-md border border-slate-700/80 bg-slate-900 px-2.5 py-2 text-[11px] font-normal leading-relaxed text-slate-100 opacity-0 shadow-lg transition-opacity duration-150 group-hover/info:visible group-hover/info:opacity-100 group-focus-within/info:visible group-focus-within/info:opacity-100"
        >
          {tooltip}
        </span>
      </span>
      <span className="truncate">{label}</span>
    </span>
  );
}

interface StatRowTips {
  block: string;
  count: string;
  mean: string;
  median: string;
  sd: string;
  minMax: string;
}

function StatsBlock({
  title,
  stats,
  tips,
  extraRow,
}: {
  title: string;
  stats: DescriptiveStats;
  tips: StatRowTips;
  extraRow?: { label: string; value: string; tooltip: string; emphasize?: boolean };
}) {
  const { t } = useAppSettings();

  return (
    <div className="min-w-0">
      <h4 className="mb-2.5 text-xs font-semibold text-[#663366]">
        <InfoLabel label={title} tooltip={tips.block} />
      </h4>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-xs">
        <dt className="text-slate-500">
          <InfoLabel label={t.count} tooltip={tips.count} />
        </dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">
          {formatInteger(stats.count)}
        </dd>

        {extraRow && (
          <>
            <dt className={extraRow.emphasize ? 'font-medium text-slate-700' : 'text-slate-500'}>
              <InfoLabel label={extraRow.label} tooltip={extraRow.tooltip} />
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

        <dt className="text-slate-500">
          <InfoLabel label={t.mean} tooltip={tips.mean} />
        </dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">{fmt(stats.mean)}</dd>

        <dt className="text-slate-500">
          <InfoLabel label={t.median} tooltip={tips.median} />
        </dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">{fmt(stats.median)}</dd>

        <dt className="text-slate-500">
          <InfoLabel label={t.standardDeviation} tooltip={tips.sd} />
        </dt>
        <dd className="font-mono tabular-nums text-right text-slate-900">{fmt(stats.sd)}</dd>

        <dt className="text-slate-500">
          <InfoLabel label={t.minMax} tooltip={tips.minMax} />
        </dt>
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
          tips={{
            block: t.tipBlockPeaks,
            count: t.tipPeakCount,
            mean: t.tipPeakMean,
            median: t.tipPeakMedian,
            sd: t.tipPeakSd,
            minMax: t.tipPeakMinMax,
          }}
          extraRow={{
            label: t.globalFrequency,
            value: analysis.frequencyHz !== null ? `${fmt(analysis.frequencyHz)} Hz` : '—',
            tooltip: t.tipGlobalFrequency,
            emphasize: true,
          }}
        />

        <div className="md:border-l md:border-slate-100 md:pl-8">
          <StatsBlock
            title={t.signalActiveIntervalTitle}
            stats={analysis.signalStats}
            tips={{
              block: t.tipBlockSignal,
              count: t.tipSignalCount,
              mean: t.tipSignalMean,
              median: t.tipSignalMedian,
              sd: t.tipSignalSd,
              minMax: t.tipSignalMinMax,
            }}
          />
        </div>

        <div className="md:border-l md:border-slate-100 md:pl-8">
          <StatsBlock
            title={t.intervalsTitle}
            stats={analysis.intervalStats}
            tips={{
              block: t.tipBlockIntervals,
              count: t.tipIntervalCount,
              mean: t.tipIntervalMean,
              median: t.tipIntervalMedian,
              sd: t.tipIntervalSd,
              minMax: t.tipIntervalMinMax,
            }}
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
