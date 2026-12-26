import { formatNumber, formatTime } from '../lib/describe.js';
import { BOX, layOut } from '../lib/diagramLayout.js';
import { CUSTOMER } from '../lib/draft.js';

/**
 * Draws the system from left to right. With `state` (one second of a run) each
 * service shows how full it was. Without it, the boxes show the settings.
 */
export function SystemDiagram({ system, state, faultyService }) {
  const { places, width, height } = layOut(system);

  return (
    <div className="diagram-scroll">
      <svg
        className="diagram"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`System diagram: ${system.calls.map((call) => `${call.from} calls ${call.to}`).join(', ')}`}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L8 4L0 8z" className="diagram-arrow" />
          </marker>
        </defs>

        {system.calls.map((call, index) => (
          <CallLine
            key={index}
            call={call}
            from={places.get(call.from)}
            to={places.get(call.to)}
            labelAtStart={system.calls.filter((other) => other.to === call.to).length > 1}
          />
        ))}

        <g transform={move(places.get(CUSTOMER))}>
          <rect {...BOX} rx={BOX.height / 2} className="diagram-customer" />
          <text x={BOX.width / 2} y={state ? 40 : 51} className="diagram-name centred">Customers</text>
          {state && (
            <text x={BOX.width / 2} y={61} className="diagram-detail centred">
              {formatNumber(state.succeeded)} of {formatNumber(state.arrived)} served
            </text>
          )}
        </g>

        {system.services.map((service) => (
          <g key={service.key} transform={move(places.get(service.key))}>
            <rect
              {...BOX}
              rx={6}
              className={service.key === faultyService ? 'diagram-box is-faulty' : 'diagram-box'}
            />
            <text x={14} y={26} className="diagram-name">{shorten(service.name)}</text>
            {state
              ? <Load service={service} load={state.services[service.key]} />
              : <Settings service={service} />}
          </g>
        ))}
      </svg>
    </div>
  );
}

const move = ({ x, y }) => `translate(${x} ${y})`;
const shorten = (name) => (name.length > 18 ? `${name.slice(0, 17)}…` : name);

/** The label sits by the arrow's head, unless several arrows end there. */
function CallLine({ call, from, to, labelAtStart }) {
  if (!from || !to) return null;
  const start = { x: from.x + BOX.width, y: from.y + BOX.height / 2 };
  const end = { x: to.x - 4, y: to.y + BOX.height / 2 };
  const middle = (start.x + end.x) / 2;
  const label = labelAtStart ? { x: start.x + 44, y: start.y } : { x: end.x - 48, y: end.y };
  const retries = Number(call.retries);

  return (
    <g>
      <path
        d={`M${start.x} ${start.y}C${middle} ${start.y} ${middle} ${end.y} ${end.x} ${end.y}`}
        className="diagram-call"
        markerEnd="url(#arrow)"
      />
      <text x={label.x} y={label.y - 10} className="diagram-detail centred on-line">
        waits {formatTime(Number(call.timeoutMs))}
      </text>
      <text x={label.x} y={label.y + 20} className="diagram-detail centred on-line">
        {retries === 0 ? 'no retries' : `${retries} ${retries === 1 ? 'retry' : 'retries'}`}
      </text>
    </g>
  );
}

function Settings({ service }) {
  return (
    <>
      <text x={14} y={50} className="diagram-detail">
        {formatNumber(service.workers)} workers, {formatTime(Number(service.workMs))}
      </text>
      <text x={14} y={70} className="diagram-detail">Queue up to {formatNumber(service.queueLimit)}</text>
    </>
  );
}

function Load({ service, load }) {
  return (
    <>
      <Meter y={36} label="Busy" value={load.busyWorkers} limit={service.workers} />
      <Meter y={62} label="Queue" value={load.queueLength} limit={service.queueLimit} />
    </>
  );
}

function Meter({ y, label, value, limit }) {
  const full = BOX.width - 28;
  return (
    <g transform={`translate(14 ${y})`}>
      <text y={11} className="diagram-detail">{label}</text>
      <text x={full} y={11} className="diagram-detail at-end">
        {formatNumber(value)} of {formatNumber(limit)}
      </text>
      <rect y={15} width={full} height={4} rx={2} className="meter-track" />
      <rect y={15} width={full * Math.min(1, value / limit)} height={4} rx={2} className="meter-fill" />
    </g>
  );
}
