import { useId } from 'react';
import { formatNumber } from '../lib/describe.js';
import { useWidth } from '../lib/useWidth.js';

const HEIGHT = 260;
const EDGE = { top: 26, right: 12, bottom: 26, left: 36 };

/**
 * Shows numbers for each second of a run. The shaded band is the fault.
 * `series` is a list of { name, values, tone }, where tone is "main" or "context".
 */
export function TimelineChart({ series, fault, faultLabel, second, onSecond }) {
  const [ref, width] = useWidth();
  const sliderId = useId();

  const seconds = Math.max(...series.map((line) => line.values.length));
  const top = niceTop(Math.max(1, ...series.flatMap((line) => line.values)));
  const plotWidth = Math.max(0, width - EDGE.left - EDGE.right);
  const plotHeight = HEIGHT - EDGE.top - EDGE.bottom;
  const x = (value) => EDGE.left + (value / (seconds - 1)) * plotWidth;
  const y = (value) => EDGE.top + plotHeight - (value / top) * plotHeight;

  function pickSecond(event) {
    // Follow the pointer only while it is pressed, so moving past the chart changes nothing.
    if (event.type === 'pointermove' && event.buttons === 0) return;
    const { left } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left - EDGE.left) / plotWidth;
    onSecond(Math.round(Math.min(1, Math.max(0, share)) * (seconds - 1)));
  }

  return (
    <figure className="chart" ref={ref}>
      <figcaption className="chart-key">
        {series.map((line) => (
          <span key={line.name}>
            <svg width="22" height="8" aria-hidden="true">
              <line x1="1" x2="21" y1="4" y2="4" className={`line-${line.tone}`} />
            </svg>
            {line.name} <strong>{formatNumber(line.values[second] ?? 0)}</strong>
          </span>
        ))}
        <span className="chart-second">at {formatNumber(second)} s</span>
      </figcaption>

      <svg
        width={width}
        height={HEIGHT}
        onPointerDown={pickSecond}
        onPointerMove={pickSecond}
        aria-hidden="true"
      >
        {width > 0 && (
          <>
            {fault && (
              <g>
                <rect
                  x={x(fault.startMs / 1000)}
                  y={EDGE.top}
                  width={x(fault.durationMs / 1000) - x(0)}
                  height={plotHeight}
                  className="chart-fault"
                />
                <text x={x(fault.startMs / 1000)} y={EDGE.top - 9} className="chart-fault-label">
                  {faultLabel}
                </text>
              </g>
            )}

            {[0, top / 2, top].map((value) => (
              <g key={value}>
                <line x1={EDGE.left} x2={width - EDGE.right} y1={y(value)} y2={y(value)} className="chart-grid" />
                <text x={EDGE.left - 8} y={y(value) + 4} className="chart-axis at-end">{value}</text>
              </g>
            ))}
            {timeMarks(seconds, plotWidth).map((mark) => (
              <text key={mark} x={x(mark)} y={HEIGHT - 6} className="chart-axis centred">{mark} s</text>
            ))}

            {series.map((line) => (
              <path
                key={line.name}
                d={line.values.map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join('')}
                className={`line-${line.tone}`}
              />
            ))}
            <line x1={x(second)} x2={x(second)} y1={EDGE.top} y2={EDGE.top + plotHeight} className="chart-cursor" />
          </>
        )}
      </svg>

      <label htmlFor={sliderId} className="visually-hidden">Second of the run</label>
      <input
        id={sliderId}
        type="range"
        min="0"
        max={seconds - 1}
        value={second}
        onChange={(event) => onSecond(Number(event.target.value))}
        aria-valuetext={`${second} seconds: ${series
          .map((line) => `${line.name} ${line.values[second] ?? 0}`).join(', ')}`}
        style={{ marginLeft: EDGE.left - 8, width: plotWidth + 16 }}
      />
    </figure>
  );
}

/** Rounds up to an even number that reads well on an axis, such as 120 or 150. */
export function niceTop(value) {
  const size = 10 ** Math.floor(Math.log10(value));
  const steps = [1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10];
  const top = steps.map((step) => step * size).find((candidate) => candidate >= value);
  return Math.max(2, Math.round(top));
}

function timeMarks(seconds, plotWidth) {
  const roomFor = Math.max(1, Math.floor(plotWidth / 70));
  const step = [10, 20, 30, 60, 120, 300].find((size) => seconds / size <= roomFor) ?? 300;
  return Array.from({ length: Math.floor((seconds - 1) / step) + 1 }, (_, i) => i * step);
}
