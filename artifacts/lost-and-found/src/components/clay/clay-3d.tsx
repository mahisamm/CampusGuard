import { useId, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Clay objects — the 3D illustration set.
 *
 * WHY SVG AND NOT WEBGL
 * ---------------------
 * These read as three-dimensional without a renderer. A three.js scene for
 * decorative props would add roughly half a megabyte, a canvas that screen
 * readers cannot see into, a device-tier problem on the cheap laptops a lot of
 * students actually use, and a second lighting model to keep in step with the
 * CSS one. Vector clay costs about two kilobytes an object, inherits the theme
 * tokens, stays sharp at any density, and prints.
 *
 * HOW THE DEPTH IS BUILT
 * ----------------------
 * Exactly the same trick as the surfaces, so the objects and the cards look lit
 * by the same lamp:
 *
 *   1. a soft contact shadow on the ground, which is what actually places an
 *      object in space — without it a shape floats regardless of its shading
 *   2. a flat body in one of the six modelling colours
 *   3. a white overlay from the top-left  (the lit side)
 *   4. a dark overlay towards the bottom-right  (the turn away from the light)
 *   5. a small specular bloom near the top-left corner
 *
 * The light is fixed at the top-left for every object, matching the offsets in
 * the clay box-shadows. A single object lit from elsewhere breaks the illusion
 * for the whole page.
 *
 * ACCESSIBILITY
 * -------------
 * Decorative by default: no title, aria-hidden, and out of the tab order. Pass
 * a title only when the drawing carries information the surrounding text does
 * not already give — an illustration that repeats the heading beside it is
 * noise to a screen-reader user, not richness.
 *
 * Gradient ids come from useId. Two of the same object on one page would
 * otherwise emit duplicate ids, and the second instance would silently paint
 * itself with the first one's gradients.
 */

export type ClayTone = "violet" | "mint" | "honey" | "coral" | "sky" | "sand";

const TONE: Record<ClayTone, string> = {
  violet: "var(--clay-violet)",
  mint: "var(--clay-mint)",
  honey: "var(--clay-honey)",
  coral: "var(--clay-coral)",
  sky: "var(--clay-sky)",
  sand: "var(--clay-sand)",
};

export interface ClayObjectProps {
  className?: string;
  tone?: ClayTone;
  /** Supply only when the drawing adds meaning; otherwise it stays decorative. */
  title?: string;
  /** Idle bob. Off by default so a page does not move without being asked. */
  float?: boolean;
  /** Stagger for a group, in seconds. */
  delay?: number;
  style?: CSSProperties;
}

function useClay(tone: ClayTone) {
  const id = useId().replace(/:/g, "");
  return { id, base: `hsl(${TONE[tone]})` };
}

/** Shared lighting layers. Referenced by every object. */
function Lighting({ id }: { id: string }) {
  return (
    <defs>
      {/* Lit side, top-left. */}
      <linearGradient id={`${id}-lit`} x1="0.1" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="45%" stopColor="#fff" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#fff" stopOpacity="0" />
      </linearGradient>

      {/* Turn away from the light, bottom-right. */}
      <linearGradient id={`${id}-shade`} x1="0.2" y1="0.1" x2="1" y2="1">
        <stop offset="35%" stopColor="#1a1033" stopOpacity="0" />
        <stop offset="100%" stopColor="#1a1033" stopOpacity="0.3" />
      </linearGradient>

      {/* Contact shadow. Blurred rather than a flat ellipse — a hard shadow
          reads as a second object lying on the floor. */}
      <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3.2" />
      </filter>
    </defs>
  );
}

function Ground({ id, cx = 50, cy = 92, rx = 26, ry = 5 }: { id: string; cx?: number; cy?: number; rx?: number; ry?: number }) {
  return (
    <ellipse
      cx={cx}
      cy={cy}
      rx={rx}
      ry={ry}
      fill="hsl(var(--clay-shadow))"
      opacity="0.28"
      filter={`url(#${id}-soft)`}
    />
  );
}

/** A specular bloom. Small, soft, always top-left. */
function Bloom({ cx, cy, rx, ry, rotate = -28, opacity = 0.5 }: { cx: number; cy: number; rx: number; ry: number; rotate?: number; opacity?: number }) {
  return (
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" opacity={opacity} transform={`rotate(${rotate} ${cx} ${cy})`} />
  );
}

function Frame({
  title,
  className,
  float,
  delay = 0,
  style,
  children,
}: ClayObjectProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={cn("size-full", float && "animate-float", className)}
      style={{ ...style, ...(delay ? ({ "--float-delay": `${delay}s` } as CSSProperties) : null) }}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

/**
 * Paints one path as clay: flat colour, lit side, shaded side.
 *
 * The path is declared once in <defs> and referenced three times, so a shape
 * edit cannot drift between the three layers.
 *
 * `light` is the id of the <Lighting> block to draw from, and is passed
 * explicitly rather than derived from `id`. The scene compositions place
 * objects under a shared lighting block whose id is not a prefix of the part's,
 * and a derived reference there resolved to nothing — the gradients silently
 * did not paint and the objects came out flat.
 */
function Part({
  id,
  light,
  d,
  base,
  opacity = 1,
}: {
  id: string;
  light: string;
  d: string;
  base: string;
  opacity?: number;
}) {
  return (
    <>
      <defs>
        <path id={id} d={d} />
      </defs>
      <use href={`#${id}`} fill={base} opacity={opacity} />
      <use href={`#${id}`} fill={`url(#${light}-lit)`} />
      <use href={`#${id}`} fill={`url(#${light}-shade)`} />
    </>
  );
}

/* ==========================================================================
   Objects
   ========================================================================== */

export function ClayBackpack(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "violet");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} />
      {/* Grab handle, behind the body. */}
      <path d="M40 30 V24 a10 10 0 0 1 20 0 v6" fill="none" stroke={base} strokeWidth="6" strokeLinecap="round" opacity="0.75" />
      <Part id={`${id}-part-body`} light={id} d="M22 44 a20 20 0 0 1 20-20 h16 a20 20 0 0 1 20 20 v30 a12 12 0 0 1-12 12 H34 a12 12 0 0 1-12-12 z" base={base} />
      {/* Front pocket, pushed forward with its own small shadow. */}
      <rect x="33" y="58" width="34" height="24" rx="11" fill="hsl(var(--clay-shadow))" opacity="0.18" />
      <rect x="33" y="56" width="34" height="24" rx="11" fill={base} />
      <rect x="33" y="56" width="34" height="24" rx="11" fill={`url(#${id}-lit)`} />
      <rect x="41" y="66" width="18" height="4" rx="2" fill="#fff" opacity="0.5" />
      <Bloom cx={36} cy={40} rx={7} ry={12} />
    </Frame>
  );
}

