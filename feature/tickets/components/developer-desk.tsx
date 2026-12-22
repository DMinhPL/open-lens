"use client";

import { useId, useRef } from "react";
import { cn } from "@/core/utils";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";

/**
 * A senior developer at their workstation, set in the Packing floor zone (tickets being worked on).
 * Seen straight from behind: head and shoulders in the foreground, hands on the keyboard, a wide
 * monitor split into a code editor and a test runner, and a small room around them (clock, plant,
 * book, coffee, a tablet showing how much work is in progress).
 *
 * While there is work in progress they type code line by line, run the tests, watch each one pass,
 * then clear the editor and start the next change. With nothing in progress the editor stays empty
 * and they sit back. Purely decorative: the zone already announces its ticket count.
 */

/** One syntax-coloured token: width in viewBox units and a colour class. */
interface CodeToken {
  width: number;
  tone: "keyword" | "function" | "string" | "number" | "plain" | "comment";
}

interface CodeLine {
  indent: number;
  tokens: CodeToken[];
}

const TONE_CLASS: Record<CodeToken["tone"], string> = {
  keyword: "fill-violet-400",
  function: "fill-sky-400",
  string: "fill-emerald-400",
  number: "fill-amber-300",
  plain: "fill-zinc-300",
  comment: "fill-zinc-500",
};

/** Reads like a small, tidy function: a comment, a signature, a guard, a loop, a return. */
const CODE: CodeLine[] = [
  { indent: 0, tokens: [{ width: 26, tone: "comment" }] },
  {
    indent: 0,
    tokens: [
      { width: 9, tone: "keyword" },
      { width: 14, tone: "function" },
      { width: 10, tone: "plain" },
    ],
  },
  {
    indent: 1,
    tokens: [
      { width: 4, tone: "keyword" },
      { width: 12, tone: "plain" },
      { width: 9, tone: "keyword" },
    ],
  },
  {
    indent: 1,
    tokens: [
      { width: 7, tone: "keyword" },
      { width: 8, tone: "plain" },
      { width: 12, tone: "string" },
    ],
  },
  {
    indent: 2,
    tokens: [
      { width: 11, tone: "function" },
      { width: 6, tone: "number" },
      { width: 5, tone: "plain" },
    ],
  },
  {
    indent: 1,
    tokens: [
      { width: 9, tone: "keyword" },
      { width: 16, tone: "plain" },
    ],
  },
  { indent: 0, tokens: [{ width: 3, tone: "plain" }] },
];

/** Test names in the runner, as bar widths. */
const TESTS = [34, 26, 40, 30, 22, 36];

const SCREEN = { x: 93, y: 19, width: 138, height: 88 };
const CODE_PANE = { x: SCREEN.x, width: 67 };
const TEST_PANE = { x: SCREEN.x + 68, width: SCREEN.width - 68 };
const CODE_LEFT = CODE_PANE.x + 10;
const LINE_TOP = SCREEN.y + 9;
const LINE_GAP = 6;
const INDENT = 6;
const TOKEN_GAP = 1.6;
const TERMINAL_TOP = SCREEN.y + 62;
const TEST_TOP = SCREEN.y + 11;
const TEST_GAP = 9;
const PROGRESS_Y = SCREEN.y + 69;
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

const CLOCK = { x: 42, y: 62 };
const PLANT_BASE = { x: 276, y: 92 };
const HEAD_ORIGIN = "162 144";

/**
 * Head yaw seen from behind: turning toward the left pane slides the head left, the right ear swings
 * toward us (wider) and the left ear away (narrower); the hair sheen drifts the other way.
 */
function headTurn(direction: -1 | 0 | 1) {
  return [
    {
      target: ".developer-desk__head",
      vars: {
        x: 2.5 * direction,
        rotation: 2 * direction,
        svgOrigin: HEAD_ORIGIN,
      },
    },
    {
      target: ".developer-desk__ear--left",
      vars: { scaleX: 1 + 0.25 * direction, transformOrigin: "50% 50%" },
    },
    {
      target: ".developer-desk__ear--right",
      vars: { scaleX: 1 - 0.25 * direction, transformOrigin: "50% 50%" },
    },
    { target: ".developer-desk__hair-sheen", vars: { x: -2 * direction } },
  ];
}

function lineWidth(line: CodeLine): number {
  return line.tokens.reduce(
    (sum, token) => sum + token.width + TOKEN_GAP,
    -TOKEN_GAP,
  );
}

