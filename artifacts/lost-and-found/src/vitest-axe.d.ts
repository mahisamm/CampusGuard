/**
 * Registers the axe accessibility matchers with Vitest's `expect`.
 *
 * `expect.extend` adds them at runtime, but TypeScript has no way to know that,
 * so `toHaveNoViolations()` would otherwise fail to compile everywhere it is used.
 */
import "vitest";
import type { AxeMatchers } from "vitest-axe/matchers";

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Assertion<T = unknown> extends AxeMatchers {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AsymmetricMatchersContaining extends AxeMatchers {}
}
