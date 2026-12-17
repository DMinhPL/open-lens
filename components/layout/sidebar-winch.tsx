/**
 * The sidebar's winch: a site worker in a hard hat and hi-vis vest holding a cable that runs over a
 * pulley and down the nav rail to the carriage. The SVG is drawn here; the sidebar animates it through
 * {@link WinchPose}.
 *
 * Geometry (viewBox units = CSS px, the SVG sits at the sidebar's left edge, ground at y = 44): the
 * pulley's left tangent is at x = 11, the same x as the rail's centre, so the vertical cable drops
 * straight onto the carriage. The worker faces left, toward the pulley.
 */

export const WINCH_WIDTH = 64;
export const WINCH_HEIGHT = 44;
const GROUND = WINCH_HEIGHT;

/** Hips: the point the worker's upper body leans around. */
const HIP = { x: 43.5, y: 28 };
/** Leading glove at rest (no lean, no reach): where the cable from the pulley meets the worker. */
const HANDS = { x: 31.5, y: 24 };
const PULLEY = { x: 15.5, y: 37, r: 4.5 };

/** Worker posture. `lean` in degrees (+ leans back to haul, - leans in to pay out); `reach` in px (+ hands pulled in toward the body). */
export interface WinchPose {
  lean: number;
  reach: number;
}

/** Degrees a pulley turns while the cable travels `distance` px (arc length / circumference). */
export function pulleyTurn(distance: number): number {
  return (distance / (2 * Math.PI * PULLEY.r)) * 360;
}

