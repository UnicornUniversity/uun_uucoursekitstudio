// The Check tab: the fact review of the course (findings with proposed fixes the author accepts or rejects), the test with a persona
// (blind answers before and after studying, level and difficulty, a simulation of the tests) and the coverage of lessons by tests.
// The runs go lesson by lesson in the background (auditRunner.mjs); the course changes only when the author accepts a proposal.
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, Confirm, Dialog, useToast, NoAgentNote, MoreMenu } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import CoverageMatrix from "./CoverageMatrix.jsx";

import { CAT, ORIGIN, SEV, STATUS, findingText, findingLabel } from "./reviewText.js";
import ReviewReport, { Comments, ProposalEditor } from "./ReviewReport.jsx";
import { FIELD, fieldList, plain, Answers, Diff, QTYPE } from "./ChangeDiff.jsx";
import { QuestionPreview, StudentCard } from "./ItemPreview.jsx";
import { initialModel, useDefaultModel } from "@uun/uustudio-ui/defaultModel.js";
/** What the agent is doing, in words (never the names of its tools). */
const STEP = {
  lesson_get: t("čte lekci", "reading the lesson"), entity_get: t("čte položku", "reading an item"), course_outline: t("čte strukturu kurzu", "reading the course structure"),
  sources_list: t("prohlíží studijní materiály", "looking at the study materials"), source_read: t("čte studijní materiál", "reading a study material"), sources_search: t("hledá ve studijních materiálech", "searching the study materials"),
  WebSearch: t("ověřuje na webu", "checking on the web"), WebFetch: t("čte zdroj na webu", "reading a web source"),
  audit_finding_add: t("zapisuje nález", "recording a finding"), audit_lesson_done: t("dokončuje lekci", "finishing the lesson"),
  persona_answer: t("persona odpovídá", "the persona is answering"), difficulty_rate: t("hodnotí obtížnost", "rating the difficulty"),
};
const stepText = (tool) => STEP[tool] ?? (/^ToolSearch$/.test(tool) ? t("připravuje se", "getting ready") : t("pracuje", "working"));
const BLOOM = ["remember", "understand", "apply", "analyze", "evaluate", "create"];
const BLOOM_CS = { remember: t("zapamatovat", "remember"), understand: t("porozumět", "understand"), apply: t("aplikovat", "apply"), analyze: t("analyzovat", "analyze"), evaluate: t("hodnotit", "evaluate"), create: t("tvořit", "create") };

/** What accepting does, in one sentence, then the new card and the changed fields (old struck through, new in green). */
function Proposal({ finding, entity, lang, name, lessonName, onAccept }) {
  const f = finding;
  if (!f.proposal && !f.newCard) return null;
  if (f.proposal && f.newCard && onAccept) return <ProposalChoice f={f} entity={entity} lang={lang} name={name} lessonName={lessonName} onAccept={onAccept} />;
  const what = name?.type ? t(`otázka „${lsiText(name?.name, lang)}“`, `the question “${lsiText(name?.name, lang)}”`) : t(`kartička „${lsiText(name?.name, lang)}“`, `the card “${lsiText(name?.name, lang)}”`);
  const effect = [
    f.newCard && t(`do lekce „${lessonName(f.newCard.lessonOid)}“ přibude nová kartička „${f.newCard.name}“ (před ${name?.type ? "otázku" : "položku"})`, `a new card “${f.newCard.name}” is added to the lesson “${lessonName(f.newCard.lessonOid)}” (before the ${name?.type ? "question" : "item"})`),
    f.proposal && t(`upraví se ${what}: ${fieldList(Object.keys(f.proposal), !name?.type)}`, `${what} is changed: ${fieldList(Object.keys(f.proposal), !name?.type)}`),
  ].filter(Boolean).join(t(" a ", " and "));
  return (
    <>
      <div className="au-effect"><Ico name="check" /><span>{t("Po přijetí: ", "On accepting: ")}{effect}.</span></div>
      {f.newCard && (
        <div className="au-card">
          <div className="au-ctag">{t("Nová kartička", "New card")}</div>
          <b>{f.newCard.name}</b>
          <div className="au-cside"><span className="au-dk">{t("líc", "front")}</span><span>{plain(f.newCard.task, lang)}</span></div>
          <div className="au-cside"><span className="au-dk">{t("rub", "back")}</span><span>{plain(f.newCard.solution, lang)}</span></div>
        </div>
      )}
      {f.proposal && <Diff proposal={f.proposal} entity={entity} lang={lang} />}
    </>
  );
}

function CardPreview({ card }) {
  return (
    <div className="au-card">
      <div className="au-ctag">{t("Nová kartička", "New card")}</div>
      <b>{card.name}</b>
      <div className="au-cside"><span className="au-dk">{t("líc", "front")}</span><span>{plain(card.task, "cs")}</span></div>
      <div className="au-cside"><span className="au-dk">{t("rub", "back")}</span><span>{plain(card.solution, "cs")}</span></div>
    </div>
  );
}

/** Two ways to fix one problem: add a card (the question stays) or change the item. Each option has its own button; both can be taken. */
function ProposalChoice({ f, entity, lang, name, lessonName, onAccept }) {
  const old = f.agentNote === "noFix"; // shown only on request after the agent did not confirm the problem
  const isQ = Boolean(name?.type);
  return (
    <div className="au-opts">
      <div className="au-optsh">{old ? t("Původní revize navrhla dvě možnosti – agent je při novém ověření nepotvrdil:", "The original review proposed two options – the agent did not confirm them when re-checking:") : t("Agent navrhuje dvě možnosti – vyberte jednu (nebo obě):", "The agent proposes two options – pick one (or both):")}</div>
      <div className="au-opt">
        <div className="au-opth"><span className="au-optn">1</span><b>{t("Přidat kartičku, otázka zůstane", "Add a card, keep the question")}</b><span className="mute">{t(`do lekce „${lessonName(f.newCard.lessonOid)}“, před ${isQ ? "otázku" : "položku"}`, `to “${lessonName(f.newCard.lessonOid)}”, before the ${isQ ? "question" : "item"}`)}</span></div>
        <CardPreview card={f.newCard} />
        <div><button type="button" className="primary" onClick={() => onAccept(f, "newCard")}><Ico name="plus" />{t("Přidat tuto kartičku", "Add this card")}</button></div>
      </div>
      <div className="au-opt">
        <div className="au-opth"><span className="au-optn">2</span><b>{isQ ? t("Upravit otázku", "Change the question") : t("Upravit kartičku", "Change the card")}</b><span className="mute">{fieldList(Object.keys(f.proposal), !isQ)}</span></div>
        <Diff proposal={f.proposal} entity={entity} lang={lang} />
        <div><button type="button" className="primary" onClick={() => onAccept(f, "proposal")}><Ico name="check" />{isQ ? t("Upravit otázku takto", "Change the question like this") : t("Upravit kartičku takto", "Change the card like this")}</button></div>
      </div>
      <div className="au-optsf"><button type="button" className="link" onClick={() => onAccept(f, "all")}>{t("Provést obojí", "Do both")}</button></div>
    </div>
  );
}

/** How a finding was settled: accepted (when, what changed), not a problem (when), replaced by a newer proposal. */
function Resolution({ f, names, lang, onOpen, byId, onShow }) {
  const when = (ts) => (ts ? new Date(ts).toLocaleString() : "");
  if (f.status === "accepted") {
    const r = f.result ?? {};
    return (
      <div className="au-res ok"><Ico name="check" /><span>{t(`Přijato ${when(f.acceptedAt)}`, `Accepted ${when(f.acceptedAt)}`)}
        {r.createdCard && <> · {t("přidána kartička", "card added")} <button type="button" className="link" onClick={() => onOpen({ key: r.createdCard, lessonOid: r.lessonOid })}>{t("zobrazit", "show")}</button></>}
        {r.updated && <> · {t("upraveno", "changed")}: {(r.fields ?? []).join(", ")} <button type="button" className="link" onClick={() => onOpen({ key: r.updated })}>{t("zobrazit", "show")}</button></>}
      </span></div>
    );
  }
  if (f.status === "rejected") return <div className="au-res"><span>{t(`Označeno „Není to chyba“${f.rejectedAt ? ` ${when(f.rejectedAt)}` : ""}.`, `Marked “Not a problem”${f.rejectedAt ? ` ${when(f.rejectedAt)}` : ""}.`)}</span></div>;
  if (f.status === "gone") return <div className="au-res"><span>{t("Položka už v kurzu není (byla odebrána) – nález se uzavřel sám.", "The item is no longer in the course (it was removed) – the finding closed itself.")}</span></div>;
  if (f.status === "cleared") return <div className="au-res"><span>{t(`Položka se po nálezu změnila a nová revize${f.clearedAt ? ` (${when(f.clearedAt)})` : ""} problém už nenašla – nález se uzavřel sám.`, `The item changed after the finding and a new review${f.clearedAt ? ` (${when(f.clearedAt)})` : ""} no longer found the problem – the finding closed itself.`)}</span></div>;
  if (f.status === "retired") return <div className="au-res"><span>{t("Uzavřeno jako zastaralé: první verze kontrolního běhu brala za uhodnutelnou i odpověď odvozenou úvahou. Nový test personou hlásí jen vodítka ve formulaci.", "Closed as outdated: the first version of the control run counted answers worked out by reasoning as guessable too. A new persona test reports only clues in the wording.")}</span></div>;
  if (f.status === "replaced") {
    // the proposal that took its place, often of another kind of problem (a weak distractor for a guessable question): name it and lead to it
    const by = (f.replacedBy ?? []).map((id) => byId?.[id]).filter(Boolean);
    if (!by.length) return <div className="au-res"><span>{t("Nahrazeno novějším návrhem opravy.", "Replaced by a newer proposed fix.")}</span></div>;
    return (
      <div className="au-res au-repl">
        <span>{t(by.length > 1 ? "Nahrazeno návrhy opravy:" : "Nahrazeno návrhem opravy:", by.length > 1 ? "Replaced by proposed fixes:" : "Replaced by a proposed fix:")}</span>
        {by.map((x) => (
          <span key={x.id} className="au-repl-i">
            <b>{CAT[x.category] ?? x.category}</b>{names?.[x.key] && x.key !== f.key ? ` · ${lsiText(names[x.key].name, lang)}` : ""} – {STATUS[x.status] ?? x.status}
            {onShow && <button type="button" className="link" onClick={() => onShow(x)}>{x.status === "open" || x.status === "stale" ? t("Zobrazit návrh", "Show the proposal") : t("Zobrazit", "Show")}</button>}
          </span>
        ))}
      </div>
    );
  }
  return null;
}

