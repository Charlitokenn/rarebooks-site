// Campaign attribution: the tags of a visitor's first tagged visit, kept in the `rb_attr` cookie and sent with
// the sign up (spec 0037). One cleaning rule (AC-3), the same as `rarebooks_control/attribution.py`; both are
// tested against `tests/onboarding/attribution-cases.json`, kept byte for byte identical in both repos.
// Pure, so `node --test` can load it without the Worker. Nothing here ever throws (AC-13).

export const ATTRIBUTION_COOKIE = "rb_attr";
export const TAGS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
/** 90 days, in seconds (AC-1). */
export const COOKIE_MAX_AGE = 7776000;

export type Tag = (typeof TAGS)[number];
export type Attribution = Partial<Record<Tag, string>> & { first_seen?: string };

// Only ASCII whitespace is trimmed, so the Worker and Python agree on every input.
const EDGE_SPACE = /^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g;
const TAG_VALUE = /^[a-z0-9._-]{1,100}$/;
// ISO 8601 in UTC with an explicit Z, up to milliseconds: the form `Date.toISOString()` writes.
const FIRST_SEEN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
const DAY = 86400000;
const MAX_AHEAD = DAY;
const MAX_AGE = 120 * DAY;

/** A tag value trimmed and lowercased, or undefined when it is not a short safe string (AC-3). */
export function cleanTag(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const cleaned = value.replace(EDGE_SPACE, "").toLowerCase();
  return TAG_VALUE.test(cleaned) ? cleaned : undefined;
}

/**
 * `first_seen` in its `toISOString()` form, or undefined unless it is a real UTC time no more than 1 day
 * ahead of `now` and no more than 120 days behind it (AC-3).
 */
export function cleanFirstSeen(value: unknown, now: Date): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const match = FIRST_SEEN.exec(value);
  if (!match) {
    return undefined;
  }
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number);
  const millis = Number((match[7] ?? "0").padEnd(3, "0"));
  const moment = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millis));
  // Date.UTC rolls an impossible date over (31 November becomes 1 December) and maps years 0 to 99 to the
  // 1900s; Python refuses both, so the parts must come back unchanged.
  const real =
    moment.getUTCFullYear() === year &&
    moment.getUTCMonth() === month - 1 &&
    moment.getUTCDate() === day &&
    moment.getUTCHours() === hour &&
    moment.getUTCMinutes() === minute &&
    moment.getUTCSeconds() === second;
  const age = now.getTime() - moment.getTime();
  return real && age <= MAX_AGE && age >= -MAX_AHEAD ? moment.toISOString() : undefined;
}

/**
 * The surviving tags and `first_seen` of a parsed value, or undefined when it is not a JSON object or no tag
 * survives (AC-3). Keys other than the five tags and `first_seen` are ignored.
 */
export function cleanAttribution(value: unknown, now: Date): Attribution | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const found: Attribution = {};
  for (const tag of TAGS) {
    const cleaned = cleanTag(raw[tag]);
    if (cleaned) {
      found[tag] = cleaned;
    }
  }
  if (Object.keys(found).length === 0) {
    return undefined;
  }
  const firstSeen = cleanFirstSeen(raw.first_seen, now);
  if (firstSeen) {
    found.first_seen = firstSeen;
  }
  return found;
}

/** The raw value of one cookie in a `Cookie` header, or undefined. */
function cookieValue(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const pair = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair === undefined ? undefined : pair.slice(name.length + 1);
}

/** Whether the request already holds `rb_attr`, whatever its value: first touch wins (AC-1). */
export function hasAttributionCookie(cookieHeader: string | null): boolean {
  return cookieValue(cookieHeader, ATTRIBUTION_COOKIE) !== undefined;
}

/**
 * The `attribution` object from the `rb_attr` cookie: decoded once, parsed, cleaned (AC-3, AC-4). Undefined
 * for a missing, broken or empty cookie.
 */
export function readAttribution(cookieHeader: string | null, now: Date = new Date()): Attribution | undefined {
  const raw = cookieValue(cookieHeader, ATTRIBUTION_COOKIE);
  if (raw === undefined) {
    return undefined;
  }
  try {
    return cleanAttribution(JSON.parse(decodeURIComponent(raw)), now);
  } catch {
    return undefined;
  }
}

/** The JSON text the cookie holds for a page URL's tags, or undefined when no tag survives (AC-1). */
export function attributionText(url: URL, now: Date): string | undefined {
  const found: Attribution = {};
  for (const tag of TAGS) {
    const cleaned = cleanTag(url.searchParams.get(tag));
    if (cleaned) {
      found[tag] = cleaned;
    }
  }
  if (Object.keys(found).length === 0) {
    return undefined;
  }
  return JSON.stringify({ ...found, first_seen: now.toISOString() });
}

/** The cookie value for a page URL: the URL encoded JSON text, or undefined (AC-1). */
export function buildCookieValue(url: URL, now: Date): string | undefined {
  const text = attributionText(url, now);
  return text === undefined ? undefined : encodeURIComponent(text);
}

/**
 * The `Set-Cookie` header for a page `GET`, or undefined: only on a tagged URL and only when the request
 * holds no `rb_attr` yet. Host only (no `Domain`), so it stays on the host that served it (AC-1).
 */
export function attributionSetCookie(url: URL, cookieHeader: string | null, now: Date): string | undefined {
  if (hasAttributionCookie(cookieHeader)) {
    return undefined;
  }
  const value = buildCookieValue(url, now);
  if (value === undefined) {
    return undefined;
  }
  return `${ATTRIBUTION_COOKIE}=${value}; Max-Age=${COOKIE_MAX_AGE}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

/** Whether a path is a page the cookie may be set on: not `/api/*`, not `/ingest/*`, not a file (AC-1). */
export function isPagePath(pathname: string): boolean {
  if (pathname.startsWith("/api/") || pathname.startsWith("/ingest/") || pathname.startsWith("/_")) {
    return false;
  }
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  return !last.includes(".");
}

/**
 * Adds `rb_attr` to a page response on the first tagged `GET`, with `Cache-Control: private, no-store` so no
 * cache hands it to another visitor (AC-1). Any error, an immutable redirect's headers included, leaves the
 * response as it was.
 */
export function setAttributionCookie(request: Request, url: URL, response: Response, now: Date): void {
  try {
    if (request.method !== "GET" || !isPagePath(url.pathname)) {
      return;
    }
    const cookie = attributionSetCookie(url, request.headers.get("Cookie"), now);
    if (cookie) {
      response.headers.append("Set-Cookie", cookie);
      response.headers.set("Cache-Control", "private, no-store");
    }
  } catch (error) {
    console.error("attribution:", error instanceof Error ? error.message : error);
  }
}
