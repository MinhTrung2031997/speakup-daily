import Icon from './Icon';
import { useRepeatPref } from '../lib/useRepeatLoop';

/** 🔁 Repeat: play again from the start when it reaches the end, until Stop. Remembered across visits. */
export default function RepeatToggle({ className = '' }: { className?: string }) {
  const [on, setOn] = useRepeatPref();
  return (
    <button type="button" onClick={() => setOn(!on)} aria-pressed={on} data-testid="repeat-toggle" data-on={on ? '1' : '0'}
      title={on ? 'Repeat is on: it plays again from the start until you press Stop' : 'Repeat: play again and again until you press Stop'}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${on ? 'bg-violet-600 text-white dark:bg-violet-500 dark:text-slate-950' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'} ${className}`}>
      <Icon name="repeat" className="h-3.5 w-3.5" /> Repeat{on ? ' on' : ''}
    </button>
  );
}
