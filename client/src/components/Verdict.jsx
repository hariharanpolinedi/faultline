import { describeVerdict } from '../lib/describe.js';

const ICONS = {
  good: 'M4 10.5l4 4 8-9',
  bad: 'M5 5l10 10M15 5L5 15',
  unclear: 'M10 4v8M10 15.5v.5',
};

/** The icon means the tone is never shown by colour alone. */
export function ToneIcon({ tone }) {
  return (
    <svg className={`tone-icon tone-${tone}`} viewBox="0 0 20 20" aria-hidden="true">
      <path d={ICONS[tone]} />
    </svg>
  );
}

export function ShortVerdict({ verdict }) {
  const { tone, short } = describeVerdict(verdict);
  return <span className="short-verdict"><ToneIcon tone={tone} />{short}</span>;
}

export function Verdict({ verdict, children }) {
  const { tone, title } = describeVerdict(verdict);
  return (
    <div className={`verdict verdict-${tone}`} role="status">
      <h2><ToneIcon tone={tone} />{title}</h2>
      {children}
    </div>
  );
}
