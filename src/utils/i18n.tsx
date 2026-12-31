import { createContext, useContext } from 'react';

export type AppLang = 'nl' | 'en';

export interface Translations {
  appTitle: string;
  themeToDark: string;
  themeToLight: string;
  languageSwitchLabel: string;
  exportsAria: string;
  jpgExport: string;
  pdfExport: string;
  excelExport: string;
  // File upload
  uploadAria: string;
  chooseFileAria: string;
  readingFile: string;
  dropToImport: string;
  dragDropPrompt: string;
  supportedFormats: string;
  datasetIntroPrompt: string;
  chooseFile: string;
  otherFile: string;
  loadSampleData: string;
  rows: string;
  columns: string;
  duplicatesDistinguished: string;
  sheet: string;
  chooseSheetAria: string;
  // Errors
  errNoUsableData: string;
  errParseFailed: string;
  errSheetLoadFailed: string;
  errPdfPrefix: string;
  errPdfGeneric: string;
  errExcelPrefix: string;
  errExcelGeneric: string;
  // Main chart area
  chartsAria: string;
  nCharts: (n: number) => string;
  peaksCountShort: (n: number) => string;
  axisHint: string;
  removeBottomChartAria: string;
  addChartAria: string;
  chartBtn: string;
  pickSignal: string;
  activeForAnalysis: string;
  invertSignalAria: (label: string) => string;
  invertButtonLabel: string;
  invertActiveTitle: string;
  invertInactiveTitle: string;
  hideSidebar: string;
  showSidebar: string;
  editChartTitleAria: string;
  activeIntervalLabel: string;
  tipActiveInterval: string;
  closeChartAria: (label: string) => string;
  noValidPoints: string;
  pickOrRenameY: string;
  pickOrRenameX: string;
  emptyDatasetTitle: string;
  emptyDatasetBodyPrefix: string;
  emptyDatasetBodySuffix: string;
  // Axis picker
  axisPickerTitleAttr: (axis: 'x' | 'y') => string;
  closeAxisPicker: string;
  newDisplayName: string;
  saveName: string;
  cancelRename: string;
  renameTitle: string;
  renameAria: (label: string) => string;
  axisRenameHint: string;
  rowIndexLabel: string;
  textMeta: string;
  vectorMeta: string;
  // Interval selector
  fromX: string;
  toX: string;
  intervalStartAria: string;
  intervalEndAria: string;
  resetZoom: string;
  // Playback bar
  pausePlayback: string;
  startPlayback: string;
  resetPlayback: string;
  playbackPosAria: (xLabel: string) => string;
  speed: string;
  playbackSpeedAria: string;
  trail: string;
  trailLengthAria: string;
  trailShort: string;
  trailSubtle: string;
  trailLong: string;
  trailExtra: string;
  // Chart sidebar
  sidebarAria: string;
  createResultant: string;
  axes2: string;
  axes3: string;
  closeResultant: string;
  resultantAxisAria: (axis: string) => string;
  resultantNameAria: string;
  resultantDefault: string;
  calculate: string;
  removeVectorAria: (name: string) => string;
  signalOffset: string;
  offsetReset: string;
  offsetHint: string;
  peakDetection: string;
  on: string;
  off: string;
  peakDirection: string;
  dirPositive: string;
  dirNegative: string;
  dirBoth: string;
  minPeakHeight: string;
  clear: string;
  noThreshold: string;
  minHeightSliderAria: string;
  minDistance: string;
  minDistanceSliderAria: string;
  minDistanceUnitAria: string;
  samplesUnit: string;
  prominenceOptional: string;
  optional: string;
  peaksWord: string;
  // TimeSeriesChart
  positivePeak: string;
  negativePeak: string;
  thresholdLabel: (val: string) => string;
  distanceIntervalLabel: (val: string) => string;
  chartAriaLabel: (yLabel: string, xLabel: string) => string;
  // Tabs
  analysesAria: string;
  tabPartsAria: string;
  tabPeaks: string;
  tabCycles: string;
  tabStability: string;
  tab3D: string;
  // PeakControlsPanel
  statsHeading: string;
  statsPeaksSummary: (count: number, dur: string) => string;
  statsPeaksDisabled: string;
  peaksTitle: string;
  signalActiveIntervalTitle: string;
  intervalsTitle: string;
  count: string;
  globalFrequency: string;
  mean: string;
  median: string;
  standardDeviation: string;
  minMax: string;
  statsFootnotePrefix: string;
  markerPositive: string;
  markerNegative: string;
  statsFootnoteSuffix: string;
  // Stats & Peak Overview info tooltips
  tipBlockPeaks: string;
  tipBlockSignal: string;
  tipBlockIntervals: string;
  tipPeakCount: string;
  tipGlobalFrequency: string;
  tipPeakMean: string;
  tipPeakMedian: string;
  tipPeakSd: string;
  tipPeakMinMax: string;
  tipSignalCount: string;
  tipSignalMean: string;
  tipSignalMedian: string;
  tipSignalSd: string;
  tipSignalMinMax: string;
  tipIntervalCount: string;
  tipIntervalMean: string;
  tipIntervalMedian: string;
  tipIntervalSd: string;
  tipIntervalMinMax: string;
  // CyclePlot
  modeAll: string;
  modeSummary: string;
  modeBoth: string;
  exportAsJpg: string;
  excludeOutliers: string;
  outlierToleranceAria: string;
  toleranceMedian: (pct: number) => string;
  keptCount: (n: number) => string;
  excludedCount: (n: number) => string;
  cyclesEmpty: string;
  cycleXTitle: string;
  cyclePhaseTitle: (pct: number) => string;
  cycleMean: string;
  cycleMedianDur: string;
  cycleMeanDurKept: string;
  cycleSdDur: string;
  cyclesAria: (yLabel: string) => string;
  // PoincarePlot / Stability
  stabilityTitle: string;
  intervalPairsCount: (n: number) => string;
  cyclesAnalyzed: (n: number) => string;
  colMetric: string;
  colDescription: string;
  colValue: string;
  colUnit: string;
  unitRatio: string;
  descSd1: string;
  descSd2: string;
  descRatio: string;
  descLyapunov: string;
  stabilityCaption: string;
  poincareIntervalsTitle: string;
  poincareAmplitudesTitle: string;
  pairsCount: (n: number) => string;
  poincareIntervalEmpty: string;
  poincareAmplitudeEmpty: string;
  poincareIntervalTooltip: string;
  poincareAmplitudeTooltip: string;
  poincareIntervalX: (unit: string) => string;
  poincareIntervalY: (unit: string) => string;
  poincareAmplitudeX: (yLabel: string) => string;
  poincareAmplitudeY: (yLabel: string) => string;
  // Plot3D
  timeProgression: string;
  perCycle: string;
  resetCamera: string;
  plot3DAria: string;
  plot3DNeed3Cols: string;
  plot3DControlsHint: string;
  // Shared 3D presets & lazy loading
  loading3D: string;
  camOverview: string;
  camSide: string;
  camTop: string;
  camFollow: string;
  snapshotJpg: string;
  // Cycle 2D / 3D Ribbon
  view2DOverlay: string;
  view3DRibbon: string;
  ribbonAria: string;
  ribbonControlsHint: string;
  ribbonInsufficientTitle: string;
  ribbonInsufficientBody: string;
  backTo2D: string;
  ribbonDepthAxis: string;
  ribbonPeakHint: string;
  // 3D Trajectory / Waterfall
  mode3DTrajectory: string;
  mode3DWaterfall: string;
  waterfallAria: string;
  waterfallControlsHint: string;
  waterfallInsufficientTitle: string;
  waterfallInsufficientBody: string;
  backToTrajectory: string;
  waterfallCycleAxis: string;
  waterfallCyclesLabel: (n: number) => string;
  waterfallScanActive: (cycleIdx: number, pct: number) => string;
  waterfallSnapshotSaved: string;
  ribbonSnapshotSaved: string;
}

