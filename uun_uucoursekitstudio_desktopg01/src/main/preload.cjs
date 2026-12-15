// The bridge of the window: window.studio.call(channel, ...args) → { ok, data } | { ok: false, error }, and events.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

const CHANNELS = new Set([
  "app:info", "app:meta", "update:check", "update:state", "update:install", "update:later", "update:open", "help:docs", "help:openUrl", "app:menuContext", "app:setLang", "setup:claude", "setup:claudeInstallPlugins", "setup:claudeCheckUpdates", "setup:claudeUpdatePlugins", "setup:claudeLogin", "setup:codex", "setup:codexEnsurePlugins", "setup:codebaseCheck", "setup:codebaseTrust", "setup:codebaseKey", "setup:codebaseStoreKey", "imagegen:status", "imagegen:save", "imagegen:clearKey", "assets:generate", "assets:topicPrompt", "assets:topicSet", "assets:topicTidy", "assets:topicFit", "assets:pickTopicImage", "assets:styleRules", "assets:topicGenerate", "theme:set", "account:status", "account:login", "account:logout", "account:cancelLogin", "account:reopenLogin", "account:photo", "people:find", "people:photo",
  "projects:list", "projects:order", "projects:peek", "projects:create", "projects:link", "projects:reveal", "projects:removeInfo", "projects:remove", "course:open", "course:entity", "course:lesson", "course:mutate", "course:rules", "course:setRules", "rules:get", "rules:set", "rules:add", "rules:update", "rules:export", "chat:saveImages", "chat:readImage", "rules:importRead", "rules:importApply", "course:pull", "course:remoteStatus", "course:undo", "course:redo", "course:history", "review:get", "review:set", "course:logo", "course:logoSet", "course:logoDiscard", "course:logoGenerate", "course:logoRefreshImages", "course:background", "course:backgroundImage", "course:backgroundColors", "course:backgroundGenerate", "course:backgroundPrompt", "course:backgroundPick", "course:backgroundRemove", "course:backgroundCopy",
  "journal:list", "journal:entry", "journal:revert", "journal:groupEntry", "snapshots:list", "snapshots:create", "snapshots:diff", "snapshots:restore", "backup:export", "backup:inspect", "backup:restore", "backup:reveal", "changes:list", "changes:incomingSeen", "changes:packState", "changes:packUpload", "changes:packPlan", "changes:packTake", "changes:packDismiss",
  "agent:models", "agent:available", "agent:limits", "agent:chats", "agent:newChat", "agent:switchChat", "agent:deleteChat", "agent:plans", "agent:saveEntries", "agent:send", "agent:stop",
  "publish:preview", "publish:run", "publish:status", "assets:pickImage", "assets:read", "assets:remote",
  "sources:list", "sources:addFiles", "sources:addPaths", "sources:read", "sources:refresh", "sources:open", "sources:reveal", "sources:addLink", "sources:preview", "sources:remove", "sources:setCoverage",
  "course:testInfo", "course:drawTest", "course:stats", "course:upkeep", "course:questions", "course:search", "course:parts", "sources:coverage", "share:state", "share:upload", "share:download", "share:dismiss", "share:auto", "audit:get", "audit:run", "audit:stop", "audit:setStatus", "audit:accept", "audit:report", "notes:get", "notes:set", "notes:clear", "notes:import", "audit:reportSave", "audit:reportPdf", "audit:editProposal", "audit:comment", "audit:commentDelete", "audit:clear", "audit:personas", "audit:setPersonas",
]);
const EVENTS = new Set(["update:event", "auth:signing", "auth:browser", "pull:progress", "account:changed", "agent:event", "course:changed", "course:logoChanged", "publish:progress", "publish:done", "sources:progress", "menu:action", "rules:changed", "setup:progress", "audit:progress", "agent:availability", "notes:changed", "personas:changed", "audit:changed", "journal:changed", "backup:progress"]);

contextBridge.exposeInMainWorld("studio", {
  async call(channel, ...args) {
    if (!CHANNELS.has(channel)) throw new Error(`Unknown channel: ${channel}`);
    const r = await ipcRenderer.invoke(channel, ...args);
    if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
    return r.data;
  },
  /** The path of a file dropped into the window (Electron no longer puts it on File). */
  pathOf(file) { try { return webUtils.getPathForFile(file) || null; } catch { return null; } },
  on(event, fn) {
    if (!EVENTS.has(event)) throw new Error(`Unknown event: ${event}`);
    const h = (_e, payload) => fn(payload);
    ipcRenderer.on(event, h);
    return () => ipcRenderer.removeListener(event, h);
  },
});
