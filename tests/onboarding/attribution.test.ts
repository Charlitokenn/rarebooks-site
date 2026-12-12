// Campaign attribution: the cleaning rule shared with the control site, the first touch cookie and the sign up
// body (spec 0037 AC-1, AC-3, AC-4, AC-13). Run with `npm test` (`node --test`, which strips the TypeScript types).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  attributionSetCookie,
  buildCookieValue,
  cleanAttribution,
  cleanTag,
  isPagePath,
  readAttribution,
  setAttributionCookie,
} from "../../src/lib/attribution.ts";

const here = new URL(".", import.meta.url);
const cases = JSON.parse(readFileSync(new URL("attribution-cases.json", here), "utf8")) as {
  now: string;
  tags: [unknown, string | null][];
  attribution: [string, Record<string, string> | null][];
};
const root = join(new URL(".", import.meta.url).pathname, "../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const NOW = new Date("2026-12-12T10:00:00.000Z");
const FLYER = "https://rarebooks.cc/?utm_source=flyer&utm_medium=print&utm_campaign=rarebooks-offer&utm_content=back&utm_term=kariakoo";

function cookieHeader(text: string): string {
  return `theme=dark; rb_attr=${encodeURIComponent(text)}; __session=x`;
}

function page(url: string, cookie?: string, method = "GET") {
  const request = new Request(url, { method, headers: cookie ? { Cookie: cookie } : {} });
  const response = new Response("<html></html>", { headers: { "Cache-Control": "private, no-cache" } });
  setAttributionCookie(request, new URL(url), response, NOW);
  return response;
}

test("every shared case cleans the same as the control site", () => {
  // covers: AC-3 (rarebooks_control tests the same file)
  const now = new Date(cases.now);
  assert.ok(cases.tags.length > 0 && cases.attribution.length > 0);
  for (const [value, expected] of cases.tags) {
    assert.equal(cleanTag(value), expected ?? undefined, JSON.stringify(value));
  }
  for (const [text, expected] of cases.attribution) {
    assert.deepEqual(readAttribution(cookieHeader(text), now), expected ?? undefined, text);
  }
});

test("the shared file says where its other copy lives", () => {
  // covers: AC-3
  const about = (JSON.parse(read("tests/onboarding/attribution-cases.json")) as { about: string }).about;
  assert.match(about, /rarebooks_control\/tests\/attribution-cases\.json/);
  assert.match(about, /tests\/onboarding\/attribution-cases\.json/);
});

test("a tagged first visit sets the cookie, host only, HttpOnly, for 90 days, and is not cached", () => {
  // covers: AC-1
  const response = page(FLYER);
  const cookie = response.headers.get("Set-Cookie") ?? "";
  assert.match(cookie, /^rb_attr=[^;]+; Max-Age=7776000; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const value = JSON.parse(decodeURIComponent(cookie.slice("rb_attr=".length, cookie.indexOf(";"))));
  assert.deepEqual(value, {
    utm_source: "flyer",
    utm_medium: "print",
    utm_campaign: "rarebooks-offer",
    utm_content: "back",
    utm_term: "kariakoo",
    first_seen: NOW.toISOString(),
  });
});

test("first touch wins: an existing rb_attr, even a broken one, is never replaced", () => {
  // covers: AC-1
  for (const existing of [cookieHeader('{"utm_source":"flyer"}'), "rb_attr=%7Bbroken", "rb_attr="]) {
    const response = page(FLYER.replace("flyer", "instagram"), existing);
    assert.equal(response.headers.get("Set-Cookie"), null, existing);
    assert.equal(response.headers.get("Cache-Control"), "private, no-cache", existing);
  }
});

test("no tags, only bad tags, a POST, an API route or a file sets nothing", () => {
  // covers: AC-1, AC-3
  const quiet = [
    page("https://rarebooks.cc/pricing"),
    page("https://rarebooks.cc/?utm_source=%3Cscript%3E&utm_term=" + "a".repeat(300)),
    page("https://rarebooks.cc/?ref=flyer&gclid=abc"),
    page(FLYER, undefined, "POST"),
    page("https://rarebooks.cc/api/onboarding/status?utm_source=flyer"),
    page("https://rarebooks.cc/ingest/e/?utm_source=flyer"),
    page("https://rarebooks.cc/logo.png?utm_source=flyer"),
  ];
  for (const response of quiet) {
    assert.equal(response.headers.get("Set-Cookie"), null);
  }
  assert.equal(isPagePath("/compare/loyverse"), true);
  assert.equal(isPagePath("/_astro/a.js"), false);
});

test("only the tags that pass are kept, cleaned", () => {
  // covers: AC-1, AC-3
  const value = buildCookieValue(new URL("https://rarebooks.cc/?utm_source=%20WhatsApp%20&utm_content=%3Cb%3E"), NOW);
  assert.deepEqual(JSON.parse(decodeURIComponent(value ?? "")), {
    utm_source: "whatsapp",
    first_seen: NOW.toISOString(),
  });
});

test("an error leaves the page as it was", () => {
  // covers: AC-1, AC-13
  const redirect = Response.redirect("https://rarebooks.cc/welcome", 302);
  assert.doesNotThrow(() => setAttributionCookie(new Request(FLYER), new URL(FLYER), redirect, NOW));
  assert.equal(redirect.headers.get("Set-Cookie"), null);
});

test("the cookie this site sets reads back as the same attribution", () => {
  // covers: AC-1, AC-4
  const cookie = attributionSetCookie(new URL(FLYER), null, NOW) ?? "";
  const header = `x=1; ${cookie.slice(0, cookie.indexOf(";"))}`;
  assert.deepEqual(readAttribution(header, NOW), cleanAttribution(JSON.parse(decodeURIComponent(header.split("rb_attr=")[1])), NOW));
  assert.equal(readAttribution(header, NOW)?.utm_source, "flyer");
});

test("a missing, broken or empty cookie sends no attribution", () => {
  // covers: AC-4
  assert.equal(readAttribution(null, NOW), undefined);
  assert.equal(readAttribution("theme=dark", NOW), undefined);
  assert.equal(readAttribution("rb_attr=%E0%A4%A", NOW), undefined);
  assert.equal(readAttribution(cookieHeader("{}"), NOW), undefined);
});

test("the middleware sets the cookie innermost, before the cache header step", () => {
  // covers: AC-1
  const middleware = read("src/middleware.ts");
  assert.match(middleware, /const site = sequence\(clerk, noTransform, attribution\);/);
  assert.match(middleware, /setAttributionCookie\(context\.request, context\.url, response, new Date\(\)\)/);
});

test("the sign up sends the attribution once, next to the PostHog id, with no retry", () => {
  // covers: AC-4
  const signup = read("src/pages/api/onboarding/signup.ts");
  assert.match(signup, /\.\.\.withPosthogId\(request\),\s+\/\/[^\n]*\n[^\n]*\n\s+\.\.\.withAttribution\(request\),/);
  assert.equal(signup.match(/callControl\("request_site"/g)?.length, 1);
});

test("the privacy page says what rb_attr keeps and where it goes", () => {
  // covers: AC-9
  const privacy = read("src/pages/privacy.astro").replace(/\s+/g, " ");
  assert.match(privacy, /rarebooks\.cc keeps a small cookie \(<code>rb_attr<\/code>\) for up to 90 days/);
  assert.match(privacy, /It holds no name or contact details\./);
  assert.match(privacy, /goes with your sign up and to our analytics \(PostHog\)/);
});