const NL: Translations = {
  appTitle: 'Data-analyse',
  themeToDark: 'Schakel naar donkere modus',
  themeToLight: 'Schakel naar lichte modus',
  languageSwitchLabel: 'Taal wisselen',
  exportsAria: 'Exportacties',
  jpgExport: 'JPG-export',
  pdfExport: 'PDF-export',
  excelExport: 'Excel-export',

  uploadAria: 'Bestandsupload',
  chooseFileAria: 'Kies een Excel- of CSV-bestand',
  readingFile: 'Bestand wordt ingelezen...',
  dropToImport: 'Laat het bestand los om te importeren',
  dragDropPrompt: 'Sleep een Excel- of CSV-bestand hierheen',
  supportedFormats: 'Ondersteunt .xlsx, .xls en .csv.',
  datasetIntroPrompt: 'Voer hier een dataset in met minimaal 2 kolommen: tijd en data.',
  chooseFile: 'Kies bestand',
  otherFile: 'Ander bestand',
  loadSampleData: 'Laad voorbeelddata',
  rows: 'rijen',
  columns: 'kolommen',
  duplicatesDistinguished: 'dubbele kolomnamen onderscheiden',
  sheet: 'Tabblad',
  chooseSheetAria: 'Kies Excel-tabblad',

  errNoUsableData: 'Het gekozen bestand of eerste tabblad bevat geen bruikbare gegevens.',
  errParseFailed: 'Er is een fout opgetreden bij het inlezen van het bestand.',
  errSheetLoadFailed: 'Kon het geselecteerde tabblad niet laden.',
  errPdfPrefix: 'PDF-export mislukt:',
  errPdfGeneric: 'Er is een fout opgetreden bij het genereren van het PDF-rapport.',
  errExcelPrefix: 'Excel-export mislukt:',
  errExcelGeneric: 'Er is een fout opgetreden bij het genereren van het Excel-bestand.',

  chartsAria: 'Interactieve lijngrafieken',
  nCharts: (n) => `${n} grafieken`,
  peaksCountShort: (n) => `${n} pieken`,
  axisHint: 'Klik op een asnaam om te kiezen of hernoemen',
  removeBottomChartAria: 'Verwijder onderste grafiek',
  addChartAria: 'Voeg grafiek toe',
  chartBtn: 'Grafiek',
  pickSignal: 'Kies signaal',
  activeForAnalysis: '· actief voor analyse',
  invertSignalAria: (label) => `Inverteer signaal ${label} (×−1)`,
  invertButtonLabel: 'Inverteren',
  invertActiveTitle: 'Inversie actief (× −1) — klik om te herstellen',
  invertInactiveTitle: 'Signaal inverteren (× −1)',
  hideSidebar: 'Verberg zijmenu',
  showSidebar: 'Toon zijmenu',
  editChartTitleAria: 'Klik om grafiektitel aan te passen',
  activeIntervalLabel: 'Interval',
  tipActiveInterval: 'Totale duur van het actieve tijdsinterval dat voor de grafiek en berekeningen wordt gebruikt.',
  closeChartAria: (label) => `Sluit grafiek ${label}`,
  noValidPoints: 'Geen geldige meetpunten binnen dit interval.',
  pickOrRenameY: 'Kies of hernoem Y-as signaal',
  pickOrRenameX: 'Kies of hernoem tijdlijn (X-as)',
  emptyDatasetTitle: 'Nog geen dataset geladen',
  emptyDatasetBodyPrefix: 'Upload hierboven een Excel- of CSV-bestand, of klik op ',
  emptyDatasetBodySuffix:
    ' om IMU-vectoren, piekdetectie, cyclusanalyse, stabiliteitsmaten en de roteerbare 3D-grafiek met playback direct te testen.',

  axisPickerTitleAttr: (axis) =>
    `Klik om ${axis === 'x' ? 'X-as (tijdlijn)' : 'Y-as (signaal)'} te wijzigen of te hernoemen`,
  closeAxisPicker: 'Sluit as-kiezer',
  newDisplayName: 'Nieuwe weergavenaam',
  saveName: 'Bewaar naam',
  cancelRename: 'Annuleer hernoemen',
  renameTitle: 'Hernoem weergavenaam',
  renameAria: (label) => `Hernoem ${label}`,
  axisRenameHint: 'Klik op het potloodicoon om een naam aan te passen.',
  rowIndexLabel: 'Rijnummer (index)',
  textMeta: 'tekst',
  vectorMeta: 'vector',

  fromX: 'Van X',
  toX: 'Tot X',
  intervalStartAria: 'Begin van het tijdsinterval',
  intervalEndAria: 'Einde van het tijdsinterval',
  resetZoom: 'Reset zoom',

  pausePlayback: 'Pauzeer afspelen',
  startPlayback: 'Speel tijdlijn af',
  resetPlayback: 'Reset afspeelpositie',
  playbackPosAria: (xLabel) => `Afspeelpositie op ${xLabel}`,
  speed: 'Snelheid',
  playbackSpeedAria: 'Afspeelsnelheid',
  trail: 'Trail',
  trailLengthAria: 'Lengte van de trail',
  trailShort: 'Kort (2%)',
  trailSubtle: 'Subtiel (6%)',
  trailLong: 'Lang (12%)',
  trailExtra: 'Extra (20%)',

  sidebarAria: 'Grafiekopties en piekdetectie',
  createResultant: 'Creëer resultante',
  axes2: '2 assen',
  axes3: '3 assen',
  closeResultant: 'Sluit resultante',
  resultantAxisAria: (axis) => `Resultante as ${axis}`,
  resultantNameAria: 'Naam resultante',
  resultantDefault: 'Resultante',
  calculate: 'Bereken',
  removeVectorAria: (name) => `Verwijder ${name}`,
  signalOffset: 'Offset',
  offsetReset: 'Reset',
  offsetHint: 'Verschuift de Y-waarden van de actieve grafiek.',
  peakDetection: 'Piekdetectie',
  on: 'Aan',
  off: 'Uit',
  peakDirection: 'Piekrichting',
  dirPositive: 'Positief',
  dirNegative: 'Negatief',
  dirBoth: 'Beide',
  minPeakHeight: 'Minimale piekhoogte',
  clear: 'Wis',
  noThreshold: 'Geen drempel',
  minHeightSliderAria: 'Minimale piekhoogte slider',
  minDistance: 'Minimale afstand',
  minDistanceSliderAria: 'Minimale afstand slider',
  minDistanceUnitAria: 'Eenheid voor minimale afstand',
  samplesUnit: 'samples',
  prominenceOptional: 'Prominentie (optioneel)',
  optional: 'Optioneel',
  peaksWord: 'pieken',

  positivePeak: 'Positieve piek',
  negativePeak: 'Negatieve piek',
  thresholdLabel: (val) => `Drempel ${val}`,
  distanceIntervalLabel: (val) => `Afstand ${val}`,
  chartAriaLabel: (yLabel, xLabel) => `Lijngrafiek van ${yLabel} uitgezet tegen ${xLabel}`,

  analysesAria: 'Signaal- en bewegingsanalyses',
  tabPartsAria: 'Analyse-onderdelen',
  tabPeaks: 'Pieken & Statistieken',
  tabCycles: 'Cycli (0–100%)',
  tabStability: 'Stabiliteit',
  tab3D: '3D data',

  statsHeading: 'Statistieken & Piekoverzicht',
  statsPeaksSummary: (count, dur) => `${count} pieken · interval ${dur}`,
  statsPeaksDisabled: 'Piekdetectie staat uit (rechts in te schakelen)',
  peaksTitle: 'Pieken',
  signalActiveIntervalTitle: 'Signaal (actief interval)',
  intervalsTitle: 'Piek-tot-piek intervallen',
  count: 'Aantal',
  globalFrequency: 'Globale frequentie',
  mean: 'Gemiddelde',
  median: 'Mediaan',
  standardDeviation: 'Standaarddeviatie',
  minMax: 'Min / Max',
  statsFootnotePrefix: 'Globale frequentie = aantal pieken / duur van het actieve interval. Markers: ',
  markerPositive: '▲ positief',
  markerNegative: '▼ negatief',
  statsFootnoteSuffix: '.',
  tipBlockPeaks: 'Overzicht van alle gedetecteerde pieken binnen het actieve tijdsinterval op basis van de gekozen drempel, richting en afstand.',
  tipBlockSignal: 'Beschrijvende statistieken berekend over alle geldige signaalwaarden binnen het actieve tijdsinterval (inclusief eventuele ×−1 inversie).',
  tipBlockIntervals: 'Tijds- of sample-afstand tussen telkens twee opeenvolgende gedetecteerde pieken binnen het actieve interval.',
  tipPeakCount: 'Totaal aantal gedetecteerde pieken in het actieve interval dat voldoet aan alle ingestelde detectiecriteria.',
  tipGlobalFrequency: 'Berekend als het aantal gedetecteerde pieken gedeeld door de totale duur van het actieve tijdsinterval (in Hz).',
  tipPeakMean: 'Rekenkundig gemiddelde van de amplitudes (Y-waarden) van alle gedetecteerde pieken.',
  tipPeakMedian: 'Middelste piekamplitude wanneer alle gedetecteerde pieken van laag naar hoog worden gesorteerd.',
  tipPeakSd: 'Maat voor de spreiding van de piekamplitudes rond het gemiddelde (hogere waarde = meer variatie in piekhoogte).',
  tipPeakMinMax: 'Laagste en hoogste amplitude onder de gedetecteerde pieken binnen het actieve interval.',
  tipSignalCount: 'Aantal geldige (niet-lege) meetpunten van het signaal binnen het actieve tijdsinterval.',
  tipSignalMean: 'Rekenkundig gemiddelde van alle geldige signaalwaarden binnen het actieve tijdsinterval.',
  tipSignalMedian: 'Middelste signaalwaarde (50e percentiel) binnen het actieve tijdsinterval; minder gevoelig voor uitschieters.',
  tipSignalSd: 'Maat voor de algemene spreiding van het signaal rond het gemiddelde in het actieve tijdsinterval.',
  tipSignalMinMax: 'Laagste en hoogste signaalwaarde die binnen het actieve tijdsinterval voorkomen.',
  tipIntervalCount: 'Aantal intervallen tussen opeenvolgende pieken (altijd gelijk aan aantal pieken min 1).',
  tipIntervalMean: 'Gemiddelde tijds- of sample-duur tussen twee opeenvolgende pieken.',
  tipIntervalMedian: 'Middelste intervalduur; robuuste maat voor de typische cyclusduur bij eventuele uitschieters.',
  tipIntervalSd: 'Maat voor de variatie in duur tussen de piek-tot-piek intervallen (lage waarde = regelmatige ritmiek).',
  tipIntervalMinMax: 'Kortste en langste tijd of sample-afstand tussen twee opeenvolgende pieken.',

  modeAll: 'Alleen alle cycli',
  modeSummary: 'Alleen gemiddelde + SD',
  modeBoth: 'Beide',
  exportAsJpg: 'Exporteer als JPG',
  excludeOutliers: 'Outliers uitsluiten',
  outlierToleranceAria: 'Tolerantie rond mediane cyclusduur',
  toleranceMedian: (pct) => `±${pct}% t.o.v. mediaan`,
  keptCount: (n) => `${n} behouden`,
  excludedCount: (n) => `${n} uitgesloten`,
  cyclesEmpty:
    'Activeer piekdetectie in het rechter zijmenu met minimaal 2 pieken om cycli van 0–100% te segmenteren.',
  cycleXTitle: 'Genormaliseerde cyclus (0–100%)',
  cyclePhaseTitle: (pct) => `Cyclusfase: ${pct}%`,
  cycleMean: 'Gemiddelde',
  cycleMedianDur: 'Mediane duur: ',
  cycleMeanDurKept: 'Gem. duur (behouden): ',
  cycleSdDur: 'SD duur: ',
  cyclesAria: (yLabel) => `Genormaliseerde cyclusoverlay voor ${yLabel}`,

  stabilityTitle: 'Stabiliteit',
  intervalPairsCount: (n) => `${n} intervalparen`,
  cyclesAnalyzed: (n) => `${n} cycli geanalyseerd`,
  colMetric: 'Uitkomstmaat',
  colDescription: 'Toelichting',
  colValue: 'Waarde',
  colUnit: 'Eenheid / Notatie',
  unitRatio: 'verhouding',
  descSd1:
    'Meet de sterkte waarin opeenvolgende cycli van elkaar verschillen. Een hogere waarde betekent meer variatie tussen opeenvolgende cycli.',
  descSd2:
    'Meet de mate waarin de cycli over de gehele meetreeks variëren. Een hogere waarde betekent meer variatie gedurende de gehele meting.',
  descRatio:
    'Geeft de verhouding weer tussen kortetermijn- en langetermijnvariabiliteit. Een hogere waarde wijst erop dat variatie tussen opvolgende cycli kleiner zijn dan de variatie van cycli die over de gehele meetreeks plaatsvindt.',
  descLyapunov:
    'Geeft aan hoe snel kleine verschillen tussen vergelijkbare bewegingstrajecten groter worden. Hoe lager deze waarde, hoe hoger de lokale dynamische stabiliteit.',
  stabilityCaption:
    'De tabel toont SD1, SD2 en SD1/SD2 op basis van de Poincaré-intervallen en de Short-term Largest Lyapunov Exponent (Rosenstein-schatting) op het actieve tijdsinterval.',
  poincareIntervalsTitle: 'Intervallen (Iₙ₊₁ vs Iₙ)',
  poincareAmplitudesTitle: 'Piekamplitudes (Aₙ₊₁ vs Aₙ)',
  pairsCount: (n) => `${n} paren`,
  poincareIntervalEmpty:
    'Er zijn minimaal 3 pieken nodig om interval-paren (Iₙ₊₁ vs Iₙ) te plotten.',
  poincareAmplitudeEmpty:
    'Er zijn minimaal 2 pieken nodig om amplitudeparen (Aₙ₊₁ vs Aₙ) te plotten.',
  poincareIntervalTooltip: 'Intervalpaar (Iₙ, Iₙ₊₁)',
  poincareAmplitudeTooltip: 'Amplitudepaar (Aₙ, Aₙ₊₁)',
  poincareIntervalX: (unit) => `Iₙ — Interval (${unit})`,
  poincareIntervalY: (unit) => `Iₙ₊₁ — Interval (${unit})`,
  poincareAmplitudeX: (yLabel) => `Aₙ — ${yLabel}`,
  poincareAmplitudeY: (yLabel) => `Aₙ₊₁ — ${yLabel}`,

  timeProgression: 'Tijdverloop',
  perCycle: 'Per cyclus',
  resetCamera: 'Reset camera',
  plot3DAria: 'Roteerbare 3D-grafiek van drie gekozen assen',
  plot3DNeed3Cols: 'Er zijn minimaal 3 numerieke kolommen nodig voor de 3D-grafiek.',
  plot3DControlsHint:
    'Sleep om te roteren · Scroll om te zoomen · Rechtermuisknop om te verschuiven',

  loading3D: '3D-weergave wordt geladen...',
  camOverview: 'Overzicht',
  camSide: 'Zijaanzicht',
  camTop: 'Bovenaanzicht',
  camFollow: 'Volg afspelen',
  snapshotJpg: 'Snapshot (JPG)',

  view2DOverlay: '2D Overlay',
  view3DRibbon: '3D Lint',
  ribbonAria: '3D-bewegingslint van genormaliseerde cycli (0–100%)',
  ribbonControlsHint: 'Sleep om te roteren · Scroll om te zoomen · Verloop: 0% → 100%',
  ribbonInsufficientTitle: 'Onvoldoende cycli voor 3D Lint',
  ribbonInsufficientBody:
    'Activeer piekdetectie met minimaal 1 volledige cyclus (2 pieken) om het 3D-bewegingslint te bouwen.',
  backTo2D: 'Terug naar 2D Overlay',
  ribbonDepthAxis: 'Cycli',
  ribbonPeakHint: 'Ringen = gedetecteerde pieken',

  mode3DTrajectory: '3D Traject',
  mode3DWaterfall: '3D Waterval',
  waterfallAria: '3D-waterval-landschap van opeenvolgende cycli',
  waterfallControlsHint: 'Sleep om te roteren · Scroll om te zoomen · Scanlijn volgt playback',
  waterfallInsufficientTitle: 'Te weinig cycli voor 3D Waterval',
  waterfallInsufficientBody:
    'Schakel piekdetectie in met minimaal 2 behouden cycli (3 pieken) om het 3D-oppervlak op te bouwen.',
  backToTrajectory: 'Terug naar 3D Traject',
  waterfallCycleAxis: 'Cyclus',
  waterfallCyclesLabel: (n) => `${n} cycli in landschap`,
  waterfallScanActive: (cycleIdx, pct) => `Scanlijn: cyclus ${cycleIdx} · ${pct}%`,
  waterfallSnapshotSaved: 'Waterval-snapshot toegevoegd voor PDF-rapport & JPG opgeslagen.',
  ribbonSnapshotSaved: '3D-lint snapshot toegevoegd voor PDF-rapport & JPG opgeslagen.',
};

