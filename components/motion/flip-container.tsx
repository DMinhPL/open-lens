"use client";

import { Component, createRef, type ReactNode } from "react";
import { Flip, gsap, MOTION_OK } from "@/core/motion/gsap";
import { cn } from "@/core/utils";

interface FlipContainerProps {
  /** Changes whenever the children may have moved; Flip only runs when it does. */
  flipKey: string;
  /** CSS selector for the elements to animate; each needs a stable `data-flip-id`. */
  targets: string;
  className?: string;
  children: ReactNode;
}

/**
 * Animates its children's layout changes with GSAP Flip: elements that stay slide to their new
 * place, new ones pop in. A class component, because getSnapshotBeforeUpdate is the only React
 * hook that runs just before the DOM changes, which is when Flip must record where things were.
 */
export class FlipContainer extends Component<FlipContainerProps> {
  private container = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(previous: Readonly<FlipContainerProps>): Flip.FlipState | null {
    const container = this.container.current;
    if (!container || previous.flipKey === this.props.flipKey || !window.matchMedia(MOTION_OK).matches) return null;
    return Flip.getState(container.querySelectorAll(this.props.targets));
  }

  componentDidUpdate(_previous: Readonly<FlipContainerProps>, _state: unknown, snapshot: Flip.FlipState | null) {
    const container = this.container.current;
    if (!snapshot || !container) return;
    const targets = container.querySelectorAll(this.props.targets);
    Flip.from(snapshot, {
      targets,
      duration: 0.7,
      ease: "power2.inOut",
      stagger: 0.004,
      // Hand the elements back to CSS once they land: no leftover inline transform (or a CSS
      // scale/translate GSAP folded into it) may outlive the move.
      onComplete: () => {
        gsap.set(targets, { clearProps: "transform,translate,scale,rotate" });
      },
      onEnter: (entering) =>
        gsap.fromTo(
          entering,
          { opacity: 0, scale: 0.4 },
          { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(2)", stagger: 0.005, clearProps: "transform,opacity" },
        ),
    });
  }

  render() {
    return (
      <div ref={this.container} className={cn("flip-container", this.props.className)}>
        {this.props.children}
      </div>
    );
  }
}
