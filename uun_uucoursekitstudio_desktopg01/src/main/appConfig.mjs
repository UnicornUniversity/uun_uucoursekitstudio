// What uuCourseKit Studio sets in the shared core at start.
import { setPrerequisiteDefaults, setGithubRepo } from "@uun/uustudio-core";

export const APP_NAME = "uuCourseKit Studio";
export const GITHUB_REPO = "UnicornUniversity/uun_uucoursekitstudio";

/** Plugins the agent works with: uu5 Bricks for course content (uu5string), uuBml diagrams, and the readers of source documents. */
export const PREREQUISITES = {
  required: ["uu5bricks"],
  recommended: ["uu5-development"],
  extra: [
    {
      marketplace: { name: "uu-business-products-mp", source: "ssh://git@uucodebase.plus4u.net:9422/aef3057e3d70156f0f2e9e7c733c1427/uu-business-products-mp.git" },
      required: [],
      recommended: ["uu-uubml-diagram", "uubookkit", "uumanagementkit"],
    },
  ],
};

export function configureCore() {
  setPrerequisiteDefaults(PREREQUISITES);
  setGithubRepo(GITHUB_REPO);
}
