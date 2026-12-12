// Publishing the logo of the course: its own step next to the content (a refusal — the author may not change Visual settings — never
// stops the rest). The changed fields go by setLogo, then the pictures uuCourseKit generates from the logo (social, icon) are drawn by
// the same Plus4U components in a hidden window (logoRender.mjs) and uploaded, unless the course has its own picture of that type.
import { logoChanges, readServerLogo, mergeLogo, pruneLogoLocal, writeServerLogo, saveLogo } from "../courseLogo.mjs";

export const LOGO_TYPES = ["social", "icon"];
export const typesToRender = (logo) => LOGO_TYPES.filter((t) => !logo?.typeMap?.[t]?.logoUri);
const isDenied = (e) => e?.status === 403 || /(accessDenied|Unauthorized|Forbidden|NotAuthorized)/i.test(String(e?.code ?? ""));

/** Draws and uploads the generated pictures of `logo`: { ok, types } | { ok: false, error } | { skipped: true } (no drawing here). */
export async function uploadLogoImages({ client, renderLogo, logo }) {
  if (!renderLogo) return { ok: true, skipped: true, types: [] };
  const types = typesToRender(logo);
  if (!types.length) return { ok: true, types };
  try {
    const png = await renderLogo(logo, types);
    for (const t of types) { if (!png?.[t]?.length) throw new Error(`The picture ${t} was not drawn.`); await client.setProductLogo(t, png[t]); }
    return { ok: true, types };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}

/** null when nothing waits; else { ok, fields, error?, denied?, images? }. Never throws: the logo is independent of the content. */
export async function publishLogo({ dir, client, renderLogo = null }) {
  let fields = [];
  try {
    const ch = await logoChanges(dir);
    if (!ch) return null;
    fields = ch.fields;
    const server = await readServerLogo(dir);
    try { await client.setLogo(ch.dtoIn); }
    catch (e) { return { ok: false, fields, error: String(e?.message ?? e), denied: isDenied(e) }; }
    // uuCourseKit has now what was sent: the copy says so (even when the download below fails) and only those edits stop being edits;
    // an edit made meanwhile (the agent, a card closing) stays for the next publish
    const logo = mergeLogo(server, ch.dtoIn);
    if (logo.imageUri !== server?.imageUri) logo.image = null; // the downloaded picture was the old one
    await writeServerLogo(dir, logo);
    await pruneLogoLocal(dir);
    const images = await uploadLogoImages({ client, renderLogo, logo });
    await saveLogo(dir, client).catch(() => null);
    return { ok: true, fields, images };
  } catch (e) { return { ok: false, fields, error: String(e?.message ?? e) }; }
}
