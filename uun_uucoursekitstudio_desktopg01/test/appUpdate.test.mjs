// How long the result of an update check stands: right after a release GitHub may still answer with the previous version, so a check
// that found nothing newer is repeated after half an hour, not after 6 hours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTtl } from "../src/main/appUpdate.mjs";

test("a check that found nothing newer stands half an hour, a found version 6 hours", () => {
  assert.equal(checkTtl({ checkedAt: 1, update: null }), 30 * 60 * 1000);
  assert.equal(checkTtl({}), 30 * 60 * 1000);
  assert.equal(checkTtl({ checkedAt: 1, update: { version: "9.9.9" } }), 6 * 3600 * 1000);
});