export function ClayGraduationCap(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "sky");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={24} />
      {/* Crown under the board. */}
      <Part id={`${id}-part-crown`} light={id} d="M34 54 h32 v14 a8 8 0 0 1-8 8 H42 a8 8 0 0 1-8-8 z" base={base} />
      {/* Board. A parallelogram-ish quad is what makes it read as tilted. */}
      <Part id={`${id}-part-board`} light={id} d="M50 26 L86 46 a4 4 0 0 1 0 6 L54 70 a8 8 0 0 1-8 0 L14 52 a4 4 0 0 1 0-6 z" base={base} />
      {/* Tassel. */}
      <path d="M84 50 v16" stroke="hsl(var(--clay-honey))" strokeWidth="3" strokeLinecap="round" />
      <circle cx="84" cy="70" r="5" fill="hsl(var(--clay-honey))" />
      <circle cx="82" cy="68" r="2" fill="#fff" opacity="0.55" />
      <Bloom cx={38} cy={44} rx={9} ry={4} rotate={-18} opacity={0.45} />
    </Frame>
  );
}

export function ClayBottle(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "mint");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={16} />
      {/* Cap. */}
      <Part id={`${id}-part-cap`} light={id} d="M42 12 h16 a4 4 0 0 1 4 4 v8 H38 v-8 a4 4 0 0 1 4-4 z" base="hsl(var(--clay-coral))" />
      <Part id={`${id}-part-body`} light={id} d="M38 24 h24 v8 a10 10 0 0 0 4 8 a12 12 0 0 1 4 9 v29 a10 10 0 0 1-10 10 H40 a10 10 0 0 1-10-10 V49 a12 12 0 0 1 4-9 a10 10 0 0 0 4-8 z" base={base} />
      {/* Label band — a flat ring reads as printed on a curved surface. */}
      <rect x="30" y="56" width="40" height="16" fill="#fff" opacity="0.32" />
      <Bloom cx={39} cy={54} rx={4} ry={16} rotate={0} opacity={0.5} />
    </Frame>
  );
}

