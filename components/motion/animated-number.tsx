"use client";

import { useRef } from "react";
import { gsap, MOTION_OK, MOTION_REDUCED, useGSAP } from "@/core/motion/gsap";
import { cn } from "@/core/utils";

interface AnimatedNumberProps {
  value: number;
  className?: string;
  /** Seconds the count takes to reach a new value. */
  duration?: number;
}

/** A whole number that counts to each new value with GSAP; shows it at once when motion is reduced. */
export function AnimatedNumber({ value, className, duration = 0.9 }: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef({ value: 0 });

  useGSAP(
    () => {
      const element = ref.current;
      if (!element) return;
      const render = () => {
        element.textContent = String(Math.round(shown.current.value));
      };
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.to(shown.current, { value, duration, ease: "power2.out", onUpdate: render });
      });
      media.add(MOTION_REDUCED, () => {
        shown.current.value = value;
        render();
      });
      return () => media.revert();
    },
    { dependencies: [value, duration] },
  );

  // Server render and first paint show the final value; GSAP then counts from the previous value.
  return (
    <span ref={ref} className={cn("animated-number tabular-nums font-number", className)}>
      {value}
    </span>
  );
}
