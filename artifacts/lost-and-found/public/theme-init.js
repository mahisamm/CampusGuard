/*
 * Applies the saved colour theme before the first paint.
 *
 * React sets this class too, but only after hydration — long enough to flash a
 * full screen of near-white clay at anyone using dark mode.
 *
 * This lives in its own file rather than inline in index.html because the
 * Content-Security-Policy sets `script-src 'self'`, which blocks inline script.
 * The alternatives were weakening the policy with 'unsafe-inline' (throwing away
 * most of its value) or pinning a SHA-256 hash of the script body (silently
 * broken the moment anyone edits a character of it). Files in `public/` are
 * copied verbatim by Vite with no hashed filename, so this URL stays stable.
 */
(function () {
  try {
    var stored = localStorage.getItem("campusguard-theme");
    var dark =
      stored === "dark" ||
      ((!stored || stored === "system") &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    if (dark) document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch (error) {
    /* Private browsing blocks localStorage; the light default is fine. */
  }
})();