export function ClayHeadphones(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "coral");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={24} />
      {/* Band. */}
      <path d="M24 66 V50 a26 26 0 0 1 52 0 v16" fill="none" stroke={base} strokeWidth="11" strokeLinecap="round" />
      <path d="M24 66 V50 a26 26 0 0 1 52 0 v16" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="4" strokeLinecap="round" />
      {/* Cups. */}
      <Part id={`${id}-part-left`} light={id} d="M16 62 h10 a6 6 0 0 1 6 6 v14 a6 6 0 0 1-6 6 H16 a6 6 0 0 1-6-6 V68 a6 6 0 0 1 6-6 z" base={base} />
      <Part id={`${id}-part-right`} light={id} d="M74 62 h10 a6 6 0 0 1 6 6 v14 a6 6 0 0 1-6 6 H74 a6 6 0 0 1-6-6 V68 a6 6 0 0 1 6-6 z" base={base} />
      <Bloom cx={16} cy={68} rx={3} ry={6} opacity={0.45} />
    </Frame>
  );
}

export function ClayBooks(props: ClayObjectProps) {
  const { id } = useClay(props.tone ?? "violet");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={28} />
      {/* Stacked, each slightly offset — a perfectly aligned stack looks like
          one solid block rather than separate books. */}
      <Part id={`${id}-part-b1`} light={id} d="M18 70 h60 a6 6 0 0 1 6 6 v6 a6 6 0 0 1-6 6 H18 a6 6 0 0 1-6-6 v-6 a6 6 0 0 1 6-6 z" base="hsl(var(--clay-sky))" />
      <Part id={`${id}-part-b2`} light={id} d="M22 52 h54 a6 6 0 0 1 6 6 v6 a6 6 0 0 1-6 6 H22 a6 6 0 0 1-6-6 v-6 a6 6 0 0 1 6-6 z" base="hsl(var(--clay-coral))" />
      <Part id={`${id}-part-b3`} light={id} d="M26 34 h48 a6 6 0 0 1 6 6 v6 a6 6 0 0 1-6 6 H26 a6 6 0 0 1-6-6 v-6 a6 6 0 0 1 6-6 z" base="hsl(var(--clay-honey))" />
      {/* Page edges. */}
      <rect x="20" y="74" width="6" height="10" rx="3" fill="#fff" opacity="0.55" />
      <rect x="24" y="56" width="6" height="10" rx="3" fill="#fff" opacity="0.55" />
      <rect x="28" y="38" width="6" height="10" rx="3" fill="#fff" opacity="0.55" />
    </Frame>
  );
}

