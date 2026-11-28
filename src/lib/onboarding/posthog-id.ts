// The visitor's PostHog anonymous id from the marketing site's cookie, so the control site can join the shop's
// lifecycle to its first visit (spec 0027 AC-17). Pure, so `node --test` can load it without the Worker.

const DISTINCT_ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * The `distinct_id` in the `ph_<key>_posthog` cookie, or undefined when the key is empty or the cookie is
 * missing, broken or holds an id of an unexpected form. Never throws: a sign up never fails on it.
 */
export function posthogDistinctId(cookieHeader: string | null, projectKey: string | undefined): string | undefined {
  if (!cookieHeader || !projectKey) {
    return undefined;
  }
  const name = `ph_${projectKey}_posthog`;
  const pair = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!pair) {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(decodeURIComponent(pair.slice(name.length + 1)));
    const id = (value as { distinct_id?: unknown } | null)?.distinct_id;
    return typeof id === "string" && DISTINCT_ID.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}
