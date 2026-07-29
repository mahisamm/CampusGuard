import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Interaction and motion primitives.
 *
 * THE RULE EVERYTHING HERE FOLLOWS
 * --------------------------------
 * Motion may add pleasure, never information. Every effect below is safe to
 * switch off entirely — nothing is the only carrier of a state, a value or a
 * relationship. That is what makes honouring `prefers-reduced-motion` a real
 * option rather than a degraded experience, and it is also why none of this
 * needs an accessible name or a live region.
 *
 * Reduced motion is checked in JavaScript as well as in the stylesheet.
 * Pointer tilt writes inline transforms, which would beat any CSS rule, so the
 * listeners are simply never attached when the user has asked for less motion.
 */

/** Live subscription — a user can change the setting without reloading. */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return Boolean(reduced);
}

/**
 * Pointer-follow tilt.
 *
 * Fine pointers only. On a touchscreen there is no hover, so the effect would
 * fire on tap and leave the card stuck at an angle until something else was
 * pressed.
 */
export function useTilt<T extends HTMLElement>(maxDegrees = 7) {
  const ref = useRef<T | null>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || reduced) return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;

    let frame = 0;

    function onMove(event: PointerEvent) {
      if (frame) return; // one write per frame; pointermove outruns the compositor
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = node!.getBoundingClientRect();
        const px = (event.clientX - box.left) / box.width - 0.5;
        const py = (event.clientY - box.top) / box.height - 0.5;
        node!.style.setProperty("--tilt-y", `${px * maxDegrees * 2}deg`);
        node!.style.setProperty("--tilt-x", `${-py * maxDegrees * 2}deg`);
      });
    }

    function reset() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      node!.style.setProperty("--tilt-x", "0deg");
      node!.style.setProperty("--tilt-y", "0deg");
    }

    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerleave", reset);
    // Keyboard users get the same lift without a pointer position to read.
    node.addEventListener("blur", reset, true);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", reset);
      node.removeEventListener("blur", reset, true);
    };
  }, [maxDegrees, reduced]);

  return ref;
}

/**
 * Reveal on scroll.
 *
 * Every path that is not "an observer told us this scrolled into view" resolves
 * to shown: reduced motion, a missing IntersectionObserver, and anything already
 * within a viewport height of the top all skip straight to visible. That last
 * case also stops the first paint being a page-wide fade-in.
 *
 * The element is unobserved after its first reveal — re-hiding something the
 * reader has already scrolled past is disorienting, not delightful.
 */
export function Reveal({
  children,
  delay = 0,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || reduced || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }

    // Already on screen at mount (above the fold): show without a transition
    // so the first paint is not a page-wide fade-in.
    const box = node.getBoundingClientRect();
    if (box.top < window.innerHeight * 0.9) {
      setShown(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced]);

  return (
    <Tag
      ref={ref as never}
      data-reveal={shown ? "shown" : "hidden"}
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
      className={className}
    >
      {children}
    </Tag>
  );
}

/**
 * Number that counts up when it first appears.
 *
 * The final value is rendered immediately for assistive technology: the element
 * is aria-hidden and a plain, correct copy sits beside it in an sr-only span.
 * Animating the accessible text would make a screen reader announce a stream of
 * wrong numbers, and would leave the wrong one there if the tab is backgrounded
 * mid-count.
 */
export function CountUp({
  value,
  duration = 900,
  className,
  suffix = "",
}: {
  value: number;
  duration?: number;
  className?: string;
  suffix?: string;
}) {
  const reduced = usePrefersReducedMotion();
  // Seed at the value the first animated frame will produce. Seeding at `value`
  // painted the final number, then dropped to zero and counted back up to it.
  const [display, setDisplay] = useState(() => (reduced ? value : 0));

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    let start: number | null = null;

    function step(timestamp: number) {
      if (start === null) start = timestamp;
      const progress = Math.min((timestamp - start) / duration, 1);
      // Ease-out: fast at first, settling at the end.
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(step);
    }

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  return (
    <>
      <span className={className} aria-hidden="true">
        {display.toLocaleString()}
        {suffix}
      </span>
      <span className="sr-only">
        {value.toLocaleString()}
        {suffix}
      </span>
    </>
  );
}

/**
 * A short burst of clay confetti.
 *
 * Fires once, cleans itself up, and is skipped entirely under reduced motion.
 * Purely a reward — the outcome it celebrates is always stated in text as well.
 */
export function useCelebration() {
  const reduced = usePrefersReducedMotion();

  return useCallback(() => {
    if (reduced || typeof document === "undefined") return;

    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:70;overflow:hidden";

    const tones = ["--clay-violet", "--clay-mint", "--clay-honey", "--clay-coral", "--clay-sky"];

    for (let index = 0; index < 28; index += 1) {
      const piece = document.createElement("span");
      const drift = (Math.random() - 0.5) * 260;
      const size = 8 + Math.random() * 10;
      piece.style.cssText = [
        "position:absolute",
        "top:38%",
        `left:${45 + Math.random() * 10}%`,
        `width:${size}px`,
        `height:${size * 0.7}px`,
        `background:hsl(var(${tones[index % tones.length]}))`,
        `border-radius:${Math.random() > 0.5 ? "50%" : "4px"}`,
        "opacity:0",
        `animation:clay-confetti ${900 + Math.random() * 700}ms cubic-bezier(0.2,0.7,0.3,1) forwards`,
        `animation-delay:${Math.random() * 160}ms`,
        `--confetti-x:${drift}px`,
        `--confetti-r:${Math.random() * 720 - 360}deg`,
      ].join(";");
      layer.append(piece);
    }

    document.body.append(layer);
    window.setTimeout(() => layer.remove(), 2200);
  }, [reduced]);
}

/**
 * Convenience wrapper: a tilting clay surface.
 *
 * The perspective container needs the caller's sizing classes, not just the
 * tilting element inside it. The outer div is what a grid or flex parent
 * actually lays out, so an `h-full` applied only to the inner element resolves
 * against an auto-height parent and equal-height cards quietly stop being
 * equal height. The inner element then fills whatever the outer one was given.
 */
export function TiltCard({
  children,
  className,
  degrees = 6,
}: {
  children: ReactNode;
  className?: string;
  degrees?: number;
}) {
  const ref = useTilt<HTMLDivElement>(degrees);
  return (
    <div className={cn("clay-scene", className)}>
      <div ref={ref} className="clay-tilt h-full">
        {children}
      </div>
    </div>
  );
}