export function ClayKeys(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "honey");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={20} />
      {/* Ring. */}
      <circle cx="36" cy="34" r="15" fill="none" stroke={base} strokeWidth="7" />
      <circle cx="36" cy="34" r="15" fill="none" stroke="#fff" strokeOpacity="0.3" strokeWidth="2.5" />
      {/* Two keys, fanned. */}
      <Part id={`${id}-part-k1`} light={id} d="M46 44 L74 72 a7 7 0 0 1-10 10 L36 54 z" base={base} />
      <rect x="60" y="60" width="12" height="5" rx="2.5" fill="#fff" opacity="0.5" transform="rotate(45 66 62)" />
      <Part id={`${id}-part-k2`} light={id} d="M44 48 L58 80 a6 6 0 0 1-11 4 L34 54 z" base="hsl(var(--clay-sand))" />
      <Bloom cx={28} cy={26} rx={4} ry={7} opacity={0.5} />
    </Frame>
  );
}

export function ClayIdCard(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "sky");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={22} />
      {/* Lanyard. */}
      <path d="M34 6 L50 34 L66 6" fill="none" stroke="hsl(var(--clay-coral))" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="46" y="30" width="8" height="8" rx="2" fill="hsl(var(--clay-sand))" />
      <Part id={`${id}-part-card`} light={id} d="M26 38 h48 a8 8 0 0 1 8 8 v34 a8 8 0 0 1-8 8 H26 a8 8 0 0 1-8-8 V46 a8 8 0 0 1 8-8 z" base={base} />
      {/* Portrait block and text lines. */}
      <rect x="26" y="48" width="20" height="22" rx="7" fill="#fff" opacity="0.62" />
      <rect x="52" y="50" width="24" height="5" rx="2.5" fill="#fff" opacity="0.62" />
      <rect x="52" y="60" width="18" height="5" rx="2.5" fill="#fff" opacity="0.42" />
      <rect x="26" y="76" width="50" height="5" rx="2.5" fill="#fff" opacity="0.32" />
      <Bloom cx={32} cy={46} rx={7} ry={4} rotate={-16} opacity={0.4} />
    </Frame>
  );
}

export function ClayLaptop(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "sand");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={30} />
      {/* Lid. */}
      <Part id={`${id}-part-lid`} light={id} d="M24 22 h52 a7 7 0 0 1 7 7 v34 H17 V29 a7 7 0 0 1 7-7 z" base={base} />
      <rect x="24" y="29" width="52" height="27" rx="4" fill="hsl(var(--clay-sky))" opacity="0.9" />
      <rect x="24" y="29" width="52" height="27" rx="4" fill={`url(#${id}-lit)`} />
      {/* Base. */}
      <Part id={`${id}-part-base`} light={id} d="M10 63 h80 a6 6 0 0 1 6 6 v2 a8 8 0 0 1-8 8 H12 a8 8 0 0 1-8-8 v-2 a6 6 0 0 1 6-6 z" base={base} />
      <rect x="40" y="67" width="20" height="4" rx="2" fill="hsl(var(--clay-shadow))" opacity="0.3" />
      <Bloom cx={34} cy={34} rx={8} ry={5} rotate={-20} opacity={0.4} />
    </Frame>
  );
}

export function ClayUmbrella(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "coral");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={18} />
      {/* Shaft and hook. */}
      <path d="M50 44 v34 a8 8 0 0 1-16 0" fill="none" stroke="hsl(var(--clay-sand))" strokeWidth="5" strokeLinecap="round" />
      <Part id={`${id}-part-canopy`} light={id} d="M50 14 a38 34 0 0 1 38 34 a10 10 0 0 0-13 0 a10 10 0 0 0-12.5 0 a10 10 0 0 0-12.5 0 a10 10 0 0 0-12.5 0 a10 10 0 0 0-13 0 a38 34 0 0 1 38-34 z" base={base} />
      {/* Alternating panels. */}
      <path d="M50 14 a38 34 0 0 0-25 34 a10 10 0 0 1 12.5 0 a10 10 0 0 1 12.5 0 z" fill="#fff" opacity="0.26" />
      <circle cx="50" cy="12" r="3.5" fill="hsl(var(--clay-sand))" />
      <Bloom cx={34} cy={32} rx={6} ry={10} opacity={0.4} />
    </Frame>
  );
}

