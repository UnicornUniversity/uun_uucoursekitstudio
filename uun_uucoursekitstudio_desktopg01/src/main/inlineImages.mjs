// Pictures inside uu5string texts (a card, a question, an answer, a description): Uu5ImagingBricks.Image as uuCourseKit puts it there.
// While the author works, its src is a picture of the course ("assets/…"); on publish the picture goes into the attachments (uuEbc) of the
// entity and src becomes the address uuCourseKit serves it at (<kind>/ebc/file/getDataByBidAndOid), as in the courses made in uuCourseKit.

/** The kinds whose texts can hold pictures: business bricks with their own uuEbc (the course settings have none of their own). */
export const IMAGE_KINDS = ["knowledgeCard", "question", "lesson", "topic", "block", "test"];

// src="assets/…" at any depth of escaping (a nested uu5String attribute escapes its quotes: src=\"assets/…\")
const LOCAL_SRC = /(src=\\*")(assets\/[\w.-]+)/g;

/** The pictures of the course ("assets/…") the uu5string texts of a value use as src of an image, each once. */
export function localImagesOf(value) {
  const out = new Set();
  for (const m of JSON.stringify(value ?? null).matchAll(/src=(?:\\)*"(assets\/[\w.-]+)/g)) out.add(m[1]);
  return [...out];
}

/** The value with src="assets/…" replaced by the addresses of `urls` ({ "assets/…": url }); paths not in it stay. */
export function withImageUrls(value, urls) {
  if (typeof value === "string") return value.replace(LOCAL_SRC, (m, pre, rel) => (urls[rel] ? `${pre}${urls[rel]}` : m));
  if (Array.isArray(value)) return value.map((x) => withImageUrls(x, urls));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, x]) => [k, withImageUrls(x, urls)]));
  return value;
}

/** The top-level fields of an entity whose texts hold a local picture. */
export const fieldsWithImages = (data) => Object.keys(data ?? {}).filter((k) => localImagesOf(data[k]).length);

/** The address of a file in the uuEbc of an entity (the src uuCourseKit writes into the uu5string). */
export const entityFileUrl = (baseUri, kind, { bid, oid, fileOid }, thumbnail = false) =>
  `${baseUri}/${kind}/ebc/file/${thumbnail ? "getThumbnailDataByBidAndOid" : "getDataByBidAndOid"}?bid=${bid}&oid=${oid}&uuEbcData.fileOid=${fileOid}`;
