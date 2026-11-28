// The marketing visit's PostHog id, read from its cookie at sign up (spec 0027 AC-17).
// Run with `npm test` (`node --test`, which strips the TypeScript types).

import assert from "node:assert/strict";
import { test } from "node:test";

import { posthogDistinctId } from "../../src/lib/onboarding/posthog-id.ts";

const KEY = "phc_test";
const ID = "019a0000-0000-7000-8000-000000000abc";

function cookie(value: unknown): string {
  return `theme=dark; ph_${KEY}_posthog=${encodeURIComponent(JSON.stringify(value))}; __session=x`;
}

test("a valid id in the PostHog cookie is read", () => {
  // covers: AC-17
  assert.equal(posthogDistinctId(cookie({ distinct_id: ID, $sesid: [1, "a"] }), KEY), ID);
});

test("a missing, broken or odd cookie gives no id and never throws", () => {
  // covers: AC-17
  assert.equal(posthogDistinctId(null, KEY), undefined);
  assert.equal(posthogDistinctId("theme=dark", KEY), undefined);
  assert.equal(posthogDistinctId(`ph_${KEY}_posthog=%7Bnot-json`, KEY), undefined);
  assert.equal(posthogDistinctId(`ph_${KEY}_posthog=%E0%A4%A`, KEY), undefined);
  assert.equal(posthogDistinctId(cookie(null), KEY), undefined);
  assert.equal(posthogDistinctId(cookie({ distinct_id: 42 }), KEY), undefined);
  assert.equal(posthogDistinctId(cookie({ distinct_id: "has space" }), KEY), undefined);
  assert.equal(posthogDistinctId(cookie({ distinct_id: "a".repeat(65) }), KEY), undefined);
});

test("another project's cookie and an empty key give no id", () => {
  // covers: AC-17, AC-19
  assert.equal(posthogDistinctId(cookie({ distinct_id: ID }), "phc_other"), undefined);
  assert.equal(posthogDistinctId(cookie({ distinct_id: ID }), ""), undefined);
});

test("the project's own cookie is found beside another project's", () => {
  // covers: AC-17
  const other = `ph_phc_other_posthog=${encodeURIComponent(JSON.stringify({ distinct_id: "other-id" }))}`;
  assert.equal(posthogDistinctId(`${other}; ${cookie({ distinct_id: ID })}`, KEY), ID);
});