export function DeveloperDesk({
  workInProgress,
  className,
}: Readonly<{ workInProgress: number; className?: string }>) {
  const scope = useRef<SVGSVGElement>(null);
  const clipId = `developer-desk-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const busy = workInProgress > 0;
  /** `url(#…)` for one of this instance's gradients or filters (ids are per instance, so two desks never clash). */
  const paint = (name: string) => `url(#${clipId}-${name})`;

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        // ── The room: clock, plant, coffee, cursor ──────────────────────────
        gsap.to(".developer-desk__clock-minute", {
          rotation: 360,
          svgOrigin: `${CLOCK.x} ${CLOCK.y}`,
          duration: 8,
          ease: "none",
          repeat: -1,
        });
        gsap.to(".developer-desk__clock-hour", {
          rotation: 360,
          svgOrigin: `${CLOCK.x} ${CLOCK.y}`,
          duration: 96,
          ease: "none",
          repeat: -1,
        });
        gsap.utils
          .toArray<SVGGElement>(".developer-desk__leaf")
          .forEach((leaf, index) => {
            gsap.fromTo(
              leaf,
              { rotation: -2.5 },
              {
                rotation: 2.5,
                svgOrigin: `${PLANT_BASE.x} ${PLANT_BASE.y}`,
                duration: 2.2 + index * 0.5,
                ease: "sine.inOut",
                repeat: -1,
                yoyo: true,
              },
            );
          });
        gsap.fromTo(
          ".developer-desk__steam",
          { y: 0, autoAlpha: 0.75 },
          {
            y: -8,
            autoAlpha: 0,
            duration: 1.8,
            ease: "sine.out",
            repeat: -1,
            stagger: 0.9,
          },
        );
        gsap.to(".developer-desk__cursor", {
          autoAlpha: 0,
          duration: 0.45,
          ease: "steps(1)",
          repeat: -1,
          yoyo: true,
        });

        // Breathing: the shoulders and head rise and settle.
        gsap.to(".developer-desk__torso", {
          scaleY: 1.014,
          svgOrigin: "162 190",
          duration: 2.2,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        });

        if (!busy) {
          gsap.set(".developer-desk__code-line", {
            scaleX: 0,
            transformOrigin: "0% 50%",
          });
          headTurn(-1).forEach(({ target, vars }) => gsap.set(target, vars));
          return;
        }

        gsap.to(".developer-desk__wip-bubble", {
          scale: 1.18,
          transformOrigin: "50% 50%",
          duration: 0.8,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        });

        // ── Hands on the keys: alternating taps, paused while the tests run ──
        const typing = gsap.timeline({ repeat: -1 });
        typing
          .to(".developer-desk__hand--left", {
            y: -1.6,
            duration: 0.09,
            yoyo: true,
            repeat: 1,
            ease: "power1.inOut",
          })
          .to(".developer-desk__hand--right", {
            y: -1.6,
            duration: 0.09,
            yoyo: true,
            repeat: 1,
            ease: "power1.inOut",
          })
          .to(
            ".developer-desk__hand--left",
            {
              x: 1.5,
              duration: 0.18,
              yoyo: true,
              repeat: 1,
              ease: "sine.inOut",
            },
            0,
          );

        // ── The work loop: write code, run the tests, see them pass, clear ───
        const lines = gsap.utils.toArray<SVGGElement>(
          ".developer-desk__code-line",
        );
        const checks = gsap.utils.toArray<SVGGElement>(
          ".developer-desk__test-check",
        );
        const work = gsap.timeline({ repeat: -1, repeatDelay: 0.4 });
        work
          .set(lines, { scaleX: 0, transformOrigin: "0% 50%" })
          .set(".developer-desk__terminal-command", {
            scaleX: 0,
            transformOrigin: "0% 50%",
          })
          .set(checks, { autoAlpha: 0, scale: 0.4, transformOrigin: "50% 50%" })
          .set(".developer-desk__test-progress", {
            scaleX: 0,
            transformOrigin: "0% 50%",
          })
          .set(".developer-desk__test-banner", {
            autoAlpha: 0,
            scale: 0.7,
            transformOrigin: "50% 50%",
          })
          .call(() => void typing.play());
        // Looks at the editor (left pane).
        headTurn(-1).forEach(({ target, vars }, index) =>
          work.to(
            target,
            { ...vars, duration: 0.5, ease: "power2.out" },
            index === 0 ? ">" : "<",
          ),
        );

        CODE.forEach((line, index) => {
          const width = lineWidth(line);
          const left = CODE_LEFT + line.indent * INDENT;
          const characters = Math.max(3, Math.round(width / 2.2));
          const duration = characters * 0.07;
          work
            .set(".developer-desk__cursor", {
              attr: { x: left, y: LINE_TOP + index * LINE_GAP - 0.7 },
            })
            .to(
              lines[index],
              { scaleX: 1, duration, ease: `steps(${characters})` },
              "<",
            )
            .to(
              ".developer-desk__cursor",
              {
                attr: { x: left + width + 0.8 },
                duration,
                ease: `steps(${characters})`,
              },
              "<",
            )
            .to({}, { duration: index === 1 ? 0.6 : 0.18 });
        });

        // Run the tests from the terminal, then watch the runner (right pane).
        work
          .set(".developer-desk__cursor", {
            attr: { x: CODE_LEFT + 4, y: TERMINAL_TOP + 5.2 },
          })
          .to(".developer-desk__terminal-command", {
            scaleX: 1,
            duration: 0.6,
            ease: "steps(10)",
          })
          .call(() => void typing.pause());
        // Turns to watch the test runner (right pane).
        headTurn(1).forEach(({ target, vars }, index) =>
          work.to(
            target,
            { ...vars, duration: 0.5, ease: "power2.inOut" },
            index === 0 ? ">" : "<",
          ),
        );
        checks.forEach((check, index) => {
          work
            .to(
              check,
              { autoAlpha: 1, scale: 1, duration: 0.22, ease: "back.out(2.5)" },
              `+=${index === 0 ? 0.1 : 0.16}`,
            )
            .to(
              ".developer-desk__test-progress",
              {
                scaleX: (index + 1) / checks.length,
                duration: 0.2,
                ease: "power1.out",
              },
              "<",
            );
        });
        work
          .to(".developer-desk__test-banner", {
            autoAlpha: 1,
            scale: 1,
            duration: 0.35,
            ease: "back.out(2)",
          })
          .to({}, { duration: 1.5 })
          // Clear for the next change.
          .to(".developer-desk__test-banner", { autoAlpha: 0, duration: 0.2 })
          .to(checks, { autoAlpha: 0, duration: 0.15, stagger: 0.03 }, "<")
          .to(
            ".developer-desk__terminal-command",
            { scaleX: 0, duration: 0.15 },
            "<",
          )
          .to(
            lines.slice().reverse(),
            { scaleX: 0, duration: 0.12, stagger: 0.04, ease: "power1.in" },
            "<",
          );
      });
      return () => media.revert();
    },
    { scope, dependencies: [busy] },
  );

  return (
    <svg
      ref={scope}
      aria-hidden
      viewBox="0 0 320 190"
      className={cn("developer-desk", className)}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        {/* Lighting: key light from the upper left, monitor glow from the front. */}
        <radialGradient id={`${clipId}-hair`} cx="42%" cy="28%" r="78%">
          <stop offset="0" stopColor="#a34f7d" />
          <stop offset="0.45" stopColor="#5b2340" />
          <stop offset="1" stopColor="#2a0e1d" />
        </radialGradient>
        <radialGradient id={`${clipId}-ear`} cx="40%" cy="38%" r="70%">
          <stop offset="0" stopColor="#ffc9b5" />
          <stop offset="0.6" stopColor="#ec9a80" />
          <stop offset="1" stopColor="#b9634d" />
        </radialGradient>
        <linearGradient id={`${clipId}-skin`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffc9b5" />
          <stop offset="1" stopColor="#d9826a" />
        </linearGradient>
        <linearGradient id={`${clipId}-finger`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6ad96" />
          <stop offset="1" stopColor="#c8705a" />
        </linearGradient>
        <linearGradient id={`${clipId}-neck`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f4634" />
          <stop offset="0.55" stopColor="#d27d65" />
          <stop offset="1" stopColor="#e3917b" />
        </linearGradient>
        <radialGradient
          id={`${clipId}-sweater`}
          gradientUnits="userSpaceOnUse"
          cx={162}
          cy={152}
          r={96}
          fx={146}
          fy={142}
        >
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="0.32" stopColor="#f97316" />
          <stop offset="0.72" stopColor="#ea580c" />
          <stop offset="1" stopColor="#8a2e0f" />
        </radialGradient>
        <linearGradient
          id={`${clipId}-sleeve-left`}
          gradientUnits="userSpaceOnUse"
          x1={92}
          y1={188}
          x2={128}
          y2={152}
        >
          <stop offset="0" stopColor="#8a2e0f" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <linearGradient
          id={`${clipId}-sleeve-right`}
          gradientUnits="userSpaceOnUse"
          x1={232}
          y1={188}
          x2={196}
          y2={152}
        >
          <stop offset="0" stopColor="#7a280c" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient
          id={`${clipId}-chair`}
          gradientUnits="userSpaceOnUse"
          x1={0}
          y1={165}
          x2={0}
          y2={190}
        >
          <stop offset="0" stopColor="#64748b" />
          <stop offset="0.35" stopColor="#334155" />
          <stop offset="1" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={`${clipId}-rim`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7dd3fc" stopOpacity="0" />
          <stop offset="0.5" stopColor="#bae6fd" stopOpacity="0.9" />
          <stop offset="1" stopColor="#7dd3fc" stopOpacity="0" />
        </linearGradient>
        <filter
          id={`${clipId}-soft`}
          x="-50%"
          y="-50%"
          width="200%"
          height="200%"
        >
          <feGaussianBlur stdDeviation={1.8} />
        </filter>
        <filter
          id={`${clipId}-sheen`}
          x="-50%"
          y="-50%"
          width="200%"
          height="200%"
        >
          <feGaussianBlur stdDeviation={1.1} />
        </filter>
        <clipPath id={clipId}>
          <rect width={320} height={190} rx={12} />
        </clipPath>
      </defs>

      <g className="developer-desk__scene" clipPath={`url(#${clipId})`}>
        {/* ── Room ──────────────────────────────────────────────────────── */}
        <rect
          className="developer-desk__wall fill-foreground/[0.035]"
          width={320}
          height={120}
        />
        <rect
          className="developer-desk__desk fill-foreground/[0.09]"
          y={118}
          width={320}
          height={72}
        />
        <rect
          className="developer-desk__desk-edge fill-border"
          y={117}
          width={320}
          height={2}
        />

        {/* Wall clock. */}
        <g className="developer-desk__clock">
          <circle
            className="developer-desk__clock-rim fill-foreground/20"
            cx={CLOCK.x}
            cy={CLOCK.y}
            r={19}
          />
          <circle
            className="developer-desk__clock-face fill-card"
            cx={CLOCK.x}
            cy={CLOCK.y}
            r={15.5}
          />
          <g className="developer-desk__clock-ticks fill-muted-foreground">
            <rect
              x={CLOCK.x - 0.8}
              y={CLOCK.y - 14}
              width={1.6}
              height={3}
              rx={0.6}
            />
            <rect
              x={CLOCK.x - 0.8}
              y={CLOCK.y + 11}
              width={1.6}
              height={3}
              rx={0.6}
            />
            <rect
              x={CLOCK.x - 14}
              y={CLOCK.y - 0.8}
              width={3}
              height={1.6}
              rx={0.6}
            />
            <rect
              x={CLOCK.x + 11}
              y={CLOCK.y - 0.8}
              width={3}
              height={1.6}
              rx={0.6}
            />
          </g>
          <line
            className="developer-desk__clock-hour stroke-foreground"
            strokeWidth={2.4}
            x1={CLOCK.x}
            y1={CLOCK.y}
            x2={CLOCK.x}
            y2={CLOCK.y - 8}
          />
          <line
            className="developer-desk__clock-minute stroke-muted-foreground"
            strokeWidth={1.6}
            x1={CLOCK.x}
            y1={CLOCK.y}
            x2={CLOCK.x + 11}
            y2={CLOCK.y}
          />
          <circle
            className="developer-desk__clock-pin fill-foreground"
            cx={CLOCK.x}
            cy={CLOCK.y}
            r={1.6}
          />
        </g>

        {/* Plant on the back of the desk. */}
        <g className="developer-desk__plant">
          <g className="developer-desk__leaf">
            <path
              className="developer-desk__leaf-blade fill-indigo-500"
              d="M276 92 Q260 72 262 48 Q280 62 276 92 Z"
            />
            <path
              className="developer-desk__leaf-vein stroke-indigo-300"
              strokeWidth={0.8}
              d="M275 88 Q268 70 264 52"
            />
          </g>
          <g className="developer-desk__leaf">
            <path
              className="developer-desk__leaf-blade fill-indigo-400"
              d="M276 92 Q292 70 308 62 Q302 86 276 92 Z"
            />
            <path
              className="developer-desk__leaf-vein stroke-indigo-200"
              strokeWidth={0.8}
              d="M278 89 Q292 74 305 65"
            />
          </g>
          <g className="developer-desk__leaf">
            <path
              className="developer-desk__leaf-blade fill-indigo-600"
              d="M276 92 Q270 60 284 38 Q294 66 276 92 Z"
            />
            <path
              className="developer-desk__leaf-vein stroke-indigo-300"
              strokeWidth={0.8}
              d="M277 88 Q278 64 284 42"
            />
          </g>
          <rect
            className="developer-desk__pot fill-red-500"
            x={263}
            y={94}
            width={26}
            height={24}
            rx={1.5}
          />
          <rect
            className="developer-desk__pot-rim fill-red-600"
            x={261}
            y={91}
            width={30}
            height={5}
            rx={1.5}
          />
        </g>

        {/* Monitor: editor on the left, test runner on the right. */}
        <g className="developer-desk__monitor">
          <rect
            className="developer-desk__monitor-neck fill-slate-600"
            x={152}
            y={112}
            width={20}
            height={11}
          />
          <rect
            className="developer-desk__monitor-foot fill-slate-500"
            x={136}
            y={121}
            width={52}
            height={5}
            rx={2}
          />
          <rect
            className="developer-desk__monitor-frame fill-slate-800 dark:fill-slate-700"
            x={88}
            y={14}
            width={148}
            height={98}
            rx={4}
          />

          {/* Code pane. */}
          <rect
            className="developer-desk__code-pane fill-[#0d1220]"
            x={CODE_PANE.x}
            y={SCREEN.y}
            width={CODE_PANE.width}
            height={SCREEN.height}
          />
          <rect
            className="developer-desk__tab-bar fill-zinc-800"
            x={CODE_PANE.x}
            y={SCREEN.y}
            width={CODE_PANE.width}
            height={4.5}
          />
          <rect
            className="developer-desk__tab fill-rose-500"
            x={CODE_PANE.x + 2}
            y={SCREEN.y + 1.2}
            width={16}
            height={2.2}
            rx={0.6}
          />
          <g className="developer-desk__gutter fill-zinc-700">
            {CODE.map((_, index) => (
              <rect
                key={index}
                x={CODE_PANE.x + 3}
                y={LINE_TOP + index * LINE_GAP}
                width={3.4}
                height={2.6}
                rx={0.6}
              />
            ))}
          </g>
          {CODE.map((line, index) => {
            let x = CODE_LEFT + line.indent * INDENT;
            return (
              <g key={index} className="developer-desk__code-line">
                {line.tokens.map((token, tokenIndex) => {
                  const rect = (
                    <rect
                      key={tokenIndex}
                      className={cn(
                        "developer-desk__token",
                        `developer-desk__token--${token.tone}`,
                        TONE_CLASS[token.tone],
                      )}
                      x={x}
                      y={LINE_TOP + index * LINE_GAP}
                      width={token.width}
                      height={2.6}
                      rx={0.7}
                    />
                  );
                  x += token.width + TOKEN_GAP;
                  return rect;
                })}
              </g>
            );
          })}
          {/* Terminal under the editor. */}
          <rect
            className="developer-desk__terminal fill-[#070a12]"
            x={CODE_PANE.x}
            y={TERMINAL_TOP}
            width={CODE_PANE.width}
            height={SCREEN.y + SCREEN.height - TERMINAL_TOP}
          />
          <rect
            className="developer-desk__terminal-rule fill-zinc-800"
            x={CODE_PANE.x}
            y={TERMINAL_TOP}
            width={CODE_PANE.width}
            height={1}
          />
          <path
            className="developer-desk__terminal-prompt stroke-emerald-400"
            strokeWidth={1}
            d={`M${CODE_PANE.x + 4} ${TERMINAL_TOP + 5} l2 1.6 l-2 1.6`}
          />
          <rect
            className="developer-desk__terminal-command fill-zinc-300"
            x={CODE_LEFT - 2}
            y={TERMINAL_TOP + 5.2}
            width={26}
            height={2.6}
            rx={0.7}
          />
          <rect
            className="developer-desk__cursor fill-zinc-100"
            x={CODE_LEFT}
            y={LINE_TOP - 0.7}
            width={1.2}
            height={4}
          />

          {/* Test runner pane. */}
          <rect
            className="developer-desk__test-pane fill-slate-100 dark:fill-slate-200"
            x={TEST_PANE.x}
            y={SCREEN.y}
            width={TEST_PANE.width}
            height={SCREEN.height}
          />
          <rect
            className="developer-desk__test-header fill-indigo-500"
            x={TEST_PANE.x}
            y={SCREEN.y}
            width={TEST_PANE.width}
            height={6}
          />
          <g className="developer-desk__test-header-dots fill-indigo-200">
            <rect
              x={TEST_PANE.x + 3}
              y={SCREEN.y + 1.8}
              width={6}
              height={2.4}
              rx={0.6}
            />
            <rect
              x={TEST_PANE.x + 11}
              y={SCREEN.y + 1.8}
              width={6}
              height={2.4}
              rx={0.6}
            />
            <rect
              x={TEST_PANE.x + 19}
              y={SCREEN.y + 1.8}
              width={6}
              height={2.4}
              rx={0.6}
            />
          </g>
          {TESTS.map((width, index) => {
            const y = TEST_TOP + index * TEST_GAP;
            return (
              <g key={index} className="developer-desk__test">
                <circle
                  className="developer-desk__test-dot fill-slate-300"
                  cx={TEST_PANE.x + 6}
                  cy={y + 1.4}
                  r={2.6}
                />
                <g className="developer-desk__test-check">
                  <circle
                    className="developer-desk__test-check-dot fill-emerald-500"
                    cx={TEST_PANE.x + 6}
                    cy={y + 1.4}
                    r={2.6}
                  />
                  <path
                    className="developer-desk__test-check-mark stroke-white"
                    strokeWidth={0.9}
                    d={`M${TEST_PANE.x + 4.8} ${y + 1.5} l0.9 0.9 l1.8 -2`}
                  />
                </g>
                <rect
                  className="developer-desk__test-name fill-slate-400"
                  x={TEST_PANE.x + 11}
                  y={y}
                  width={width}
                  height={2.6}
                  rx={0.7}
                />
                <rect
                  className="developer-desk__test-time fill-slate-300"
                  x={TEST_PANE.x + TEST_PANE.width - 9}
                  y={y}
                  width={6}
                  height={2.6}
                  rx={0.7}
                />
              </g>
            );
          })}
          <rect
            className="developer-desk__test-track fill-slate-300"
            x={TEST_PANE.x + 4}
            y={PROGRESS_Y}
            width={TEST_PANE.width - 8}
            height={2.6}
            rx={1.3}
          />
          <rect
            className="developer-desk__test-progress fill-emerald-500"
            x={TEST_PANE.x + 4}
            y={PROGRESS_Y}
            width={TEST_PANE.width - 8}
            height={2.6}
            rx={1.3}
          />
          <g className="developer-desk__test-banner" opacity={0}>
            <rect
              className="developer-desk__test-banner-bg fill-emerald-500"
              x={TEST_PANE.x + 8}
              y={PROGRESS_Y + 6}
              width={TEST_PANE.width - 16}
              height={9}
              rx={2.5}
            />
            <path
              className="developer-desk__test-banner-mark stroke-white"
              strokeWidth={1.3}
              d={`M${TEST_PANE.x + 13} ${PROGRESS_Y + 10.6} l1.8 1.8 l3.4 -3.8`}
            />
            <rect
              className="developer-desk__test-banner-text fill-white/90"
              x={TEST_PANE.x + 22}
              y={PROGRESS_Y + 9.4}
              width={TEST_PANE.width - 34}
              height={2.4}
              rx={0.7}
            />
          </g>
        </g>

        {/* Cable from the monitor to the tablet. */}
        <path
          className="developer-desk__cable stroke-slate-700 dark:stroke-slate-400"
          strokeWidth={1.2}
          d="M184 124 Q216 126 228 140 Q240 156 262 160"
        />

        {/* Book, coffee and tablet on the desk. */}
        <g className="developer-desk__book">
          <path
            className="developer-desk__book-cover fill-red-500"
            d="M14 140 L62 133 L70 147 L22 154 Z"
          />
          <path
            className="developer-desk__book-pages fill-red-100"
            d="M22 154 L70 147 L70 150 L22 157 Z"
          />
          <path
            className="developer-desk__book-label fill-red-200"
            d="M26 142 L52 138.5 L56 144.5 L30 148 Z"
          />
        </g>
        <g className="developer-desk__coffee">
          <path
            className="developer-desk__steam stroke-muted-foreground/60"
            strokeWidth={1.1}
            d="M52 152 q-2 -3 0 -6 q2 -3 0 -6"
          />
          <path
            className="developer-desk__steam stroke-muted-foreground/60"
            strokeWidth={1.1}
            d="M58 152 q-2 -3 0 -6 q2 -3 0 -6"
          />
          <rect
            className="developer-desk__cup-lid fill-rose-200"
            x={43}
            y={154}
            width={24}
            height={5}
            rx={2}
          />
          <path
            className="developer-desk__cup fill-rose-300"
            d="M45 159 h20 l-2.6 27 h-14.8 Z"
          />
          <path
            className="developer-desk__cup-sleeve fill-rose-400"
            d="M46 167 h18 l-0.8 8 h-16.4 Z"
          />
        </g>
        <g className="developer-desk__tablet">
          <path
            className="developer-desk__tablet-body fill-slate-800 dark:fill-slate-600"
            d="M248 152 L302 145 L314 172 L260 180 Z"
          />
          <path
            className="developer-desk__tablet-screen fill-sky-200"
            d="M252.4 154 L299.4 148 L309 169.6 L262 176.2 Z"
          />
          <g className="developer-desk__wip">
            <circle
              className="developer-desk__wip-bubble fill-rose-500"
              cx={281}
              cy={162}
              r={6.4}
            />
            <text
              className="developer-desk__wip-count fill-white font-bold"
              x={281}
              y={164.6}
              fontSize={workInProgress > 9 ? 5.4 : 7}
              textAnchor="middle"
              fontFamily={MONO}
            >
              {workInProgress > 99 ? "99+" : workInProgress}
            </text>
          </g>
        </g>

        {/* Keyboard. */}
        <g className="developer-desk__keyboard">
          <path
            className="developer-desk__keyboard-base fill-slate-700 dark:fill-slate-600"
            d="M110 139 H214 L222 161 H102 Z"
          />
          <g
            className="developer-desk__keyboard-keys stroke-slate-500"
            strokeWidth={1.6}
            strokeDasharray="5 1.6"
          >
            <line x1={114} y1={145} x2={210} y2={145} />
            <line x1={111} y1={150.5} x2={213} y2={150.5} />
            <line x1={108} y1={156} x2={216} y2={156} />
          </g>
        </g>

        {/* ── Developer, from behind: shaded for volume ─────────────────── */}
        <g className="developer-desk__developer">
          {/* Contact shadows where the hands rest on the keyboard. */}
          <g
            className="developer-desk__contact-shadows fill-black/35"
            filter={paint("soft")}
          >
            <ellipse cx={125} cy={157.5} rx={9} ry={2.4} />
            <ellipse cx={199} cy={157.5} rx={9} ry={2.4} />
          </g>

          {/* Sleeves out to the hands: lit where they turn toward the light, dark underneath. */}
          <path
            className="developer-desk__sleeve developer-desk__sleeve--left"
            fill={paint("sleeve-left")}
            d="M92 182 Q100 160 120 151 L130 157 Q112 167 106 188 Z"
          />
          <path
            className="developer-desk__sleeve developer-desk__sleeve--right"
            fill={paint("sleeve-right")}
            d="M232 182 Q224 160 204 151 L194 157 Q212 167 218 188 Z"
          />

          {[
            { side: "left", palmX: 119, fingers: [120, 123.2, 126.4, 129.2] },
            {
              side: "right",
              palmX: 193,
              fingers: [201.6, 198.4, 195.2, 192.6],
            },
          ].map(({ side, palmX, fingers }) => (
            <g
              key={side}
              className={`developer-desk__hand developer-desk__hand--${side}`}
            >
              <g className="developer-desk__fingers" fill={paint("finger")}>
                {fingers.map((x, index) => (
                  <rect
                    key={x}
                    x={x}
                    y={index === 1 ? 142.2 : index === 3 ? 144 : 143}
                    width={2.4}
                    height={index === 1 ? 5.4 : 5}
                    rx={1.2}
                  />
                ))}
              </g>
              <rect
                className="developer-desk__palm"
                fill={paint("skin")}
                x={palmX}
                y={146}
                width={12}
                height={10}
                rx={4}
              />
              <ellipse
                className="developer-desk__knuckle-light fill-white/35"
                cx={palmX + 5}
                cy={147.6}
                rx={3.6}
                ry={1}
              />
            </g>
          ))}

          <g className="developer-desk__torso">
            <rect
              className="developer-desk__neck"
              fill={paint("neck")}
              x={152}
              y={136}
              width={20}
              height={18}
              rx={6}
            />
            <path
              className="developer-desk__sweater"
              fill={paint("sweater")}
              d="M82 190 Q84 160 124 152 Q142 149 150 150 Q162 158 174 150 Q182 149 200 152 Q240 160 242 190 Z"
            />
            {/* Rounded shoulders: soft highlights on top, the spine in shadow. */}
            <g
              className="developer-desk__sweater-light fill-white/20"
              filter={paint("soft")}
            >
              <ellipse
                cx={116}
                cy={160}
                rx={14}
                ry={4}
                transform="rotate(-14 116 160)"
              />
              <ellipse
                cx={206}
                cy={160}
                rx={12}
                ry={3.4}
                transform="rotate(14 206 160)"
              />
            </g>
            <path
              className="developer-desk__spine-shade stroke-black/15"
              strokeWidth={6}
              filter={paint("soft")}
              d="M162 162 V190"
            />
            <path
              className="developer-desk__sweater-fold stroke-orange-800/60"
              strokeWidth={1.2}
              d="M112 170 q6 10 4 20 M212 170 q-6 10 -4 20"
            />
            {/* The head's shadow falling across the collar. */}
            <ellipse
              className="developer-desk__head-shadow fill-black/35"
              filter={paint("soft")}
              cx={162}
              cy={153}
              rx={20}
              ry={5}
            />
            <path
              className="developer-desk__collar stroke-orange-800"
              strokeWidth={2.6}
              d="M148 151 Q162 160 176 151"
            />
            <path
              className="developer-desk__collar-light stroke-orange-300/70"
              strokeWidth={0.8}
              d="M149 150 Q162 158 175 150"
            />

            <g className="developer-desk__head">
              <ellipse
                className="developer-desk__ear developer-desk__ear--left"
                fill={paint("ear")}
                cx={142.6}
                cy={127}
                rx={3.6}
                ry={5.4}
              />
              <ellipse
                className="developer-desk__ear developer-desk__ear--right"
                fill={paint("ear")}
                cx={181.4}
                cy={127}
                rx={3.6}
                ry={5.4}
              />
              <path
                className="developer-desk__hair"
                fill={paint("hair")}
                d="M144 124 Q142 104 158 100 Q172 97 179 108 Q183 116 181 128 Q180 140 170 144 Q162 146 154 144 Q145 139 144 124 Z"
              />
              <path
                className="developer-desk__hair-tuft"
                fill={paint("hair")}
                d="M152 102 Q154 93 164 94 Q160 97 162 99 Q170 94 176 101 Z"
              />
              <path
                className="developer-desk__hair-strand stroke-[#2a0e1d]/60"
                strokeWidth={0.9}
                d="M158 104 q-6 10 -4 26 M168 104 q4 12 2 28"
              />
              <path
                className="developer-desk__hair-strand stroke-[#c06a91]/50"
                strokeWidth={0.7}
                d="M155 106 q-4 8 -3 18 M164 103 q2 10 1 20"
              />
              {/* Key-light sheen on the crown, and the monitor's glow rimming the top of the head. */}
              <ellipse
                className="developer-desk__hair-sheen fill-white/25"
                filter={paint("sheen")}
                cx={156}
                cy={109}
                rx={7}
                ry={3.4}
                transform="rotate(-24 156 109)"
              />
              <path
                className="developer-desk__rim-light"
                stroke={paint("rim")}
                strokeWidth={1.6}
                d="M146.4 116 Q148 102 160 99.5 Q173 98 179 109"
              />
            </g>
          </g>

          {/* Chair back, in the foreground: moulded shell with a highlight along its curve. */}
          <path
            className="developer-desk__chair-back"
            fill={paint("chair")}
            d="M116 190 Q116 168 162 165 Q208 168 208 190 Z"
          />
          <path
            className="developer-desk__chair-sheen stroke-white/25"
            strokeWidth={2.2}
            filter={paint("sheen")}
            d="M126 180 Q132 171 156 169"
          />
          <path
            className="developer-desk__chair-rim stroke-slate-400/60"
            strokeWidth={1.2}
            d="M120 186 Q122 171 162 168.5 Q202 171 204 186"
          />
        </g>
      </g>
    </svg>
  );
}
