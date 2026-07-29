import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, qs } from "./api";

/** Minimal Response stand-in; jsdom does not ship a usable one for this. */
function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json", ...headers }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe("query string builder", () => {
  it("omits empty values so the server sees its own defaults", () => {
    expect(qs({ page: 1, q: "", type: undefined, zoneId: null, includeResolved: false })).toBe(
      "?page=1&includeResolved=false",
    );
  });

  it("returns an empty string when everything is omitted", () => {
    expect(qs({ a: undefined, b: null, c: "" })).toBe("");
  });

  it("encodes values that would otherwise break the URL", () => {
    expect(qs({ q: "black bag & red case" })).toContain("black+bag+%26+red+case");
  });
});

describe("api client", () => {
  beforeEach(() => {
    document.cookie = "XSRF-TOKEN=test-token";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("surfaces the server's own error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(400, {
          error: "That code is not right. 4 attempts left.",
          code: "bad_request",
        }),
      ),
    );

    // The previous client read a field the API never returned, so every failure
    // showed a generic message and users could not tell what went wrong.
    await expect(api.post("/api/claims/1/verify-handover", { code: "000000" })).rejects.toThrow(
      "That code is not right. 4 attempts left.",
    );
  });

  it("exposes per-field validation errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(400, {
          error: "Password must be at least 10 characters",
          code: "validation_failed",
          fields: { password: "Password must be at least 10 characters" },
        }),
      ),
    );

    await expect(api.post("/api/auth/register", {})).rejects.toMatchObject({
      status: 400,
      fields: { password: "Password must be at least 10 characters" },
    });
  });

  it("attaches the CSRF token to state-changing requests only", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await api.post("/api/items", { title: "x" });
    const postHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(postHeaders.get("X-XSRF-TOKEN")).toBe("test-token");

    await api.get("/api/items");
    const getHeaders = fetchMock.mock.calls[1][1].headers as Headers;
    expect(getHeaders.get("X-XSRF-TOKEN")).toBeNull();
  });

  it("always sends credentials so the session cookie travels", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    vi.stubGlobal("fetch", fetchMock);

    await api.get("/api/auth/me");
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
  });

  it("reports a network failure as something a user can act on", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(api.get("/api/items")).rejects.toThrow(/Cannot reach the server/);
  });

  it("flags unauthenticated responses distinctly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(401, { error: "Not signed in." })));

    try {
      await api.get("/api/auth/me");
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).isUnauthenticated).toBe(true);
    }
  });

  it("handles a 204 with no body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 204,
        headers: new Headers(),
      } as unknown as Response),
    );

    await expect(api.del("/api/items/1")).resolves.toBeUndefined();
  });
});
