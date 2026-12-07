import { useEffect, useState } from 'react';

// Example searches for the animated placeholder — teaches users the search syntax
export const SEARCH_PLACEHOLDER_EXAMPLES = [
  'hospital near me',
  'hospital open 24/7',
  'doctor near me',
  'diagnostic center near me',
  'ambulance near me',
  'cardiologist near me',
];

/**
 * Rotating typewriter placeholder shown inside search inputs when empty and unfocused.
 */
export function TypewriterPlaceholder({ active }: { active: boolean }) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!active) return;
    let i = 0;
    let pos = 0;
    let deleting = false;
    let timer: number;

    const tick = () => {
      const term = SEARCH_PLACEHOLDER_EXAMPLES[i % SEARCH_PLACEHOLDER_EXAMPLES.length];
      if (!deleting) {
        pos++;
        setText(term.slice(0, pos));
        if (pos >= term.length) {
          deleting = true;
          timer = window.setTimeout(tick, 1700);
          return;
        }
        timer = window.setTimeout(tick, 70);
      } else {
        pos--;
        setText(term.slice(0, pos));
        if (pos <= 0) {
          deleting = false;
          i++;
          timer = window.setTimeout(tick, 350);
          return;
        }
        timer = window.setTimeout(tick, 26);
      }
    };

    timer = window.setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [active]);

  if (!active) return null;

  return (
    <span className="absolute left-10 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-semibold text-slate-400 pointer-events-none truncate pr-4 max-w-[calc(100%-3rem)]">
      {text}
      <span className="text-primary animate-pulse">|</span>
    </span>
  );
}
