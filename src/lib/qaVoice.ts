// The "examiner" voice that asks the question in Q+A Listen: a different prebuilt Gemini voice from the
// answer voice, in the same accent (answer: US Puck / UK Aoede; question: US Kore / UK Charon).
import type { Accent } from './tts';

export function examinerVoice(accent: Accent): string {
  return accent === 'UK' ? 'Charon' : accent === 'AU' ? 'Leda' : 'Kore';
}