export function FindingCard({ f, name, names, entity, lang, lessonName, onAccept, onStatus, onOpen, onAsk, loadEntity, onRemove, onSuggest, busy, fresh, fixing, focus, dir, onChanged, selected, onSelect, byId, from, onShow }) {
  const [editing, setEditing] = useState(false);
  const [peek, setPeek] = useState(false); // the whole item as the student sees it
  const [commenting, setCommenting] = useState(false); // the comment field shows only when asked for
  const [open, setOpen] = useState(Boolean(fresh));
  useEffect(() => { if (fresh) setOpen(true); }, [fresh]); // a proposal that has just arrived opens by itself
  const box = useRef(null);
  // the next finding after one was resolved: it opens and comes into view, so the author goes on without looking for it
  // its lesson heading comes along when it is the first finding of the lesson, and the tabs stuck at the top do not cover it
  useEffect(() => {
    if (!focus) return;
    setOpen(true);
    const id = setTimeout(() => {
      const el = box.current;
      let head = el;
      if (el?.previousElementSibling?.classList.contains("au-gh")) head = el.previousElementSibling;
      // in the report (Kontrola): the first finding of a lesson brings its lesson row, and the block title when the lesson opens the block
      else if (el && !el.previousElementSibling?.classList.contains("au-f") && el.closest(".rr-l")) {
        head = el.closest(".rr-l");
        if (head.previousElementSibling?.classList.contains("rr-bh")) head = head.previousElementSibling;
      }
      if (!head) return;
      head.style.scrollMarginTop = `${(document.querySelector(".cv-tabsbar")?.offsetHeight ?? 0) + 12}px`;
      head.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 60);
    return () => clearTimeout(id);
  }, [focus]);
  useEffect(() => { if (open && !entity && f.status !== "gone") loadEntity?.(f.key); }, [open]);
  // the agent re-checked the finding and did not confirm it: the proposal from the earlier review no longer stands – it stays behind a link
  const noFix = f.agentNote === "noFix";
  const [showOld, setShowOld] = useState(false);
  const hasOld = Boolean(f.proposal || f.newCard);
  const hasFix = hasOld && (!noFix || showOld);
  // a card of the lesson was fixed since: the finding may be solved – the one leading action is to have the agent check it again
  const unsure = Boolean(f.cardFixed) && f.agentNote !== "noFix";
  const canCheck = f.code !== "duplicate" && onSuggest && f.agentNote !== "noFix";
  return (
    <div ref={box} className={`au-f sev-${f.severity} st-${f.status}${fresh ? " fresh" : ""}`}>
      {onSelect && <input type="checkbox" className="au-sel" checked={Boolean(selected)} onChange={(e) => onSelect(f, e.target.checked)} aria-label={t("Vybrat nález", "Select the finding")} />}
      <button type="button" className="au-fh" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Ico name={open ? "chevD" : "chevR"} />
        <span className={`au-sev ${f.severity}`}>{SEV[f.severity]}</span>
        <span className="au-cat" title={ORIGIN[f.origin]}>{CAT[f.category] ?? f.category}</span>
        <span className="au-name">{name?.type ? <span className="ct-kind question" title={t("Otázka", "Question")}>{name.type}</span> : name ? <span className="ct-kind knowledgeCard" title={t("Znalostní kartička", "Knowledge card")}>{"KC"}</span> : null}{name?.hidden && <Ico name="hidden" />}{lsiText(name?.name, lang) || f.key}</span>
        <span className="grow" />
        {f.comments?.length > 0 && <span className="au-ncom" title={t("Komentáře", "Comments")}>💬 {f.comments.length}</span>}
        {/* one state at most, the most pressing one: preparing a fix, a new proposal, resolved, maybe solved, a fix waiting */}
        {fixing ? <span className="au-fixing"><span className="au-spin" aria-hidden="true" />{t("připravuji opravu…", "preparing a fix…")}</span>
          : fresh ? <span className="au-freshtag">{t("nový návrh", "new proposal")}</span>
          : f.status !== "open" ? <span className={`au-status ${f.status}`}>{STATUS[f.status]}{f.statusBy?.name && (f.status === "accepted" || f.status === "rejected") ? ` · ${f.statusBy.name}` : ""}</span>
          : f.cardFixed ? <span className="au-status" title={t("Kartička lekce byla mezitím upravena", "A card of the lesson was fixed since")}>{t("možná vyřešeno", "maybe solved")}</span>
          : hasOld && !noFix ? <span className="au-has">{f.newCard && !f.proposal ? t("návrh: nová kartička", "proposal: new card") : t("návrh opravy", "fix proposed")}</span> : null}
      </button>
      {open && (
        <div className="au-fb">
          <div className="au-claim">{f.claim}</div>
          {f.explanation && <div className="au-expl">{f.explanation}</div>}
          {f.sources?.length > 0 && <div className="au-src">{f.sources.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a>)}</div>}
          {f.status !== "gone" && (entity !== undefined || loadEntity) ? (
            // the item itself, as one quiet row with the beginning of its text: a click unfolds it as the student sees it
            <div className={`au-item${peek ? " open" : ""}`}>
              <button type="button" className="au-itemh" onClick={() => { if (!entity) loadEntity?.(f.key); setPeek(!peek); }} aria-expanded={peek} title={peek ? t("Sbalit", "Collapse") : name?.type ? t("Zobrazit otázku tak, jak ji vidí student", "Show the question as the student sees it") : t("Zobrazit kartičku tak, jak ji vidí student", "Show the card as the student sees it")}>
                {name?.type ? <span className="ct-kind question">{name.type}</span> : <span className="ct-kind knowledgeCard">{"KC"}</span>}
                {peek
                  ? <span className="au-itemx kind">{name?.type ? QTYPE[name.type] ?? t("Otázka", "Question") : t("Znalostní kartička", "Knowledge card")}{t(" · jak ji vidí student", " · as the student sees it")}</span>
                  : <span className="au-itemx">{entity ? plain(entity.task ?? entity.name, lang) : lsiText(name?.name, lang) || f.key}</span>}
                <span className="au-itemt">{peek ? t("Sbalit", "Collapse") : t("Zobrazit", "Show")}<Ico name={peek ? "chevU" : "chevD"} /></span>
              </button>
              {peek && (entity
                ? <div className="ip-body uu5-content au-peek" key={`${f.key}#${lang}`}>{name?.type ? <QuestionPreview q={{ ...entity, oid: f.key.split("/")[1] }} dir={dir} lang={lang} reveal /> : <StudentCard card={entity} lang={lang} />}</div>
                : <p className="mute au-peek">{t("Načítám…", "Loading…")}</p>)}
            </div>
          ) : null}
          {f.cardFixed && f.agentNote !== "noFix" && (
            <div className="au-agentsays">
              <b>{t("Nález už možná neplatí", "The finding may be solved already")}</b>
              <span>{t(`Ve stejné lekci jste mezitím přijali opravu kartičky „${lsiText(f.cardFixed.name, lang)}“.`, `In the same lesson you have since accepted a fix of the card “${lsiText(f.cardFixed.name, lang)}”.`)}{canCheck ? t(" „Ověřit znovu“ nechá agenta posoudit, jestli nález stále platí.", " “Check again” lets the agent judge whether the finding still holds.") : t(" Pokud ji teď kryje, nález uzavřete.", " If it covers it now, close the finding.")}</span>
              {canCheck && <button type="button" className="primary au-recheck" disabled={busy || fixing} onClick={() => onSuggest(f)} title={t("Agent znovu posoudí jen tuto položku: nález buď uzavře, nebo připraví aktuální opravu", "The agent re-checks only this item: it either closes the finding or prepares a current fix")}><Ico name="shield" />{t("Ověřit znovu", "Check again")}</button>}
            </div>
          )}
          {f.agentNote === "noFix" && (
            <div className="au-agentsays">
              <b>{t("Agent při navrhování opravy problém nepotvrdil", "When asked for a fix, the agent did not confirm the problem")}</b>
              <span>{f.agentReason || t("Zdůvodnění neuvedl. Nejčastěji je problém mezitím vyřešený jinou opravou (např. doplněnou kartičkou).", "No reason given. Most often the problem was solved meanwhile by another fix (e.g. a completed card).")}</span>
              {hasOld && (f.status === "open" || f.status === "stale") && <button type="button" className="link" onClick={() => setShowOld(!showOld)} aria-expanded={showOld}>{showOld ? t("Skrýt původní návrh opravy", "Hide the original proposed fix") : t("Přesto zobrazit původní návrh opravy z revize", "Show the original proposed fix from the review anyway")}</button>}
            </div>
          )}
          {from?.length > 0 && <div className="mute au-from">{t("Návrh opravy k nálezu", "Proposed fix for the finding")} {from.map((x, i) => <React.Fragment key={x.id}>{i ? ", " : ""}<b>{CAT[x.category] ?? x.category}</b>{onShow && <> (<button type="button" className="link" onClick={() => onShow(x)}>{t("zobrazit", "show")}</button>)</>}</React.Fragment>)}.</div>}
          {f.data?.otherKey && names?.[f.data.otherKey] && (
            <div className="au-other">{t("Shoduje se s otázkou", "Same as the question")} <button type="button" className="link" onClick={() => onOpen({ key: f.data.otherKey })}>„{lsiText(names[f.data.otherKey].name, lang)}“</button>{f.data.sameAnswers ? t(" – i odpovědi jsou stejné, jednu z nich můžete odebrat.", " – the answers are the same too; you can remove one of them.") : t(" – odpovědi se liší, zvažte jinou formulaci.", " – the answers differ; consider rewording.")}</div>
          )}
          {editing ? <ProposalEditor dir={dir} f={f} entity={entity} lang={lang} onDone={(saved) => { setEditing(false); if (saved) onChanged?.(); }} />
            : f.status === "open" || f.status === "stale" ? <>{f.editedAt && <div className="mute au-edited">{t(`Návrh upravil(a) ${f.editedBy?.name || "autor"} ${new Date(f.editedAt).toLocaleString()}.`, `Proposal edited by ${f.editedBy?.name || "an author"} ${new Date(f.editedAt).toLocaleString()}.`)}</div>}{(!noFix || showOld) && <Proposal finding={f} entity={entity} lang={lang} name={name} lessonName={lessonName} onAccept={onAccept} />}</> : <Resolution f={f} names={names} lang={lang} byId={byId} onShow={onShow} onOpen={onOpen} />}
          {(f.status === "open" || f.status === "stale") && (
            <div className="au-act" title={fixing ? t("Agent právě připravuje opravu – počkejte, až skončí", "The agent is preparing a fix – wait until it finishes") : undefined}>
              {hasFix && !(f.proposal && f.newCard) && <button type="button" className={(unsure && canCheck) || noFix ? "" : "primary"} disabled={fixing} onClick={() => onAccept(f)} title={f.status === "stale" ? t("Položka se od revize změnila – návrh přepíše uvedená pole", "The item changed since the review – the proposal overwrites the fields shown") : t("Zapíše navrženou opravu do kurzu (vrátit lze ⌘Z)", "Writes the proposed fix into the course (undo with ⌘Z)")}><Ico name="check" />{t("Přijmout opravu", "Accept fix")}</button>}
              {f.code === "duplicate" && onRemove && <button type="button" className={f.data?.sameAnswers ? "primary" : ""} disabled={fixing} onClick={() => onRemove(f)} title={t("Odebere tuto otázku z lekce; když ji nepoužívá jiná lekce, smaže se (vrátit lze ⌘Z)", "Removes this question from its lesson; deleted when no other lesson uses it (undo with ⌘Z)")}><Ico name="trash" />{t("Odebrat tuto otázku", "Remove this question")}</button>}
              {canCheck && !hasFix && !unsure && <button type="button" className="primary" disabled={busy || fixing} onClick={() => onSuggest(f)} title={t("Agent projde jen tuto položku a připraví opravu, kterou pak přijmete nebo zamítnete", "The agent checks only this item and prepares a fix you then accept or reject")}><Ico name="shield" />{t("Navrhnout opravu", "Propose a fix")}</button>}
              {/* the rest of what can be done with the finding: in one menu, so the row keeps one leading action and the closing one */}
              <MoreMenu disabled={fixing} items={[
                hasFix && !editing && dir && f.origin !== "auto" && { label: t("Upravit návrh", "Edit proposal"), hint: t("Upravit text navržené opravy před přijetím", "Edit the text of the proposed fix before accepting it"), onClick: () => { if (!entity) loadEntity(f.key); setEditing(true); } },
                { label: t("Upravit ručně", "Edit by hand"), hint: t("Otevře položku v editoru", "Opens the item in the editor"), onClick: () => onOpen(f) },
                onAsk && { label: t("Probrat s agentem", "Discuss with the agent"), hint: t("Připojí nález ke zprávě v chatu", "Attaches the finding to a chat message"), onClick: () => onAsk(f) },
                dir && !commenting && { label: t("Komentovat", "Comment"), hint: t("Komentář pro ostatní autory", "A comment for the other authors"), onClick: () => setCommenting(true) },
              ]} />
              <span className="au-actr">
              <button type="button" className={f.agentNote === "noFix" ? "primary" : f.cardFixed ? "" : "quiet"} disabled={fixing} onClick={() => onStatus(f, "rejected")} title={t("Nález zmizí ze seznamu otevřených (najdete ho ve filtru Zamítnuto)", "The finding leaves the open list (find it under Rejected)")}>{f.agentNote === "noFix" ? t("Souhlasím, uzavřít", "Agree, close it") : f.cardFixed ? t("Už vyřešeno, uzavřít", "Solved, close it") : t("Není to chyba", "Not a problem")}</button>
              </span>
            </div>
          )}
          {(f.status === "rejected" || f.status === "cleared") && <div className="au-act"><button type="button" onClick={() => onStatus(f, "open")}>{t("Znovu otevřít", "Reopen")}</button></div>}
          {dir && (commenting || f.comments?.length > 0) && <Comments dir={dir} f={f} onChanged={onChanged} composing={commenting} onCompose={setCommenting} />}
        </div>
      )}
    </div>
  );
}

