import type { AnswerOptions, IeltsBand, TargetLength } from './types';

const KEY = 'speakup.answerOptions';
export const BANDS: IeltsBand[] = ['5.5', '6.0', '6.5', '7.0'];
export const STYLES: AnswerOptions['style'][] = ['Simple', 'Natural', 'Fluent'];
export const SECONDS: TargetLength[] = [30, 60, 90, 120];
export const DEFAULT_OPTIONS: AnswerOptions = { band: '6.5', style: 'Natural', seconds: 60 };

/** Last-used band / style / speaking time (shared by "Upgrade my answer" and "Suggested answer"). */
export function loadAnswerOptions(): AnswerOptions {
  let p: Partial<AnswerOptions> = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<AnswerOptions>; } catch { /* ignore */ }
  return {
    band: BANDS.includes(p.band as IeltsBand) ? (p.band as IeltsBand) : DEFAULT_OPTIONS.band,
    style: STYLES.includes(p.style as AnswerOptions['style']) ? (p.style as AnswerOptions['style']) : DEFAULT_OPTIONS.style,
    seconds: SECONDS.includes(p.seconds as TargetLength) ? (p.seconds as TargetLength) : DEFAULT_OPTIONS.seconds,
  };
}

export function saveAnswerOptions(o: AnswerOptions) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ }
}

export const optionsLabel = (o: { band?: string; style: string; seconds: number }) => `${o.band ? `IELTS ${o.band} · ` : ''}${o.style} · ${o.seconds}s`;
