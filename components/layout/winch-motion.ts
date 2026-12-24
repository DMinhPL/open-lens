import type gsap from "gsap";
import {
  STOMP_SPOT,
  WORKING_POSE,
  alertPoint,
  cigarettePoints,
  type WinchPose,
} from "@/components/layout/sidebar-winch";

/** Where each dust puff flies when the boot stamps down: out to both sides and up. */
const DUST_BURST = [
  { x: -5, y: -0.6 },
  { x: 5, y: -0.6 },
  { x: -1.5, y: -3.5 },
];

/** The winch's effect elements (or selectors for them) that sit outside the worker's pose. */
export interface WinchEffects {
  alert: gsap.TweenTarget;
  hat: gsap.TweenTarget;
  smoke: gsap.TweenTarget;
  dust: gsap.TweenTarget;
  droppedCigarette: gsap.TweenTarget;
  droppedCigarettePaper: gsap.TweenTarget;
  droppedCigaretteEmber: gsap.TweenTarget;
}

/**
 * Appends the "break's over" sequence to `timeline`, tweening `pose` (the timeline's onUpdate
 * should redraw the worker). The winch is only 64×44 px, so every beat is a single bold move with a
 * short hold before the next one, rather than small overlapping motions:
 *
 * 1. Startle: a big "!" pops and wobbles over the head, the hard hat jumps off the head and the
 *    worker hops on the crate and jerks upright; smoke clears.
 * 2. Stand up: lean forward to push off, rise off the crate.
 * 3. Stamp out: drop the cigarette in front of the boot, lift the foot, stamp, dust bursts out.
 * 4. Pick up the cable: bend down, grip it (it rises off the ground), straighten up.
 * 5. Ready: one firm tug on the cable.
 *
 * Steps 2–3 are skipped when the worker is already standing or has no cigarette.
 */
export function addBackToWork(timeline: gsap.core.Timeline, pose: WinchPose, fx: WinchEffects) {
  const alert = alertPoint(pose);
  const seated = pose.rest > 0;
  const smoking = pose.cigarette > 0;

  // 1. Startle.
  timeline
    .addLabel("startle")
    .set(fx.alert, {
      attr: { x: alert.x, y: alert.y },
      autoAlpha: 1,
      scale: 0,
      y: 0,
      rotation: 0,
      transformOrigin: "50% 100%",
    }, "startle")
    .to(fx.alert, { scale: 1, duration: 0.28, ease: "back.out(4)" }, "startle")
    .to(fx.alert, { rotation: 14, duration: 0.07, yoyo: true, repeat: 3, ease: "sine.inOut" }, "startle+=0.28")
    .to(fx.alert, { autoAlpha: 0, y: -3, duration: 0.25, ease: "power1.in" }, "startle+=0.7")
    .to(fx.smoke, { autoAlpha: 0, duration: 0.2 }, "startle")
    .to(fx.hat, { y: -4, duration: 0.14, ease: "power2.out" }, "startle")
    .to(fx.hat, { y: 0, duration: 0.45, ease: "bounce.out" }, "startle+=0.14")
    .to(pose, { puff: 0, lean: pose.lean + 10, duration: 0.12, ease: "power3.out" }, "startle")
    .to(pose, { lean: 0, duration: 0.3, ease: "power2.inOut" }, "startle+=0.12")
    .addLabel("stand", "startle+=0.45");
  if (seated) {
    // A little hop off the crate and back down.
    timeline.to(pose, { rest: pose.rest * 0.65, duration: 0.11, ease: "power2.out", yoyo: true, repeat: 1 }, "startle");
  }

  // 2. Stand up.
  if (seated) {
    timeline
      .to(pose, { lean: -9, duration: 0.2, ease: "power2.in" }, "stand")
      .to(pose, { rest: 0, lean: 0, duration: 0.45, ease: "power2.out" }, "stand+=0.18");
  }
  timeline.addLabel("drop", seated ? "stand+=0.7" : "stand");

  // 3. Drop the cigarette in front of the boot and stamp it out.
  if (smoking) {
    const held = cigarettePoints({ ...WORKING_POSE, grip: pose.grip, cigarette: 1 });
    timeline
      .set(fx.droppedCigarettePaper, {
        attr: { x1: held.butt.x, y1: held.butt.y, x2: held.tip.x, y2: held.tip.y },
      }, "drop")
      .set(fx.droppedCigaretteEmber, { attr: { cx: held.tip.x, cy: held.tip.y } }, "drop")
      .set(fx.droppedCigarette, { x: 0, y: 0, rotation: 0, autoAlpha: 1, transformOrigin: "50% 50%" }, "drop")
      .set(pose, { cigarette: 0 }, "drop")
      .to(fx.droppedCigarette, {
        x: STOMP_SPOT.x - held.tip.x,
        y: STOMP_SPOT.y - held.tip.y,
        rotation: -100,
        duration: 0.35,
        ease: "power2.in",
      }, "drop")
      // Lift the boot high (lean back for balance), hold, then stamp down hard.
      .to(pose, { stomp: 1, lean: 5, duration: 0.22, ease: "power2.out" }, "drop+=0.4")
      .to(pose, { stomp: 0, lean: -3, duration: 0.09, ease: "power4.in" }, "drop+=0.72")
      .set(fx.droppedCigarette, { autoAlpha: 0 }, "drop+=0.81")
      // Dust bursts out on both sides of the boot (and a little up), then fades.
      .fromTo(
        fx.dust,
        { x: 0, y: 0, scale: 0.4, autoAlpha: 1, transformOrigin: "50% 50%" },
        {
          x: (index: number) => DUST_BURST[index % DUST_BURST.length].x,
          y: (index: number) => DUST_BURST[index % DUST_BURST.length].y,
          scale: 1.4,
          autoAlpha: 0,
          duration: 0.55,
          ease: "power2.out",
          immediateRender: false,
        },
        "drop+=0.81",
      )
      .to(pose, { lean: 0, duration: 0.18, ease: "power2.out" }, "drop+=0.81")
      .addLabel("pickup", "drop+=1.05");
  } else {
    timeline.addLabel("pickup", "drop");
  }

  // 4. Pick up the cable, 5. tug it.
  if (pose.grip < 1) {
    timeline
      .to(pose, { lean: -18, reach: -3, duration: 0.25, ease: "power1.inOut" }, "pickup")
      .to(pose, { grip: 1, duration: 0.3, ease: "back.out(1.7)" }, "pickup+=0.22")
      .to(pose, { lean: 0, reach: 0, duration: 0.3, ease: "power2.out" }, "pickup+=0.6");
  }
  timeline.to(pose, { reach: 2.5, lean: 4, duration: 0.12, yoyo: true, repeat: 1, ease: "sine.inOut" }, ">+0.1");
}
