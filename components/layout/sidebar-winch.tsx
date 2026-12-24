/**
 * The sidebar's winch: a site worker in a hard hat and hi-vis vest holding a cable that runs over a
 * pulley and down the nav rail to the carriage. Off duty (on the default route) the worker drops the
 * cable, sits on the crate behind them and has a smoke. The SVG is drawn here; the sidebar animates
 * a {@link WinchPose} and calls {@link drawWinch} on every frame.
 *
 * Geometry (viewBox units = CSS px, the SVG sits at the sidebar's left edge, ground at y = 44): the
 * pulley's left tangent is at x = 11, the same x as the rail's centre, so the vertical cable drops
 * straight onto the carriage. The worker faces left, toward the pulley.
 */

export const WINCH_WIDTH = 64;
export const WINCH_HEIGHT = 44;
const GROUND = WINCH_HEIGHT;

type Point = { x: number; y: number };
type Limb = { root: Point; joint: Point; end: Point };

/** Hips: the point the worker's upper body leans around. */
const HIP = { x: 43.5, y: 28 };
const PULLEY = { x: 15.5, y: 37, r: 4.5 };
/** Mouth, in the upper body's own coordinates: where the cigarette goes and the smoke comes out. */
const MOUTH = { x: 39.6, y: 14.2 };
/** Where the let-go cable lies on the ground, slack from the pulley. */
const DROPPED_CABLE_END = { x: 31, y: GROUND - 0.6 };
/** The crate the worker sits on: top edge at y = 34.5. */
const CRATE = { x: 45, y: 34.5, width: 11, height: GROUND - 34.5 };
/** How far the upper body moves (back and down) to sit on the crate. */
const SIT_OFFSET = { x: 4, y: 5 };
/** Body lean while sitting: settled back a little. */
export const REST_LEAN = 3;

// Arms, in the upper body's coordinates: shoulder, elbow, glove.
const BACK_ARM_WORK: Limb = { root: { x: 44, y: 18.8 }, joint: { x: 39, y: 23 }, end: { x: 34.1, y: 24.6 } };
const BACK_ARM_REST: Limb = { root: { x: 44, y: 18.8 }, joint: { x: 43.4, y: 24.4 }, end: { x: 39.8, y: 27 } };
const FRONT_ARM_WORK: Limb = { root: { x: 41.2, y: 18.8 }, joint: { x: 36.4, y: 22.6 }, end: { x: 31.5, y: 24 } };
/** Smoking hand resting on the thigh between drags… */
const FRONT_ARM_LOWERED: Limb = { root: { x: 41.2, y: 18.8 }, joint: { x: 39.6, y: 23.8 }, end: { x: 35.6, y: 26.6 } };
/** …and raised to the mouth for a drag. */
const FRONT_ARM_PUFF: Limb = { root: { x: 41.2, y: 18.8 }, joint: { x: 37.4, y: 22.2 }, end: { x: 38.4, y: 16.6 } };

// Legs, in the SVG's coordinates: hip, knee, ankle. Standing legs are straight; seated, the thighs
// run forward off the crate and the shins drop to the ground.
const FRONT_LEG_STAND: Limb = { root: { x: 42, y: 28 }, joint: { x: 39.25, y: 34.5 }, end: { x: 36.5, y: GROUND - 3 } };
const FRONT_LEG_SIT: Limb = { root: { x: 46, y: 33 }, joint: { x: 37.5, y: 32.6 }, end: { x: 35, y: GROUND - 3 } };
const BACK_LEG_STAND: Limb = { root: { x: 45, y: 28 }, joint: { x: 46.5, y: 34.5 }, end: { x: 48, y: GROUND - 3 } };
const BACK_LEG_SIT: Limb = { root: { x: 49, y: 33 }, joint: { x: 40.5, y: 32.4 }, end: { x: 39.5, y: GROUND - 3 } };

/** Above the worker's head, in the upper body's coordinates: where the "!" pops up when the break ends. */
const ALERT = { x: 46.8, y: 6.2 };

/**
 * Worker posture, all tweened by the sidebar:
 * - `lean` in degrees (+ leans back to haul, - leans in to pay out or bend down);
 * - `reach` in px (+ hands pulled in toward the body);
 * - `rest` from 0 (standing) to 1 (sitting on the crate);
 * - `grip` from 0 (cable lying on the ground) to 1 (cable in hand);
 * - `cigarette` from 0 (none) to 1 (lit cigarette in hand);
 * - `puff` from 0 (cigarette hand on the thigh) to 1 (at the mouth, ember glowing); only while seated;
 * - `stomp` from 0 (front boot on the ground) to 1 (raised to stamp out the cigarette).
 */
