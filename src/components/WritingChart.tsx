// Renders EL's structured Task 1 Academic data (lib/ieltsWriting.ts) as a clean SVG bar / line chart or a table.
// No external images; the SVG scales to the card width (viewBox) and follows light / dark mode via currentColor.
import type { Task1AcademicPrompt } from '../lib/ieltsWriting';
import { chartAsText, niceScale } from '../lib/ieltsWritingKit';

type Chart = Task1AcademicPrompt['chart'];
export const SERIES_COLORS = ['#2563eb', '#f59e0b', '#10b981', '#e11d48'];
const W = 360, H = 236, L = 38, R = 10, T = 24, B = 46;
const fmt = (v: number, dec: boolean) => (dec ? v.toFixed(1) : String(v));
/** Keeps ranges like "18–30" on one line (word joiners around dashes); the header still wraps at spaces. */
const noBreakDash = (x: string) => x.replace(/\s*([–-])\s*/g, '\u2060$1\u2060');
const tick = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Splits a long axis label into at most 2 lines. */
function wrap(label: string, max = 11): string[] {
  if (label.length <= max) return [label];
  const words = label.split(' ');
  let a = '';
  for (const w of words) { if ((a + ' ' + w).trim().length > max && a) break; a = (a + ' ' + w).trim(); }
  const b = label.slice(a.length).trim();
  return b ? [a, b] : [a];
}

function Legend({ chart }: { chart: Chart }) {
  return (
    <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300" data-testid="chart-legend">
      {chart.series.map((s, i) => (
        <span key={s.name} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />{s.name}</span>
      ))}
    </div>
  );
}

function Axes({ ticks, max, unit }: { ticks: number[]; max: number; unit: string }) {
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  return (
    <g className="text-slate-400 dark:text-slate-500" fontSize="9">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity={t === 0 ? 0.8 : 0.25} strokeDasharray={t === 0 ? undefined : '3 3'} />
          <text x={L - 4} y={y(t) + 3} textAnchor="end" fill="currentColor">{tick(t)}</text>
        </g>
      ))}
      {unit && <text x={L - 4} y={10} textAnchor="end" fill="currentColor" fontSize="9">{unit}</text>}
    </g>
  );
}

function XLabels({ labels, x }: { labels: string[]; x: (i: number) => number }) {
  return (
    <g className="text-slate-600 dark:text-slate-300" fontSize="9.5">
      {labels.map((l, i) => (
        <text key={l} x={x(i)} y={H - B + 14} textAnchor="middle" fill="currentColor">
          {wrap(l).map((line, k) => <tspan key={k} x={x(i)} dy={k ? 11 : 0}>{line}</tspan>)}
        </text>
      ))}
    </g>
  );
}

function BarChart({ chart }: { chart: Chart }) {
  const all = chart.series.flatMap((s) => s.values);
  const dec = all.some((v) => !Number.isInteger(v));
  const { max, ticks } = niceScale(Math.max(...all));
  const groupW = (W - L - R) / chart.labels.length;
  const n = chart.series.length;
  const barW = Math.min(22, (groupW * 0.78) / n);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const gx = (i: number) => L + groupW * (i + 0.5);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" data-testid="writing-chart" data-chart="bar">
      <Axes ticks={ticks} max={max} unit={chart.unit} />
      {chart.labels.map((_l, i) => chart.series.map((s, k) => {
        const v = s.values[i] ?? 0;
        const x = gx(i) - (n * barW) / 2 + k * barW;
        return (
          <g key={`${i}-${k}`}>
            <rect x={x + 1} y={y(v)} width={barW - 2} height={Math.max(0, y(0) - y(v))} rx={2} fill={SERIES_COLORS[k % SERIES_COLORS.length]} data-testid="chart-bar"><title>{`${chart.labels[i]} · ${s.name}: ${fmt(v, dec)}${chart.unit === '%' ? '%' : ''}`}</title></rect>
            <text x={x + barW / 2} y={y(v) - 3} textAnchor="middle" fontSize="8.5" className="fill-slate-700 dark:fill-slate-200">{fmt(v, dec)}</text>
          </g>
        );
      }))}
      <XLabels labels={chart.labels} x={gx} />
    </svg>
  );
}

function LineChart({ chart }: { chart: Chart }) {
  const all = chart.series.flatMap((s) => s.values);
  const dec = all.some((v) => !Number.isInteger(v));
  const { max, ticks } = niceScale(Math.max(...all));
  const n = chart.labels.length;
  const px = (i: number) => L + 12 + ((W - L - R - 24) * i) / Math.max(1, n - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" data-testid="writing-chart" data-chart="line">
      <Axes ticks={ticks} max={max} unit={chart.unit} />
      {chart.series.map((s, k) => {
        const c = SERIES_COLORS[k % SERIES_COLORS.length];
        return (
          <g key={s.name}>
            <polyline points={s.values.map((v, i) => `${px(i)},${y(v)}`).join(' ')} fill="none" stroke={c} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" data-testid="chart-line" />
            {s.values.map((v, i) => {
              // Put the label above for the higher series at this x, below for the lower one, so they never overlap.
              const higher = chart.series.every((o, j) => j === k || (o.values[i] ?? 0) <= v);
              return (
                <g key={i}>
                  <circle cx={px(i)} cy={y(v)} r={3} fill={c} stroke="white" strokeWidth={1}><title>{`${chart.labels[i]} · ${s.name}: ${fmt(v, dec)}`}</title></circle>
                  <text x={px(i)} y={higher ? y(v) - 6 : y(v) + 13} textAnchor="middle" fontSize="8.5" className="fill-slate-700 dark:fill-slate-200">{fmt(v, dec)}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      <XLabels labels={chart.labels} x={px} />
    </svg>
  );
}

function DataTable({ chart }: { chart: Chart }) {
  const dec = chart.series.map((s) => s.values.some((v) => !Number.isInteger(v)));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[280px] border-collapse text-sm" data-testid="writing-table">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-700">
            <th className="py-1.5 pr-2 text-left text-xs font-semibold text-slate-500">{chart.unit ? `(${chart.unit})` : ''}</th>
            {chart.series.map((s, k) => <th key={s.name} className="px-2 py-1.5 text-right text-xs font-semibold" style={{ color: SERIES_COLORS[k % SERIES_COLORS.length] }}>{noBreakDash(s.name)}</th>)}
          </tr>
        </thead>
        <tbody>
          {chart.labels.map((l, i) => (
            <tr key={l} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
              <td className="py-1.5 pr-2 font-medium">{l}</td>
              {chart.series.map((s, k) => <td key={s.name} className="px-2 py-1.5 text-right tabular-nums">{fmt(s.values[i] ?? 0, dec[k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function WritingChart({ type, chart }: { type: Task1AcademicPrompt['chartType']; chart: Chart }) {
  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900" role="img" aria-label={chartAsText(chart)} data-testid="writing-figure">
      <figcaption className="mb-1 text-center text-sm font-semibold">{chart.title}</figcaption>
      {type === 'bar' ? <BarChart chart={chart} /> : type === 'line' ? <LineChart chart={chart} /> : <DataTable chart={chart} />}
      {type !== 'table' && <Legend chart={chart} />}
    </figure>
  );
}
