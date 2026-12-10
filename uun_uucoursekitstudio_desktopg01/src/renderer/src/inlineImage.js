// Pictures inside uu5strings: the tag to insert (Uu5ImagingBricks.Image, as uuCourseKit writes it) and the src the preview can show.
// A new picture points to the course ("assets/…") until it is published; one in uuCourseKit points to the attachments of its entity
// (<kind>/ebc/file/getDataByBidAndOid), which needs the author's token: the preview shows both as blob URLs from the main process.
import { createContext, useContext } from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call } from "./api.js";

/** The folder of the open course (for the pictures of the previews). */
export const CourseDirContext = createContext(null);
export const useCourseDir = () => useContext(CourseDirContext);

const attr = (s) => String(s).replace(/"/g, "");
/** The image brick of a picture of the course (its size as uuCourseKit puts it into cards). */
export const imageTag = (rel, fileName) =>
  `<Uu5ImagingBricks.Image src="${attr(rel)}" fileName="${attr(fileName || rel.replace(/^assets\/[0-9a-f]{6}-/, ""))}" fit="contain" nestingLevel="box" margin="b" lightbox=false borderRadius="none" height="200px"/>`;

const SRC = /((?:src|thumbnailSrc)=\\*")([^"\\]+)/g;
const REMOTE = /\/(knowledgeCard|question|lesson|topic|block|test)\/ebc\/file\/get(?:Thumbnail)?DataByBidAndOid\?(.*)$/;

/** A data URL as a short blob URL (decoded here: the CSP does not let fetch() read data: URLs). */
function toBlobUrl(dataUrl) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(dataUrl));
  if (!m) return null;
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: m[1] || "application/octet-stream" }));
}

const cache = new Map(); // src → Promise<blob url | null>
function load(dir, src) {
  const key = `${dir}\n${src}`;
  if (!cache.has(key)) {
    let p = null;
    if (/^assets\/[\w.-]+$/.test(src)) p = call("assets:read", dir, src);
    else {
      const m = REMOTE.exec(src.replace(/&amp;/g, "&"));
      const q = m && new URLSearchParams(m[2]);
      if (m && q.get("oid") && q.get("uuEbcData.fileOid")) p = call("assets:remote", dir, m[1], q.get("oid"), q.get("uuEbcData.fileOid"));
    }
    cache.set(key, p ? p.then(toBlobUrl, () => null) : Promise.resolve(undefined));
  }
  return cache.get(key);
}

/**
 * For an editor: the text with the src of its loaded pictures replaced by what the window can show, and `restore(text)` that puts
 * the original src back into what the editor gives out (a picture not loaded yet keeps its src, so nothing is lost).
 */
export function useEditableImages(text) {
  const dir = useCourseDir();
  const srcs = useMemo(() => (dir && text && /Image/.test(text) ? [...new Set([...String(text).matchAll(SRC)].map((m) => m[2]))] : []), [dir, text]);
  const [urls, setUrls] = useState({});
  useEffect(() => {
    let live = true;
    for (const s of srcs) load(dir, s).then((u) => { if (live && u) setUrls((x) => (x[s] === u ? x : { ...x, [s]: u })); });
    return () => { live = false; };
  }, [dir, srcs.join("\n")]);
  const shown = useMemo(() => (!srcs.length ? text : String(text).replace(SRC, (m, pre, s) => (urls[s] ? `${pre}${urls[s]}` : m))), [text, urls, srcs.length]);
  const restore = (s) => {
    let out = s;
    for (const [src, url] of Object.entries(urls)) if (url) out = out.split(url).join(src);
    return out;
  };
  return { shown, restore };
}

/** The text with the src of its pictures replaced by what the window can show (loaded in the background; the text re-renders then). */
export function useShownImages(text) {
  const dir = useCourseDir();
  const srcs = useMemo(() => (dir && text && /Image/.test(text) ? [...new Set([...String(text).matchAll(SRC)].map((m) => m[2]))] : []), [dir, text]);
  const [urls, setUrls] = useState({});
  useEffect(() => {
    let live = true;
    for (const s of srcs) load(dir, s).then((u) => { if (live && u !== undefined) setUrls((x) => (x[s] === u ? x : { ...x, [s]: u })); });
    return () => { live = false; };
  }, [dir, srcs.join("\n")]);
  return useMemo(() => (!srcs.length ? text : String(text).replace(SRC, (m, pre, s) => (s in urls ? `${pre}${urls[s] ?? ""}` : /^assets\//.test(s) ? `${pre}` : m))), [text, urls, srcs.length]);
}

