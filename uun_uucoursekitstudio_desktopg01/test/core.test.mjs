import { test } from "node:test";
import assert from "node:assert/strict";
import { ClaudeAgent, CodexAgent, prerequisiteDefaults, githubRepo, loadPrerequisites } from "@uun/uustudio-core";
import { configureCore, PREREQUISITES, GITHUB_REPO } from "../src/main/appConfig.mjs";

test("the app uses the shared core and sets its plugins and release repository", () => {
  assert.equal(typeof ClaudeAgent, "function");
  assert.equal(typeof CodexAgent, "function");
  configureCore();
  assert.deepEqual(prerequisiteDefaults().required, PREREQUISITES.required);
  assert.equal(githubRepo(), GITHUB_REPO);
  const cfg = loadPrerequisites({ env: {} });
  assert.deepEqual(cfg.extra[0].recommended, ["uu-uubml-diagram", "uubookkit", "uumanagementkit"]);
});
