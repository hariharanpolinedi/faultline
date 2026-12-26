import { useId } from 'react';

/** A labelled number box. The label can be hidden when a table heading already says it. */
export function NumberField({ label, hideLabel = false, unit, value, onChange, problem, ...limits }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : undefined}>{label}</label>
      <span className="input-with-unit">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(problem)}
          aria-describedby={problem ? `${id}-problem` : undefined}
          {...limits}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
      {problem && <span id={`${id}-problem`} className="field-problem">{problem}</span>}
    </div>
  );
}
