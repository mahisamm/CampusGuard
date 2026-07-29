import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { CountUp } from "@/lib/motion";
import { ClayBackpack, ClayHeroScene, ClayKeys } from "./clay-3d";
import { EmptyState } from "./feedback";

/**
 * The illustrations are decoration, and the tests exist to keep them that way.
 *
 * The failure modes worth guarding are not visual — a slightly wrong path is
 * obvious in a browser. They are the ones that look fine and are wrong:
 * artwork that announces itself to a screen reader, duplicated SVG ids that
 * make the second copy of an object paint with the first one's gradients, and
 * an animated counter that reports a value it happens to be passing through.
 */

describe("clay objects", () => {
  it("are hidden from assistive technology by default", () => {
    const { container } = render(<ClayBackpack />);
    const svg = container.querySelector("svg");

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).not.toHaveAttribute("role", "img");
    // focusable="false" matters in IE-era SVG and is still honoured by some
    // assistive tech; without it the graphic can become a tab stop.
    expect(svg).toHaveAttribute("focusable", "false");
    expect(container.querySelector("title")).toBeNull();
  });

  it("becomes an image with an accessible name when given a title", () => {
    render(<ClayKeys title="A bunch of keys" />);
    expect(screen.getByRole("img", { name: "A bunch of keys" })).toBeInTheDocument();
  });

  it("gives every instance its own gradient ids", () => {
    const { container } = render(
      <>
        <ClayBackpack />
        <ClayBackpack />
      </>,
    );

    const ids = Array.from(container.querySelectorAll("[id]")).map((node) => node.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("references gradients that actually exist in the same document", () => {
    const { container } = render(<ClayHeroScene />);

    const declared = new Set(Array.from(container.querySelectorAll("[id]")).map((n) => n.id));

    const referenced = Array.from(container.querySelectorAll("[fill], [filter], [href]")).flatMap(
      (node) => {
        const ids: string[] = [];
        // Paint references only. Matching a bare leading "#" would also catch
        // fill="#fff", which is a colour, not a reference to anything.
        for (const attribute of ["fill", "filter"]) {
          const value = node.getAttribute(attribute);
          const match = value?.match(/^url\(#(.+)\)$/);
          if (match) ids.push(match[1]);
        }
        const href = node.getAttribute("href");
        if (href?.startsWith("#")) ids.push(href.slice(1));
        return ids;
      },
    );

    expect(referenced.length).toBeGreaterThan(0);
    // A dangling reference paints nothing at all, so the object silently loses
    // its shading rather than erroring — exactly the kind of regression a
    // screenshot review misses.
    expect(referenced.filter((id) => !declared.has(id))).toEqual([]);
  });

  it("has no accessibility violations inside an empty state", async () => {
    const { container } = render(
      <EmptyState
        art={<ClayBackpack />}
        title="Nothing here yet"
        description="Report something you have lost."
      />,
    );

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("CountUp", () => {
  it("exposes the final value to assistive technology immediately", () => {
    const { container } = render(<CountUp value={1234} suffix="%" />);

    // Two copies by design: an animated one that is aria-hidden, and a static
    // correct one for screen readers. The accessible copy must read the final
    // value from the first frame, never a number the count happens to pass
    // through — a backgrounded tab would otherwise leave the wrong one there.
    const accessible = container.querySelector(".sr-only");
    expect(accessible).toHaveTextContent("1,234%");

    const hidden = container.querySelector("[aria-hidden='true']");
    expect(hidden).toBeTruthy();
  });
});