export function ClayCoffee(props: ClayObjectProps) {
  const { id, base } = useClay(props.tone ?? "sand");
  return (
    <Frame {...props}>
      <Lighting id={id} />
      <Ground id={id} rx={20} />
      {/* Steam. Idle, and purely decorative. */}
      <path d="M42 22 q4-6 0-12" fill="none" stroke="hsl(var(--clay-shadow))" strokeOpacity="0.3" strokeWidth="3" strokeLinecap="round" />
      <path d="M56 22 q4-6 0-12" fill="none" stroke="hsl(var(--clay-shadow))" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round" />
      <Part id={`${id}-part-cup`} light={id} d="M26 32 h48 l-5 44 a10 10 0 0 1-10 9 H41 a10 10 0 0 1-10-9 z" base={base} />
      {/* Sleeve. */}
      <rect x="27" y="48" width="46" height="16" fill="hsl(var(--clay-coral))" opacity="0.9" />
      <rect x="27" y="48" width="46" height="16" fill={`url(#${id}-lit)`} />
      {/* Lid. */}
      <Part id={`${id}-part-lid`} light={id} d="M22 26 h56 a5 5 0 0 1 5 5 v1 a4 4 0 0 1-4 4 H21 a4 4 0 0 1-4-4 v-1 a5 5 0 0 1 5-5 z" base="hsl(var(--clay-sky))" />
      <Bloom cx={36} cy={44} rx={4} ry={9} opacity={0.42} />
    </Frame>
  );
}

/* ==========================================================================
   Scenes — compositions used as page anchors
   ========================================================================== */

/**
 * Hero scene: an open box with campus objects rising out of it.
 *
 * Reads as "handed in and waiting to go back", which is the product in one
 * picture. The objects float on separate delays so the group never pulses in
 * time, which would look like a loading indicator.
 */
