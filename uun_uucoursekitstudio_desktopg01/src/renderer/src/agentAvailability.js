// Whether an agent (Claude Code or Codex) can be used on this computer. The app works without one: what needs the agent is hidden or
// says why it cannot run. Known once per window (and again when the main process learns more, e.g. after Settings).
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";

let known = null; // { any, claude, codex } once asked
const listeners = new Set();
const set = (r) => { known = { any: Boolean(r?.any), claude: Boolean(r?.claude), codex: Boolean(r?.codex) }; for (const fn of listeners) fn(known); };
let asked = null;
function ask(refresh = false) {
  if (!asked || refresh) asked = call("agent:available", refresh).then(set, () => set({ any: false }));
  return asked;
}
try { on("agent:availability", set); } catch { /* outside the app (tests) */ }

/** { any, claude, codex } — or null while not known yet (show nothing that needs the agent until then). */
export function useAgentAvailable() {
  const [v, setV] = useState(known);
  useEffect(() => { listeners.add(setV); if (!known) ask(); else setV(known); return () => listeners.delete(setV); }, []);
  return v;
}

/** Asks again (after installing or signing in to an agent). */
export const refreshAgents = () => ask(true);