const EN: Translations = {
  appTitle: 'Data Analysis',
  themeToDark: 'Switch to dark mode',
  themeToLight: 'Switch to light mode',
  languageSwitchLabel: 'Switch language',
  exportsAria: 'Export actions',
  jpgExport: 'JPG-export',
  pdfExport: 'PDF-export',
  excelExport: 'Excel-export',

  uploadAria: 'File upload',
  chooseFileAria: 'Choose an Excel or CSV file',
  readingFile: 'Reading file...',
  dropToImport: 'Drop the file to import',
  dragDropPrompt: 'Drag and drop an Excel or CSV file here',
  supportedFormats: 'Supports .xlsx, .xls and .csv.',
  datasetIntroPrompt: 'Enter a dataset here with at least 2 columns: time and data.',
  chooseFile: 'Choose file',
  otherFile: 'Another file',
  loadSampleData: 'Load sample data',
  rows: 'rows',
  columns: 'columns',
  duplicatesDistinguished: 'duplicate headers disambiguated',
  sheet: 'Sheet',
  chooseSheetAria: 'Choose Excel sheet',

  errNoUsableData: 'The selected file or first sheet contains no usable data.',
  errParseFailed: 'An error occurred while reading the file.',
  errSheetLoadFailed: 'Could not load the selected sheet.',
  errPdfPrefix: 'PDF export failed:',
  errPdfGeneric: 'An error occurred while generating the PDF report.',
  errExcelPrefix: 'Excel export failed:',
  errExcelGeneric: 'An error occurred while generating the Excel file.',

  chartsAria: 'Interactive line charts',
  nCharts: (n) => `${n} charts`,
  peaksCountShort: (n) => `${n} peaks`,
  axisHint: 'Click an axis label to select or rename',
  removeBottomChartAria: 'Remove bottom chart',
  addChartAria: 'Add chart',
  chartBtn: 'Chart',
  pickSignal: 'Select signal',
  activeForAnalysis: '· active for analysis',
  invertSignalAria: (label) => `Invert signal ${label} (×−1)`,
  invertButtonLabel: 'Invert',
  invertActiveTitle: 'Inversion active (× −1) — click to restore',
  invertInactiveTitle: 'Invert signal (× −1)',
  hideSidebar: 'Hide sidebar',
  showSidebar: 'Show sidebar',
  editChartTitleAria: 'Click to edit chart title',
  activeIntervalLabel: 'Interval',
  tipActiveInterval: 'Total duration of the active time interval used for the chart and calculations.',
  closeChartAria: (label) => `Close chart ${label}`,
  noValidPoints: 'No valid data points within this interval.',
  pickOrRenameY: 'Select or rename Y-axis signal',
  pickOrRenameX: 'Select or rename timeline (X-axis)',
  emptyDatasetTitle: 'No dataset loaded yet',
  emptyDatasetBodyPrefix: 'Upload an Excel or CSV file above, or click ',
  emptyDatasetBodySuffix:
    ' to explore IMU vectors, peak detection, cycle analysis, stability metrics and the rotatable 3D plot with playback.',

  axisPickerTitleAttr: (axis) =>
    `Click to change or rename ${axis === 'x' ? 'X-axis (timeline)' : 'Y-axis (signal)'}`,
  closeAxisPicker: 'Close axis picker',
  newDisplayName: 'New display name',
  saveName: 'Save name',
  cancelRename: 'Cancel rename',
  renameTitle: 'Rename display label',
  renameAria: (label) => `Rename ${label}`,
  axisRenameHint: 'Click the pencil icon to edit a display name.',
  rowIndexLabel: 'Row number (index)',
  textMeta: 'text',
  vectorMeta: 'vector',

  fromX: 'From X',
  toX: 'To X',
  intervalStartAria: 'Start of time interval',
  intervalEndAria: 'End of time interval',
  resetZoom: 'Reset zoom',

  pausePlayback: 'Pause playback',
  startPlayback: 'Play timeline',
  resetPlayback: 'Reset playback position',
  playbackPosAria: (xLabel) => `Playback position on ${xLabel}`,
  speed: 'Speed',
  playbackSpeedAria: 'Playback speed',
  trail: 'Trail',
  trailLengthAria: 'Trail length',
  trailShort: 'Short (2%)',
  trailSubtle: 'Subtle (6%)',
  trailLong: 'Long (12%)',
  trailExtra: 'Extra (20%)',

  sidebarAria: 'Chart options and peak detection',
  createResultant: 'Create resultant',
  axes2: '2 axes',
  axes3: '3 axes',
  closeResultant: 'Close resultant',
  resultantAxisAria: (axis) => `Resultant axis ${axis}`,
  resultantNameAria: 'Resultant name',
  resultantDefault: 'Resultant',
  calculate: 'Compute',
  removeVectorAria: (name) => `Remove ${name}`,
  signalOffset: 'Offset',
  offsetReset: 'Reset',
  offsetHint: 'Shifts the Y values of the active chart.',
  peakDetection: 'Peak detection',
  on: 'On',
  off: 'Off',
  peakDirection: 'Peak direction',
  dirPositive: 'Positive',
  dirNegative: 'Negative',
  dirBoth: 'Both',
  minPeakHeight: 'Minimum peak height',
  clear: 'Clear',
  noThreshold: 'No threshold',
  minHeightSliderAria: 'Minimum peak height slider',
  minDistance: 'Minimum distance',
  minDistanceSliderAria: 'Minimum distance slider',
  minDistanceUnitAria: 'Unit for minimum distance',
  samplesUnit: 'samples',
  prominenceOptional: 'Prominence (optional)',
  optional: 'Optional',
  peaksWord: 'peaks',

  positivePeak: 'Positive peak',
  negativePeak: 'Negative peak',
  thresholdLabel: (val) => `Threshold ${val}`,
  distanceIntervalLabel: (val) => `Distance ${val}`,
  chartAriaLabel: (yLabel, xLabel) => `Line chart of ${yLabel} versus ${xLabel}`,

  analysesAria: 'Signal and motion analyses',
  tabPartsAria: 'Analysis sections',
  tabPeaks: 'Peaks & Statistics',
  tabCycles: 'Cycles (0–100%)',
  tabStability: 'Stability',
  tab3D: '3D data',

  statsHeading: 'Statistics & Peak Summary',
  statsPeaksSummary: (count, dur) => `${count} peaks · interval ${dur}`,
  statsPeaksDisabled: 'Peak detection is off (enable on the right)',
  peaksTitle: 'Peaks',
  signalActiveIntervalTitle: 'Signal (active interval)',
  intervalsTitle: 'Peak-to-peak intervals',
  count: 'Count',
  globalFrequency: 'Global frequency',
  mean: 'Mean',
  median: 'Median',
  standardDeviation: 'Standard deviation',
  minMax: 'Min / Max',
  statsFootnotePrefix: 'Global frequency = peak count / active interval duration. Markers: ',
  markerPositive: '▲ positive',
  markerNegative: '▼ negative',
  statsFootnoteSuffix: '.',
  tipBlockPeaks: 'Summary of all peaks detected within the active time interval using the selected threshold, direction, and distance.',
  tipBlockSignal: 'Descriptive statistics computed over all valid signal samples in the active time interval (including any ×−1 inversion).',
  tipBlockIntervals: 'Time or sample distance between each pair of consecutive detected peaks in the active interval.',
  tipPeakCount: 'Total number of detected peaks in the active interval matching all active detection criteria.',
  tipGlobalFrequency: 'Calculated as the total number of detected peaks divided by the duration of the active time interval (in Hz).',
  tipPeakMean: 'Arithmetic mean of the amplitudes (Y values) across all detected peaks.',
  tipPeakMedian: 'Middle peak amplitude when all detected peaks are sorted from lowest to highest.',
  tipPeakSd: 'Spread of peak amplitudes around the mean (higher value indicates more variation in peak height).',
  tipPeakMinMax: 'Lowest and highest amplitude among detected peaks in the active interval.',
  tipSignalCount: 'Number of valid (non-empty) signal samples within the active time interval.',
  tipSignalMean: 'Arithmetic mean of all valid signal values within the active time interval.',
  tipSignalMedian: 'Middle signal value (50th percentile) in the active interval; less sensitive to outliers.',
  tipSignalSd: 'Overall spread of the signal values around the mean within the active interval.',
  tipSignalMinMax: 'Lowest and highest signal values observed within the active interval.',
  tipIntervalCount: 'Number of intervals between consecutive peaks (always equals peak count minus 1).',
  tipIntervalMean: 'Average time or sample duration between two consecutive peaks.',
  tipIntervalMedian: 'Middle interval duration; a robust indicator of typical cycle duration when outliers occur.',
  tipIntervalSd: 'Variation in duration across peak-to-peak intervals (low value indicates regular rhythm).',
  tipIntervalMinMax: 'Shortest and longest time or sample gap between two consecutive peaks.',

  modeAll: 'All cycles only',
  modeSummary: 'Mean + SD only',
  modeBoth: 'Both',
  exportAsJpg: 'Export as JPG',
  excludeOutliers: 'Exclude outliers',
  outlierToleranceAria: 'Tolerance around median cycle duration',
  toleranceMedian: (pct) => `±${pct}% of median`,
  keptCount: (n) => `${n} kept`,
  excludedCount: (n) => `${n} excluded`,
  cyclesEmpty:
    'Enable peak detection in the right sidebar with at least 2 peaks to segment cycles from 0–100%.',
  cycleXTitle: 'Normalized cycle (0–100%)',
  cyclePhaseTitle: (pct) => `Cycle phase: ${pct}%`,
  cycleMean: 'Mean',
  cycleMedianDur: 'Median duration: ',
  cycleMeanDurKept: 'Mean duration (kept): ',
  cycleSdDur: 'SD duration: ',
  cyclesAria: (yLabel) => `Normalized cycle overlay for ${yLabel}`,

  stabilityTitle: 'Stability',
  intervalPairsCount: (n) => `${n} interval pairs`,
  cyclesAnalyzed: (n) => `${n} cycles analyzed`,
  colMetric: 'Metric',
  colDescription: 'Description',
  colValue: 'Value',
  colUnit: 'Unit / Notation',
  unitRatio: 'ratio',
  descSd1:
    'Measures how strongly consecutive cycles differ from each other. A higher value indicates greater variation between successive cycles.',
  descSd2:
    'Measures how much cycles vary across the entire recording. A higher value indicates more variation throughout the entire measurement.',
  descRatio:
    'Expresses the ratio between short-term and long-term variability. A higher value indicates that the variation between successive cycles is smaller than the variation of cycles occurring across the entire measurement series.',
  descLyapunov:
    'Indicates how rapidly small differences between similar movement trajectories diverge. A lower value indicates higher local dynamic stability.',
  stabilityCaption:
    'The table shows SD1, SD2 and SD1/SD2 based on the Poincaré intervals and the Short-term Largest Lyapunov Exponent (Rosenstein estimate) on the active time interval.',
  poincareIntervalsTitle: 'Intervals (Iₙ₊₁ vs Iₙ)',
  poincareAmplitudesTitle: 'Peak amplitudes (Aₙ₊₁ vs Aₙ)',
  pairsCount: (n) => `${n} pairs`,
  poincareIntervalEmpty:
    'At least 3 peaks are required to plot interval pairs (Iₙ₊₁ vs Iₙ).',
  poincareAmplitudeEmpty:
    'At least 2 peaks are required to plot amplitude pairs (Aₙ₊₁ vs Aₙ).',
  poincareIntervalTooltip: 'Interval pair (Iₙ, Iₙ₊₁)',
  poincareAmplitudeTooltip: 'Amplitude pair (Aₙ, Aₙ₊₁)',
  poincareIntervalX: (unit) => `Iₙ — Interval (${unit})`,
  poincareIntervalY: (unit) => `Iₙ₊₁ — Interval (${unit})`,
  poincareAmplitudeX: (yLabel) => `Aₙ — ${yLabel}`,
  poincareAmplitudeY: (yLabel) => `Aₙ₊₁ — ${yLabel}`,

  timeProgression: 'Time progression',
  perCycle: 'Per cycle',
  resetCamera: 'Reset camera',
  plot3DAria: 'Rotatable 3D chart of three selected axes',
  plot3DNeed3Cols: 'At least 3 numeric columns are required for the 3D chart.',
  plot3DControlsHint:
    'Drag to rotate · Scroll to zoom · Right-click to pan',

  loading3D: 'Loading 3D view...',
  camOverview: 'Overview',
  camSide: 'Side view',
  camTop: 'Top view',
  camFollow: 'Follow playback',
  snapshotJpg: 'Snapshot (JPG)',

  view2DOverlay: '2D Overlay',
  view3DRibbon: '3D Ribbon',
  ribbonAria: '3D motion ribbon of normalized cycles (0–100%)',
  ribbonControlsHint: 'Drag to rotate · Scroll to zoom · Gradient: 0% → 100%',
  ribbonInsufficientTitle: 'Not enough cycles for 3D Ribbon',
  ribbonInsufficientBody:
    'Enable peak detection with at least 1 complete cycle (2 peaks) to build the 3D motion ribbon.',
  backTo2D: 'Back to 2D Overlay',
  ribbonDepthAxis: 'Cycles',
  ribbonPeakHint: 'Rings = detected peaks',

  mode3DTrajectory: '3D Trajectory',
  mode3DWaterfall: '3D Waterfall',
  waterfallAria: '3D waterfall landscape of consecutive cycles',
  waterfallControlsHint: 'Drag to rotate · Scroll to zoom · Scanline tracks playback',
  waterfallInsufficientTitle: 'Not enough cycles for 3D Waterfall',
  waterfallInsufficientBody:
    'Enable peak detection with at least 2 kept cycles (3 peaks) to generate the 3D surface.',
  backToTrajectory: 'Back to 3D Trajectory',
  waterfallCycleAxis: 'Cycle',
  waterfallCyclesLabel: (n) => `${n} cycles in surface`,
  waterfallScanActive: (cycleIdx, pct) => `Scanline: cycle ${cycleIdx} · ${pct}%`,
  waterfallSnapshotSaved: 'Waterfall snapshot saved for PDF report & downloaded as JPG.',
  ribbonSnapshotSaved: '3D ribbon snapshot saved for PDF report & downloaded as JPG.',
};

export const TRANSLATIONS: Record<AppLang, Translations> = {
  nl: NL,
  en: EN,
};

export interface AppSettingsContextValue {
  lang: AppLang;
  isDark: boolean;
  t: Translations;
}

export const AppSettingsContext = createContext<AppSettingsContextValue>({
  lang: 'nl',
  isDark: false,
  t: NL,
});

export function useAppSettings(): AppSettingsContextValue {
  return useContext(AppSettingsContext);
}
