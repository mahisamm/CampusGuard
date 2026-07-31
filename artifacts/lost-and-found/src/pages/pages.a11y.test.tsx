import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { ToastProvider } from "@/components/clay/toast";
import LandingPage from "./landing";
import NotFoundPage from "./not-found";

/**
 * Page-level accessibility.
 *
 * The component tests check pieces in isolation, which is where most rules are
 * satisfied — and it is exactly why they miss the rules that are only decidable
 * across a whole page: heading order, landmark uniqueness, and whether the
 * decorative artwork stays out of the accessibility tree once it is surrounded
 * by real content.
 *
 * Both themes are exercised because the dark palette is a separate set of
 * values, not a filter over the light one; a contrast regression in one says
 * nothing about the other.
 *
 * The limit worth being explicit about: jsdom computes no layout and paints
 * nothing, so axe's colour-contrast rule cannot run here. Contrast is covered
 * instead by the measured ratios recorded against every token in index.css and
 * by contrast.test.ts for the values computed in JavaScript.
 */

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}

/** Renders under an explicit theme by setting the class the stylesheet keys on. */
function renderThemed(ui: ReactNode, theme: "light" | "dark") {
  document.documentElement.classList.toggle("dark", theme === "dark");
  return render(<Providers>{ui}</Providers>);
}

afterEach(() => {
  document.documentElement.classList.remove("dark");
  vi.restoreAllMocks();
});

const PAGES: [string, ReactNode][] = [
  ["landing", <LandingPage key="landing" />],
  ["not found", <NotFoundPage key="not-found" />],
];

describe.each(["light", "dark"] as const)("%s theme", (theme) => {
  it.each(PAGES)("%s page has no accessibility violations", async (_name, ui) => {
    const { container } = renderThemed(ui, theme);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("landing page structure", () => {
  it("has exactly one h1 and no skipped heading levels", () => {
    const { container } = renderThemed(<LandingPage />, "light");

    const levels = Array.from(container.querySelectorAll("h1, h2, h3, h4, h5, h6")).map((node) =>
      Number(node.tagName[1]),
    );

    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    // A jump from h1 straight to h3 breaks heading navigation, which is the
    // primary way screen-reader users move through a long marketing page.
    for (let index = 1; index < levels.length; index += 1) {
      expect(levels[index] - levels[index - 1]).toBeLessThanOrEqual(1);
    }
  });

  it("puts the skip link first in the tab order", () => {
    const { container } = renderThemed(<LandingPage />, "light");

    const focusable = container.querySelectorAll(
      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );

    expect(focusable[0]).toHaveClass("skip-link");
    expect(focusable[0]).toHaveAttribute("href", "#main-content");
    // The target must exist, or the link silently does nothing.
    expect(container.querySelector("#main-content")).toBeTruthy();
  });

  it("keeps the decorative illustrations out of the accessibility tree", () => {
    const { container } = renderThemed(<LandingPage />, "light");

    const svgs = Array.from(container.querySelectorAll("svg"));
    expect(svgs.length).toBeGreaterThan(5);

    // Any graphic exposed as an image must carry a name; anything without one
    // must be hidden. An unnamed img role is an unlabelled element to a screen
    // reader, which is worse than no element at all.
    //
    // The three name sources SVG actually has are aria-label, aria-labelledby
    // and a child <title>. Testing Library's text queries do not see <title>,
    // so checking with queryAllByText reports every properly-titled graphic as
    // unnamed.
    //
    // Hidden-ness has to be resolved up the tree, not read off the element:
    // aria-hidden applies to the whole subtree, and the logo mark is an SVG
    // inside an aria-hidden wrapper. Checking the element alone reports it as
    // an exposed unnamed graphic when it is not exposed at all.
    const hiddenFromTree = (node: Element | null): boolean => {
      for (let current = node; current; current = current.parentElement) {
        if (current.getAttribute("aria-hidden") === "true") return true;
      }
      return false;
    };

    const unnamed = svgs
      .filter((svg) => !hiddenFromTree(svg))
      .filter(
        (svg) =>
          !svg.getAttribute("aria-label") &&
          !svg.getAttribute("aria-labelledby") &&
          !svg.querySelector("title")?.textContent?.trim(),
      )
      .map((svg) => svg.outerHTML.slice(0, 120));

    expect(unnamed).toEqual([]);
  });

  it("offers a direct path to create an account", () => {
    renderThemed(<LandingPage />, "light");
    expect(screen.getByRole("link", { name: /create an account/i })).toHaveAttribute(
      "href",
      "/register",
    );
  });
});