/** Where the worker's leading glove is for a pose, so the cable can stay in it. */
export function handPoint({ lean, reach }: WinchPose): {
  x: number;
  y: number;
} {
  const angle = (lean * Math.PI) / 180;
  const dx = HANDS.x + reach - HIP.x;
  const dy = HANDS.y - HIP.y;
  return {
    x: HIP.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: HIP.y + dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

export const WINCH_BODY_ORIGIN = `${HIP.x} ${HIP.y}`;
export const WINCH_PULLEY_ORIGIN = `${PULLEY.x} ${PULLEY.y}`;

const SPOKE_ANGLES = [0, 60, 120];

export function SidebarWinch({ className }: Readonly<{ className?: string }>) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${WINCH_WIDTH} ${WINCH_HEIGHT}`}
      width={WINCH_WIDTH}
      height={WINCH_HEIGHT}
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Pulley stand: a strut from the axle to a floor plate, clear of the cable's drop on the left. */}
      <g
        className="sidebar-winch__stand stroke-sidebar-foreground/50"
        strokeWidth={1.4}
      >
        <line x1={PULLEY.x} y1={PULLEY.y} x2={PULLEY.x + 5} y2={GROUND - 0.7} />
        <line
          x1={PULLEY.x + 2}
          y1={GROUND - 0.7}
          x2={PULLEY.x + 9}
          y2={GROUND - 0.7}
        />
      </g>

      {/* Pulley: grooved wheel with spokes, so its rotation is readable. */}
      <g className="sidebar-winch__pulley">
        <circle
          className="sidebar-winch__pulley-wheel fill-zinc-300 stroke-zinc-500 dark:fill-zinc-600 dark:stroke-zinc-400"
          cx={PULLEY.x}
          cy={PULLEY.y}
          r={PULLEY.r}
          strokeWidth={1.3}
        />
        <g
          className="sidebar-winch__pulley-spokes stroke-zinc-500 dark:stroke-zinc-300"
          strokeWidth={0.8}
        >
          {SPOKE_ANGLES.map((angle) => (
            <line
              key={angle}
              x1={PULLEY.x - (PULLEY.r - 1) * Math.cos((angle * Math.PI) / 180)}
              y1={PULLEY.y - (PULLEY.r - 1) * Math.sin((angle * Math.PI) / 180)}
              x2={PULLEY.x + (PULLEY.r - 1) * Math.cos((angle * Math.PI) / 180)}
              y2={PULLEY.y + (PULLEY.r - 1) * Math.sin((angle * Math.PI) / 180)}
            />
          ))}
        </g>
        <circle
          className="sidebar-winch__pulley-hub fill-zinc-600 dark:fill-zinc-200"
          cx={PULLEY.x}
          cy={PULLEY.y}
          r={1.2}
        />
      </g>

      {/* Cable: down the pulley's left side into the nav, and over its top to the worker's glove. */}
      <g
        className="sidebar-winch__cable stroke-sidebar-foreground/80"
        strokeWidth={1.1}
      >
        <line
          className="sidebar-winch__cable-drop"
          x1={11}
          y1={PULLEY.y}
          x2={11}
          y2={GROUND}
        />
        <line
          className="sidebar-winch__cable-haul"
          x1={PULLEY.x}
          y1={PULLEY.y - PULLEY.r}
          x2={HANDS.x}
          y2={HANDS.y}
        />
      </g>

      {/* Worker: boots and legs stay planted; the upper body leans around the hips, the arms reach along it. */}
      <g className="sidebar-winch__worker">
        <g
          className="sidebar-winch__legs stroke-slate-600 dark:stroke-slate-400"
          strokeWidth={3.6}
        >
          <path
            className="sidebar-winch__leg sidebar-winch__leg--front"
            d={`M${HIP.x - 1.5} ${HIP.y} L36.5 ${GROUND - 3}`}
          />
          <path
            className="sidebar-winch__leg sidebar-winch__leg--back"
            d={`M${HIP.x + 1.5} ${HIP.y} L48 ${GROUND - 3}`}
          />
        </g>
        <g className="sidebar-winch__boots fill-stone-800 dark:fill-stone-300">
          <path
            className="sidebar-winch__boot sidebar-winch__boot--front"
            d={`M32.5 ${GROUND} v-2.2 q0 -2 2.4 -2 h3.2 v4.2 Z`}
          />
          <path
            className="sidebar-winch__boot sidebar-winch__boot--back"
            d={`M45.5 ${GROUND} v-2.2 q0 -2 2.4 -2 h3.2 v4.2 Z`}
          />
        </g>

        <g className="sidebar-winch__body">
          {/* Back arm first, so the leading arm overlaps it. */}
          <g className="sidebar-winch__arms">
            <path
              className="sidebar-winch__arm sidebar-winch__arm--back stroke-slate-500 dark:stroke-slate-500"
              strokeWidth={2.4}
              d={`M44 18.8 L39 23 L${HANDS.x + 2.6} ${HANDS.y + 0.6}`}
            />
            <circle
              className="sidebar-winch__glove sidebar-winch__glove--back fill-amber-600"
              cx={HANDS.x + 2.6}
              cy={HANDS.y + 0.6}
              r={1.5}
            />
          </g>

          <path
            className="sidebar-winch__vest fill-orange-500 stroke-orange-700"
            strokeWidth={0.6}
            d="M39.2 18.6 Q43 15.6 47.2 17.6 L47.8 28.6 L39.4 28.6 Z"
          />
          <g
            className="sidebar-winch__vest-stripes stroke-yellow-100"
            strokeWidth={1.1}
          >
            <line x1={39.6} y1={22.2} x2={47.4} y2={22.2} />
            <line x1={39.6} y1={25.6} x2={47.6} y2={25.6} />
          </g>
          <line
            className="sidebar-winch__belt stroke-stone-800 dark:stroke-stone-300"
            strokeWidth={1.2}
            x1={39.4}
            y1={28.4}
            x2={47.8}
            y2={28.4}
          />

          <circle
            className="sidebar-winch__head fill-[#e8b48a] stroke-[#b9805a]"
            strokeWidth={0.5}
            cx={42.6}
            cy={12.2}
            r={3.5}
          />
          <circle
            className="sidebar-winch__eye fill-stone-800"
            cx={40.3}
            cy={11.8}
            r={0.5}
          />
          <path
            className="sidebar-winch__hard-hat fill-yellow-400 stroke-yellow-600"
            strokeWidth={0.6}
            d="M38.6 10.8 a4.2 4.2 0 0 1 8.4 0 Z"
          />
          <line
            className="sidebar-winch__hard-hat-brim stroke-yellow-500"
            strokeWidth={1.4}
            x1={37.2}
            y1={10.9}
            x2={47.6}
            y2={10.9}
          />
          <line
            className="sidebar-winch__hard-hat-ridge stroke-yellow-600"
            strokeWidth={0.6}
            x1={42.8}
            y1={6.8}
            x2={42.8}
            y2={10.4}
          />

          <g className="sidebar-winch__arms">
            <path
              className="sidebar-winch__arm sidebar-winch__arm--front stroke-slate-600 dark:stroke-slate-400"
              strokeWidth={2.6}
              d={`M41.2 18.8 L36.4 22.6 L${HANDS.x} ${HANDS.y}`}
            />
            <circle
              className="sidebar-winch__glove sidebar-winch__glove--front fill-amber-600"
              cx={HANDS.x}
              cy={HANDS.y}
              r={1.7}
            />
            {/* Slack end of the cable, trailing from the gloves to a coil behind the worker. */}
            <path
              className="sidebar-winch__cable-tail stroke-sidebar-foreground/70"
              strokeWidth={1.1}
              d={`M${HANDS.x + 2.6} ${HANDS.y + 0.6} q 8 4 10 9.5 q 2 6 10 9.6 a2.4 1.2 0 1 0 1.2 -1.6`}
            />
          </g>
        </g>
      </g>
    </svg>
  );
}