export interface WinchPose {
  lean: number;
  reach: number;
  rest: number;
  grip: number;
  cigarette: number;
  puff: number;
  stomp: number;
}

export const WORKING_POSE: WinchPose = { lean: 0, reach: 0, rest: 0, grip: 1, cigarette: 0, puff: 0, stomp: 0 };
export const RESTING_POSE: WinchPose = { lean: REST_LEAN, reach: 0, rest: 1, grip: 0, cigarette: 1, puff: 0, stomp: 0 };

/** Where the dropped cigarette lands: right under the front boot, so the boot can stamp it out. */
export const STOMP_SPOT = { x: 35.4, y: GROUND - 1 };
/** How high the front boot lifts before stamping. */
const STOMP_LIFT = 3.4;

/** True only for the full working pose: anything else needs the get-back-to-work sequence first. */
export function isAtWork(pose: WinchPose): boolean {
  return pose.rest === 0 && pose.grip === 1 && pose.cigarette === 0;
}

/** Degrees a pulley turns while the cable travels `distance` px (arc length / circumference). */
export function pulleyTurn(distance: number): number {
  return (distance / (2 * Math.PI * PULLEY.r)) * 360;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixPoint(a: Point, b: Point, t: number): Point {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
}

function mixLimb(a: Limb, b: Limb, t: number): Limb {
  return { root: mixPoint(a.root, b.root, t), joint: mixPoint(a.joint, b.joint, t), end: mixPoint(a.end, b.end, t) };
}

function limbPath({ root, joint, end }: Limb): string {
  const f = (value: number) => value.toFixed(2);
  return `M${f(root.x)} ${f(root.y)} L${f(joint.x)} ${f(joint.y)} L${f(end.x)} ${f(end.y)}`;
}

/** The upper body's offset: zero standing, back and down onto the crate when sitting. */
function bodyOffset(rest: number): Point {
  return { x: SIT_OFFSET.x * rest, y: SIT_OFFSET.y * rest };
}

/** Maps a point in the upper body's coordinates to the SVG: lean around the hips, then the sitting offset. */
function bodyToSvg(point: Point, pose: WinchPose): Point {
  const angle = (pose.lean * Math.PI) / 180;
  const dx = point.x - HIP.x;
  const dy = point.y - HIP.y;
  const offset = bodyOffset(pose.rest);
  return {
    x: HIP.x + dx * Math.cos(angle) - dy * Math.sin(angle) + offset.x,
    y: HIP.y + dx * Math.sin(angle) + dy * Math.cos(angle) + offset.y,
  };
}

function frontArm(pose: WinchPose): Limb {
  return mixLimb(FRONT_ARM_WORK, mixLimb(FRONT_ARM_LOWERED, FRONT_ARM_PUFF, pose.puff), pose.rest);
}

/** Where the worker's leading glove is for a pose, in the SVG's coordinates. */
export function handPoint(pose: WinchPose): Point {
  const hand = frontArm(pose).end;
  return bodyToSvg({ x: hand.x + pose.reach, y: hand.y }, pose);
}

/** Where the haul cable ends: on the ground when let go, rising into the glove as the worker grips it. */
export function cableEnd(pose: WinchPose): Point {
  return mixPoint(DROPPED_CABLE_END, handPoint(pose), pose.grip);
}

/** Where exhaled smoke starts for a pose, in the SVG's coordinates. */
export function mouthPoint(pose: WinchPose): Point {
  return bodyToSvg(MOUTH, pose);
}

/** Where the "!" sits for a pose, in the SVG's coordinates. */
export function alertPoint(pose: WinchPose): Point {
  return bodyToSvg(ALERT, pose);
}

/** The cigarette between the fingers, pointing up and forward, in the upper body's coordinates. */
function heldCigarette(hand: Point): { butt: Point; tip: Point } {
  return {
    butt: { x: hand.x - 0.3, y: hand.y - 0.6 },
    tip: { x: hand.x - 1.7, y: hand.y - 2.3 },
  };
}

/** The held cigarette in the SVG's coordinates, so a flicked copy can start exactly where it was. */
export function cigarettePoints(pose: WinchPose): { butt: Point; tip: Point } {
  const { butt, tip } = heldCigarette(frontArm(pose).end);
  const shift = (point: Point) => bodyToSvg({ x: point.x + pose.reach, y: point.y }, pose);
  return { butt: shift(butt), tip: shift(tip) };
}


export const WINCH_PULLEY_ORIGIN = `${PULLEY.x} ${PULLEY.y}`;

function setAttributes(element: Element | null, attributes: Record<string, string | number>) {
  if (!element) return;
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, typeof value === "number" ? value.toFixed(2) : value);
  }
}