export function ModelSelect({ value, onChange, agents, label }) {
  // the models of the agents found on this computer (before the list arrives, the usual Claude models)
  const claude = agents ? agents.find((a) => a.provider === "claude")?.models ?? [] : [{ id: "", label: "Default" }, { id: "opus", label: "Opus" }, { id: "sonnet", label: "Sonnet" }, { id: "haiku", label: "Haiku" }];
  const codex = agents?.find((a) => a.provider === "codex")?.models ?? [];
  // a model kept from before that this computer cannot use (e.g. a Claude model with only Codex): the first one offered
  useEffect(() => { const all = [...claude, ...codex]; if (agents && all.length && !all.some((m) => m.id === value)) onChange(all[0].id); }, [agents]);
  return (
    <label className="ef au-model"><span className="ef-label">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {claude.length > 0 && <optgroup label="Claude">{claude.map((m) => <option key={`c${m.id}`} value={m.id}>{m.label}</option>)}</optgroup>}
        {codex.length > 0 && <optgroup label="Codex">{codex.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>}
      </select>
    </label>
  );
}

function PersonaEditor({ persona, onChange }) {
  const p = persona;
  const set = (patch) => onChange({ ...p, ...patch });
  const [lo, hi] = p.targetSuccess ?? [0.6, 0.85];
  const pct = (v) => Math.max(0, Math.min(100, Number(v) || 0)) / 100;
  const bloom = p.targetBloom ?? [];
  return (
    <div className="au-pe">
      <label className="ef"><span className="ef-label">{t("Název", "Name")}</span><input className="field" value={p.name} placeholder={t("např. 1. ročník Bc. – informatika", "e.g. 1st year Bc. – computer science")} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="ef"><span className="ef-label">{t("Co student umí a neumí", "What the student knows and does not")}</span><textarea className="field" rows={3} value={p.background} onChange={(e) => set({ background: e.target.value })} /></label>
      <label className="ef"><span className="ef-label">{t("Cíl v kurzu", "Goal in the course")}</span><input className="field" value={p.goal} onChange={(e) => set({ goal: e.target.value })} /></label>
      <div className="au-pe-row">
        <div className="ef"><span className="ef-label">{t("Cílové úrovně (Bloom)", "Target levels (Bloom)")}</span>
          <span className="au-blooms" role="group">{BLOOM.map((b) => <button type="button" key={b} className={`fchip${bloom.includes(b) ? " on" : ""}`} aria-pressed={bloom.includes(b)} onClick={() => set({ targetBloom: bloom.includes(b) ? bloom.filter((x) => x !== b) : BLOOM.filter((x) => x === b || bloom.includes(x)) })}>{BLOOM_CS[b]}</button>)}</span>
        </div>
        <div className="ef"><span className="ef-label">{t("Cílová úspěšnost", "Target success")}</span>
          <span className="au-range">
            <input className="field" type="number" min={0} max={100} aria-label={t("od (%)", "from (%)")} value={Math.round(lo * 100)} onChange={(e) => set({ targetSuccess: [pct(e.target.value), hi] })} />
            <span className="mute">–</span>
            <input className="field" type="number" min={0} max={100} aria-label={t("do (%)", "to (%)")} value={Math.round(hi * 100)} onChange={(e) => set({ targetSuccess: [lo, pct(e.target.value)] })} />
            <span className="mute">%</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** The personas of the course in a dialog: the list on the left, the chosen one's editor on the right; save / discard / delete below. */
function PersonaManager({ personas, saved, selectedId, onSelect, onChange, onAdd, onSave, onDiscard, onDelete, onClose }) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const changed = (p) => !same(p, saved?.find((x) => x.id === p.id));
  const dirty = !same(personas, saved);
  const sel = personas.find((p) => p.id === selectedId) ?? personas[0];
  return (
    <Dialog boxId="personas" title={t("Persony kurzu", "Personas of the course")} onClose={onClose}>
      <p className="mute au-hint">{t("Modeloví studenti, kterými se kurz testuje. Zvolená persona se použije v příštím testu.", "Model students the course is tested with. The chosen persona is used in the next test.")}</p>
      <div className="au-pm-b">
        <nav className="au-pm-list">
          {personas.map((p) => (
            <div key={p.id} className={`au-pm-item${p.id === sel?.id ? " on" : ""}`}>
              <button type="button" className="au-pm-sel" aria-current={p.id === sel?.id} onClick={() => onSelect(p.id)}>
                <span className="au-pm-tx"><b>{p.name || t("Bez názvu", "Untitled")}</b>{p.goal && <small>{p.goal}</small>}</span>
                {changed(p) && <i className="au-pm-dot" title={t("Neuložené změny", "Unsaved changes")} />}
              </button>
              {personas.length > 1 && <button type="button" className="icon ed-del au-pm-del" title={t("Smazat personu", "Delete persona")} aria-label={t(`Smazat personu ${p.name}`, `Delete persona ${p.name}`)} onClick={() => onDelete(p)}><Ico name="trash" /></button>}
            </div>
          ))}
          <button type="button" className="quiet" onClick={onAdd}><Ico name="plus" />{t("Přidat personu", "Add persona")}</button>
        </nav>
        {sel && <PersonaEditor persona={sel} onChange={onChange} />}
      </div>
      <footer className="au-pm-f">
        {dirty && <button type="button" className="quiet" onClick={onDiscard}>{t("Zahodit změny", "Discard changes")}</button>}
        <button type="button" className="primary" disabled={!dirty} onClick={onSave}>{t("Uložit persony", "Save personas")}</button>
      </footer>
    </Dialog>
  );
}

/** Success after studying per lesson as one bar, coloured by the target band; its lighter start is what the persona knew before studying; the number as the shift. */
function SuccessChart({ tree, success, persona, lang }) {
  const [lo, hi] = persona?.targetSuccess ?? [0.6, 0.85];
  const rows = tree.blocks.flatMap((b) => b.topics.flatMap((tp) => tp.lessons.map((l) => ({ l, tp, s: success?.[l.oid] })))).filter((r) => r.s);
  if (!rows.length) return <p className="mute">{t("Persona zatím neodpovídala.", "The persona has not answered yet.")}</p>;
  const pc = (v) => Math.round((v ?? 0) * 100);
  const where = (v) => (v == null ? "" : v < lo ? "below" : v > hi ? "above" : "in");
  const say = { below: t("pod cílem – z kartiček se student nenaučí dost", "below the target – the cards do not teach enough"), in: t("v cíli", "on target"), above: t("nad cílem – lekce je pro personu snadná", "above the target – the lesson is easy for the persona") };
  return (
    <div className="au-sc">
      <div className="od-legend">
        <span><i className="au-k in" />{t(`Po studiu v cíli ${pc(lo)}–${pc(hi)} %`, `After studying on target ${pc(lo)}–${pc(hi)} %`)}</span>
        <span><i className="au-k below" />{t("pod cílem", "below")}</span>
        <span><i className="au-k above" />{t("nad cílem", "above")}</span>
        <span><i className="au-k known" />{t("světlejší část: znal už před studiem", "lighter part: known before studying")}</span>
      </div>
      {rows.map(({ l, tp, s }) => {
        const w = where(s.after);
        return (
          <div key={l.oid} className="au-srow" title={`${lsiText(tp.name, lang)} › ${lsiText(l.name, lang)}: ${t("před studiem", "before studying")} ${pc(s.before)} %, ${t("po studiu", "after studying")} ${pc(s.after)} % – ${say[w] ?? ""}`}>
            <span className="od-bl">{lsiText(l.name, lang)}</span>
            <span className="au-strack">
              <span className={`au-bar ${w}`} style={{ width: `${pc(s.after)}%`, "--split": `${s.after ? Math.min(100, (pc(s.before) / pc(s.after)) * 100) : 0}%` }} />
            </span>
            <span className={`au-sn ${w}`}><span className="mute">{pc(s.before)} →</span> {pc(s.after)} %</span>
          </div>
        );
      })}
    </div>
  );
}

function Distribution({ answers, names }) {
  const bloom = {}, diff = {};
  for (const [oid, r] of Object.entries(answers ?? {})) { if (!names[`question/${oid}`]) continue; if (r.bloom) bloom[r.bloom] = (bloom[r.bloom] ?? 0) + 1; if (r.difficulty) diff[r.difficulty] = (diff[r.difficulty] ?? 0) + 1; }
  const maxB = Math.max(1, ...Object.values(bloom)), maxD = Math.max(1, ...Object.values(diff));
  if (!Object.keys(bloom).length) return null;
  return (
    <div className="od-grid">
      <div><h3 className="od-h">{t("Kognitivní úroveň (Bloom)", "Cognitive level (Bloom)")}</h3><div className="od-bars compact">{BLOOM.map((b) => <div key={b} className="od-brow"><span className="od-bl">{BLOOM_CS[b]}</span><span className="od-track">{bloom[b] ? <span className="od-seg" style={{ width: `${(bloom[b] / maxB) * 100}%`, background: "var(--viz-seq)" }} /> : null}</span><span className="od-bn">{bloom[b] ?? 0}</span></div>)}</div></div>
      <div><h3 className="od-h">{t("Obtížnost pro personu (1 snadné – 5 těžké)", "Difficulty for the persona (1 easy – 5 hard)")}</h3><div className="od-bars compact">{[1, 2, 3, 4, 5].map((d) => <div key={d} className="od-brow"><span className="od-bl">{d}</span><span className="od-track">{diff[d] ? <span className="od-seg" style={{ width: `${(diff[d] / maxD) * 100}%`, background: "var(--viz-seq)" }} /> : null}</span><span className="od-bn">{diff[d] ?? 0}</span></div>)}</div></div>
    </div>
  );
}

function TestSim({ stats, lang }) {
  const rows = (stats?.tests ?? []).filter((x) => x.sim);
  if (!rows.length) return null;
  return (
    <table className="au-sim">
      <thead><tr><th>{t("Test", "Test")}</th><th>{t("Průměrné skóre", "Mean score")}</th><th>{t("Splní", "Passes")}</th><th>{t("Výborně", "Excellent")}</th><th>{t("Čas", "Time")}</th></tr></thead>
      <tbody>{rows.map((x) => (
        <tr key={x.oid}>
          <td>{lsiText(x.name, lang)}</td>
          <td>{Math.round(x.sim.mean)} %</td>
          <td className={x.sim.pass < 0.5 ? "au-off" : ""}>{Math.round(x.sim.pass * 100)} % <span className="mute">({t("min.", "min.")} {x.minScoreToPass} %)</span></td>
          <td>{Math.round(x.sim.full * 100)} %</td>
          <td className={x.maxDuration && x.sim.seconds > x.maxDuration ? "au-off" : ""}>{Math.round(x.sim.seconds / 60)} / {Math.round((x.maxDuration ?? 0) / 60)} min</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

/**
 * Upkeep of the course: what can be put right in one go, shown only when there is something (now: cards and questions not in the unified
 * look of uuCourseKit courses yet, e.g. made before Studio wrapped new texts or downloaded from uuCourseKit). Undo takes it back.
 */
function UpkeepCard({ dir, revision, lang, lessonName, onOpenItem, onOpen }) {
  const toast = useToast();
  const [up, setUp] = useState(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(false); // the items shown
  useEffect(() => { call("course:upkeep", dir).then(setUp, () => setUp(null)); }, [dir, revision]);
  const cards = up?.layout?.knowledgeCard ?? 0, questions = up?.layout?.question ?? 0;
  if (!cards && !questions) return null;
  const what = [cards ? plural(cards, ["kartička", "kartičky", "kartiček"], ["card", "cards"]) : null, questions ? plural(questions, ["otázka", "otázky", "otázek"], ["question", "questions"]) : null].filter(Boolean).join(t(" a ", " and "));
  async function unify() {
    setAsk(false); setBusy(true);
    try {
      const r = await call("course:mutate", dir, "applyLayoutAll");
      toast(t(`Vzhled sjednocen u ${r.result} kartiček a otázek. Zpět vrátí změnu, do uuCourseKit se dostane publikací.`, `Look unified for ${plural(r.result, [], ["card or question", "cards and questions"])}. Undo takes it back; it reaches uuCourseKit when you publish.`), { ms: 6000 });
    } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(false); }
  }
  return (
    <div className="cv-card au-upkeep" role="status">
      <div className="au-upkeep-head">
        <Ico name="layers" />
        <div className="grow">
          <b>{t("Údržba kurzu", "Course upkeep")}</b>
          <div className="mute">{t(`${what} ${cards && questions ? "nemají" : [2, 3, 4].includes(cards + questions) ? "nemají" : "nemá"} jednotný vzhled kurzů uuCourseKit (velikost a zarovnání textu). Nové a upravené ho dostávají samy.`, `${what} do not have the unified look of uuCourseKit courses (text size and alignment). New and edited ones get it by themselves.`)}</div>
          <div className="au-upkeep-btns"><button type="button" className="secondary sm" aria-expanded={list} onClick={() => setList(!list)}><Ico name={list ? "chevU" : "chevD"} />{list ? t("Skrýt seznam", "Hide the list") : t("Zobrazit které", "Show which")}</button></div>
        </div>
        <button type="button" className="primary" disabled={busy} onClick={() => setAsk(true)} title={t("Kartička: zadání 28 px tučně na střed, řešení 15 px. Otázka: zadání 18–24 px podle délky na střed, odpovědi 15 px.", "Card: task 28 px bold centred, solution 15 px. Question: task 18–24 px by its length centred, answers 15 px.")}>{busy ? t("Sjednocuji…", "Unifying…") : t("Sjednotit vzhled", "Unify the look")}</button>
      </div>
        {list && (
          <ul className="au-upkeep-list">
            {(up.layout.items ?? []).map((it) => (
              <li key={it.key}>
                <button type="button" onClick={() => (it.lessonOid ? onOpenItem?.(it.lessonOid, it.key) : onOpen?.(it.key))} title={t("Otevřít v editoru", "Open in the editor")}>
                  <span className={`ct-kind ${it.type ? "question" : "knowledgeCard"}`}>{it.type ?? "KC"}</span>
                  <span className="grow">{lsiText(it.name, lang) || t("(bez názvu)", "(untitled)")}</span>
                  {it.lessonOid && <span className="mute">{lessonName?.(it.lessonOid)}</span>}
                  <Ico name="chevR" />
                </button>
              </li>
            ))}
          </ul>
        )}
      {ask && <Confirm title={t("Sjednotit vzhled kartiček a otázek?", "Unify the look of cards and questions?")} okText={t("Sjednotit", "Unify")} onCancel={() => setAsk(false)} onOk={unify}
        detail={t("Texty kartiček a otázek se obalí do Uu5Bricks.Section a Uu5RichTextBricks.Block: zadání kartičky 28 px tučně na střed, řešení 15 px; zadání otázky 18–24 px podle délky na střed, odpovědi 15 px. Otázky s mezerami (T01, T09) a texty s vlastní sekcí zůstanou. Změny se pak publikují; Zpět je vrátí.", "The texts of the cards and questions are wrapped in Uu5Bricks.Section and Uu5RichTextBricks.Block: card task 28 px bold centred, solution 15 px; question task 18–24 px by its length centred, answers 15 px. Gap questions (T01, T09) and texts with their own section stay. The changes are then published; Undo takes them back.")} />}
    </div>
  );
}

/** A finding about the translation: of the translation review, or the automatic check of a missing translation. */
const isTranslation = (f) => f.origin === "translation" || (f.origin === "auto" && f.category === "translation");

export default function AuditView({ dir, tree, lang, languages = [], primaryLanguage = null, revision, onOpen, onOpenItem, onAsk, hasAgent = true, agentsKnown = true, onReviewChanges }) {
  const toast = useToast();
  const [mode, setMode] = useState("report");
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [agents, setAgents] = useState(null);
  const [scope, setScope] = useState("course");
  const [model, setModel] = useState(() => initialModel("auditModel"));
  useDefaultModel(setModel);
  const [personaModel, setPersonaModel] = useState(() => { try { return localStorage.getItem("ckstudio.personaModel") ?? "sonnet"; } catch { return "sonnet"; } });
  const [web, setWeb] = useState(true);
  // the review of a translation: from the primary language into another language of the course
  const source = primaryLanguage ?? languages[0] ?? "cs";
  const targets = languages.filter((l) => l !== source);
  const [toLang, setToLang] = useState(null);
  const target = targets.includes(toLang) ? toLang : targets.includes(lang) ? lang : targets[0] ?? null;
  const [progress, setProgress] = useState(null);
  const [filter, setFilter] = useState({ status: "open", origin: "", severity: "" });
  const [query, setQuery] = useState(""); // a text search in the findings: the item, the lesson, the claim and its explanation
  const [entities, setEntities] = useState({});
  const [personas, setPersonas] = useState(null);
  const [personaId, setPersonaId] = useState(null);
  const [editPersona, setEditPersona] = useState(false);
  const [savedPersonas, setSavedPersonas] = useState(null); // as on disk – the editor compares against it
  const [delPersona, setDelPersona] = useState(null); // the persona waiting for the delete confirmation
  const reload = useCallback(() => {
    const got = call("audit:get", dir).then((d) => { setData(d); setPersonas((p) => p ?? d.personas); setSavedPersonas((p) => p ?? d.personas); setPersonaId((x) => x ?? d.personas[0]?.id ?? null); }, (e) => toast(e.message, { err: true }));
    call("course:stats", dir).then(setStats, () => {});
    return got;
  }, [dir, toast]);
  useEffect(() => { reload(); setEntities({}); }, [reload, revision]);
  // the agent changed the personas: take them over; edits in the dialog not yet saved stay, the saved state underneath updates
  useEffect(() => on("personas:changed", (p) => {
    if (p?.dir?.split(/[\\/]/).pop() !== dir.split(/[\\/]/).pop()) return; // the window may know the course by another form of its path
    call("audit:personas", dir).then((list) => {
      setSavedPersonas((old) => { setPersonas((cur) => (cur == null || JSON.stringify(cur) === JSON.stringify(old) ? list : cur)); return list; });
      setPersonaId((x) => (list.some((q) => q.id === x) ? x : list[0]?.id ?? null));
    }, () => {});
  }), [dir]);
  useEffect(() => { if (hasAgent) call("agent:models").then(setAgents, () => setAgents([])); }, [hasAgent]);
  useEffect(() => { try { localStorage.setItem("ckstudio.auditModel", model); localStorage.setItem("ckstudio.personaModel", personaModel); } catch { /* per viewer */ } }, [model, personaModel]);
  useEffect(() => on("audit:progress", (p) => {
    if (p.dir?.split(/[\\/]/).pop() !== dir.split(/[\\/]/).pop()) return;
    if (p.end) {
      setProgress(null); setFixing(null);
      if (p.fromFinding && p.status === "done") {
        if (p.created?.length) { setFresh(p.created); setFilter((x) => ({ ...x, status: "open", severity: "", origin: "" })); setQuery(""); toast(t("Návrh opravy je připravený – zkontrolujte ho a přijměte.", "The proposed fix is ready – review and accept it.")); setTimeout(() => document.querySelector(".au-f.fresh")?.scrollIntoView({ block: "center", behavior: "smooth" }), 400); }
        else toast(t("Agent problém nepotvrdil – opravu nenavrhl. Nález můžete označit „Není to chyba“.", "The agent did not confirm the problem and proposed no fix. You can mark the finding “Not a problem”."), { ms: 7000 });
        reload(); return;
      }
      reload(); if (p.status === "failed") toast(t(`Kontrola skončila chybou: ${p.error}`, `The check failed: ${p.error}`), { err: true }); else toast(p.status === "stopped" ? t("Kontrola zastavena.", "Check stopped.") : t("Kontrola dokončena.", "Check finished.")); return; }
    if (p.stopping) { setProgress((cur) => ({ ...(cur ?? {}), stopping: true })); return; }
    setProgress((cur) => ({ ...(cur ?? {}), ...(p.total != null ? { index: p.index, total: p.total, lessonOid: p.lessonOid } : {}), ...(p.tool ? { tool: p.tool } : {}), ...(p.finding ? { found: (cur?.found ?? 0) + 1 } : {}) }));
    if (p.finding || p.index != null) call("audit:get", dir).then(setData, () => {});
  }), [dir, reload, toast]);
  // a check that runs while the tab was closed: take where it is from the runner (the events only tell what changes)
  useEffect(() => { if (data?.running && data.progress && !progress?.total) setProgress(data.progress); else if (data && !data.running && progress && !progress.starting) setProgress(null); }, [data]);

  const loadEntity = (key) => call("course:entity", dir, key).then((e) => setEntities((m) => ({ ...m, [key]: e.data })), () => {});
  const start = async (kind) => {
    if (kind === "persona" && personasDirty && !(await savePersonas(personas))) return;
    try {
      const r = await call("audit:run", dir, { kind, scope, model, personaModel: kind === "persona" ? personaModel : "", personaId, web, ...(kind === "translation" ? { lang: target, sourceLang: source } : { lang }) });
      setProgress({ index: 0, total: r.total, found: 0, starting: true });
    } catch (e) { toast(e.message, { err: true }); }
  };
  // after a finding is resolved, the next open one in the list (or the one before, at the end) opens: one finding after another
  const ordered = useRef([]);
  const [next, setNext] = useState(null); // { id, n }: n makes the same finding open again when it is chosen twice
  const nextAfter = (f) => {
    const list = ordered.current, i = list.findIndex((x) => x.id === f.id), todo = (x) => x.id !== f.id && (x.status === "open" || x.status === "stale");
    const pick = list.slice(i + 1).find(todo) ?? list.slice(0, Math.max(i, 0)).reverse().find(todo);
    return pick ? () => setNext((cur) => ({ id: pick.id, n: (cur?.n ?? 0) + 1 })) : () => {};
  };
  const accept = async (f, choice = "all") => { const go = nextAfter(f); try { await call("audit:accept", dir, f.id, null, choice); toast(t("Oprava přijata. Vrátit lze ⌘Z.", "Fix accepted. Undo with ⌘Z.")); reload().then(go); } catch (e) { toast(e.message, { err: true }); } };
  const setStatus = async (f, status) => { const go = status === "rejected" ? nextAfter(f) : () => {}; try { await call("audit:setStatus", dir, f.id, status); reload().then(go); } catch (e) { toast(e.message, { err: true }); } };
  const openFinding = (f) => { const n = data.names[f.key], lo = f.lessonOid ?? n?.lessons?.[0]; if (lo) onOpenItem(lo, f.key); else onOpen(f.key); };
  // the finding goes into the chat as an attachment of the next message; the author writes what they want and sends it
  const askAgent = onAsk ? (f) => onAsk({ label: findingLabel(f, data.names, lang), text: findingText(f) }) : null;
  const [removing, setRemoving] = useState(null);
  const [fixing, setFixing] = useState(null); // the finding a fix is being prepared for
  const [fresh, setFresh] = useState([]); // findings just created by "Propose a fix": open and highlighted
  const removeQuestion = (f) => setRemoving(f);
  const doRemove = async (f) => {
    setRemoving(null);
    const [, oid] = f.key.split("/"), lessons = data.names[f.key]?.lessons ?? [], go = nextAfter(f);
    try { for (const lo of lessons) await call("course:mutate", dir, "unlinkItem", lo, oid); toast(t("Otázka odebrána. Vrátit lze ⌘Z.", "Question removed. Undo with ⌘Z.")); reload().then(go); } catch (e) { toast(e.message, { err: true }); }
  };
  const suggest = async (f) => {
    const tr = isTranslation(f);
    try { const r = await call("audit:run", dir, tr ? { kind: "translation", scope: `item/${f.key}`, model, lang: f.data?.to ?? target, sourceLang: f.data?.from ?? source, fromFinding: f.id } : { kind: "fact", scope: `item/${f.key}`, focus: [f.claim, f.explanation].filter(Boolean).join(" "), model, web, lang, fromFinding: f.id }); setProgress({ index: 0, total: r.total, found: 0 }); setFixing(f.id); }
    catch (e) { toast(e.message, { err: true }); }
  };
  const stop = () => { setProgress((p) => ({ ...(p ?? {}), stopping: true })); call("audit:stop", dir).then((was) => { if (!was) { setProgress(null); reload(); } }, (e) => toast(e.message, { err: true })); };
  const savePersonas = async (list) => {
    try { const saved = await call("audit:setPersonas", dir, list); setPersonas(saved); setSavedPersonas(saved); if (!saved.some((p) => p.id === personaId)) setPersonaId(saved[0]?.id ?? null); return true; }
    catch (e) { toast(e.message, { err: true }); return false; }
  };
  const personasDirty = JSON.stringify(personas) !== JSON.stringify(savedPersonas);
  const addPersona = () => { const id = `p${Date.now().toString(36)}`; setPersonas((ps) => [...ps, { id, name: t("Nová persona", "New persona"), background: "", goal: "", targetBloom: ["understand", "apply"], targetSuccess: [0.6, 0.85] }]); setPersonaId(id); };
  // Deleting writes the saved list without the persona (other unsaved edits stay unsaved) and selects the first that remains;
  // the last persona cannot be deleted – an empty list would bring the built-in personas back.
  const deletePersona = async (p) => {
    setDelPersona(null);
    const next = (personas ?? []).filter((x) => x.id !== p.id);
    try {
      if ((savedPersonas ?? []).some((x) => x.id === p.id)) setSavedPersonas(await call("audit:setPersonas", dir, savedPersonas.filter((x) => x.id !== p.id)));
      setPersonas(next); setPersonaId(next[0]?.id ?? null);
      toast(t(`Persona „${p.name}“ smazána.`, `Persona “${p.name}” deleted.`));
    } catch (e) { toast(e.message, { err: true }); }
  };


  if (!data) return <p className="mute">{t("Načítám kontrolu…", "Loading the check…")}</p>;
  const lessons = tree.blocks.flatMap((b) => b.topics.flatMap((tp) => tp.lessons.map((l) => ({ ...l, topic: tp }))));
  const lessonName = (oid) => lsiText(lessons.find((l) => l.oid === oid)?.name, lang);
  // lead to another finding (the proposal that replaced one, or the finding a proposal came from): nothing in the filters may hide it
  const showFinding = (x) => {
    const open = x.status === "open" || x.status === "stale";
    setFilter({ status: open ? "open" : "", origin: "", severity: "" }); setQuery("");
    if (!inMode(x)) setMode(x.origin === "persona" ? "persona" : isTranslation(x) ? "translation" : "fact");
    setNext((cur) => ({ id: x.id, n: (cur?.n ?? 0) + 1 }));
  };
  // the proposals asked for from a finding replace it and are review findings (origin fact) of any kind: link both ways, and show such
  // a proposal also next to the persona findings it came from, so it does not seem to vanish into the other tab
  const byId = Object.fromEntries(data.findings.map((f) => [f.id, f]));
  const fromOf = {};
  for (const f of data.findings) for (const id of f.replacedBy ?? []) (fromOf[id] ??= []).push(f);
  const inMode = (f) => (mode === "persona" ? f.origin === "persona" || (fromOf[f.id] ?? []).some((x) => x.origin === "persona") : mode === "translation" ? isTranslation(f) : f.origin !== "persona" && !isTranslation(f));
  const findings = data.findings.filter(inMode)
    .filter((f) => (!filter.status || (filter.status === "open" ? f.status === "open" || f.status === "stale" : filter.status === "resolved" ? ["accepted", "rejected", "replaced", "gone", "cleared", "retired"].includes(f.status) : f.status === filter.status)) && (!filter.origin || f.origin === filter.origin) && (!filter.severity || f.severity === filter.severity));
  const fold = (x) => String(x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hay = (f) => fold([lsiText(data.names[f.key]?.name, lang), data.names[f.key]?.type, (data.names[f.key]?.lessons ?? []).map(lessonName).join(" "), CAT[f.category] ?? f.category, SEV[f.severity], f.claim, f.explanation, f.key].join(" \n "));
  const shown = words.length ? findings.filter((f) => { const h = hay(f); return words.every((w) => h.includes(w)); }) : findings;
  const groups = new Map();
  for (const f of shown) { const lo = data.names[f.key]?.lessons?.[0] ?? "—"; if (!groups.has(lo)) groups.set(lo, []); groups.get(lo).push(f); }
  const order = [...lessons.map((l) => l.oid), "—"];
  const sortedGroups = [...groups].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  const sevRank = { error: 0, warning: 1, info: 2 };
  for (const [, list] of sortedGroups) list.sort((a, b) => (fresh.includes(b.id) - fresh.includes(a.id)) || sevRank[a.severity] - sevRank[b.severity]);
  ordered.current = sortedGroups.flatMap(([, list]) => list); // the findings in the order they are shown
  const lastRun = [...data.runs].reverse().find((r) => r.kind === mode);
  const persona = (personas ?? data.personas).find((p) => p.id === personaId);
  const busy = Boolean(progress) || Boolean(data.running);
  const scopes = [["course", t("Celý kurz", "Whole course")], ...tree.blocks.flatMap((b) => [[`block/${b.oid}`, `${t("Blok", "Block")}: ${lsiText(b.name, lang)}`], ...b.topics.map((tp) => [`topic/${tp.oid}`, ` — ${lsiText(tp.name, lang)}`])])];
  const scopeLessons = scope === "course" ? lessons.length : lessons.filter((l) => scope === `topic/${l.topic.oid}` || scope === `block/${l.topic.blockOid}`).length;

  return (
    <div className="au">
      {delPersona && <Confirm danger title={t(`Smazat personu „${delPersona.name}“?`, `Delete the persona “${delPersona.name}”?`)} detail={t("Persona zmizí z výběru i z grafu úspěšnosti. Její dřívější nálezy v seznamu zůstanou. Smazání nejde vrátit.", "The persona disappears from the list and from the success chart. Its earlier findings stay in the list. This cannot be undone.")} okText={t("Smazat", "Delete")} onCancel={() => setDelPersona(null)} onOk={() => deletePersona(delPersona)} />}
      {removing && <Confirm danger title={t(`Odebrat otázku „${lsiText(data.names[removing.key]?.name, lang)}“?`, `Remove the question “${lsiText(data.names[removing.key]?.name, lang)}”?`)} detail={t("Otázka se odebere z lekce; když ji nepoužívá jiná lekce, smaže se. Vrátit lze ⌘Z, do uuCourseKit se změna dostane publikací.", "The question is removed from its lesson and deleted when no other lesson uses it. Undo with ⌘Z; it reaches uuCourseKit when you publish.")} okText={t("Odebrat", "Remove")} onCancel={() => setRemoving(null)} onOk={() => doRemove(removing)} />}
      <div className="sw au-tabs" role="tablist">
        {[["report", t("Report", "Report")], ["fact", t("Věcná revize", "Fact review")], ["persona", t("Test personou", "Persona test")], ["translation", t("Revize překladu", "Translation review")], ["coverage", t("Pokrytí testy", "Test coverage")]].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? "on" : ""} onClick={() => setMode(id)}>{l}</button>)}
      </div>

      {mode === "report" && <UpkeepCard dir={dir} revision={revision} lang={lang} lessonName={lessonName} onOpenItem={onOpenItem} onOpen={onOpen} />}
      {mode === "report" && <ReviewReport dir={dir} lang={lang} revision={revision} names={data.names} lessonName={lessonName} entities={entities} loadEntity={loadEntity} onAccept={accept} onStatus={setStatus} onOpen={openFinding} onAsk={onAsk} onReload={reload} onRun={hasAgent ? () => setMode("fact") : null} onReviewChanges={onReviewChanges} />}

      {mode !== "coverage" && mode !== "report" && busy && progress && (() => {
        // one card for a running check: what runs and where, the progress, the current step; the only Stop is the round button
        const total = progress.total || 0, done = Math.min(progress.index ?? 0, total), runKind = progress.kind ?? mode;
        const scopeName = (scopes.find(([v]) => v === progress.scope)?.[1] ?? "").replace(/^ — /, "") || (String(progress.scope ?? "").startsWith("item/") ? t("jedna položka", "one item") : t("Celý kurz", "Whole course"));
        const step = progress.stopping ? t("Zastavuji – dokončuje se rozpracovaný krok…", "Stopping – finishing the current step…") : progress.tool ? `${t("Agent", "The agent")} ${stepText(progress.tool)}…` : t("Spouštím agenta…", "Starting the agent…");
        return (
          <div className="cv-card au-live" aria-live="polite">
            <div className="au-lmain">
              <div className="au-lhead">
                <b>{runKind === "persona" ? t("Test personou", "Persona test") : runKind === "coverage" ? t("Pokrytí materiály", "Coverage by materials") : runKind === "translation" ? t("Revize překladu", "Translation review") : t("Věcná revize", "Fact review")}</b>
                <span className="mute au-ell">{scopeName}</span>
                <span className="grow" />
                <span className="au-lcount">{total ? t(`lekce ${Math.min(done + 1, total)} z ${total}`, `lesson ${Math.min(done + 1, total)} of ${total}`) : ""}{progress.found ? ` · ${plural(progress.found, ["nález", "nálezy", "nálezů"], ["finding", "findings"])}` : ""}</span>
              </div>
              <div className="au-pbar"><span style={{ width: `${total ? Math.max(2, (done / total) * 100) : 2}%` }} /></div>
              <div className="au-lstep au-ell">{progress.lessonOid ? <span>{lessonName(progress.lessonOid)}</span> : null}<span className="mute">{step}</span></div>
            </div>
            <button type="button" className={`au-stop${progress.stopping ? " stopping" : ""}`} disabled={progress.stopping} onClick={stop} title={progress.stopping ? t("Zastavuji…", "Stopping…") : t("Zastavit kontrolu", "Stop the check")} aria-label={t("Zastavit kontrolu", "Stop the check")}>
              {progress.stopping ? <span className="au-spin" aria-hidden="true" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /></svg>}
            </button>
          </div>
        );
      })()}

      {mode === "translation" && !targets.length && <div className="cv-card au-run"><p className="mute au-hint">{t("Kurz má zatím jen jeden jazyk. Nechte ho nejdřív přeložit agentem (např. „Přelož kurz do angličtiny“) – pak tady porovnáte překlad se zdrojem. Chybějící překlady hlásí i automatická kontrola.", "The course has one language so far. Have the agent translate it first (e.g. “Translate the course into English”) – then compare the translation with the source here. The automatic check reports missing translations too.")}</p></div>}
      {(mode === "fact" || mode === "persona" || (mode === "translation" && targets.length > 0)) && !busy && agentsKnown && !hasAgent && <NoAgentNote what={mode === "translation" ? t("Revize překladu potřebuje Claude Code nebo Codex; chybějící překlady hlásí automatická kontrola i bez něj.", "The translation review needs Claude Code or Codex; the automatic check reports missing translations without it.") : mode === "persona" ? t("Test personou potřebuje Claude Code nebo Codex.", "The persona test needs Claude Code or Codex.") : t("Věcná revize agentem potřebuje Claude Code nebo Codex; automatické kontroly níže fungují i bez něj.", "The fact review by the agent needs Claude Code or Codex; the automatic checks below work without it.")} />}
      {(mode === "fact" || mode === "persona" || (mode === "translation" && targets.length > 0)) && !busy && hasAgent && (
        <div className="cv-card au-run">
          <div className="au-fields">
            <label className="ef"><span className="ef-label">{t("Rozsah", "Scope")}</span><select className="field" value={scope} onChange={(e) => setScope(e.target.value)}>{scopes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <ModelSelect value={model} onChange={setModel} agents={agents} label={mode === "persona" ? t("Model hodnotitele", "Evaluator model") : t("Model", "Model")} />
            {mode === "translation" && (
              <label className="ef"><span className="ef-label">{t("Překlad", "Translation")}</span>
                <select className="field" value={target ?? ""} onChange={(e) => setToLang(e.target.value)} aria-label={t("Jazyk překladu", "Language of the translation")}>{targets.map((l) => <option key={l} value={l}>{`${source} → ${l}`}</option>)}</select>
              </label>
            )}
            {mode === "persona" && <ModelSelect value={personaModel} onChange={setPersonaModel} agents={agents} label={t("Model persony", "Persona model")} />}
            {mode === "persona" && (
              <label className="ef"><span className="ef-label">{t("Persona", "Persona")}</span>
                <select className="field" value={personaId ?? ""} onChange={(e) => setPersonaId(e.target.value)}>{(personas ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
            )}
          </div>
          <p className="mute au-hint">{mode === "translation"
            ? t(`Agent projde každou lekci a porovná texty v jazyce ${source} s překladem do ${target}: posun významu, vynechané nebo přidané tvrzení, odpověď, která překladem zešpatněla, nepřeložený text, terminologii a gramatiku. Nic nemění – opravy navrhne jako přeložené texty, které přijmete nebo zamítnete. Na lekci 1 požadavek na agenta.`, `The agent goes through each lesson and compares the ${source} texts with the ${target} translation: a shifted meaning, a statement left out or added, an answer the translation made wrong, an untranslated text, terms and grammar. It changes nothing – it proposes corrected texts you accept or reject. 1 agent request per lesson.`)
            : mode === "persona"
            ? t("Nejdřív kontrolní běh bez znalostí tématu (co prozradí formulace otázek), pak persona naslepo (bez klíče) před studiem, bez názvu lekce – u každé otázky přizná, zda to student zná; co nezná, počítá se jako tip z kontrolního běhu – a po prostudování kartiček lekce, kdy odhadne, s jakou pravděpodobností to student za pár dní zodpoví; správnost se vyhodnotí podle klíče. Hodnotitel určí úroveň a obtížnost. Na lekci 4 požadavky na agenta.", "First a control run without knowledge of the subject (what the wording of the questions gives away), then the persona blind (without the key) before studying, without the lesson's name – for each question it states whether the student knows it; what they do not know counts as the guess of the control run – and after studying the lesson's cards, with the chance the student still answers it right a few days later; correctness is computed from the key. An evaluator rates level and difficulty. 4 agent requests per lesson.")
            : t("Agent projde každou lekci (kartičky a otázky), ověří fakta proti materiálům kurzu a u sporných tvrzení na webu. Nic nemění – navrhne opravy, které přijmete nebo zamítnete. Na lekci 1 požadavek na agenta.", "The agent goes through each lesson (cards and questions), checks the facts against the course materials and, for disputable claims, the web. It changes nothing – it proposes fixes you accept or reject. 1 agent request per lesson.")}</p>
          <div className="au-go">
            {mode === "translation" ? null : mode === "fact" ? <label className="tr-inl"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} />{t("Sporná tvrzení ověřit na webu (se zdroji)", "Verify disputable claims on the web (with sources)")}</label> : <button type="button" onClick={() => setEditPersona(true)}><Ico name="user" />{t("Spravovat persony", "Manage personas")}</button>}
            <span className="grow" />
            <button type="button" className="primary" onClick={() => start(mode)}><Ico name={mode === "persona" ? "user" : "shield"} />{mode === "translation" ? t(`Spustit revizi překladu · ${plural(scopeLessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`, `Run translation review · ${plural(scopeLessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`) : mode === "persona" ? t(`Spustit test personou · ${plural(scopeLessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`, `Run persona test · ${plural(scopeLessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`) : t(`Spustit věcnou revizi · ${plural(scopeLessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`, `Run fact review · ${plural(scopeLessons, ["lekce", "lekce", "lekcí"], ["lesson", "lessons"])}`)}</button>
          </div>
        </div>
      )}

      {mode === "persona" && editPersona && personas && (
        <PersonaManager personas={personas} saved={savedPersonas} selectedId={personaId} onSelect={setPersonaId}
          onChange={(p) => setPersonas((ps) => ps.map((x) => (x.id === p.id ? p : x)))} onAdd={addPersona}
          onSave={() => savePersonas(personas)} onDiscard={() => { setPersonas(savedPersonas); if (!savedPersonas.some((p) => p.id === personaId)) setPersonaId(savedPersonas[0]?.id ?? null); }}
          onDelete={setDelPersona} onClose={() => { if (!delPersona) setEditPersona(false); }} />
      )}

      {mode === "coverage" && <section className="cv-card"><CoverageMatrix stats={stats} lang={lang} onOpen={onOpen} /></section>}

      {mode === "persona" && (
        <section className="cv-card">
          <h3 className="od-h">{t(`Úspěšnost persony „${persona?.name ?? ""}“ po lekcích`, `Success of the persona “${persona?.name ?? ""}” by lesson`)}</h3>
          <SuccessChart tree={tree} success={data.success?.[personaId]} persona={persona} lang={lang} />
          <Distribution answers={data.answers?.[personaId]} names={data.names} />
          {stats?.persona === personaId && stats.tests.some((x) => x.sim) && <><h3 className="od-h">{t("Simulace testů (400 losování otázek podle rozsahů)", "Simulated tests (400 draws of questions by the ranges)")}</h3><TestSim stats={stats} lang={lang} /></>}
        </section>
      )}

      {(mode === "fact" || mode === "persona" || mode === "translation") && (
        <section className="cv-card">
          {(() => {
            // filters as chips (as the project filters of uu5Mock Studio): the state, the severity, the origin
            const scoped = data.findings.filter((f) => (mode === "persona" ? f.origin === "persona" : f.origin !== "persona"));
            const n = (pred) => scoped.filter(pred).length;
            const isOpen = (f) => f.status === "open" || f.status === "stale";
            const chip = (on, label, count, onClick, cls = "") => <button type="button" className={`fchip${on ? " on" : ""} ${cls}`} aria-pressed={on} onClick={onClick}>{label}{count != null && <span className="fchip-n">{count}</span>}</button>;
            return (
              <div className="au-fhead">
                <b className="au-ftitle">{t("Nálezy", "Findings")}</b>
                <div className="fchips fseg" role="group" aria-label={t("Stav", "State")}>
                  {chip(filter.status === "open", t("Otevřené", "Open"), n(isOpen), () => setFilter({ ...filter, status: "open" }))}
                  {chip(filter.status === "resolved", t("Vyřešené", "Resolved"), n((f) => ["accepted", "rejected", "replaced", "gone", "cleared", "retired"].includes(f.status)), () => setFilter({ ...filter, status: "resolved" }))}
                  {chip(filter.status === "", t("Vše", "All"), null, () => setFilter({ ...filter, status: "" }))}
                </div>
                <span className="fsep" />
                <div className="fchips" role="group" aria-label={t("Závažnost", "Severity")}>
                  {["error", "warning", "info"].map((k) => [k, n((f) => f.severity === k && (filter.status !== "open" || isOpen(f)))]).filter(([k, c]) => c || filter.severity === k).map(([k, c]) => <React.Fragment key={k}>{chip(filter.severity === k, <><i className={`fdot ${k}`} />{SEV[k]}</>, c, () => setFilter({ ...filter, severity: filter.severity === k ? "" : k }))}</React.Fragment>)}
                </div>
                {mode === "fact" && <>
                  <span className="fsep" />
                  <div className="fchips" role="group" aria-label={t("Původ", "Origin")}>
                    {chip(filter.origin === "fact", ORIGIN.fact, null, () => setFilter({ ...filter, origin: filter.origin === "fact" ? "" : "fact" }))}
                    {chip(filter.origin === "auto", t("Automatické", "Automatic"), null, () => setFilter({ ...filter, origin: filter.origin === "auto" ? "" : "auto" }))}
                  </div>
                </>}
                <label className="au-find">
                  <Ico name="search" />
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && query) { e.stopPropagation(); setQuery(""); } }} placeholder={t("Hledat v nálezech", "Search findings")} aria-label={t("Hledat v nálezech", "Search the findings")} spellCheck={false} autoComplete="off" />
                  {words.length > 0 && <span className="mute">{shown.length}</span>}
                </label>
              </div>
            );
          })()}
          {lastRun && <p className="mute au-last">{t(`Poslední běh: ${new Date(lastRun.at).toLocaleString()} · ${lastRun.done?.length ?? 0}/${lastRun.total} lekcí · ${STATUS[lastRun.status] ?? lastRun.status}`, `Last run: ${new Date(lastRun.at).toLocaleString()} · ${lastRun.done?.length ?? 0}/${lastRun.total} lessons · ${lastRun.status}`)}{lastRun.error ? ` · ${lastRun.error}` : ""}</p>}
          {!shown.length && findings.length > 0 && <p className="mute">{t(`Hledání „${query}“ nic nenašlo.`, `Nothing matches “${query}”.`)}</p>}
          {!findings.length && <p className="mute">{filter.status === "open" ? t("Žádné otevřené nálezy.", "No open findings.") : t("Nic k zobrazení.", "Nothing to show.")}</p>}
          {sortedGroups.map(([lo, list]) => (
            <div key={lo} className="au-group">
              <div className="au-gh">{lo === "—" ? t("Mimo lekce", "Outside lessons") : lessonName(lo)} <span className="mute">({list.length})</span></div>
              {list.map((f) => (
                <FindingCard key={f.id} f={f} name={data.names[f.key]} names={data.names} lessonName={lessonName} entity={entities[f.key]} lang={lang} onAccept={accept} onStatus={setStatus} onOpen={openFinding} onAsk={askAgent} loadEntity={loadEntity} onRemove={removeQuestion} onSuggest={hasAgent ? suggest : null} busy={busy} dir={dir} onChanged={reload} fresh={fresh.includes(f.id)} fixing={fixing === f.id} focus={next?.id === f.id ? next.n : 0} byId={byId} from={fromOf[f.id]} onShow={showFinding} />
              ))}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
