"use client";

import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { useGSAP } from "@gsap/react";

// Register once for the whole client bundle; every animated view imports GSAP from here.
gsap.registerPlugin(Flip, MotionPathPlugin, useGSAP);

/** gsap.matchMedia condition: animate only when the user has not asked the OS for reduced motion. */
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const MOTION_REDUCED = "(prefers-reduced-motion: reduce)";

export { gsap, Flip, MotionPathPlugin, useGSAP };
