import { describe, expect, it } from "vitest";
import { avatarTint } from "./utils";

/**
 * Contrast regression guard for generated colours.
 *
 * Static palette values live in CSS and are checked by the axe pass; avatar
 * tints are computed in JavaScript, so nothing in the CSS audit covers them.
 * The original tints shipped at 42% lightness, where white initials on the green
 * hue measured 4.10:1 and failed AA — caught only by an automated sweep of the
 * leaderboard. This pins every hue in the set so it cannot regress unnoticed.
 */

/** sRGB channel to linear light, per WCAG 2.x relative luminance. */
function linearise(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * linearise(r) + 0.7152 * linearise(g) + 0.0722 * linearise(b);
}

function contrastWithWhite(rgb: [number, number, number]): number {
  return 1.05 / (luminance(rgb) + 0.05);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const hPrime = h / 60;
  const x = chroma * (1 - Math.abs((hPrime % 2) - 1));
  const m = l - chroma / 2;

  let rgb: [number, number, number];
  if (hPrime < 1) rgb = [chroma, x, 0];
  else if (hPrime < 2) rgb = [x, chroma, 0];
  else if (hPrime < 3) rgb = [0, chroma, x];
  else if (hPrime < 4) rgb = [0, x, chroma];
  else if (hPrime < 5) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];

  return rgb.map((channel) => Math.round((channel + m) * 255)) as [number, number, number];
}

function parseHsl(value: string): [number, number, number] {
  const match = value.match(/hsl\((\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\)/);
  if (!match) throw new Error(`Unparseable colour: ${value}`);
  return hslToRgb(Number(match[1]), Number(match[2]) / 100, Number(match[3]) / 100);
}

describe("avatar tints", () => {
  // Enough distinct names to exercise every hue in the set several times over.
  const names = [
    "Priya Nair",
    "Jonas Weber",
    "Leila Haddad",
    "Sam Okafor",
    "Marcus Bell",
    "Dr Anita Rao",
    "Aisha Khan",
    "Tomas Silva",
    "Wei Chen",
    "Olu Adeyemi",
    "Hannah Byrne",
    "Ravi Menon",
    "Zoe Lambert",
    "Ibrahim Farouk",
    "Nina Kowalski",
    "Grace Mwangi",
  ];

  it("keeps white initials at or above the AA threshold on every generated tint", () => {
    const failures: string[] = [];

    for (const name of names) {
      const ratio = contrastWithWhite(parseHsl(avatarTint(name)));
      if (ratio < 4.5) {
        failures.push(`${name} -> ${avatarTint(name)} = ${ratio.toFixed(2)}:1`);
      }
    }

    expect(failures, `tints below 4.5:1 with white text:\n${failures.join("\n")}`).toEqual([]);
  });

  it("is deterministic, so a person keeps the same colour across screens", () => {
    expect(avatarTint("Priya Nair")).toBe(avatarTint("Priya Nair"));
  });

  it("distinguishes different people", () => {
    const distinct = new Set(names.map(avatarTint));
    expect(distinct.size).toBeGreaterThan(3);
  });
});