export function ClayHeroScene({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 220 190"
      className={cn("size-full", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      <Lighting id={id} />

      {/* Floor pool. */}
      <ellipse cx="110" cy="168" rx="74" ry="12" fill="hsl(var(--clay-shadow))" opacity="0.24" filter={`url(#${id}-soft)`} />

      {/* Objects behind the box front, each on its own timing. */}
      <g className="motion-safe:animate-float" style={{ "--float-delay": "0s" } as CSSProperties}>
        <ClayBackpackInline id={`${id}-a`} light={id} x={62} y={22} scale={0.52} tone="violet" />
      </g>
      <g className="motion-safe:animate-float" style={{ "--float-delay": "1.1s" } as CSSProperties}>
        <ClayBottleInline id={`${id}-b`} light={id} x={126} y={16} scale={0.46} tone="mint" />
      </g>
      <g className="motion-safe:animate-float" style={{ "--float-delay": "0.6s" } as CSSProperties}>
        <ClayKeysInline id={`${id}-c`} light={id} x={20} y={54} scale={0.42} tone="honey" />
      </g>
      <g className="motion-safe:animate-float" style={{ "--float-delay": "1.7s" } as CSSProperties}>
        <ClayHeadphonesInline id={`${id}-d`} light={id} x={158} y={62} scale={0.44} tone="coral" />
      </g>

      {/* Box: back wall, then front, so objects sit inside it. */}
      <path d="M40 104 h140 l-10 52 a10 10 0 0 1-10 8 H60 a10 10 0 0 1-10-8 z" fill="hsl(var(--clay-sand))" />
      <path d="M40 104 h140 l-10 52 a10 10 0 0 1-10 8 H60 a10 10 0 0 1-10-8 z" fill={`url(#${id}-lit)`} />
      <path d="M40 104 h140 l-10 52 a10 10 0 0 1-10 8 H60 a10 10 0 0 1-10-8 z" fill={`url(#${id}-shade)`} />
      {/* Open flaps. */}
      <path d="M40 104 L20 88 a6 6 0 0 1 4-10 h30 z" fill="hsl(var(--clay-sand))" opacity="0.85" />
      <path d="M180 104 L200 88 a6 6 0 0 0-4-10 h-30 z" fill="hsl(var(--clay-sand))" opacity="0.7" />
      {/* Tape strip. */}
      <rect x="96" y="104" width="28" height="60" fill="#fff" opacity="0.28" />
    </svg>
  );
}

/* The scene needs the objects as plain groups it can place and scale, without
   each one emitting its own <svg> root. These inline variants take a position
   and a scale and reuse the scene's lighting. */

function inlineTransform(x: number, y: number, scale: number) {
  return `translate(${x} ${y}) scale(${scale})`;
}

function ClayBackpackInline({ id, light, x, y, scale, tone }: { id: string; light: string; x: number; y: number; scale: number; tone: ClayTone }) {
  const base = `hsl(${TONE[tone]})`;
  return (
    <g transform={inlineTransform(x, y, scale)}>
      <path d="M40 30 V24 a10 10 0 0 1 20 0 v6" fill="none" stroke={base} strokeWidth="6" strokeLinecap="round" opacity="0.75" />
      <Part id={`${id}-part-body`} light={light} d="M22 44 a20 20 0 0 1 20-20 h16 a20 20 0 0 1 20 20 v30 a12 12 0 0 1-12 12 H34 a12 12 0 0 1-12-12 z" base={base} />
      <rect x="33" y="56" width="34" height="24" rx="11" fill={base} />
      <rect x="41" y="66" width="18" height="4" rx="2" fill="#fff" opacity="0.5" />
    </g>
  );
}

function ClayBottleInline({ id, light, x, y, scale, tone }: { id: string; light: string; x: number; y: number; scale: number; tone: ClayTone }) {
  const base = `hsl(${TONE[tone]})`;
  return (
    <g transform={inlineTransform(x, y, scale)}>
      <Part id={`${id}-part-cap`} light={light} d="M42 12 h16 a4 4 0 0 1 4 4 v8 H38 v-8 a4 4 0 0 1 4-4 z" base="hsl(var(--clay-coral))" />
      <Part id={`${id}-part-body`} light={light} d="M38 24 h24 v8 a10 10 0 0 0 4 8 a12 12 0 0 1 4 9 v29 a10 10 0 0 1-10 10 H40 a10 10 0 0 1-10-10 V49 a12 12 0 0 1 4-9 a10 10 0 0 0 4-8 z" base={base} />
      <rect x="30" y="56" width="40" height="16" fill="#fff" opacity="0.32" />
    </g>
  );
}

function ClayKeysInline({ id, light, x, y, scale, tone }: { id: string; light: string; x: number; y: number; scale: number; tone: ClayTone }) {
  const base = `hsl(${TONE[tone]})`;
  return (
    <g transform={inlineTransform(x, y, scale)}>
      <circle cx="36" cy="34" r="15" fill="none" stroke={base} strokeWidth="7" />
      <Part id={`${id}-part-k1`} light={light} d="M46 44 L74 72 a7 7 0 0 1-10 10 L36 54 z" base={base} />
    </g>
  );
}

function ClayHeadphonesInline({ id, light, x, y, scale, tone }: { id: string; light: string; x: number; y: number; scale: number; tone: ClayTone }) {
  const base = `hsl(${TONE[tone]})`;
  return (
    <g transform={inlineTransform(x, y, scale)}>
      <path d="M24 66 V50 a26 26 0 0 1 52 0 v16" fill="none" stroke={base} strokeWidth="11" strokeLinecap="round" />
      <Part id={`${id}-part-left`} light={light} d="M16 62 h10 a6 6 0 0 1 6 6 v14 a6 6 0 0 1-6 6 H16 a6 6 0 0 1-6-6 V68 a6 6 0 0 1 6-6 z" base={base} />
      <Part id={`${id}-part-right`} light={light} d="M74 62 h10 a6 6 0 0 1 6 6 v14 a6 6 0 0 1-6 6 H74 a6 6 0 0 1-6-6 V68 a6 6 0 0 1 6-6 z" base={base} />
    </g>
  );
}

/** Empty-state scene: a magnifier over an empty tray. */
export function ClaySearchScene({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 160 140" className={cn("size-full", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} focusable="false">
      {title && <title>{title}</title>}
      <Lighting id={id} />
      <ellipse cx="80" cy="124" rx="46" ry="9" fill="hsl(var(--clay-shadow))" opacity="0.24" filter={`url(#${id}-soft)`} />
      {/* Tray. */}
      <path d="M34 76 h92 l-7 36 a9 9 0 0 1-9 7 H50 a9 9 0 0 1-9-7 z" fill="hsl(var(--clay-sand))" />
      <path d="M34 76 h92 l-7 36 a9 9 0 0 1-9 7 H50 a9 9 0 0 1-9-7 z" fill={`url(#${id}-lit)`} />
      <path d="M34 76 h92 l-7 36 a9 9 0 0 1-9 7 H50 a9 9 0 0 1-9-7 z" fill={`url(#${id}-shade)`} />
      {/* Magnifier. */}
      <circle cx="74" cy="52" r="30" fill="hsl(var(--clay-sky))" opacity="0.28" />
      <circle cx="74" cy="52" r="30" fill="none" stroke="hsl(var(--clay-violet))" strokeWidth="9" />
      <circle cx="74" cy="52" r="30" fill="none" stroke="#fff" strokeOpacity="0.32" strokeWidth="3" />
      <path d="M96 74 L118 96" stroke="hsl(var(--clay-violet))" strokeWidth="11" strokeLinecap="round" />
      <ellipse cx="62" cy="40" rx="7" ry="11" fill="#fff" opacity="0.45" transform="rotate(-30 62 40)" />
    </svg>
  );
}

/** Success scene: an item passing between two hands, over a verified seal. */
export function ClayHandoverScene({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 170 130" className={cn("size-full", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} focusable="false">
      {title && <title>{title}</title>}
      <Lighting id={id} />
      <ellipse cx="85" cy="114" rx="52" ry="9" fill="hsl(var(--clay-shadow))" opacity="0.24" filter={`url(#${id}-soft)`} />
      {/* Two cupped hands. */}
      <path d="M8 96 q18-26 40-16 l14 6 a8 8 0 0 1-6 15 l-16-5" fill="hsl(var(--clay-sand))" />
      <path d="M162 96 q-18-26-40-16 l-14 6 a8 8 0 0 0 6 15 l16-5" fill="hsl(var(--clay-sand))" />
      <path d="M8 96 q18-26 40-16 l14 6 a8 8 0 0 1-6 15 l-16-5" fill={`url(#${id}-shade)`} />
      {/* The item. */}
      <rect x="58" y="40" width="54" height="42" rx="14" fill="hsl(var(--clay-mint))" />
      <rect x="58" y="40" width="54" height="42" rx="14" fill={`url(#${id}-lit)`} />
      <rect x="58" y="40" width="54" height="42" rx="14" fill={`url(#${id}-shade)`} />
      {/* Tick — drawn, not a font glyph, so it cannot be affected by a missing webfont. */}
      <path d="M72 61 l9 9 l18-19" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="70" cy="50" rx="8" ry="5" fill="#fff" opacity="0.4" transform="rotate(-22 70 50)" />
    </svg>
  );
}

/** Registry for picking an object by category, used by the report flow. */
export const CLAY_BY_CATEGORY: Record<string, (props: ClayObjectProps) => ReactElement> = {
  Electronics: ClayLaptop,
  Bags: ClayBackpack,
  Clothing: ClayBackpack,
  Books: ClayBooks,
  Keys: ClayKeys,
  "ID Cards": ClayIdCard,
  Wallets: ClayIdCard,
  Documents: ClayBooks,
  Jewellery: ClayKeys,
  Accessories: ClayHeadphones,
  "Sports Equipment": ClayBottle,
};
