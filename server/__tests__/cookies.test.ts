import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  clearCookie,
  cookieSameSite,
  CSRF_COOKIE,
  getCookie,
  isSecureRequest,
  parseCookies,
  serializeCookie,
  SESSION_COOKIE,
} from "../cookies";

const savedProcessEnv = {
  COOKIE_SECURE: process.env.COOKIE_SECURE,
  SESSION_SAME_SITE: process.env.SESSION_SAME_SITE,
};

describe("server cookies", () => {
  beforeEach(() => {
    delete process.env.COOKIE_SECURE;
    delete process.env.SESSION_SAME_SITE;
  });

  afterEach(() => {
    if (savedProcessEnv.COOKIE_SECURE === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = savedProcessEnv.COOKIE_SECURE;
    if (savedProcessEnv.SESSION_SAME_SITE === undefined) delete process.env.SESSION_SAME_SITE;
    else process.env.SESSION_SAME_SITE = savedProcessEnv.SESSION_SAME_SITE;
  });

  it("parses cookie headers, skips bad entries and survives bad encoding", () => {
    expect(SESSION_COOKIE).toBe("fitplan_session");
    expect(CSRF_COOKIE).toBe("fitplan_csrf");
    expect(parseCookies()).toEqual({});
    expect(parseCookies("a=1; b=hello%20world; bad; =skip; d=%E0%A4%A")).toEqual({
      a: "1",
      b: "hello world",
      d: "%E0%A4%A",
    });
    expect(getCookie({ headers: { cookie: "fitplan_session=tok%201" } }, SESSION_COOKIE)).toBe("tok 1");
    expect(getCookie({ headers: {} }, SESSION_COOKIE)).toBeNull();
    expect(getCookie({}, SESSION_COOKIE)).toBeNull();
  });

  it("detects secure requests from headers, proxy headers and the request flag", () => {
    expect(isSecureRequest({})).toBe(false);
    expect(isSecureRequest({ secure: true })).toBe(true);
    expect(isSecureRequest({ headers: { "x-forwarded-proto": "https, http" } })).toBe(true);
    expect(isSecureRequest({ headers: { "x-forwarded-proto": "http" } })).toBe(false);
    expect(
      isSecureRequest({
        headers: { "x-forwarded-proto": ["https", "http"] },
      }),
    ).toBe(true);
    expect(
      isSecureRequest({
        get: (name) => (name === "x-forwarded-proto" ? "https" : undefined),
      }),
    ).toBe(true);
    expect(isSecureRequest({ headers: { "cf-visitor": '{"scheme":"https"}' } })).toBe(true);
    expect(isSecureRequest({ headers: { "cf-visitor": '{"scheme":"http"}' } })).toBe(false);
    expect(isSecureRequest({ headers: { "cf-visitor": "not-json" } })).toBe(false);
  });

  it("honors the COOKIE_SECURE environment override", () => {
    process.env.COOKIE_SECURE = "off";
    expect(isSecureRequest({ secure: true })).toBe(false);

    process.env.COOKIE_SECURE = "on";
    expect(isSecureRequest({})).toBe(true);
  });

  it("chooses SameSite from the environment with a Lax default", () => {
    expect(cookieSameSite()).toBe("Lax");
    process.env.SESSION_SAME_SITE = "none";
    expect(cookieSameSite()).toBe("None");
    process.env.SESSION_SAME_SITE = "None";
    expect(cookieSameSite()).toBe("None");
    process.env.SESSION_SAME_SITE = "strict";
    expect(cookieSameSite()).toBe("Lax");
  });

  it("serializes cookies with safety attributes and CHIPS for cross-site cookies", () => {
    expect(serializeCookie("name", "a b")).toBe("name=a%20b; Path=/; Secure; SameSite=Lax");
    expect(
      serializeCookie("n", "v", { maxAge: 3600.9, httpOnly: true, secure: true, sameSite: "None" }),
    ).toBe("n=v; Path=/; Max-Age=3600; HttpOnly; Secure; SameSite=None; Partitioned");
    expect(serializeCookie("n", "v", { maxAge: -5, sameSite: "None", secure: false })).toBe(
      "n=v; Path=/; Max-Age=0; SameSite=Lax",
    );
    expect(serializeCookie("n", "v", { secure: false })).toBe("n=v; Path=/; SameSite=Lax");
    expect(serializeCookie("n", "v", { httpOnly: false, secure: false, sameSite: "Lax" })).toBe(
      "n=v; Path=/; SameSite=Lax",
    );
    expect(serializeCookie("n", "v", { secure: false, sameSite: "" as never })).toBe("n=v; Path=/");
  });

  it("clears a cookie with an expired Max-Age", () => {
    expect(clearCookie("fitplan_session")).toBe(
      "fitplan_session=; Path=/; Max-Age=0; Secure; SameSite=Lax",
    );
    expect(clearCookie("fitplan_session", false)).toBe(
      "fitplan_session=; Path=/; Max-Age=0; SameSite=Lax",
    );
  });
});