/**
 * Draws the worker in `pose` inside `root` (any element containing the winch SVG): body lean and
 * sitting offset, bent limbs, the cigarette in hand and the cable either held or dropped.
 */
export function drawWinch(root: Element, pose: WinchPose) {
  const query = (selector: string) => root.querySelector(selector);
  const offset = bodyOffset(pose.rest);
  setAttributes(query(".sidebar-winch__body"), {
    transform: `translate(${offset.x.toFixed(2)} ${offset.y.toFixed(2)}) rotate(${pose.lean.toFixed(2)} ${HIP.x} ${HIP.y})`,
  });
  root.querySelectorAll(".sidebar-winch__arms").forEach((arms) => {
    arms.setAttribute("transform", `translate(${pose.reach.toFixed(2)} 0)`);
  });

  const back = mixLimb(BACK_ARM_WORK, BACK_ARM_REST, pose.rest);
  setAttributes(query(".sidebar-winch__arm--back"), { d: limbPath(back) });
  setAttributes(query(".sidebar-winch__glove--back"), { cx: back.end.x, cy: back.end.y });

  const front = frontArm(pose);
  setAttributes(query(".sidebar-winch__arm--front"), { d: limbPath(front) });
  setAttributes(query(".sidebar-winch__glove--front"), { cx: front.end.x, cy: front.end.y });
  // The slack tail belongs to the held cable: it goes when the cable is dropped.
  setAttributes(query(".sidebar-winch__cable-tail"), { opacity: pose.grip });

  // The ember brightens on a drag.
  const { butt, tip } = heldCigarette(front.end);
  setAttributes(query(".sidebar-winch__cigarette"), { opacity: pose.cigarette });
  setAttributes(query(".sidebar-winch__cigarette-paper"), { x1: butt.x, y1: butt.y, x2: tip.x, y2: tip.y });
  setAttributes(query(".sidebar-winch__cigarette-ember"), {
    cx: tip.x,
    cy: tip.y,
    r: 0.5 + 0.3 * pose.puff,
    opacity: 0.55 + 0.45 * pose.puff,
  });

  const seatedFrontLeg = mixLimb(FRONT_LEG_STAND, FRONT_LEG_SIT, pose.rest);
  // Stamping lifts the front foot: ankle up, knee up and forward.
  const frontLeg: Limb = {
    root: seatedFrontLeg.root,
    joint: { x: seatedFrontLeg.joint.x - 1.6 * pose.stomp, y: seatedFrontLeg.joint.y - 2.4 * pose.stomp },
    end: { x: seatedFrontLeg.end.x - 0.4 * pose.stomp, y: seatedFrontLeg.end.y - STOMP_LIFT * pose.stomp },
  };
  const backLeg = mixLimb(BACK_LEG_STAND, BACK_LEG_SIT, pose.rest);
  setAttributes(query(".sidebar-winch__leg--front"), { d: limbPath(frontLeg) });
  setAttributes(query(".sidebar-winch__leg--back"), { d: limbPath(backLeg) });
  // Boots follow the ankles forward as the worker sits.
  setAttributes(query(".sidebar-winch__boot--front"), {
    transform: `translate(${(frontLeg.end.x - FRONT_LEG_STAND.end.x).toFixed(2)} ${(frontLeg.end.y - FRONT_LEG_STAND.end.y).toFixed(2)})`,
  });
  setAttributes(query(".sidebar-winch__boot--back"), {
    transform: `translate(${(backLeg.end.x - BACK_LEG_STAND.end.x).toFixed(2)} 0)`,
  });

  const end = cableEnd(pose);
  setAttributes(query(".sidebar-winch__cable-haul"), { x2: end.x, y2: end.y });
}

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

      {/* Crate behind the worker: just a site prop while they work, their seat on a break. */}
      <g className="sidebar-winch__crate">
        <rect
          className="sidebar-winch__crate-box fill-amber-700/80 stroke-amber-900 dark:fill-amber-800/80 dark:stroke-amber-500/70"
          strokeWidth={0.7}
          x={CRATE.x}
          y={CRATE.y}
          width={CRATE.width}
          height={CRATE.height}
          rx={0.6}
        />
        <g
          className="sidebar-winch__crate-planks stroke-amber-900/70 dark:stroke-amber-500/50"
          strokeWidth={0.5}
        >
          <line x1={CRATE.x} y1={CRATE.y + 3.2} x2={CRATE.x + CRATE.width} y2={CRATE.y + 3.2} />
          <line x1={CRATE.x} y1={CRATE.y + 6.4} x2={CRATE.x + CRATE.width} y2={CRATE.y + 6.4} />
          <line x1={CRATE.x + 0.8} y1={CRATE.y + 0.8} x2={CRATE.x + CRATE.width - 0.8} y2={CRATE.y + CRATE.height - 0.8} />
        </g>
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
          x2={FRONT_ARM_WORK.end.x}
          y2={FRONT_ARM_WORK.end.y}
        />
      </g>

      {/* Worker: legs bend and the upper body drops onto the crate to sit; the arms bend with it. */}
      <g className="sidebar-winch__worker">
        <g
          className="sidebar-winch__legs stroke-slate-600 dark:stroke-slate-400"
          strokeWidth={3.6}
        >
          <path
            className="sidebar-winch__leg sidebar-winch__leg--front"
            d={limbPath(FRONT_LEG_STAND)}
          />
          <path
            className="sidebar-winch__leg sidebar-winch__leg--back"
            d={limbPath(BACK_LEG_STAND)}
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
              d={limbPath(BACK_ARM_WORK)}
            />
            <circle
              className="sidebar-winch__glove sidebar-winch__glove--back fill-amber-600"
              cx={BACK_ARM_WORK.end.x}
              cy={BACK_ARM_WORK.end.y}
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
          {/* Hat parts grouped so the hat can pop off the head when the worker is startled. */}
          <g className="sidebar-winch__hat">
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
          </g>

          <g className="sidebar-winch__arms">
            <path
              className="sidebar-winch__arm sidebar-winch__arm--front stroke-slate-600 dark:stroke-slate-400"
              strokeWidth={2.6}
              d={limbPath(FRONT_ARM_WORK)}
            />
            {/* Only shown on a break; drawWinch keeps it between the fingers. */}
            <g className="sidebar-winch__cigarette" opacity={0}>
              <line
                className="sidebar-winch__cigarette-paper stroke-stone-100"
                strokeWidth={0.7}
              />
              <circle className="sidebar-winch__cigarette-ember fill-orange-500" />
            </g>
            <circle
              className="sidebar-winch__glove sidebar-winch__glove--front fill-amber-600"
              cx={FRONT_ARM_WORK.end.x}
              cy={FRONT_ARM_WORK.end.y}
              r={1.7}
            />
            {/* Slack end of the cable, trailing from the gloves to a coil behind the worker. */}
            <path
              className="sidebar-winch__cable-tail stroke-sidebar-foreground/70"
              strokeWidth={1.1}
              d={`M${BACK_ARM_WORK.end.x} ${BACK_ARM_WORK.end.y} q 8 4 10 9.5 q 2 6 10 9.6 a2.4 1.2 0 1 0 1.2 -1.6`}
            />
          </g>
        </g>

        {/* Break's over: a "!" pops up over the head, the cigarette is dropped and stamped out (hidden until then). */}
        <text
          className="sidebar-winch__alert invisible fill-amber-400 stroke-stone-900/70 font-mono font-black"
          fontSize={11}
          strokeWidth={0.6}
          paintOrder="stroke"
          textAnchor="middle"
        >
          !
        </text>
        <g className="sidebar-winch__dust-puffs fill-stone-500/80 dark:fill-zinc-300/80">
          {[0, 1, 2].map((index) => (
            <circle
              key={index}
              className="sidebar-winch__dust invisible"
              cx={STOMP_SPOT.x}
              cy={GROUND - 1.3}
              r={1.4}
            />
          ))}
        </g>
        <g className="sidebar-winch__dropped-cigarette invisible">
          <line
            className="sidebar-winch__dropped-cigarette-paper stroke-stone-100"
            strokeWidth={0.7}
          />
          <circle
            className="sidebar-winch__dropped-cigarette-ember fill-orange-500"
            r={0.9}
          />
        </g>

        {/* Exhaled smoke: hidden until the sidebar's break loop puffs it out of the worker's mouth. */}
        <g className="sidebar-winch__smoke-puffs fill-zinc-400/60 dark:fill-zinc-300/45">
          {[0, 1, 2].map((index) => (
            <circle
              key={index}
              className="sidebar-winch__smoke invisible opacity-0"
              r={1.1}
            />
          ))}
        </g>
      </g>
    </svg>
  );
}
