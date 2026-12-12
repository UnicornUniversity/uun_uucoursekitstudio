// The tab Graphics: the background of the course (CourseBackground.jsx) and what pictures the course has and needs — the pictures of the topics (generate the missing ones in the style of the
// course, one by one or all at once, or ask the agent), the style the pictures follow (rules about pictures), and the questions with
// pictures as answers (T04 / T05) that miss some.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "./ui.jsx";
import { t, plural } from "./i18n.js";
import { TopicThumb, generateTopicPicture, PictureNote } from "./TopicImage.jsx";
import BackgroundCard from "./CourseBackground.jsx";
import LogoCard from "./LogoCard.jsx";

export default function GraphicsView({ dir, tree, lang, revision, onOpen, onOpenItem, onAsk, onChanged, onRules, kit, courseName }) {
  const toast = useToast();
  const [style, setStyle] = useState(null); // the rules about pictures
  const [busy, setBusy] = useState(null); // { done, total } of generating
  const [wish, setWish] = useState(null); // { oid, text }: what the author wants in the picture of one topic, before generating
  const [questions, setQuestions] = useState(null); // T04 / T05 with answers without a picture: [{ key, lessonOid, name, missing, total }]
  const topics = tree.blocks.flatMap((b) => b.topics.map((tp) => ({ ...tp, block: b })));
  const missing = topics.filter((tp) => !tp.image && !tp.imageOid);
  const untidy = topics.filter((tp) => tp.image && !/-tile\.png$/.test(tp.image)); // new pictures not fitted to the tile yet (made before)
  async function tidy() {
    setBusy({ done: 0, total: untidy.length });
    let n = 0;
    try { for (const tp of untidy) { await call("assets:topicTidy", dir, tp.oid); setBusy({ done: ++n, total: untidy.length }); } toast(t(`Upraveno ${n} obrázků: průhledné pozadí, tvar dlaždice.`, `Fitted ${n} pictures: transparent background, tile shape.`)); }
    catch (e) { toast(e.message, { err: true, ms: 8000 }); }
    finally { setBusy(null); onChanged?.(); }
  }

  useEffect(() => { call("assets:styleRules", dir).then(setStyle, () => setStyle([])); }, [dir, revision]);
  useEffect(() => {
    let live = true;
    (async () => {
      const out = [];
      for (const b of tree.blocks) for (const tp of b.topics) for (const l of tp.lessons) for (const it of l.items ?? []) {
        if (it.type !== "question" || !["T04", "T05"].includes(it.qtype)) continue;
        const q = await call("course:entity", dir, `question/${it.oid}`).catch(() => null);
        const al = q?.answerList ?? [];
        const miss = al.filter((a) => !Object.values(a?.imageFile ?? {}).some(Boolean) && !Object.values(a?.imageOid ?? {}).some(Boolean)).length;
        out.push({ key: `question/${it.oid}`, lessonOid: l.oid, lesson: l.name, name: it.name, type: it.qtype, missing: miss, total: al.length });
      }
      if (live) setQuestions(out);
    })();
    return () => { live = false; };
  }, [dir, revision]);

  /** Generates and saves the picture of each topic of `list` in turn (stops on the first error, e.g. picture generation off). */
  async function generate(list, extra = "") {
    setBusy({ done: 0, total: list.length });
    let n = 0;
    try {
      for (const tp of list) {
        const r = await generateTopicPicture(dir, tp.oid, null, lang, extra);
        await call("assets:topicSet", dir, tp.oid, r.path); // only the picture changes, nothing else of the topic
        setBusy({ done: ++n, total: list.length });
        onChanged?.();
      }
      toast(t(`Vygenerováno ${n} ${n === 1 ? "obrázek" : n < 5 ? "obrázky" : "obrázků"}; do uuCourseKit se nahrají při publikaci.`, `Generated ${n} picture${n === 1 ? "" : "s"}; uploaded to uuCourseKit when you publish.`));
    } catch (e) { toast(e.message, { err: true, ms: 9000 }); onChanged?.(); }
    finally { setBusy(null); }
  }

  const qMissing = (questions ?? []).filter((q) => q.missing > 0);
  return (
    <div className="graphics-view">
      <LogoCard dir={dir} lang={lang} kit={kit} courseName={courseName} onAsk={onAsk} />
      <BackgroundCard dir={dir} lang={lang} revision={revision} onChanged={onChanged} onRules={onRules} onAsk={onAsk} />
      <div className="cv-card gv-style">
        <div className="gv-head"><b>{t("Styl obrázků kurzu", "Picture style of the course")}</b><button type="button" onClick={onRules}>{t("Upravit v pravidlech", "Edit in the rules")}</button></div>
        {style == null ? <p className="mute">{t("Načítám…", "Loading…")}</p>
          : style.length ? <ul>{style.map((s, i) => <li key={i}>{s}</li>)}</ul>
          : (
            <div className="gv-nostyle">
              <p className="mute">{t("Kurz nemá pravidlo o stylu obrázků, generuje se ve výchozím stylu (čistá plochá ilustrace, jemné barvy, světlé pozadí, bez textu). Pro jednotný vzhled doplňte pravidla do oddílu „Grafika“, nebo nechte styl navrhnout agenta.", "The course has no rule about the picture style; pictures use the default style (clean flat illustration, soft colours, light background, no text). For a consistent look add rules to the section “Grafika”, or let the agent propose a style.")}</p>
              {onAsk && <button type="button" onClick={() => onAsk(t("Navrhni jednotný styl obrázků témat pro tento kurz (cílová skupina, obsah) v několika krátkých pravidlech. Po mém souhlasu je zapiš do pravidel kurzu do oddílu Grafika.", "Propose a consistent picture style for the topics of this course (audience, content) as a few short rules. Once I agree, record them in the course rules in the section Grafika."))}>{t("Navrhnout styl s agentem", "Propose a style with the agent")}</button>}
            </div>
          )}
      </div>

      <div className="gv-bar">
        <b>{t("Obrázky témat", "Topic pictures")}</b>
        <span className="mute">{t(`${topics.length - missing.length} z ${topics.length} má obrázek`, `${topics.length - missing.length} of ${topics.length} have a picture`)}</span>
        <span className="grow" />
        {busy?.total ? <span className="gv-prog"><span className="st run" />{t(`Pracuji ${Math.min(busy.done + 1, busy.total)}/${busy.total}…`, `Working ${Math.min(busy.done + 1, busy.total)}/${busy.total}…`)}</span> : null}
        {untidy.length > 0 && <button type="button" disabled={Boolean(busy)} onClick={tidy} title={t("Bílé pozadí zprůhlední a obrázky ořízne na kresbu ve tvaru dlaždice (176 × 96); nic se znovu negeneruje", "Makes the white background transparent and cuts the pictures to the drawing in the tile shape (176 × 96); nothing is generated again")}>{t(`Průhledné pozadí a tvar dlaždice (${untidy.length})`, `Transparent and tile-shaped (${untidy.length})`)}</button>}
        {onAsk && <button type="button" disabled={Boolean(busy) || !missing.length} onClick={() => onAsk(t("Vygeneruj obrázky všem tématům, která obrázek nemají (topic_image_generate), ve stylu kurzu.", "Generate pictures for all topics without one (topic_image_generate), in the course style."))}>{t("Požádat agenta", "Ask the agent")}</button>}
        <button type="button" className="primary" disabled={Boolean(busy) || !missing.length} onClick={() => generate(missing)} title={t("Každé téma jeden obrázek přes OpenAI (zapíná se v Nastavení)", "One picture per topic with OpenAI (turned on in Settings)")}><Ico name="sparkle" />{t(`Vygenerovat chybějící (${missing.length})`, `Generate missing (${missing.length})`)}</button>
      </div>

      <div className="gv-grid">
        {topics.map((tp) => (
          <div key={tp.oid} className={`gv-tile${!tp.image && !tp.imageOid ? " missing" : ""}`}>
            <button type="button" className="gv-pic" onClick={() => onOpen(`topic/${tp.oid}`)} title={t("Otevřít téma", "Open the topic")}>
              <TopicThumb dir={dir} topic={tp} lang={lang} />
              {tp.image && <span className="ans-badge">{t("nový", "new")}</span>}
            </button>
            <div className="gv-name"><b>{lsiText(tp.name, lang) || t("(bez názvu)", "(untitled)")}</b><small className="mute">{lsiText(tp.block.name, lang)}</small></div>
            {wish?.oid === tp.oid ? (
              <div className="gv-wish">
                <textarea className="field" autoFocus rows={3} value={wish.text} placeholder={t("Co má být na obrázku jinak? (nepovinné)", "What should the picture show differently? (optional)")} title={t("Např. „méně ikon, víc krajiny, anténa na kopci“", "E.g. “fewer icons, more landscape, an antenna on a hill”")}
                  onChange={(e) => setWish({ ...wish, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Escape") setWish(null); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { setWish(null); generate([tp], wish.text); } }} />
                <div className="gv-acts">
                  <button type="button" onClick={() => setWish(null)}>{t("Zrušit", "Cancel")}</button>
                  {onAsk && <button type="button" disabled={!wish.text.trim()} title={t("Poslat přání agentovi do chatu; obrázek vygeneruje on", "Send the wish to the agent in the chat; it generates the picture")} onClick={() => { onAsk(t(`Přegeneruj obrázek tématu „${lsiText(tp.name, lang)}“ (topic/${tp.oid}) nástrojem topic_image_generate. Moje přání: ${wish.text.trim()}`, `Regenerate the picture of the topic “${lsiText(tp.name, lang)}” (topic/${tp.oid}) with topic_image_generate. My wish: ${wish.text.trim()}`)); setWish(null); }}>{t("Agentovi", "To the agent")}</button>}
                  <button type="button" className="primary" onClick={() => { const x = wish.text; setWish(null); generate([tp], x); }}>{t("Vygenerovat", "Generate")}</button>
                </div>
              </div>
            ) : (
              <div className="gv-acts">
                <button type="button" disabled={Boolean(busy)} onClick={() => setWish({ oid: tp.oid, text: "" })}><Ico name="sparkle" />{tp.image || tp.imageOid ? t("Přegenerovat", "Regenerate") : t("Vygenerovat", "Generate")}</button>
                <button type="button" className="icon" title={t("Upravit zadání a obrázek v editoru tématu", "Edit the prompt and picture in the topic editor")} aria-label={t("Otevřít téma", "Open the topic")} onClick={() => onOpen(`topic/${tp.oid}`)}><Ico name="open" /></button>
              </div>
            )}
            <PictureNote dir={dir} oid={tp.oid} name={lsiText(tp.name, lang)} />
          </div>
        ))}
      </div>

      <div className="gv-bar">
        <b>{t("Obrázky v otázkách", "Pictures in questions")}</b>
        <span className="mute">{questions == null ? t("Načítám…", "Loading…") : questions.length ? t(`${plural(questions.length, ["otázka", "otázky", "otázek"], ["question", "questions"])} s obrázky jako odpověďmi (T04, T05)`, `${plural(questions.length, ["otázka", "otázky", "otázek"], ["question", "questions"])} with pictures as answers (T04, T05)`) : t("Kurz nemá otázky s obrázky jako odpověďmi (T04, T05).", "The course has no questions with pictures as answers (T04, T05).")}</span>
      </div>
      {qMissing.length > 0 && (
        <div className="gv-qs">
          {qMissing.map((q) => (
            <button key={q.key} type="button" className="gv-q" onClick={() => onOpenItem(q.lessonOid, q.key)}>
              <span className={`ct-kind question`}>{q.type}</span>
              <span className="gv-qn">{lsiText(q.name, lang) || t("(bez názvu)", "(untitled)")}<small className="mute"> · {lsiText(q.lesson, lang)}</small></span>
              <span className="gv-miss">{t(`chybí ${q.missing} z ${q.total}`, `${q.missing} of ${q.total} missing`)}</span>
            </button>
          ))}
        </div>
      )}
      {questions?.length > 0 && !qMissing.length && <p className="mute">{t("Všechny odpovědi otázek T04 a T05 mají obrázek.", "All answers of T04 and T05 questions have a picture.")}</p>}
    </div>
  );
}
