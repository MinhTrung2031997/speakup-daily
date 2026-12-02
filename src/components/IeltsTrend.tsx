import { fmtBand } from '../lib/ielts';

/** Tiny band bar chart (4.0-9.0 scale) with a target line. */
export default function IeltsTrend({ points, target }: { points: { band: number; date: string; id: string }[]; target?: number }) {
  if (!points.length) return null;
  const pts = points.slice(-10);
  const h = (b: number) => `${Math.max(6, ((b - 3.5) / 5.5) * 100)}%`;
  return (
    <div className="relative mt-2 flex h-24 items-end gap-1.5" data-testid="ielts-trend">
      {target ? <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-emerald-500" style={{ bottom: h(target) }} title={`Target ${target}`} /> : null}
      {pts.map((p) => (
        <div key={p.id} className="flex flex-1 flex-col items-center justify-end gap-0.5" style={{ height: '100%' }} title={`${p.date}: ${fmtBand(p.band)}`}>
          <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">{fmtBand(p.band)}</span>
          <div className="w-full max-w-8 rounded-t bg-blue-500" style={{ height: h(p.band) }} />
        </div>
      ))}
    </div>
  );
}
