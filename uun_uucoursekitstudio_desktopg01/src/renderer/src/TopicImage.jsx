// The picture of a topic (its tile in the course): the one in uuCourseKit (imageOid) or a new one (image: a file in assets/, uploaded
// when the course is published). New pictures are chosen from a file or generated in the style of the course: the prompt is built from
// the rules about pictures and the topic, and the author can change it before generating.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, lsiText } from "./api.js";
import { useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { setNote, useNotes } from "./structureNotes.js";

/** The data URL of the picture of a topic: the new one first, else the one in uuCourseKit; null while loading or without a picture. */
export function useTopicPicture(dir, topic) {
  const [url, setUrl] = useState(null);
  const local = topic?.image, remote = topic?.imageOid;
  useEffect(() => {
    let live = true;
    setUrl(null);
    const p = local ? call("assets:read", dir, local) : remote ? call("assets:remote", dir, "topic", topic.oid, remote) : null;
    p?.then((u) => live && setUrl(u), () => {});
    return () => { live = false; };
  }, [dir, topic?.oid, local, remote]);
  return url;
}

/** The picture or a calm placeholder with initials (as the course preview shows a topic without a picture). */
export function TopicThumb({ dir, topic, lang, className = "" }) {
  const url = useTopicPicture(dir, topic);
  const name = lsiText(topic?.name, lang) || "?";
  if (url) return <img className={`tp-thumb ${className}`} src={url} alt="" />;
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return <div className={`tp-thumb none ${className}`} style={{ "--h": hue }}><span>{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span></div>;
}

/** Generates the picture of a topic with the prompt (default: in the style of the course, with the author's `wish`) and returns { path }. */
export async function generateTopicPicture(dir, oid, prompt, lang, wish = "") {
  const p = prompt ?? (await call("assets:topicPrompt", dir, oid, lang, wish));
  return call("assets:topicGenerate", dir, oid, p);
}

/** A comment for the agent on the picture of a topic: kept with the comments on the structure, sent with the next chat message. */
export function PictureNote({ dir, oid, name }) {
  const notes = useNotes(dir), k = `topic/${oid}`, note = notes[k]?.note ?? "";
  const [open, setOpen] = useState(false);
  if (!open && !note) return <button type="button" className="quiet sm tp-notebtn" onClick={() => setOpen(true)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H6l-3 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" /></svg>{t("Komentář pro agenta", "Comment for the agent")}</button>;
  return (
    <div className="tp-note">
      {open
        ? <textarea className="field" autoFocus rows={3} defaultValue={note} placeholder={t("Co na obrázku změnit…", "What to change in the picture…")} title={t("Např. „méně ikon, víc krajiny, anténa na kopci“", "E.g. “fewer icons, more landscape, an antenna on a hill”")}
            onBlur={(e) => { setNote(dir, k, e.target.value, { label: name, where: t("obrázek tématu", "topic picture") }); setOpen(false); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }} />
        : <p className="pv-comment" role="button" tabIndex={0} onClick={() => setOpen(true)} title={t("Upravit komentář", "Edit comment")}>{note}</p>}
      <small className="mute">{t("Pošle se agentovi s příští zprávou v chatu.", "Sent to the agent with your next chat message.")}</small>
    </div>
  );
}

/** The field of the topic editor. `topic` the draft, `onChange(image | null)`. */
export default function TopicImageField({ dir, topic, lang, onChange }) {
  const toast = useToast();
  const [prompt, setPrompt] = useState(null); // the prompt being edited before generating (null = closed)
  const [busy, setBusy] = useState(false);
  async function openGenerate() {
    try { setPrompt(await call("assets:topicPrompt", dir, topic.oid, lang)); } catch (e) { toast(e.message, { err: true }); }
  }
  async function generate() {
    setBusy(true);
    try { const r = await generateTopicPicture(dir, topic.oid, prompt, lang); onChange(r.path); setPrompt(null); toast(t("Obrázek je vygenerovaný. Uložte téma; do uuCourseKit se nahraje při publikaci.", "Picture generated. Save the topic; it is uploaded to uuCourseKit when you publish.")); }
    catch (e) { toast(e.message, { err: true, ms: 9000 }); } finally { setBusy(false); }
  }
  async function pick() {
    try { const r = await call("assets:pickTopicImage", dir); if (r) onChange(r.path); } catch (e) { toast(e.message, { err: true }); }
  }
  return (
    <div className="ef wide tp-field">
      <span className="ef-label">{t("Obrázek tématu", "Topic picture")}</span>
      <div className="tp-row">
        <div className="tp-box">
          <TopicThumb dir={dir} topic={topic} lang={lang} />
          {topic.image && <span className="ans-badge">{t("nový", "new")}</span>}
        </div>
        <div className="tp-side">
          <p className="mute">{topic.image ? t("Nový obrázek, nahraje se při publikaci.", "New picture, uploaded when you publish.") : topic.imageOid ? t("Obrázek, který je v uuCourseKit.", "The picture in uuCourseKit.") : t("Téma zatím nemá obrázek. Na dlaždici v kurzu se ukazuje obrázek tématu.", "The topic has no picture yet. The tile of the topic in the course shows it.")}</p>
          <div className="tp-tools">
            <button type="button" disabled={busy} onClick={prompt == null ? openGenerate : () => setPrompt(null)}><Ico name="sparkle" />{t("Vygenerovat", "Generate")}</button>
            <button type="button" disabled={busy} onClick={pick}><Ico name="upload" />{t("Vybrat soubor", "Choose file")}</button>
            {topic.image && !/-tile\.png$/.test(topic.image) && <button type="button" disabled={busy} title={t("Bílé pozadí zprůhlední a obrázek ořízne na kresbu ve tvaru dlaždice (176 × 96)", "Makes the white background transparent and cuts the picture to the drawing in the tile shape (176 × 96)")} onClick={async () => { setBusy(true); try { onChange(await call("assets:topicFit", dir, topic.image)); toast(t("Obrázek je upravený pro dlaždici. Uložte téma.", "The picture is fitted to the tile. Save the topic.")); } catch (e) { toast(e.message, { err: true }); } finally { setBusy(false); } }}><Ico name="crop" />{t("Průhledné pozadí a tvar dlaždice", "Transparent and tile-shaped")}</button>}
            {topic.image && <button type="button" className="quiet" disabled={busy} title={t("Vrátí obrázek, který je v uuCourseKit", "Goes back to the picture in uuCourseKit")} onClick={() => onChange(null)}>{t("Zahodit nový obrázek", "Discard the new picture")}</button>}
          </div>
          <PictureNote dir={dir} oid={topic.oid} name={lsiText(topic.name, lang)} />
        </div>
      </div>
      {prompt != null && (
        <div className="tp-gen">
          <label className="ef-label" htmlFor="tp-prompt">{t("Zadání obrázku (ve stylu kurzu podle pravidel; můžete upravit)", "Picture prompt (in the course style from the rules; you can edit it)")}</label>
          <textarea id="tp-prompt" className="field" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(); if (e.key === "Escape") setPrompt(null); }} />
          <div className="tp-tools">
            <span className="mute grow">{t("OpenAI, zapíná se v Nastavení → Generování obrázků. Stejné zadání se neplatí dvakrát.", "OpenAI, turned on in Settings → Picture generation. The same prompt is never paid twice.")}</span>
            <button type="button" onClick={() => setPrompt(null)} disabled={busy}>{t("Zrušit", "Cancel")}</button>
            <button type="button" className="primary" disabled={busy || !prompt.trim()} onClick={generate}>{busy ? t("Generuji…", "Generating…") : t("Vytvořit obrázek", "Create picture")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
