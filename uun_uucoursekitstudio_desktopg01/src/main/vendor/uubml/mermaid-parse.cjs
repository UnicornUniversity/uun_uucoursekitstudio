/**
 * Mermaid → Diagram IR parser (Phase 2: flowchart / graph only)
 *
 * Turns Mermaid `flowchart` / `graph` source into the Diagram IR consumed by
 * `bml-layout.js` (see `uubml-plan/diagram-ir-contract.md`). This is a
 * deliberately hand-written strict-subset parser, NOT the `mermaid` npm
 * package: that package needs a DOM, and this plugin ships dependency-free
 * pure Node.
 *
 * Two rules govern everything here:
 *
 *   1. Nothing is ever silently dropped or invented. An unsupported construct
 *      is a hard throw naming the 1-based line number and quoting the line.
 *   2. Anything intentionally lossy (a thick arrow flattened to a plain arrow,
 *      a self-edge dropped, a colour guessed into an importance) lands in
 *      `ir.warnings` with enough detail to act on.
 *
 * Public API:
 *   parseMermaid(text, options)  -> IR object; throws on unsupported input
 *   extractFences(markdown)      -> [{ lang, code, startLine }] for every fence
 *   parseFile(filePath, options) -> IR (for .md, the first mermaid fence)
 *   validateIr(ir)               -> throws unless the producer invariants hold
 *
 * CLI:
 *   node mermaid-parse.js <file> [--json] [--fence N]
 */

const fs = require('fs');
const path = require('path');

// ============================================================================
// Contract tables
// ============================================================================

/**
 * Source shape token -> default uuBml type key, straight out of the IR
 * contract's shape table. Every value here is a real key of `STENCILS` in
 * bml-generator.js; the unit test cross-checks that.
 *
 * The parser itself always emits `type: null` for flowchart nodes — `shape`
 * carries the information and the consumer owns the shape -> type resolution
 * (that is what its `typeSource.fromShape` counter reports). This table is
 * exported for documentation and for that cross-check, not used to fill `type`.
 */
const SHAPE_DEFAULT_TYPE = {
    rect: 'activityState',
    round: 'activity',
    stadium: 'useCase',
    subroutine: 'command',
    cylinder: 'database',
    circle: 'activityState',
    rhombus: 'activityCondition',
    hexagon: 'activity',
    parallelogram: 'document',
    trapezoid: 'activity',
    doublecircle: 'activityState',
    start: 'umlInitialState',
    end: 'umlFinalState',
    entity: 'object',
    person: 'actor',
    system: 'uusubapp',
    container: 'server'
};

/** Shape tokens this parser can emit (a subset of the contract's table). */
const FLOWCHART_SHAPE_TOKENS = [
    'rect', 'round', 'stadium', 'subroutine', 'cylinder', 'circle',
    'rhombus', 'hexagon', 'parallelogram', 'trapezoid', 'doublecircle'
];

/** Presets the IR contract allows. */
const PRESETS = [
    'arrow', 'association', 'skip', 'aggregation', 'composition',
    'inheritance', 'optional', 'reference', 'line'
];

/** Line styles the IR contract allows. */
const LINE_STYLES = ['solid', 'dashed', 'dotted'];

/** Importance levels the IR contract allows. */
const IMPORTANCES = ['objective', 'highest', 'high', 'normal', 'low', 'problem'];

/** Directions the IR contract allows, plus Mermaid's `TB` alias for `TD`. */
const DIRECTIONS = { TD: 'TD', TB: 'TD', BT: 'BT', LR: 'LR', RL: 'RL' };

/** Contract cap on group nesting (a group may have a parent, not a grandparent). */
const MAX_GROUP_DEPTH = 2;

// ============================================================================
// Diagram-type dispatch
// ============================================================================

/**
 * Header keyword -> handler.
 *
 * ------------------------------------------------------------------------
 * SEAM — further diagram-type parsers plug in HERE.
 * Add `{ re, kind, parse: parseSomething }` entries below and delete the
 * matching row from NOT_YET_SUPPORTED. Everything downstream of the parse
 * function (IR validation, warnings, CLI, fence extraction) is type-agnostic
 * and needs no change.
 *
 * Still open on this seam: `architecture-beta` (out of scope by decision, not
 * by accident — its group/junction/edge-direction model needs machinery none of
 * the parsers below have) and `requirementDiagram` / `block-beta`.
 * ------------------------------------------------------------------------
 */
const DIAGRAM_DISPATCH = [
    { re: /^(?:flowchart|graph)(?:-elk)?(?![\w-])/i, kind: 'flowchart', parse: parseFlowchart },
    { re: /^erDiagram(?![\w-])/, kind: 'erDiagram', parse: parseErDiagram },
    { re: /^stateDiagram(?:-v2)?(?![\w-])/, kind: 'stateDiagram', parse: parseStateDiagram },
    { re: /^classDiagram(?:-v2)?(?![\w-])/, kind: 'classDiagram', parse: parseClassDiagram },
    { re: /^C4(?:Context|Container|Component)(?![\w-])/, kind: 'c4', parse: parseC4 },
    { re: /^mindmap(?![\w-])/, kind: 'mindmap', parse: parseMindmap },
    { re: /^timeline(?![\w-])/, kind: 'timeline', parse: parseTimeline }
];

/**
 * Types the design covers but this phase does not implement yet. `why`, when
 * present, replaces the generic "not yet supported" tail — it is there for the
 * cases where the gap is a decision rather than a to-do.
 */
const NOT_YET_SUPPORTED = [
    {
        re: /^C4(?:Dynamic|Deployment)(?![\w-])/,
        name: 'C4Dynamic / C4Deployment',
        why: 'only C4Context / C4Container / C4Component are supported — the dynamic and deployment variants add numbered interaction ordering and nested deployment nodes, which have no IR fields'
    },
    { re: /^architecture(?:-beta)?(?![\w-])/, name: 'architecture' },
    {
        re: /^sequenceDiagram(?![\w-])/,
        name: 'sequenceDiagram',
        why: 'a faithful uuBml rendering is structurally impossible, not merely unimplemented: every message would need its own connector, so a participant sending N messages would need N sockets on one side of its icon, which uuBml convention (Rule 2b) forbids. Reduce the interaction to an activity chain by hand — or convert it as a flowchart — and state what was lost'
    },
    { re: /^requirementDiagram(?![\w-])/, name: 'requirementDiagram' },
    { re: /^block(?:-beta)?(?![\w-])/, name: 'block' }
];

/** Chart types that are out of scope for the whole feature, not just this phase. */
const OUT_OF_SCOPE = [
    { re: /^gantt(?![\w-])/, name: 'gantt' },
    { re: /^pie(?![\w-])/, name: 'pie' },
    { re: /^journey(?![\w-])/, name: 'journey' },
    { re: /^quadrantChart(?![\w-])/, name: 'quadrantChart' },
    { re: /^sankey(?:-beta)?(?![\w-])/, name: 'sankey' },
    { re: /^xychart(?:-beta)?(?![\w-])/, name: 'xychart' },
    { re: /^gitGraph(?![\w-])/, name: 'gitGraph' },
    { re: /^packet(?:-beta)?(?![\w-])/, name: 'packet' }
];

// ============================================================================
// Errors
// ============================================================================

/**
 * Build the one error shape this module throws: message names the 1-based line
 * and quotes the offending line verbatim.
 * @param {number} lineNo - 1-based line number in the mermaid source
 * @param {string} lineText - the offending source line
 * @param {string} message - what is wrong
 * @returns {Error} error ready to throw
 */
function parseError(lineNo, lineText, message) {
    const quoted = String(lineText == null ? '' : lineText).trim();
    const err = new Error(`mermaid-parse: line ${lineNo}: ${message}\n  ${lineNo} | ${quoted}`);
    err.line = lineNo;
    err.source = quoted;
    return err;
}

// ============================================================================
// Text normalisation and pre-processing
// ============================================================================

/**
 * Normalise line endings. Real-world mermaid files written on Windows arrive
 * with CRLF; a lone CR still turns up in files touched by old tooling.
 * @param {string} text - raw source
 * @returns {string} source with '\n' line endings only
 */
function normalizeNewlines(text) {
    return String(text).replace(/\r\n?/g, '\n');
}

/**
 * Scan a string, reporting for each index whether it sits inside a quoted run.
 * Quotes recognised: '"' and Mermaid's markdown-string backtick.
 * @param {string} s - string to scan
 * @returns {Array<boolean>} inQuote[i] === true when s[i] is inside quotes
 */
function quoteMask(s) {
    const mask = new Array(s.length).fill(false);
    let quote = null;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (quote) {
            mask[i] = true;
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === '`') {
            quote = ch;
            mask[i] = true;
        }
    }
    return mask;
}

/**
 * Strip a trailing `%% comment` from a statement, ignoring `%%` inside quotes.
 * @param {string} s - a single source line
 * @returns {string} the line without its trailing comment
 */
function stripTrailingComment(s) {
    const mask = quoteMask(s);
    for (let i = 0; i < s.length - 1; i++) {
        if (!mask[i] && s[i] === '%' && s[i + 1] === '%') return s.slice(0, i);
    }
    return s;
}

/**
 * Split on a separator character, ignoring separators inside quotes or inside
 * bracket/brace/paren nesting.
 * @param {string} s - string to split
 * @param {string} sep - single separator character
 * @returns {Array<{text: string, offset: number}>} pieces with their offsets
 */
function splitTopLevel(s, sep) {
    const mask = quoteMask(s);
    const out = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (mask[i]) continue;
        if (ch === '[' || ch === '(' || ch === '{') depth++;
        else if (ch === ']' || ch === ')' || ch === '}') depth = Math.max(0, depth - 1);
        else if (ch === sep && depth === 0) {
            out.push({ text: s.slice(start, i), offset: start });
            start = i + 1;
        }
    }
    out.push({ text: s.slice(start), offset: start });
    return out;
}

/**
 * Net brace balance of a line, ignoring quoted regions.
 * @param {string} s - line to weigh
 * @returns {number} '{' count minus '}' count outside quotes
 */
function braceBalance(s) {
    const mask = quoteMask(s);
    let n = 0;
    for (let i = 0; i < s.length; i++) {
        if (mask[i]) continue;
        if (s[i] === '{') n++;
        else if (s[i] === '}') n--;
    }
    return n;
}

/**
 * Turn raw mermaid text into statements ready for the type parsers.
 *
 * Handles, in order: YAML frontmatter, `%%{init}%%` directives (possibly
 * multi-line), whole-line `%%` comments, multi-line `@{ ... }` node metadata
 * and `accDescr { ... }` blocks, trailing comments, and `;` statement
 * separators. Every emitted statement keeps the 1-based line it started on.
 *
 * @param {string} src - newline-normalised source
 * @returns {{statements: Array<{text: string, line: number, raw: string}>,
 *            warnings: Array<string>, frontmatter: Object|null,
 *            frontmatterLine: number, firstComment: {text: string, line: number}|null}}
 */
function preprocess(src) {
    const lines = src.split('\n');
    const warnings = [];
    const statements = [];
    let firstComment = null;
    let frontmatter = null;
    let frontmatterLine = 0;

    let i = 0;

    // --- YAML frontmatter (--- ... ---) must be the very first thing ---------
    let firstContent = 0;
    while (firstContent < lines.length && lines[firstContent].trim() === '') firstContent++;
    if (firstContent < lines.length && lines[firstContent].trim() === '---') {
        let j = firstContent + 1;
        while (j < lines.length && lines[j].trim() !== '---') j++;
        if (j >= lines.length) {
            throw parseError(firstContent + 1, lines[firstContent],
                'unterminated YAML frontmatter block (no closing "---")');
        }
        frontmatter = {};
        frontmatterLine = firstContent + 1;
        for (let k = firstContent + 1; k < j; k++) {
            const m = /^\s*([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(lines[k]);
            if (m) frontmatter[m[1]] = unquote(m[2].trim());
        }
        i = j + 1;
    }

    for (; i < lines.length; i++) {
        const raw = lines[i];
        const lineNo = i + 1;
        let text = raw.trim();
        if (text === '') continue;

        // --- %%{ init } %% directive, possibly spanning lines ---------------
        if (text.startsWith('%%{')) {
            let end = i;
            while (end < lines.length && !lines[end].includes('}%%')) end++;
            if (end >= lines.length) {
                throw parseError(lineNo, raw, 'unterminated %%{ ... }%% directive');
            }
            warnings.push(`line ${lineNo}: %%{init}%% directive ignored — theme/config directives have no IR equivalent`);
            i = end;
            continue;
        }

        // --- whole-line comment --------------------------------------------
        if (text.startsWith('%%')) {
            const body = text.replace(/^%%+/, '').trim();
            if (body && !firstComment) firstComment = { text: body, line: lineNo };
            continue;
        }

        // --- accDescr { ... } block ----------------------------------------
        if (/^accDescr\s*\{/.test(text)) {
            let acc = text;
            let end = i;
            while (braceBalance(acc) > 0 && end + 1 < lines.length) {
                end++;
                acc += '\n' + lines[end];
            }
            if (braceBalance(acc) > 0) {
                throw parseError(lineNo, raw, 'unterminated accDescr { ... } block');
            }
            const inner = acc.slice(acc.indexOf('{') + 1, acc.lastIndexOf('}'));
            statements.push({ text: `accDescr: ${inner.trim().replace(/\s*\n\s*/g, ' ')}`, line: lineNo, raw });
            i = end;
            continue;
        }

        // --- multi-line `A@{ ... }` node metadata ---------------------------
        if (/@\s*\{/.test(text) && braceBalance(text) > 0) {
            let acc = text;
            let end = i;
            while (braceBalance(acc) > 0 && end + 1 < lines.length) {
                end++;
                // '\n' (not ' ') because a multi-line @{} block separates its
                // key: value pairs by newline, not by comma.
                acc += '\n' + lines[end].trim();
            }
            if (braceBalance(acc) > 0) {
                throw parseError(lineNo, raw, 'unterminated @{ ... } node metadata block');
            }
            text = acc;
            i = end;
        }

        text = stripTrailingComment(text).trim();
        if (text === '') continue;

        for (const piece of splitTopLevel(text, ';')) {
            const stmt = piece.text.trim();
            if (stmt) statements.push({ text: stmt, line: lineNo, raw });
        }
    }

    return { statements, warnings, frontmatter, frontmatterLine, firstComment };
}

/**
 * Remove one layer of surrounding quotes (double quotes or Mermaid's
 * markdown-string backticks).
 * @param {string} s - possibly quoted text
 * @returns {string} unquoted text
 */
function unquote(s) {
    let out = String(s).trim();
    for (let pass = 0; pass < 2; pass++) {
        if (out.length >= 2 && ((out[0] === '"' && out.endsWith('"')) || (out[0] === '`' && out.endsWith('`')))) {
            out = out.slice(1, -1).trim();
        }
    }
    return out;
}

// ============================================================================
// Labels
// ============================================================================

/** The handful of entity escapes Mermaid documents for label text. */
const ENTITIES = {
    '#quot;': '"', '#semi;': ';', '#colon;': ':', '#hash;': '#', '#amp;': '&',
    '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#39;': "'", '&nbsp;': ' '
};

/**
 * Normalise a raw label: unquote, decode entities, turn `<br/>` and literal
 * `\n` into real newlines, collapse to at most 3 lines (the IR contract's cap —
 * extra lines are folded into the third, never dropped).
 * @param {string} raw - label text as written in the source
 * @param {{warnings: Array<string>, line: number, id: string}} ctx - warning sink
 * @returns {string} the IR label
 */
function normalizeLabel(raw, ctx) {
    let s = unquote(raw);
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/\\n/g, '\n');
    for (const [entity, ch] of Object.entries(ENTITIES)) {
        s = s.split(entity).join(ch);
    }
    let lines = s.split('\n').map((l) => l.trim()).filter((l) => l !== '');
    if (lines.length === 0) return '';
    if (lines.length > 3) {
        const folded = lines.slice(2).join(' ');
        ctx.warnings.push(`line ${ctx.line}: label of "${ctx.id}" had ${lines.length} lines — lines 3+ folded into one (IR caps labels at 3 lines)`);
        lines = [lines[0], lines[1], folded];
    }
    return lines.join('\n');
}

// ============================================================================
// Node shapes
// ============================================================================

/**
 * Bracket forms, longest opener first so `((` never shadows `(((`.
 * `ends` lists the accepted closers with the shape token each implies — that is
 * how `[/x/]` (parallelogram) and `[/x\]` (trapezoid) are told apart.
 */
const SHAPE_DELIMS = [
    { open: '(((', ends: [[')))', 'doublecircle']] },
    { open: '((', ends: [['))', 'circle']] },
    { open: '([', ends: [['])', 'stadium']] },
    { open: '[[', ends: [[']]', 'subroutine']] },
    { open: '[(', ends: [[')]', 'cylinder']] },
    { open: '[/', ends: [['/]', 'parallelogram'], ['\\]', 'trapezoid']] },
    { open: '[\\', ends: [['\\]', 'parallelogram'], ['/]', 'trapezoid']] },
    { open: '{{', ends: [['}}', 'hexagon']] },
    { open: '{', ends: [['}', 'rhombus']] },
    { open: '[', ends: [[']', 'rect']] },
    { open: '(', ends: [[')', 'round']] },
    // The asymmetric `>text]` form opens with no bracket, so its closing `]`
    // needs a seeded depth to balance against.
    { open: '>', ends: [[']', '@odd']], seed: { '[': 1 } }
];

/**
 * Mermaid's newer `@{ shape: ... }` names (and their documented aliases)
 * mapped onto contract shape tokens. Names absent from this table yield
 * `shape: null` plus a warning — the consumer's neutral `object` fallback.
 */
const AT_SHAPE_ALIASES = {
    rect: 'rect', rectangle: 'rect', box: 'rect', proc: 'rect', process: 'rect',
    rounded: 'round', 'rounded-rectangle': 'round', event: 'round',
    stadium: 'stadium', pill: 'stadium', terminal: 'stadium',
    subproc: 'subroutine', subprocess: 'subroutine', subroutine: 'subroutine',
    'framed-rectangle': 'subroutine', 'fr-rect': 'subroutine',
    cyl: 'cylinder', cylinder: 'cylinder', db: 'cylinder', database: 'cylinder',
    'cylindrical-container': 'cylinder',
    circle: 'circle', circ: 'circle',
    diam: 'rhombus', diamond: 'rhombus', decision: 'rhombus', question: 'rhombus',
    hex: 'hexagon', hexagon: 'hexagon', prepare: 'hexagon',
    'lean-r': 'parallelogram', 'lean-right': 'parallelogram', 'in-out': 'parallelogram',
    'lean-l': 'parallelogram', 'lean-left': 'parallelogram', 'out-in': 'parallelogram',
    doc: 'parallelogram', document: 'parallelogram', 'lin-doc': 'parallelogram',
    'trap-b': 'trapezoid', 'trapezoid-bottom': 'trapezoid', priority: 'trapezoid',
    trapezoid: 'trapezoid',
    'trap-t': 'trapezoid', 'trapezoid-top': 'trapezoid', manual: 'trapezoid',
    'inv-trapezoid': 'trapezoid',
    'dbl-circ': 'doublecircle', 'double-circle': 'doublecircle', doublecircle: 'doublecircle'
};

/**
 * Is this character legal inside a Mermaid node id? Ids stay ASCII-safe plus
 * anything above U+00A0 so Czech/Slovak identifiers work; the IR contract's id
 * pattern is enforced separately in validateIr().
 * @param {string} ch - single character
 * @returns {boolean} true when the character may appear in an id
 */
function isIdChar(ch) {
    return /[A-Za-z0-9_]/.test(ch) || ch.charCodeAt(0) > 0x9f;
}

/**
 * Find the closer of a bracketed label, tracking quotes and nesting so
 * `A[Label [x] (y)]` and `A[(db)]` both terminate correctly.
 * @param {string} s - statement text
 * @param {number} start - index just after the opener
 * @param {{open: string, ends: Array<Array<string>>}} delim - the opener entry
 * @returns {{end: number, next: number, token: string}|null} match, or null
 */
function findLabelEnd(s, start, delim) {
    const counts = { '[': 0, '(': 0, '{': 0 };
    const pairs = { ']': '[', ')': '(', '}': '{' };
    for (const ch of delim.open) if (counts[ch] !== undefined) counts[ch]++;
    if (delim.seed) for (const [ch, n] of Object.entries(delim.seed)) counts[ch] += n;

    let quote = null;
    for (let i = start; i < s.length; i++) {
        const ch = s[i];
        if (quote) {
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === '"' || ch === '`') { quote = ch; continue; }

        for (const [closer, token] of delim.ends) {
            if (s.startsWith(closer, i)) {
                const trial = Object.assign({}, counts);
                for (const c of closer) if (pairs[c]) trial[pairs[c]]--;
                if (trial['['] === 0 && trial['('] === 0 && trial['{'] === 0) {
                    return { end: i, next: i + closer.length, token };
                }
            }
        }
        if (counts[ch] !== undefined) counts[ch]++;
        else if (pairs[ch]) counts[pairs[ch]] = Math.max(0, counts[pairs[ch]] - 1);
    }
    return null;
}

/**
 * Parse the `key: value` pairs of an `A@{ shape: rect, label: "x" }` block.
 * @param {string} body - text between the braces
 * @returns {Array<{key: string, value: string}>} pairs in source order
 */
function parseAtBlock(body) {
    const out = [];
    const pieces = [];
    for (const comma of splitTopLevel(body, ',')) {
        for (const nl of splitTopLevel(comma.text, '\n')) pieces.push(nl.text);
    }
    for (const piece of pieces) {
        const t = piece.trim();
        if (!t) continue;
        const idx = t.indexOf(':');
        if (idx < 0) { out.push({ key: t, value: '' }); continue; }
        out.push({ key: t.slice(0, idx).trim(), value: t.slice(idx + 1).trim() });
    }
    return out;
}

// ============================================================================
// Links
// ============================================================================

/**
 * A complete link: `-->`, `---`, `----`, `--o`, `--x`, `<-->`, `o--o`, `x--x`,
 * `==>`, `===`, `-.->`, `-.-`, `-..->`, plus every extended length.
 *
 * Mermaid's own lexer distinguishes a complete link from the opening half of a
 * text link by the trailing character: solid needs 2+ dashes followed by one of
 * `-`, `>`, `o`, `x`, so `---` is a complete open link while a bare `--` starts
 * the `A -- text --> B` form. The same rule holds for `==` and `-.`.
 */
const COMPLETE_LINK_RE = /^([<ox])?(?:(-{2,})([->ox])|(={2,})([=>ox])|(-?\.+-)([>ox])?)/;

/** The `A -- text --> B` / `A == t ==> B` / `A -. t .-> B` forms. */
const TEXT_LINK_RE = /^([<ox])?(?:--([^|]*?)(-{2,})([>ox])?|==([^|]*?)(={2,})([>ox])?|-\.([^|]*?)(\.-+)([>ox])?)/;

/**
 * Structural arrowheads that are NOT flowchart syntax but that uuBml's own
 * mermaid review export (`bml-to-mermaid.js`) writes under a `flowchart`
 * header, because uuBml's inheritance / composition / aggregation relation
 * types have no flowchart equivalent. Mermaid itself rejects them there.
 *
 * Accepting exactly these three — after both real flowchart link forms have
 * failed, and always with a warning — is what keeps a uuBml -> mermaid ->
 * uuBml round-trip parseable. Direction is kept exactly as written, which is
 * the direction the export emits (IR `from` -> IR `to`); it is NOT the
 * classDiagram reading of the same token, which the classDiagram parser
 * handles separately and inverts.
 */
const EXPORTED_RELATION_ARROWS = [
    ['--|>', 'inheritance'],
    ['*--', 'composition'],
    ['o--', 'aggregation']
];

/**
 * Try to read a link at `s[i]`.
 * @param {string} s - statement text
 * @param {number} i - index to match at
 * @returns {{kind: string, tail: string|null, head: string|null,
 *            label: string|null, next: number, text: string}|null} link or null
 */
function readLink(s, i) {
    const rest = s.slice(i);

    const complete = COMPLETE_LINK_RE.exec(rest);
    if (complete) {
        const [full, tail, solid, solidEnd, thick, thickEnd, dotted, dottedEnd] = complete;
        let kind = null;
        let head = null;
        if (solid) {
            kind = 'solid';
            head = solidEnd === '-' ? null : solidEnd;
        } else if (thick) {
            kind = 'thick';
            head = thickEnd === '=' ? null : thickEnd;
        } else if (dotted) {
            kind = 'dotted';
            head = dottedEnd || null;
        }
        return { kind, tail: tail || null, head, label: null, next: i + full.length, text: full };
    }

    const withText = TEXT_LINK_RE.exec(rest);
    if (withText) {
        const [full, tail, solidMid, , solidHead, thickMid, , thickHead, dottedMid, , dottedHead] = withText;
        let kind = 'solid';
        let mid = solidMid;
        let head = solidHead;
        if (thickMid !== undefined) { kind = 'thick'; mid = thickMid; head = thickHead; }
        if (dottedMid !== undefined) { kind = 'dotted'; mid = dottedMid; head = dottedHead; }
        const label = (mid || '').trim();
        return {
            kind,
            tail: tail || null,
            head: head || null,
            label: label || null,
            next: i + full.length,
            text: full
        };
    }

    for (const [token, preset] of EXPORTED_RELATION_ARROWS) {
        if (rest.startsWith(token)) {
            return {
                kind: 'solid',
                tail: null,
                head: '>',
                label: null,
                next: i + token.length,
                text: token,
                exportedPreset: preset
            };
        }
    }
    return null;
}

/**
 * Map a parsed link onto IR `preset` / `lineStyle`, recording every collapse.
 *
 * Collapses (all warned): thick `==>` has no uuBml equivalent; the `o` / `x`
 * pointers have no equivalent; a `<-->` bidirectional relation is not in the IR
 * contract, so it becomes a plain arrow rather than an invented field.
 *
 * @param {{kind: string, tail: string|null, head: string|null, text: string}} link - parsed link
 * @param {string} from - source node id (for the warning text)
 * @param {string} to - target node id (for the warning text)
 * @param {number} lineNo - 1-based line
 * @param {Array<string>} warnings - warning sink
 * @returns {{preset: string, lineStyle: string}} IR edge styling
 */
function linkToPreset(link, from, to, lineNo, warnings) {
    const where = `${from} ${link.text.trim()} ${to}`;
    if (link.exportedPreset) {
        warnings.push(`line ${lineNo}: "${link.text.trim()}" in "${where}" is not flowchart syntax — accepted as a "${link.exportedPreset}" relation because uuBml's mermaid review export emits it; direction kept as written (${from} -> ${to})`);
        return { preset: link.exportedPreset, lineStyle: 'solid' };
    }
    const lineStyle = link.kind === 'dotted' ? 'dashed' : 'solid';
    let preset = link.head ? 'arrow' : 'line';

    if (link.kind === 'thick') {
        warnings.push(`line ${lineNo}: thick link "${where}" has no uuBml equivalent — emitted as ${preset === 'arrow' ? 'a plain arrow' : 'a plain line'}`);
    }
    if (link.head === 'o' || link.head === 'x') {
        preset = 'arrow';
        warnings.push(`line ${lineNo}: link "${where}" ends with the "${link.head}" pointer (${link.head === 'o' ? 'circle' : 'cross'}) — no uuBml equivalent, emitted as a plain arrow`);
    }
    if (link.tail) {
        preset = 'arrow';
        warnings.push(`line ${lineNo}: link "${where}" is bidirectional ("${link.tail}" tail) — the IR has no bidirectional relation, emitted as a single arrow ${from} -> ${to}`);
    }
    return { preset, lineStyle };
}

// ============================================================================
// classDef / style colours -> importance
// ============================================================================

/**
 * Fill colour -> importance. Mermaid styling is decorative and uuBml
 * importance is semantic, so this is a documented guess, warned about every
 * time it fires. Rules are tried in order; the first match wins.
 *
 *   saturation <= 0.15 (grey)  and lightness >= 0.78  -> low
 *   saturation <= 0.15 (grey)  otherwise              -> normal
 *   hue 330-20   (red)                                -> problem
 *   hue  20-70   (yellow / orange)                    -> highest
 *   hue  70-170  (green)                              -> objective
 *   hue 170-330  (blue / purple)                      -> high
 */
const IMPORTANCE_RULES = [
    { name: 'grey (light)', test: (h, s, l) => s <= 0.15 && l >= 0.78, importance: 'low' },
    { name: 'grey', test: (h, s) => s <= 0.15, importance: 'normal' },
    { name: 'red', test: (h) => h >= 330 || h < 20, importance: 'problem' },
    { name: 'yellow/orange', test: (h) => h >= 20 && h < 70, importance: 'highest' },
    { name: 'green', test: (h) => h >= 70 && h < 170, importance: 'objective' },
    { name: 'blue/purple', test: (h) => h >= 170 && h < 330, importance: 'high' }
];

/** Small named-colour table — the names that actually show up in mermaid styles. */
const NAMED_COLORS = {
    red: '#ff0000', crimson: '#dc143c', tomato: '#ff6347', salmon: '#fa8072',
    orange: '#ffa500', gold: '#ffd700', yellow: '#ffff00', khaki: '#f0e68c',
    green: '#008000', lime: '#00ff00', lightgreen: '#90ee90', seagreen: '#2e8b57',
    blue: '#0000ff', navy: '#000080', lightblue: '#add8e6', skyblue: '#87ceeb',
    cyan: '#00ffff', teal: '#008080', purple: '#800080', violet: '#ee82ee',
    magenta: '#ff00ff', pink: '#ffc0cb',
    grey: '#808080', gray: '#808080', lightgrey: '#d3d3d3', lightgray: '#d3d3d3',
    darkgrey: '#a9a9a9', darkgray: '#a9a9a9', silver: '#c0c0c0',
    white: '#ffffff', black: '#000000'
};

/**
 * Convert a CSS colour to HSL. Supports #rgb, #rrggbb, rgb()/rgba() and the
 * named colours above.
 * @param {string} color - CSS colour string
 * @returns {{h: number, s: number, l: number}|null} HSL, or null if unparseable
 */
function colorToHsl(color) {
    let c = String(color).trim().toLowerCase();
    if (NAMED_COLORS[c]) c = NAMED_COLORS[c];

    let r;
    let g;
    let b;
    let m = /^#([0-9a-f]{3})$/.exec(c);
    if (m) {
        r = parseInt(m[1][0] + m[1][0], 16);
        g = parseInt(m[1][1] + m[1][1], 16);
        b = parseInt(m[1][2] + m[1][2], 16);
    } else if ((m = /^#([0-9a-f]{6})$/.exec(c))) {
        r = parseInt(m[1].slice(0, 2), 16);
        g = parseInt(m[1].slice(2, 4), 16);
        b = parseInt(m[1].slice(4, 6), 16);
    } else if ((m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c))) {
        r = Number(m[1]);
        g = Number(m[2]);
        b = Number(m[3]);
    } else {
        return null;
    }

    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    const d = max - min;
    let h = 0;
    let s = 0;
    if (d !== 0) {
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        else if (max === gn) h = ((bn - rn) / d + 2) * 60;
        else h = ((rn - gn) / d + 4) * 60;
    }
    return { h, s, l };
}

/**
 * Map a fill colour onto an importance level.
 * @param {string} color - CSS colour from a `fill:` declaration
 * @returns {{importance: string, band: string}|null} mapping, or null
 */
function importanceFromFill(color) {
    const hsl = colorToHsl(color);
    if (!hsl) return null;
    for (const rule of IMPORTANCE_RULES) {
        if (rule.test(hsl.h, hsl.s, hsl.l)) return { importance: rule.importance, band: rule.name };
    }
    return null;
}

/**
 * Pull the `fill:` value out of a mermaid style declaration list.
 * @param {string} styleText - e.g. `fill:#f9f,stroke:#333,stroke-width:2px`
 * @returns {string|null} the fill value, or null when absent
 */
function extractFill(styleText) {
    const m = /(?:^|[;,\s])fill\s*:\s*([^;,]+)/i.exec(styleText);
    return m ? m[1].trim() : null;
}

// ============================================================================
// Flowchart parser
// ============================================================================

/**
 * Parse the `flowchart` / `graph` subset into the IR.
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseFlowchart(ctx) {
    const warnings = ctx.warnings;
    const header = ctx.header;

    const nodes = new Map();        // id -> IR node
    const rawEdges = [];            // pre-dedupe edges
    const groups = new Map();       // id -> IR group
    const classDefs = new Map();    // class name -> {importance, band, fill}
    const nodeClasses = new Map();  // node id -> [class names]
    const nodeStyles = new Map();   // node id -> {importance, band, fill, line}
    let defaultClass = null;

    let direction = null;
    let title = null;
    let desc = null;

    // --- header ------------------------------------------------------------
    const headerMatch = /^(flowchart|graph)(-elk)?\s*(.*)$/i.exec(header.text);
    if (!headerMatch) {
        throw parseError(header.line, header.raw, `could not read flowchart header "${header.text}"`);
    }
    if (headerMatch[2]) {
        warnings.push(`line ${header.line}: "flowchart-elk" treated as a plain flowchart — the ELK renderer hint has no IR equivalent`);
    }
    const headerDir = headerMatch[3].trim();
    if (headerDir === '') {
        direction = 'TD';
        warnings.push(`line ${header.line}: header has no direction — defaulted to TD`);
    } else if (DIRECTIONS[headerDir.toUpperCase()]) {
        direction = DIRECTIONS[headerDir.toUpperCase()];
    } else {
        throw parseError(header.line, header.raw,
            `unsupported flowchart direction "${headerDir}" (supported: TD, TB, BT, LR, RL)`);
    }

    // --- group stack -------------------------------------------------------
    // A frame with flattened=true is a subgraph beyond the contract's depth cap:
    // no group is created and its members join the innermost allowed group.
    const stack = [];

    /**
     * Innermost group id a node declared right now belongs to.
     * @returns {string|null} group id, or null at top level
     */
    function currentGroup() {
        for (let i = stack.length - 1; i >= 0; i--) {
            if (!stack[i].flattened) return stack[i].id;
        }
        return null;
    }

    /**
     * Generate an id that does not collide with anything declared so far.
     * @param {string} prefix - id prefix
     * @returns {string} unused id
     */
    function freshId(prefix) {
        let n = 1;
        let id = `${prefix}${n}`;
        while (nodes.has(id) || groups.has(id)) {
            n++;
            id = `${prefix}${n}`;
        }
        return id;
    }

    /**
     * Create or update a node from a parsed spec.
     * @param {Object} spec - {id, shape, label, classes}
     * @param {number} lineNo - 1-based line
     * @param {string} raw - source line
     * @returns {Object} the IR node
     */
    function touchNode(spec, lineNo, raw) {
        let node = nodes.get(spec.id);
        if (!node) {
            node = {
                id: spec.id,
                label: spec.label != null ? spec.label : spec.id,
                shape: spec.shape || null,
                type: null,
                importance: null,
                badge: null,
                plural: false,
                textWidth: null,
                group: currentGroup()
            };
            nodes.set(spec.id, node);
        } else {
            if (spec.label != null && spec.label !== node.label) {
                if (node.labelExplicit) {
                    warnings.push(`line ${lineNo}: node "${spec.id}" re-declared with a different label — "${spec.label.replace(/\n/g, ' ')}" replaces "${node.label.replace(/\n/g, ' ')}"`);
                }
                node.label = spec.label;
            }
            if (spec.shape && spec.shape !== node.shape) {
                if (node.shape) {
                    warnings.push(`line ${lineNo}: node "${spec.id}" re-declared with shape "${spec.shape}" — replaces "${node.shape}"`);
                }
                node.shape = spec.shape;
            }
            const g = currentGroup();
            if (g && node.group && g !== node.group) {
                warnings.push(`line ${lineNo}: node "${spec.id}" also appears inside subgraph "${g}" — kept in "${node.group}" (a node belongs to one group)`);
            } else if (g && !node.group) {
                node.group = g;
            }
        }
        if (spec.label != null) node.labelExplicit = true;
        if (spec.classes && spec.classes.length) {
            const list = nodeClasses.get(spec.id) || [];
            for (const c of spec.classes) if (!list.includes(c)) list.push(c);
            nodeClasses.set(spec.id, list);
        }
        return node;
    }

    /**
     * Read one node spec (`id`, `id[Label]`, `id@{ shape: ... }`, `id:::cls`).
     * @param {string} s - statement text
     * @param {number} i - index to start at
     * @param {number} lineNo - 1-based line
     * @param {string} raw - source line
     * @returns {{spec: Object, next: number}} spec plus the new index
     */
    function readNodeSpec(s, i, lineNo, raw) {
        const start = i;
        while (i < s.length && isIdChar(s[i])) i++;
        if (i === start) {
            throw parseError(lineNo, raw,
                `unsupported syntax at "${s.slice(start, start + 24)}" — expected a node id`);
        }
        const id = s.slice(start, i);
        const spec = { id, shape: null, label: null, classes: [] };

        // `id@{ shape: rect, label: "x" }`
        const atMatch = /^@\s*\{/.exec(s.slice(i));
        if (atMatch) {
            const braceStart = i + atMatch[0].length - 1;
            const found = findLabelEnd(s, braceStart + 1, { open: '{', ends: [['}', 'at']] });
            if (!found) {
                throw parseError(lineNo, raw, `unterminated @{ ... } block for node "${id}"`);
            }
            const body = s.slice(braceStart + 1, found.end);
            for (const { key, value } of parseAtBlock(body)) {
                const k = key.toLowerCase();
                if (k === 'shape') {
                    const name = unquote(value).toLowerCase();
                    const token = AT_SHAPE_ALIASES[name];
                    if (token) {
                        spec.shape = token;
                    } else {
                        warnings.push(`line ${lineNo}: node "${id}" uses @{ shape: ${name} }, which has no IR shape token — shape left unset (consumer falls back to "object")`);
                    }
                } else if (k === 'label' || k === 'title') {
                    spec.label = normalizeLabel(value, { warnings, line: lineNo, id });
                } else {
                    warnings.push(`line ${lineNo}: node "${id}" @{ ${key}: ${value} } ignored — no IR equivalent`);
                }
            }
            i = found.next;
        } else {
            for (const delim of SHAPE_DELIMS) {
                if (!s.startsWith(delim.open, i)) continue;
                const found = findLabelEnd(s, i + delim.open.length, delim);
                if (!found) {
                    throw parseError(lineNo, raw,
                        `unterminated "${delim.open}" label for node "${id}"`);
                }
                const inner = s.slice(i + delim.open.length, found.end);
                spec.label = normalizeLabel(inner, { warnings, line: lineNo, id });
                if (found.token === '@odd') {
                    warnings.push(`line ${lineNo}: node "${id}" uses the asymmetric ">text]" shape, which has no IR shape token — shape left unset (consumer falls back to "object")`);
                } else {
                    spec.shape = found.token;
                }
                i = found.next;
                break;
            }
        }

        // `:::className`
        while (s.startsWith(':::', i)) {
            i += 3;
            const cs = i;
            while (i < s.length && /[A-Za-z0-9_-]/.test(s[i])) i++;
            if (i === cs) {
                throw parseError(lineNo, raw, `":::" with no class name after node "${id}"`);
            }
            spec.classes.push(s.slice(cs, i));
        }
        return { spec, next: i };
    }

    /**
     * Split a node/edge statement into alternating node groups and links.
     * @param {string} s - statement text
     * @param {number} lineNo - 1-based line
     * @param {string} raw - source line
     * @returns {Array<Object>} [{type:'nodes',specs}|{type:'link',link}, ...]
     */
    function readParts(s, lineNo, raw) {
        const parts = [];
        let i = 0;
        let expecting = 'nodes';
        while (i < s.length) {
            while (i < s.length && /\s/.test(s[i])) i++;
            if (i >= s.length) break;

            if (expecting === 'nodes') {
                const specs = [];
                for (;;) {
                    while (i < s.length && /\s/.test(s[i])) i++;
                    const read = readNodeSpec(s, i, lineNo, raw);
                    specs.push(read.spec);
                    i = read.next;
                    while (i < s.length && /\s/.test(s[i])) i++;
                    if (s[i] === '&') { i++; continue; }
                    break;
                }
                parts.push({ type: 'nodes', specs });
                expecting = 'link';
                continue;
            }

            const link = readLink(s, i);
            if (!link) {
                throw parseError(lineNo, raw,
                    `unsupported syntax at "${s.slice(i, i + 24)}" — expected a link (-->, ---, -.->, ==>, --o, --x)`);
            }
            i = link.next;
            // `-->|label|`
            while (i < s.length && /\s/.test(s[i])) i++;
            if (s[i] === '|') {
                const close = s.indexOf('|', i + 1);
                if (close < 0) {
                    throw parseError(lineNo, raw, 'unterminated |edge label|');
                }
                const inner = s.slice(i + 1, close);
                if (link.label) {
                    warnings.push(`line ${lineNo}: link carries a label twice ("${link.label}" and "${inner.trim()}") — kept the |...| form`);
                }
                link.label = normalizeLabel(inner, { warnings, line: lineNo, id: 'edge label' });
                i = close + 1;
            } else if (link.label) {
                link.label = normalizeLabel(link.label, { warnings, line: lineNo, id: 'edge label' });
            }
            parts.push({ type: 'link', link });
            expecting = 'nodes';
        }
        if (parts.length && parts[parts.length - 1].type === 'link') {
            throw parseError(lineNo, raw, 'statement ends with a link and no target node');
        }
        return parts;
    }

    // --- statements --------------------------------------------------------
    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        // subgraph
        let m = /^subgraph\b\s*(.*)$/i.exec(text);
        if (m) {
            const rest = m[1].trim();
            let id = null;
            let label = null;
            if (rest === '') {
                id = freshId('subgraph');
                label = id;
                warnings.push(`line ${line}: anonymous subgraph — generated id "${id}"`);
            } else if (/^["`]/.test(rest)) {
                label = normalizeLabel(rest, { warnings, line, id: 'subgraph' });
                id = freshId('subgraph');
                warnings.push(`line ${line}: subgraph "${label.replace(/\n/g, ' ')}" has no id — generated "${id}"`);
            } else {
                // `subgraph id`, `subgraph id [Title]`, `subgraph id["Title"]`,
                // `subgraph id(Title)` — otherwise the whole rest is a title.
                let k = 0;
                while (k < rest.length && isIdChar(rest[k])) k++;
                const idPart = rest.slice(0, k);
                const tail = rest.slice(k).trim();
                if (idPart && tail === '') {
                    id = idPart;
                    label = idPart;
                } else if (idPart && /^\[[\s\S]*\]$/.test(tail)) {
                    id = idPart;
                    label = normalizeLabel(tail.slice(1, -1), { warnings, line, id: idPart });
                } else if (idPart && /^\([\s\S]*\)$/.test(tail)) {
                    id = idPart;
                    label = normalizeLabel(tail.slice(1, -1), { warnings, line, id: idPart });
                } else {
                    label = normalizeLabel(rest, { warnings, line, id: 'subgraph' });
                    id = freshId('subgraph');
                    warnings.push(`line ${line}: subgraph title "${label.replace(/\n/g, ' ')}" is not a usable id — generated "${id}"`);
                }
            }

            const depth = stack.filter((f) => !f.flattened).length + 1;
            if (depth > MAX_GROUP_DEPTH) {
                const host = currentGroup();
                warnings.push(`line ${line}: subgraph "${id}" nests ${depth} deep — the IR caps group nesting at ${MAX_GROUP_DEPTH}, so it was flattened into "${host}" (its nodes join that group)`);
                stack.push({ id, flattened: true });
                continue;
            }
            if (groups.has(id) || nodes.has(id)) {
                throw parseError(line, raw, `subgraph id "${id}" is already used by another node or subgraph`);
            }
            groups.set(id, { id, label, parent: currentGroup(), importance: null });
            stack.push({ id, flattened: false, line });
            continue;
        }

        // end
        if (/^end$/i.test(text)) {
            if (!stack.length) {
                throw parseError(line, raw, 'unexpected "end" — no open subgraph');
            }
            stack.pop();
            continue;
        }

        // direction
        m = /^direction\s+([A-Za-z]{1,2})$/i.exec(text);
        if (m) {
            const want = DIRECTIONS[m[1].toUpperCase()];
            if (!want) {
                throw parseError(line, raw, `unsupported direction "${m[1]}" (supported: TD, TB, BT, LR, RL)`);
            }
            const inside = stack.length > 0;
            if (!inside) {
                if (want !== direction) {
                    warnings.push(`line ${line}: top-level "direction ${m[1]}" overrides the header direction ${direction}`);
                    direction = want;
                }
            } else if (want !== direction) {
                warnings.push(`line ${line}: "direction ${m[1]}" inside subgraph "${currentGroup()}" conflicts with the diagram direction ${direction} — the IR carries one global direction, the inner one was dropped`);
            }
            continue;
        }

        // classDef
        m = /^classDef\s+([^\s]+)\s+(.*)$/i.exec(text);
        if (m) {
            const names = m[1].split(',').map((n) => n.trim()).filter(Boolean);
            const fill = extractFill(m[2]);
            for (const name of names) {
                if (!fill) {
                    warnings.push(`line ${line}: classDef "${name}" has no fill colour — no importance inferred`);
                    classDefs.set(name, { importance: null, fill: null });
                    continue;
                }
                const mapped = importanceFromFill(fill);
                if (!mapped) {
                    warnings.push(`line ${line}: classDef "${name}" fill "${fill}" could not be read as a colour — no importance inferred`);
                    classDefs.set(name, { importance: null, fill });
                    continue;
                }
                classDefs.set(name, { importance: mapped.importance, band: mapped.band, fill, line });
                if (name === 'default') defaultClass = name;
            }
            continue;
        }

        // class
        m = /^class\s+([^\s]+)\s+([A-Za-z0-9_,-]+)$/i.exec(text);
        if (m) {
            const ids = m[1].split(',').map((n) => n.trim()).filter(Boolean);
            const names = m[2].split(',').map((n) => n.trim()).filter(Boolean);
            for (const id of ids) {
                const list = nodeClasses.get(id) || [];
                for (const name of names) if (!list.includes(name)) list.push(name);
                nodeClasses.set(id, list);
            }
            continue;
        }

        // style
        m = /^style\s+([^\s]+)\s+(.*)$/i.exec(text);
        if (m) {
            const ids = m[1].split(',').map((n) => n.trim()).filter(Boolean);
            const fill = extractFill(m[2]);
            for (const id of ids) {
                if (!fill) {
                    warnings.push(`line ${line}: style on "${id}" has no fill colour — ignored (stroke/width have no IR equivalent)`);
                    continue;
                }
                const mapped = importanceFromFill(fill);
                if (!mapped) {
                    warnings.push(`line ${line}: style on "${id}" fill "${fill}" could not be read as a colour — ignored`);
                    continue;
                }
                nodeStyles.set(id, { importance: mapped.importance, band: mapped.band, fill, line });
            }
            continue;
        }

        // accessibility
        m = /^accTitle\s*:\s*(.*)$/i.exec(text);
        if (m) {
            const value = unquote(m[1]);
            if (!title && value) {
                title = value;
                warnings.push(`line ${line}: accTitle used as the diagram title ("${value}")`);
            } else {
                warnings.push(`line ${line}: accTitle ignored — a title is already set`);
            }
            continue;
        }
        m = /^accDescr\s*:\s*(.*)$/i.exec(text);
        if (m) {
            const value = unquote(m[1]);
            if (!desc && value) {
                desc = value;
                warnings.push(`line ${line}: accDescr used as the diagram desc ("${value}")`);
            } else {
                warnings.push(`line ${line}: accDescr ignored — a desc is already set`);
            }
            continue;
        }

        // ignored-with-a-warning statements
        if (/^click\b/i.test(text)) {
            warnings.push(`line ${line}: "click" interaction ignored — uuBml diagrams carry no click handlers`);
            continue;
        }
        if (/^linkStyle\b/i.test(text)) {
            warnings.push(`line ${line}: "linkStyle" ignored — per-link styling has no IR equivalent`);
            continue;
        }

        // constructs that would otherwise mis-parse as a node
        if (/^note\b/i.test(text)) {
            throw parseError(line, raw,
                '"note" is not valid in a mermaid flowchart and is not supported — use a subgraph or move the text into a label');
        }
        // A reserved keyword that reached this point did not match its own
        // grammar above; parsing it as a node id would silently invent one.
        const reserved = /^(classDef|class|style|direction|subgraph|accTitle|accDescr)\b/i.exec(text);
        if (reserved) {
            throw parseError(line, raw,
                `malformed "${reserved[1]}" statement — could not be read, and parsing it as a node would invent one`);
        }

        // node / edge statement
        const parts = readParts(text, line, raw);
        if (!parts.length) continue;

        const groupsOfSpecs = [];
        for (const part of parts) {
            if (part.type === 'nodes') {
                groupsOfSpecs.push(part.specs.map((spec) => touchNode(spec, line, raw)));
            }
        }
        let gi = 0;
        for (const part of parts) {
            if (part.type !== 'link') continue;
            const left = groupsOfSpecs[gi];
            const right = groupsOfSpecs[gi + 1];
            gi++;
            for (const a of left) {
                for (const b of right) {
                    rawEdges.push({ from: a.id, to: b.id, link: part.link, line, raw });
                }
            }
        }
    }

    if (stack.length) {
        const open = stack[stack.length - 1];
        throw parseError(open.line || 1, `subgraph ${open.id}`,
            `subgraph "${open.id}" is never closed (missing "end")`);
    }

    // --- edges: self-edge drop, dedupe, styling ---------------------------
    const edges = [];
    const seen = new Set();
    for (const re of rawEdges) {
        if (re.from === re.to) {
            warnings.push(`line ${re.line}: self-edge on "${re.from}" dropped — uuBml has no self-loop notation`);
            continue;
        }
        const { preset, lineStyle } = linkToPreset(re.link, re.from, re.to, re.line, warnings);
        const label = re.link.label || null;
        const key = JSON.stringify([re.from, re.to, label || '']);
        if (seen.has(key)) {
            warnings.push(`line ${re.line}: duplicate edge ${re.from} -> ${re.to}${label ? ` ("${label}")` : ''} dropped`);
            continue;
        }
        seen.add(key);
        edges.push({
            id: `e${edges.length + 1}`,
            from: re.from,
            to: re.to,
            label,
            preset,
            lineStyle,
            flow: false
        });
    }

    // --- importance: style > class > classDef default ---------------------
    for (const node of nodes.values()) {
        delete node.labelExplicit;
        const styled = nodeStyles.get(node.id);
        if (styled) {
            node.importance = styled.importance;
            warnings.push(`line ${styled.line}: style fill "${styled.fill}" on "${node.id}" read as ${styled.band} -> importance "${styled.importance}" (mermaid colour is decorative, uuBml importance is semantic)`);
            continue;
        }
        const classNames = nodeClasses.get(node.id) || [];
        let applied = null;
        for (const name of classNames) {
            const def = classDefs.get(name);
            if (!def) {
                warnings.push(`node "${node.id}" uses class "${name}", which has no classDef — ignored`);
                continue;
            }
            if (def.importance && !applied) applied = { name, def };
        }
        if (applied) {
            node.importance = applied.def.importance;
            warnings.push(`class "${applied.name}" fill "${applied.def.fill}" read as ${applied.def.band} -> importance "${applied.def.importance}" on "${node.id}"`);
            continue;
        }
        if (defaultClass && classDefs.get(defaultClass) && classDefs.get(defaultClass).importance) {
            const def = classDefs.get(defaultClass);
            node.importance = def.importance;
            warnings.push(`classDef default fill "${def.fill}" read as ${def.band} -> importance "${def.importance}" on "${node.id}"`);
        }
    }

    // unknown class names never attached to a node
    for (const [id] of nodeClasses) {
        if (!nodes.has(id)) {
            warnings.push(`class/style names node "${id}", which is not declared in the diagram — ignored`);
        }
    }
    for (const [id] of nodeStyles) {
        if (!nodes.has(id)) {
            warnings.push(`style names node "${id}", which is not declared in the diagram — ignored`);
        }
    }

    return {
        kind: 'flowchart',
        direction,
        title,
        desc,
        nodes: Array.from(nodes.values()),
        edges,
        groups: Array.from(groups.values()),
        notes: [],
        warnings
    };
}

// ============================================================================
// Shared helpers for the non-flowchart parsers
// ============================================================================

/**
 * Escape a literal for use inside a RegExp.
 * @param {string} s - literal text
 * @returns {string} escaped text
 */
function escapeRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Turn arbitrary source text into an id that satisfies the IR contract's
 * `/^[A-Za-z0-9_.:-]+$/`, keeping it recognisable where possible.
 * @param {string} text - source text (entity name, node caption, ...)
 * @param {string} fallback - id root to use when nothing survives
 * @returns {string} an IR-legal id root (not yet deduplicated)
 */
function slugId(text, fallback) {
    const s = String(text == null ? '' : text)
        .trim()
        .replace(/[^A-Za-z0-9_.:-]+/g, '_')
        .replace(/^[_.:-]+|[_.:-]+$/g, '');
    return s === '' ? fallback : s;
}

/**
 * One id namespace shared by nodes and groups — the contract forbids a node and
 * a group carrying the same id, so both draw from here.
 * @returns {{claim: function(string, string): string, has: function(string): boolean}} registry
 */
function makeIdRegistry() {
    const taken = new Set();
    return {
        has: (id) => taken.has(id),
        /**
         * Reserve an id derived from `base`, suffixing `_2`, `_3`, ... on collision.
         * @param {string} base - preferred id text
         * @param {string} fallback - id root when `base` slugs away to nothing
         * @returns {string} the reserved id
         */
        claim(base, fallback) {
            const root = slugId(base, fallback);
            let id = root;
            let n = 2;
            while (taken.has(id)) {
                id = `${root}_${n}`;
                n += 1;
            }
            taken.add(id);
            return id;
        }
    };
}

/**
 * Build a fully-populated IR node so no parser can forget a contract field.
 * @param {string} id - IR node id
 * @param {string} label - caption
 * @param {Object} [extra] - fields to override (shape, type, badge, group, ...)
 * @returns {Object} IR node
 */
function irNode(id, label, extra) {
    return Object.assign({
        id,
        label: label == null ? id : String(label),
        shape: null,
        type: null,
        importance: null,
        badge: null,
        plural: false,
        textWidth: null,
        group: null
    }, extra || {});
}

/**
 * Apply the contract's edge invariants to collected raw edges: drop self-edges
 * and duplicate (from, to, label) triples, each with a warning, and number the
 * survivors.
 * @param {Array<{from: string, to: string, label: string|null, preset: string,
 *                lineStyle: string, line: number}>} rawEdges - collected edges
 * @param {Array<string>} warnings - warning sink
 * @returns {Array<Object>} IR edges
 */
function finalizeEdges(rawEdges, warnings) {
    const edges = [];
    const seen = new Set();
    for (const re of rawEdges) {
        if (re.from === re.to) {
            warnings.push(`line ${re.line}: self-relation on "${re.from}" dropped — uuBml has no self-loop notation`);
            continue;
        }
        const label = re.label || null;
        const key = JSON.stringify([re.from, re.to, label || '']);
        if (seen.has(key)) {
            warnings.push(`line ${re.line}: duplicate relation ${re.from} -> ${re.to}${label ? ` ("${label}")` : ''} dropped`);
            continue;
        }
        seen.add(key);
        edges.push({
            id: `e${edges.length + 1}`,
            from: re.from,
            to: re.to,
            label,
            preset: re.preset || 'arrow',
            lineStyle: re.lineStyle || 'solid',
            flow: false
        });
    }
    return edges;
}

/**
 * Consume the statements every diagram type shares: `title`, `accTitle`,
 * `accDescr`.
 * @param {string} text - statement text
 * @param {number} line - 1-based line
 * @param {{title: string|null, desc: string|null}} sink - where title/desc land
 * @param {Array<string>} warnings - warning sink
 * @returns {boolean} true when the statement was consumed
 */
function readMetaStatement(text, line, sink, warnings) {
    let m = /^title(?:\s+|\s*:\s*)([\s\S]*)$/i.exec(text);
    if (m) {
        const value = unquote(m[1].trim());
        if (value === '') {
            warnings.push(`line ${line}: empty "title" statement ignored`);
        } else if (sink.title) {
            warnings.push(`line ${line}: "title" ignored — a title is already set`);
        } else {
            sink.title = value;
        }
        return true;
    }
    m = /^accTitle\s*:\s*([\s\S]*)$/i.exec(text);
    if (m) {
        const value = unquote(m[1].trim());
        if (!sink.title && value) {
            sink.title = value;
            warnings.push(`line ${line}: accTitle used as the diagram title ("${value}")`);
        } else {
            warnings.push(`line ${line}: accTitle ignored — a title is already set`);
        }
        return true;
    }
    m = /^accDescr\s*:\s*([\s\S]*)$/i.exec(text);
    if (m) {
        const value = unquote(m[1].trim());
        if (!sink.desc && value) {
            sink.desc = value;
            warnings.push(`line ${line}: accDescr used as the diagram desc ("${value}")`);
        } else {
            warnings.push(`line ${line}: accDescr ignored — a desc is already set`);
        }
        return true;
    }
    return false;
}

/**
 * Statements that carry only presentation and have no IR equivalent. Shared by
 * every non-flowchart parser: dropped, never silently.
 * @param {string} text - statement text
 * @param {number} line - 1-based line
 * @param {Array<string>} warnings - warning sink
 * @returns {boolean} true when the statement was consumed
 */
function readIgnorableStatement(text, line, warnings) {
    const m = /^(classDef|class|cssClass|style|click|callback|link|linkStyle)\b/i.exec(text);
    if (m) {
        warnings.push(`line ${line}: "${m[1]}" ignored — styling and interaction have no IR equivalent outside a flowchart, where colour maps to importance`);
        return true;
    }
    return false;
}

// ============================================================================
// erDiagram parser
// ============================================================================

/**
 * Cardinality token -> readable multiplicity. `}o` / `o{` (zero-or-more)
 * collapses onto the conventional `N` rather than `0..N` so the common
 * `||--o{` reads as the familiar `1:N`; the optionality is the one thing this
 * mapping loses, and it is stated here rather than warned per edge.
 */
const ER_CARDINALITY = {
    '|o': '0..1',
    'o|': '0..1',
    '||': '1',
    '}o': 'N',
    'o{': 'N',
    '}|': '1..N',
    '|{': '1..N'
};

/** An erDiagram entity name: bare, or quoted when it contains spaces. */
const ER_ENTITY = '(?:"[^"]*"|[A-Za-z0-9_$][A-Za-z0-9_$.-]*)';

/** `CUSTOMER ||--o{ ORDER : places` (the trailing `: label` is mandatory). */
const ER_REL_RE = new RegExp(
    `^(${ER_ENTITY})\\s*([|}o{]{2})(--|\\.\\.)([|}o{]{2})\\s*(${ER_ENTITY})\\s*:\\s*([\\s\\S]*)$`
);

/** `ORDER`, `ORDER {`, `ORDER["Alias"] {`, `p[Person]`. */
const ER_DECL_RE = new RegExp(`^(${ER_ENTITY})\\s*(?:\\[([^\\]]*)\\])?\\s*(\\{)?$`);

/**
 * Parse the `erDiagram` subset into the IR.
 *
 * Entities become the documented objectstore shape — a plain `object` icon
 * carrying the `uujson` `{}` badge, which reads as "this entity is its own
 * schema (collection)". Relationships become `association` connectors whose
 * label carries the cardinality pair plus the relationship's own verb.
 *
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>,
 *          options: Object}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseErDiagram(ctx) {
    const warnings = ctx.warnings;
    const withMembers = !!(ctx.options && ctx.options.withMembers);
    const ids = makeIdRegistry();
    const meta = { title: null, desc: null };

    const entities = new Map();   // source name -> IR node
    const members = new Map();    // source name -> [attribute text]
    const rawEdges = [];
    const notes = [];
    let openBlock = null;         // entity whose { ... } attribute block is open
    let openBlockLine = 0;

    const headerRest = ctx.header.text.replace(/^erDiagram\s*/, '').trim();
    if (headerRest !== '') {
        throw parseError(ctx.header.line, ctx.header.raw,
            `unsupported text after the "erDiagram" header ("${headerRest}") — erDiagram takes no direction or options`);
    }

    /**
     * Create (or fetch) the IR node for one entity.
     * @param {string} name - entity name as written (may be quoted)
     * @param {string|null} aliasLabel - `["Alias"]` caption, when present
     * @param {number} lineNo - 1-based line
     * @param {string} raw - source line
     * @returns {Object} the IR node
     */
    function touchEntity(name, aliasLabel, lineNo, raw) {
        const key = unquote(name);
        if (key === '') throw parseError(lineNo, raw, 'entity name is empty');
        let node = entities.get(key);
        if (!node) {
            const id = ids.claim(key, 'entity');
            if (id !== key) {
                warnings.push(`line ${lineNo}: entity name "${key}" is not a legal IR id — emitted as id "${id}" (the caption keeps the original name)`);
            }
            node = irNode(id, aliasLabel != null && aliasLabel !== '' ? aliasLabel : key, {
                shape: 'entity',
                type: 'object',
                badge: 'uujson'
            });
            entities.set(key, node);
        } else if (aliasLabel != null && aliasLabel !== '' && aliasLabel !== node.label) {
            warnings.push(`line ${lineNo}: entity "${key}" re-declared with caption "${aliasLabel}" — replaces "${node.label}"`);
            node.label = aliasLabel;
        }
        return node;
    }

    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        // --- inside an attribute block -------------------------------------
        if (openBlock !== null) {
            if (text === '}') { openBlock = null; continue; }
            let body = text;
            let closes = false;
            if (body.endsWith('}')) { body = body.slice(0, -1).trim(); closes = true; }
            if (body !== '') {
                const attr = /^([A-Za-z0-9_$[\]<>().,-]+)\s+([A-Za-z0-9_$-]+)((?:\s+(?:PK|FK|UK))*)\s*(?:"([^"]*)")?$/i.exec(body);
                if (!attr) {
                    throw parseError(line, raw,
                        `could not read "${body}" as an erDiagram attribute (expected "type name [PK|FK|UK] ["comment"]")`);
                }
                const keys = attr[3].trim().replace(/\s+/g, ' ');
                const list = members.get(openBlock) || [];
                list.push(`${attr[1]} ${attr[2]}${keys ? ` ${keys}` : ''}`);
                members.set(openBlock, list);
            }
            if (closes) openBlock = null;
            continue;
        }

        if (readMetaStatement(text, line, meta, warnings)) continue;
        if (readIgnorableStatement(text, line, warnings)) continue;

        if (text === '}') {
            throw parseError(line, raw, 'unexpected "}" — no attribute block is open');
        }

        // --- relationship ---------------------------------------------------
        let m = ER_REL_RE.exec(text);
        if (m) {
            const leftCard = ER_CARDINALITY[m[2]];
            const rightCard = ER_CARDINALITY[m[4]];
            if (!leftCard || !rightCard) {
                throw parseError(line, raw,
                    `unsupported erDiagram cardinality "${m[2]}${m[3]}${m[4]}" (supported: |o, ||, }o, }| on the left and o|, ||, o{, |{ on the right)`);
            }
            const from = touchEntity(m[1], null, line, raw);
            const to = touchEntity(m[5], null, line, raw);
            const verb = normalizeLabel(m[6], { warnings, line, id: 'relationship label' });
            const cards = `${leftCard}:${rightCard}`;
            rawEdges.push({
                from: from.id,
                to: to.id,
                label: verb ? `${verb} (${cards})` : cards,
                preset: 'association',
                lineStyle: m[3] === '..' ? 'dashed' : 'solid',
                line
            });
            continue;
        }

        // --- entity declaration (with or without an attribute block) --------
        m = ER_DECL_RE.exec(text);
        if (m) {
            const node = touchEntity(m[1], m[2] == null ? null : normalizeLabel(m[2], { warnings, line, id: m[1] }), line, raw);
            if (m[3]) {
                openBlock = unquote(m[1]);
                openBlockLine = line;
                if (!members.has(openBlock)) members.set(openBlock, []);
            }
            void node;
            continue;
        }

        throw parseError(line, raw,
            'unsupported erDiagram statement — expected a relationship ("A ||--o{ B : label"), an entity declaration, or an attribute block');
    }

    if (openBlock !== null) {
        throw parseError(openBlockLine, `${openBlock} {`,
            `attribute block of entity "${openBlock}" is never closed (missing "}")`);
    }

    // --- attributes: dropped by default, annotations under withMembers -----
    for (const [name, list] of members) {
        if (!list.length) continue;
        const node = entities.get(name);
        if (!node) continue;
        if (withMembers) {
            notes.push({ target: node.id, text: list.join('\n'), kind: 'annotation' });
        } else {
            warnings.push(`entity "${name}" has ${list.length} attribute(s) (${list.join('; ')}) — dropped per the class/ER member policy; the "{}" badge already marks the entity as its own schema. Pass options.withMembers to keep them as an annotation`);
        }
    }

    return {
        kind: 'erDiagram',
        direction: 'TD',
        title: meta.title,
        desc: meta.desc,
        nodes: Array.from(entities.values()),
        edges: finalizeEdges(rawEdges, warnings),
        groups: [],
        notes,
        warnings
    };
}

// ============================================================================
// stateDiagram / stateDiagram-v2 parser
// ============================================================================

/** `A --> B`, `[*] --> A`, `A --> [*] : label`. */
const STATE_TRANS_RE = /^(\[\*\]|[^\s:]+?)\s*-->\s*(\[\*\]|[^\s:]+?)\s*(?::\s*([\s\S]*))?$/;

/** `note left of X : text` / `note right of X` (block form, closed by `end note`). */
const STATE_NOTE_RE = /^note\s+(left of|right of|above of|below of|over)\s+([^\s:]+)\s*(?::\s*([\s\S]*))?$/i;

/**
 * Pseudo-state stereotypes. `choice` is a decision diamond, which uuBml has;
 * `fork` / `join` are UML synchronisation bars, which the icon library does not
 * carry at all (checked against references/icon-catalog.md) — they degrade onto
 * the decision diamond with a warning rather than inventing an icon code.
 */
const STATE_STEREOTYPES = {
    choice: { type: 'umlDecision', lossy: false },
    fork: { type: 'umlDecision', lossy: true },
    join: { type: 'umlDecision', lossy: true },
    end: { type: 'umlFinalState', lossy: false }
};

/**
 * Parse the `stateDiagram` / `stateDiagram-v2` subset into the IR.
 *
 * States become `activityState` icons, `[*]` becomes `umlInitialState` (as a
 * source) or `umlFinalState` (as a target) — one of each per composite scope —
 * and `state X { ... }` becomes a Block. A composite state is a group, and a
 * group is not an edge endpoint, so a transition naming one is re-attached to
 * the composite's entry state with a warning.
 *
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>,
 *          options: Object}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseStateDiagram(ctx) {
    const warnings = ctx.warnings;
    const ids = makeIdRegistry();
    const meta = { title: null, desc: null };

    const stateOrder = [];        // names in first-seen order
    const stateInfo = new Map();  // name -> {label, group, type, shape, idBase, line}
    const composites = new Map(); // name -> {groupId, memberNames, initial, line}
    const groups = new Map();     // group id -> IR group
    const rawEdges = [];          // {fromName, toName, label, line, raw}
    const rawNotes = [];          // {targetName, text, line, raw}
    const stack = [];             // [{name, groupId, flattened}]
    let direction = 'TD';
    let noteBlock = null;

    const headerRest = ctx.header.text.replace(/^stateDiagram(?:-v2)?\s*/, '').trim();
    if (headerRest !== '') {
        throw parseError(ctx.header.line, ctx.header.raw,
            `unsupported text after the "stateDiagram" header ("${headerRest}") — use a "direction" statement to set the direction`);
    }

    /**
     * Innermost group a declaration right now belongs to.
     * @returns {string|null} group id, or null at top level
     */
    function currentGroup() {
        for (let i = stack.length - 1; i >= 0; i--) {
            if (!stack[i].flattened) return stack[i].groupId;
        }
        return null;
    }

    /**
     * Register a name as a member of every composite currently open, so a
     * composite used as an edge endpoint can be resolved to an inner state.
     * @param {string} name - state name
     * @returns {void}
     */
    function registerMember(name) {
        for (const frame of stack) {
            const comp = composites.get(frame.name);
            if (comp && !comp.memberNames.includes(name)) comp.memberNames.push(name);
        }
    }

    /**
     * Create or update a plain state.
     * @param {string} name - state name as written
     * @param {number} lineNo - 1-based line
     * @param {Object} [extra] - {label, type, shape}
     * @returns {string} the state name (the key used everywhere else)
     */
    function touchState(name, lineNo, extra) {
        if (composites.has(name)) {
            if (extra && extra.label != null) {
                groups.get(composites.get(name).groupId) && (groups.get(composites.get(name).groupId).label = extra.label);
            }
            return name;
        }
        let info = stateInfo.get(name);
        if (!info) {
            info = {
                label: name,
                group: currentGroup(),
                type: 'activityState',
                shape: 'rect',
                idBase: name,
                line: lineNo
            };
            stateInfo.set(name, info);
            stateOrder.push(name);
            registerMember(name);
        }
        if (extra) {
            if (extra.label != null) info.label = extra.label;
            if (extra.type) info.type = extra.type;
            if (extra.shape !== undefined) info.shape = extra.shape;
        }
        return name;
    }

    /**
     * Create (once per scope) the initial or final pseudo-state node.
     * @param {'initial'|'final'} role - which pseudo-state
     * @param {number} lineNo - 1-based line
     * @returns {string} its internal name
     */
    function touchPseudo(role, lineNo) {
        const scope = stack.length ? stack[stack.length - 1].name : null;
        // ' ' cannot occur in a mermaid state name, so these synthetic
        // names can never collide with a real one.
        const name = ` ${role}@${scope || ''}`;
        if (!stateInfo.has(name)) {
            stateInfo.set(name, {
                label: '',
                group: currentGroup(),
                type: role === 'initial' ? 'umlInitialState' : 'umlFinalState',
                shape: role === 'initial' ? 'start' : 'end',
                idBase: `${role === 'initial' ? 'start' : 'end'}${scope ? `_${scope}` : ''}`,
                line: lineNo
            });
            stateOrder.push(name);
            registerMember(name);
        }
        if (role === 'initial' && scope && composites.has(scope) && !composites.get(scope).initial) {
            composites.get(scope).initial = name;
        }
        return name;
    }

    /**
     * Resolve a transition endpoint written in the source.
     * @param {string} ref - `[*]` or a state name
     * @param {'source'|'target'} side - which end of the transition
     * @param {number} lineNo - 1-based line
     * @returns {string} the internal name
     */
    function endpoint(ref, side, lineNo) {
        if (ref === '[*]') return touchPseudo(side === 'source' ? 'initial' : 'final', lineNo);
        return touchState(ref, lineNo);
    }

    /**
     * Open a composite state as a group, honouring the contract's depth cap.
     * @param {string} name - composite state name
     * @param {string} label - its caption
     * @param {number} lineNo - 1-based line
     * @returns {void}
     */
    function openComposite(name, label, lineNo) {
        if (stateInfo.has(name)) {
            // It was mentioned as a plain state before being declared composite;
            // nodes are not built until the end, so just retract it.
            stateInfo.delete(name);
        }
        const depth = stack.filter((f) => !f.flattened).length + 1;
        if (depth > MAX_GROUP_DEPTH) {
            const host = currentGroup();
            warnings.push(`line ${lineNo}: composite state "${name}" nests ${depth} deep — the IR caps group nesting at ${MAX_GROUP_DEPTH}, so it was flattened into "${host}" (its substates join that group)`);
            composites.set(name, { groupId: host, memberNames: [], initial: null, line: lineNo });
            stack.push({ name, groupId: host, flattened: true });
            registerMember(name);
            return;
        }
        const groupId = ids.claim(name, 'state');
        groups.set(groupId, { id: groupId, label, parent: currentGroup(), importance: null });
        composites.set(name, { groupId, memberNames: [], initial: null, line: lineNo });
        registerMember(name);
        stack.push({ name, groupId, flattened: false });
    }

    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        // --- inside a `note ... end note` block -----------------------------
        if (noteBlock) {
            if (/^end\s+note$/i.test(text)) {
                rawNotes.push({
                    targetName: noteBlock.targetName,
                    text: noteBlock.lines.join('\n'),
                    line: noteBlock.line,
                    raw: noteBlock.raw
                });
                noteBlock = null;
            } else {
                noteBlock.lines.push(text);
            }
            continue;
        }

        if (readMetaStatement(text, line, meta, warnings)) continue;
        if (readIgnorableStatement(text, line, warnings)) continue;

        // --- note ----------------------------------------------------------
        let m = STATE_NOTE_RE.exec(text);
        if (m) {
            if (m[3] === undefined) {
                noteBlock = { targetName: m[2], lines: [], line, raw };
            } else {
                rawNotes.push({ targetName: m[2], text: normalizeLabel(m[3], { warnings, line, id: 'note' }), line, raw });
            }
            continue;
        }
        if (/^note\b/i.test(text)) {
            throw parseError(line, raw,
                'unsupported "note" form — supported: "note left of X : text", "note right of X" ... "end note"');
        }
        if (/^end\s+note$/i.test(text)) {
            throw parseError(line, raw, 'unexpected "end note" — no note block is open');
        }

        // --- `}` closes a composite ----------------------------------------
        if (text === '}') {
            if (!stack.length) throw parseError(line, raw, 'unexpected "}" — no composite state is open');
            stack.pop();
            continue;
        }

        // --- direction ------------------------------------------------------
        m = /^direction\s+([A-Za-z]{1,2})$/i.exec(text);
        if (m) {
            const want = DIRECTIONS[m[1].toUpperCase()];
            if (!want) {
                throw parseError(line, raw, `unsupported direction "${m[1]}" (supported: TD, TB, BT, LR, RL)`);
            }
            if (stack.length && want !== direction) {
                warnings.push(`line ${line}: "direction ${m[1]}" inside composite state "${stack[stack.length - 1].name}" conflicts with the diagram direction ${direction} — the IR carries one global direction, the inner one was dropped`);
            } else {
                direction = want;
            }
            continue;
        }

        // --- concurrency divider -------------------------------------------
        if (/^--+$/.test(text)) {
            warnings.push(`line ${line}: the "--" concurrency divider is dropped — uuBml has no orthogonal-region notation, so the regions become plain sibling states`);
            continue;
        }

        // --- state "Long name" as alias [ { ] -------------------------------
        m = /^state\s+"([^"]*)"\s+as\s+([^\s{}]+)\s*(\{)?$/.exec(text);
        if (m) {
            const label = normalizeLabel(m[1], { warnings, line, id: m[2] });
            if (m[3]) openComposite(m[2], label, line);
            else touchState(m[2], line, { label });
            continue;
        }

        // --- state X <<fork|join|choice|end>> -------------------------------
        m = /^state\s+([^\s{}]+)\s*<<\s*([A-Za-z]+)\s*>>$/.exec(text);
        if (m) {
            const kind = m[2].toLowerCase();
            const stereo = STATE_STEREOTYPES[kind];
            if (!stereo) {
                throw parseError(line, raw,
                    `unsupported state stereotype "<<${m[2]}>>" (supported: <<choice>>, <<fork>>, <<join>>, <<end>>)`);
            }
            if (stereo.lossy) {
                warnings.push(`line ${line}: "${m[1]} <<${kind}>>" has no uuBml icon — the icon library carries no fork/join synchronisation bar, so it was emitted as the "umlDecision" diamond`);
            }
            touchState(m[1], line, { type: stereo.type, shape: null });
            continue;
        }

        // --- state X { | state X --------------------------------------------
        m = /^state\s+([^\s{}]+)\s*(\{)?$/.exec(text);
        if (m) {
            if (m[2]) openComposite(m[1], m[1], line);
            else touchState(m[1], line);
            continue;
        }
        if (/^state\b/i.test(text)) {
            throw parseError(line, raw,
                'malformed "state" statement — supported: "state X", "state X {", "state \\"Label\\" as X", "state X <<choice>>"');
        }

        // --- transition -----------------------------------------------------
        m = STATE_TRANS_RE.exec(text);
        if (m) {
            const fromName = endpoint(m[1], 'source', line);
            const toName = endpoint(m[2], 'target', line);
            rawEdges.push({
                fromName,
                toName,
                label: m[3] === undefined ? null : normalizeLabel(m[3], { warnings, line, id: 'transition label' }),
                line,
                raw
            });
            continue;
        }
        if (/-{2,}[>ox]|[.=]{1,2}>/.test(text)) {
            throw parseError(line, raw,
                'unsupported transition form — a state diagram has exactly one transition arrow, "-->"');
        }

        // --- X : description -----------------------------------------------
        m = /^([^\s:{}]+)\s*:\s*([\s\S]*)$/.exec(text);
        if (m) {
            touchState(m[1], line, { label: normalizeLabel(m[2], { warnings, line, id: m[1] }) });
            continue;
        }

        // --- bare state name ------------------------------------------------
        if (/^[^\s:{}]+$/.test(text)) {
            touchState(text, line);
            continue;
        }

        throw parseError(line, raw,
            'unsupported stateDiagram statement — expected a transition, a state declaration, a description ("X : text"), a note or "direction"');
    }

    if (noteBlock) {
        throw parseError(noteBlock.line, noteBlock.raw, 'note block is never closed (missing "end note")');
    }
    if (stack.length) {
        const open = stack[stack.length - 1];
        throw parseError(composites.get(open.name).line, `state ${open.name} {`,
            `composite state "${open.name}" is never closed (missing "}")`);
    }

    // --- childless composites are not groups, they are states --------------
    const childGroupParents = new Set(Array.from(groups.values()).map((g) => g.parent).filter(Boolean));
    for (const [name, comp] of composites) {
        const hasMembers = comp.memberNames.some((n) => stateInfo.has(n) || composites.has(n));
        if (hasMembers || (comp.groupId && childGroupParents.has(comp.groupId))) continue;
        warnings.push(`line ${comp.line}: composite state "${name}" is empty — emitted as a plain state instead of a Block (an empty Block has nothing to enclose)`);
        if (comp.groupId) groups.delete(comp.groupId);
        composites.delete(name);
        stateInfo.set(name, {
            label: name,
            group: comp.parentGroup || null,
            type: 'activityState',
            shape: 'rect',
            idBase: name,
            line: comp.line
        });
        stateOrder.push(name);
    }

    // --- build nodes -------------------------------------------------------
    const nodes = [];
    const nodeIdByName = new Map();
    for (const name of stateOrder) {
        const info = stateInfo.get(name);
        if (!info || nodeIdByName.has(name)) continue;
        const id = ids.claim(info.idBase, 'state');
        nodeIdByName.set(name, id);
        nodes.push(irNode(id, info.label, {
            shape: info.shape,
            type: info.type,
            group: info.group
        }));
    }

    /**
     * Resolve a state name to the node id an edge or note may point at.
     * @param {string} name - state name
     * @param {number} lineNo - 1-based line
     * @param {Set<string>} [seen] - recursion guard
     * @returns {string|null} node id, or null when nothing can carry it
     */
    function resolveName(name, lineNo, seen) {
        if (nodeIdByName.has(name)) return nodeIdByName.get(name);
        const comp = composites.get(name);
        if (!comp) return null;
        const guard = seen || new Set();
        if (guard.has(name)) return null;
        guard.add(name);
        const candidates = comp.initial ? [comp.initial].concat(comp.memberNames) : comp.memberNames;
        for (const member of candidates) {
            const resolved = resolveName(member, lineNo, guard);
            if (resolved) {
                warnings.push(`line ${lineNo}: "${name}" is a composite state, and a uuBml Block cannot be a connector endpoint — attached to its inner state "${resolved}" instead`);
                return resolved;
            }
        }
        return null;
    }

    const edges = [];
    for (const re of rawEdges) {
        const from = resolveName(re.fromName, re.line);
        const to = resolveName(re.toName, re.line);
        if (!from || !to) {
            throw parseError(re.line, re.raw,
                `transition endpoint "${!from ? re.fromName : re.toName}" could not be resolved to a state`);
        }
        edges.push({ from, to, label: re.label, preset: 'arrow', lineStyle: 'solid', line: re.line });
    }

    const notes = [];
    for (const note of rawNotes) {
        const target = resolveName(note.targetName, note.line);
        if (!target) {
            throw parseError(note.line, note.raw,
                `note targets "${note.targetName}", which is not a state in this diagram`);
        }
        notes.push({ target, text: note.text, kind: 'annotation' });
    }

    return {
        kind: 'stateDiagram',
        direction,
        title: meta.title,
        desc: meta.desc,
        nodes,
        edges: finalizeEdges(edges, warnings),
        groups: Array.from(groups.values()),
        notes,
        warnings
    };
}

// ============================================================================
// classDiagram parser
// ============================================================================

/**
 * classDiagram relation tokens, longest first so `<|--` is never read as `<--`.
 *
 * `invert` encodes the one thing that is easy to get backwards. Mermaid puts
 * the structural decoration at the *parent* end (`Parent <|-- Child`), while the
 * uuBml convention is `connect(child, parent)` — the IR edge always runs
 * *towards* the decorated end. So every left-decorated token inverts the pair
 * and every right-decorated one keeps it.
 */
const CLASS_RELATIONS = [
    { token: '<|--', preset: 'inheritance', lineStyle: 'solid', invert: true, name: 'inheritance' },
    { token: '<|..', preset: 'skip', lineStyle: 'dashed', invert: true, name: 'realization' },
    { token: '..|>', preset: 'skip', lineStyle: 'dashed', invert: false, name: 'realization' },
    { token: '--|>', preset: 'inheritance', lineStyle: 'solid', invert: false, name: 'inheritance' },
    { token: '<--', preset: 'arrow', lineStyle: 'solid', invert: true, name: 'association' },
    { token: '<..', preset: 'reference', lineStyle: 'dashed', invert: true, name: 'dependency' },
    { token: '-->', preset: 'arrow', lineStyle: 'solid', invert: false, name: 'association' },
    { token: '..>', preset: 'reference', lineStyle: 'dashed', invert: false, name: 'dependency' },
    { token: '--*', preset: 'composition', lineStyle: 'solid', invert: false, name: 'composition' },
    { token: '--o', preset: 'aggregation', lineStyle: 'solid', invert: false, name: 'aggregation' },
    { token: '*--', preset: 'composition', lineStyle: 'solid', invert: true, name: 'composition' },
    { token: 'o--', preset: 'aggregation', lineStyle: 'solid', invert: true, name: 'aggregation' },
    { token: '..', preset: 'optional', lineStyle: 'dashed', invert: false, name: 'dashed link' },
    { token: '--', preset: 'line', lineStyle: 'solid', invert: false, name: 'link' }
];

/** A class name, generics included (`List~int~`). */
const CLASS_NAME = '[A-Za-z0-9_$][A-Za-z0-9_$.~-]*';

/** `Company "1" *-- "many" Employee : employs`. */
const CLASS_REL_RE = new RegExp(
    `^(${CLASS_NAME})\\s*(?:"([^"]*)"\\s*)?(${CLASS_RELATIONS.map((r) => escapeRe(r.token)).join('|')})\\s*(?:"([^"]*)"\\s*)?(${CLASS_NAME})\\s*(?::\\s*([\\s\\S]*))?$`
);

/**
 * Parse the `classDiagram` / `classDiagram-v2` subset into the IR.
 *
 * Classes become plain `object` icons; `namespace` blocks become Blocks.
 * Attributes and methods are dropped with a warning (mapping policy 7) unless
 * `options.withMembers` turns them into one annotation per class.
 *
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>,
 *          options: Object}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseClassDiagram(ctx) {
    const warnings = ctx.warnings;
    const withMembers = !!(ctx.options && ctx.options.withMembers);
    const ids = makeIdRegistry();
    const meta = { title: null, desc: null };

    const classes = new Map();  // source name -> IR node
    const members = new Map();  // source name -> [member text]
    const groups = new Map();
    const rawEdges = [];
    const notes = [];
    let openClass = null;
    let openClassLine = 0;
    let namespaceId = null;
    let namespaceName = null;
    let namespaceLine = 0;
    let direction = 'TD';

    const headerRest = ctx.header.text.replace(/^classDiagram(?:-v2)?\s*/, '').trim();
    if (headerRest !== '') {
        throw parseError(ctx.header.line, ctx.header.raw,
            `unsupported text after the "classDiagram" header ("${headerRest}") — use a "direction" statement to set the direction`);
    }

    /**
     * Create or fetch a class node, stripping generics from its id.
     * @param {string} rawName - class name as written
     * @param {string|null} label - explicit caption, when the source gave one
     * @param {number} lineNo - 1-based line
     * @returns {Object} the IR node
     */
    function touchClass(rawName, label, lineNo) {
        let name = rawName;
        const generic = /~([^~]*)~/.exec(name);
        if (generic) {
            name = name.replace(/~[^~]*~/g, '');
            warnings.push(`line ${lineNo}: generic parameter "~${generic[1]}~" of class "${rawName}" dropped — uuBml captions carry no type parameters`);
        }
        let node = classes.get(name);
        if (!node) {
            const id = ids.claim(name, 'class');
            if (id !== name) {
                warnings.push(`line ${lineNo}: class name "${name}" is not a legal IR id — emitted as id "${id}"`);
            }
            node = irNode(id, label != null && label !== '' ? label : name, {
                shape: 'entity',
                type: 'object',
                group: namespaceId
            });
            classes.set(name, node);
        } else {
            if (label != null && label !== '' && label !== node.label) node.label = label;
            if (namespaceId && !node.group) node.group = namespaceId;
        }
        return node;
    }

    /**
     * Record one member (attribute, method or stereotype) of a class.
     * @param {string} name - owning class name
     * @param {string} member - member text as written
     * @returns {void}
     */
    function addMember(name, member) {
        const list = members.get(name) || [];
        list.push(member.trim());
        members.set(name, list);
    }

    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        // --- inside a class body -------------------------------------------
        if (openClass !== null) {
            if (text === '}') { openClass = null; continue; }
            let body = text;
            let closes = false;
            if (body.endsWith('}')) { body = body.slice(0, -1).trim(); closes = true; }
            if (body !== '') addMember(openClass, body);
            if (closes) openClass = null;
            continue;
        }

        if (readMetaStatement(text, line, meta, warnings)) continue;

        // --- `}` closes a namespace ----------------------------------------
        if (text === '}') {
            if (namespaceId === null) {
                throw parseError(line, raw, 'unexpected "}" — no class body or namespace is open');
            }
            namespaceId = null;
            namespaceName = null;
            continue;
        }

        // --- namespace N { -------------------------------------------------
        let m = /^namespace\s+([^\s{}]+)\s*\{$/.exec(text);
        if (m) {
            if (namespaceId !== null) {
                throw parseError(line, raw,
                    `namespace "${m[1]}" is nested inside namespace "${namespaceName}" — mermaid does not nest namespaces`);
            }
            namespaceId = ids.claim(m[1], 'namespace');
            namespaceName = m[1];
            namespaceLine = line;
            groups.set(namespaceId, { id: namespaceId, label: m[1], parent: null, importance: null });
            continue;
        }

        // --- direction ------------------------------------------------------
        m = /^direction\s+([A-Za-z]{1,2})$/i.exec(text);
        if (m) {
            const want = DIRECTIONS[m[1].toUpperCase()];
            if (!want) {
                throw parseError(line, raw, `unsupported direction "${m[1]}" (supported: TD, TB, BT, LR, RL)`);
            }
            direction = want;
            continue;
        }

        // --- notes ----------------------------------------------------------
        m = /^note\s+for\s+([^\s"]+)\s+"([\s\S]*)"$/.exec(text);
        if (m) {
            notes.push({
                forClass: m[1],
                text: normalizeLabel(m[2], { warnings, line, id: 'note' }),
                kind: 'annotation',
                line,
                raw
            });
            continue;
        }
        m = /^note\s+"([\s\S]*)"$/.exec(text);
        if (m) {
            notes.push({
                forClass: null,
                text: normalizeLabel(m[1], { warnings, line, id: 'note' }),
                kind: 'annotation',
                line,
                raw
            });
            continue;
        }
        if (/^note\b/i.test(text)) {
            throw parseError(line, raw,
                'unsupported "note" form — supported: `note "text"` and `note for X "text"`');
        }

        // --- <<interface>> X ------------------------------------------------
        m = /^<<\s*([A-Za-z]+)\s*>>\s*([^\s{}]+)$/.exec(text);
        if (m) {
            addMember(m[2], `<<${m[1]}>>`);
            touchClass(m[2], null, line);
            continue;
        }

        // --- class X ["Label"] [ { ] ----------------------------------------
        m = /^class\s+([^\s{}[\]:]+)\s*(?:\[\s*"([^"]*)"\s*\])?\s*(?::::([A-Za-z0-9_-]+))?\s*(\{)?$/.exec(text);
        if (m) {
            if (m[3]) {
                warnings.push(`line ${line}: ":::${m[3]}" style class on "${m[1]}" ignored — CSS classes have no IR equivalent`);
            }
            const node = touchClass(m[1], m[2] == null ? null : normalizeLabel(m[2], { warnings, line, id: m[1] }), line);
            if (m[4]) {
                openClass = m[1].replace(/~[^~]*~/g, '');
                openClassLine = line;
            }
            void node;
            continue;
        }
        if (/^class\s/i.test(text) && !CLASS_REL_RE.test(text)) {
            throw parseError(line, raw,
                'malformed "class" statement — supported: "class X", "class X {", `class X ["Label"]`');
        }

        if (readIgnorableStatement(text, line, warnings)) continue;

        // --- relation -------------------------------------------------------
        m = CLASS_REL_RE.exec(text);
        if (m) {
            const rel = CLASS_RELATIONS.find((r) => r.token === m[3]);
            const leftName = m[1];
            const rightName = m[5];
            const leftCard = m[2] == null ? null : m[2].trim();
            const rightCard = m[4] == null ? null : m[4].trim();
            const verb = m[6] === undefined ? null : normalizeLabel(m[6], { warnings, line, id: 'relation label' });

            const left = touchClass(leftName, null, line);
            const right = touchClass(rightName, null, line);
            const from = rel.invert ? right : left;
            const to = rel.invert ? left : right;
            const fromCard = rel.invert ? rightCard : leftCard;
            const toCard = rel.invert ? leftCard : rightCard;

            let cards = null;
            if (fromCard || toCard) cards = `${fromCard || '?'}:${toCard || '?'}`;
            let label = verb || null;
            if (cards) label = label ? `${label} (${cards})` : cards;

            rawEdges.push({
                from: from.id,
                to: to.id,
                label,
                preset: rel.preset,
                lineStyle: rel.lineStyle,
                line
            });
            continue;
        }

        // --- X : member -----------------------------------------------------
        m = new RegExp(`^(${CLASS_NAME})\\s*:\\s*([\\s\\S]+)$`).exec(text);
        if (m) {
            touchClass(m[1], null, line);
            addMember(m[1].replace(/~[^~]*~/g, ''), m[2]);
            continue;
        }

        // --- bare class name ------------------------------------------------
        if (new RegExp(`^${CLASS_NAME}$`).test(text)) {
            touchClass(text, null, line);
            continue;
        }

        throw parseError(line, raw,
            'unsupported classDiagram statement — expected a class declaration, a relation (<|--, *--, o--, -->, ..>, ..|>, --), a member ("X : +int age"), a note, a namespace or "direction"');
    }

    if (openClass !== null) {
        throw parseError(openClassLine, `class ${openClass} {`,
            `body of class "${openClass}" is never closed (missing "}")`);
    }
    if (namespaceId !== null) {
        throw parseError(namespaceLine, `namespace ${namespaceName} {`,
            `namespace "${namespaceName}" is never closed (missing "}")`);
    }

    // --- members: dropped by default, annotations under withMembers --------
    const irNotes = [];
    for (const [name, list] of members) {
        if (!list.length) continue;
        const node = classes.get(name);
        if (!node) {
            warnings.push(`members were declared for "${name}", which is not a class in this diagram — ignored`);
            continue;
        }
        if (withMembers) {
            irNotes.push({ target: node.id, text: list.join('\n'), kind: 'annotation' });
        } else {
            warnings.push(`class "${name}" has ${list.length} member(s) (${list.join('; ')}) — dropped per the class/ER member policy (a uuBml icon carries a caption, not a member list). Pass options.withMembers to keep them as an annotation`);
        }
    }
    for (const note of notes) {
        if (note.forClass === null) {
            irNotes.push({ target: null, text: note.text, kind: note.kind });
            continue;
        }
        const node = classes.get(note.forClass.replace(/~[^~]*~/g, ''));
        if (!node) {
            throw parseError(note.line, note.raw,
                `note targets class "${note.forClass}", which is not declared in this diagram`);
        }
        irNotes.push({ target: node.id, text: note.text, kind: note.kind });
    }

    return {
        kind: 'classDiagram',
        direction,
        title: meta.title,
        desc: meta.desc,
        nodes: Array.from(classes.values()),
        edges: finalizeEdges(rawEdges, warnings),
        groups: Array.from(groups.values()),
        notes: irNotes,
        warnings
    };
}

// ============================================================================
// C4Context / C4Container / C4Component parser
// ============================================================================

/**
 * C4 element macro (lower-cased) -> uuBml type. Every value is a real key of
 * bml-generator's STENCILS map; `shape` is filled in only where the contract's
 * shape table has a matching token, so `type` and `shape` never disagree.
 */
const C4_ELEMENTS = {
    person: { type: 'actor', shape: 'person' },
    system: { type: 'uusubapp', shape: 'system' },
    systemdb: { type: 'database', shape: null },
    systemqueue: { type: 'asyncQueue', shape: null },
    container: { type: 'server', shape: 'container' },
    containerdb: { type: 'database', shape: null },
    containerqueue: { type: 'asyncQueue', shape: null },
    component: { type: 'object', shape: null },
    componentdb: { type: 'database', shape: null },
    componentqueue: { type: 'asyncQueue', shape: null }
};

/** Boundary macros (lower-cased) that open a Block. */
const C4_BOUNDARIES = new Set([
    'boundary', 'enterprise_boundary', 'system_boundary',
    'container_boundary', 'component_boundary'
]);

/** `Rel`, `BiRel`, `Rel_D`, `Rel_Back_Neighbor`, ... */
const C4_REL_RE = /^(Bi)?Rel((?:_(?:Back|Neighbor|Up|Down|Left|Right|U|D|L|R))*)$/i;

/** Presentation-only macros: dropped with a warning. */
const C4_IGNORED_RE = /^(UpdateElementStyle|UpdateRelStyle|UpdateBoundaryStyle|UpdateLayoutConfig|Lay_[A-Za-z]+|SHOW_LEGEND|HIDE_STEREOTYPE|LAYOUT_[A-Za-z_]+|AddElementTag|AddRelTag|AddBoundaryTag)$/i;

/** `Macro(args...)` optionally opening a block. */
const C4_CALL_RE = /^([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]*)\)\s*(\{)?$/;

/**
 * Parse the `C4Context` / `C4Container` / `C4Component` subset into the IR.
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>,
 *          options: Object}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseC4(ctx) {
    const warnings = ctx.warnings;
    const withMembers = !!(ctx.options && ctx.options.withMembers);
    const ids = makeIdRegistry();
    const meta = { title: null, desc: null };

    const nodesByAlias = new Map();
    const groups = new Map();
    const stack = [];
    const rawEdges = [];
    const notes = [];

    const headerRest = ctx.header.text.replace(/^C4(?:Context|Container|Component)\s*/, '').trim();
    if (headerRest !== '') {
        throw parseError(ctx.header.line, ctx.header.raw,
            `unsupported text after the C4 header ("${headerRest}") — put the caption in a "title" statement`);
    }

    /**
     * Innermost boundary a declaration right now belongs to.
     * @returns {string|null} group id, or null at top level
     */
    function currentGroup() {
        for (let i = stack.length - 1; i >= 0; i--) {
            if (!stack[i].flattened) return stack[i].groupId;
        }
        return null;
    }

    /**
     * Split a macro argument list, unquoting each argument.
     * @param {string} body - text between the parentheses
     * @returns {Array<string>} the arguments
     */
    function args(body) {
        if (body.trim() === '') return [];
        return splitTopLevel(body, ',').map((p) => unquote(p.text.trim()));
    }

    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        if (readMetaStatement(text, line, meta, warnings)) continue;

        if (text === '}') {
            if (!stack.length) throw parseError(line, raw, 'unexpected "}" — no boundary is open');
            stack.pop();
            continue;
        }

        const call = C4_CALL_RE.exec(text);
        if (!call) {
            throw parseError(line, raw,
                'unsupported C4 statement — expected a macro call such as Person(alias, "Label"), System_Boundary(alias, "Label") { or Rel(a, b, "uses")');
        }
        const macro = call[1];
        const argv = args(call[2]);
        const opensBlock = !!call[3];
        const key = macro.toLowerCase();

        if (C4_IGNORED_RE.test(macro)) {
            warnings.push(`line ${line}: "${macro}" ignored — C4 styling and layout hints have no IR equivalent`);
            continue;
        }

        // --- boundaries -----------------------------------------------------
        if (C4_BOUNDARIES.has(key)) {
            if (!opensBlock) {
                throw parseError(line, raw, `"${macro}" must open a block with "{" — an empty boundary has nothing to enclose`);
            }
            if (argv.length < 1) {
                throw parseError(line, raw, `"${macro}" needs at least an alias argument`);
            }
            const label = argv[1] || argv[0];
            const depth = stack.filter((f) => !f.flattened).length + 1;
            if (depth > MAX_GROUP_DEPTH) {
                const host = currentGroup();
                warnings.push(`line ${line}: boundary "${argv[0]}" nests ${depth} deep — the IR caps group nesting at ${MAX_GROUP_DEPTH}, so it was flattened into "${host}" (its members join that group)`);
                stack.push({ groupId: host, flattened: true });
                continue;
            }
            const groupId = ids.claim(argv[0], 'boundary');
            groups.set(groupId, {
                id: groupId,
                label: normalizeLabel(label, { warnings, line, id: argv[0] }),
                parent: currentGroup(),
                importance: null
            });
            if (argv.length > 2) {
                warnings.push(`line ${line}: boundary "${argv[0]}" type argument "${argv[2]}" dropped — a uuBml Block carries a caption only`);
            }
            stack.push({ groupId, flattened: false });
            continue;
        }

        // --- relations ------------------------------------------------------
        const rel = C4_REL_RE.exec(macro);
        if (rel) {
            if (argv.length < 2) {
                throw parseError(line, raw, `"${macro}" needs at least a source and a target alias`);
            }
            const parts = rel[2] ? rel[2].split('_').filter(Boolean) : [];
            const back = parts.some((p) => /^back$/i.test(p));
            const hints = parts.filter((p) => !/^back$/i.test(p));
            if (hints.length) {
                warnings.push(`line ${line}: "${macro}" placement hint "${hints.join('_')}" dropped — the IR carries one global direction`);
            }
            if (rel[1]) {
                warnings.push(`line ${line}: "${macro}" is bidirectional — the IR has no bidirectional relation, emitted as a single arrow ${argv[0]} -> ${argv[1]}`);
            }
            const fromAlias = back ? argv[1] : argv[0];
            const toAlias = back ? argv[0] : argv[1];
            if (argv.length > 3) {
                warnings.push(`line ${line}: "${macro}" technology argument "${argv[3]}" dropped — a uuBml connector label carries one line of text`);
            }
            rawEdges.push({
                fromAlias,
                toAlias,
                label: argv[2] ? normalizeLabel(argv[2], { warnings, line, id: 'relation label' }) : null,
                line,
                raw
            });
            continue;
        }

        // --- elements -------------------------------------------------------
        const external = /_ext$/i.test(key);
        const baseKey = key.replace(/_ext$/i, '');
        const spec = C4_ELEMENTS[baseKey];
        if (!spec) {
            throw parseError(line, raw,
                `unsupported C4 macro "${macro}" — supported elements: Person, System, SystemDb, SystemQueue, Container, ContainerDb, ContainerQueue, Component, ComponentDb, ComponentQueue (each with an _Ext variant), boundaries and Rel/BiRel`);
        }
        if (opensBlock) {
            throw parseError(line, raw, `"${macro}" is an element, not a boundary — it cannot open a "{" block`);
        }
        if (argv.length < 1) {
            throw parseError(line, raw, `"${macro}" needs at least an alias argument`);
        }
        const alias = argv[0];
        if (nodesByAlias.has(alias)) {
            throw parseError(line, raw, `C4 alias "${alias}" is already used by another element`);
        }
        if (external) {
            warnings.push(`line ${line}: "${macro}" external marker has no IR equivalent — emitted as the same "${spec.type}" icon as ${macro.replace(/_ext$/i, '')}`);
        }
        const id = ids.claim(alias, 'element');
        const node = irNode(id, normalizeLabel(argv[1] || alias, { warnings, line, id: alias }), {
            shape: spec.shape,
            type: spec.type,
            group: currentGroup()
        });
        nodesByAlias.set(alias, node);

        const tail = argv.slice(2).filter((a) => a !== '' && !/^\$/.test(a));
        if (tail.length) {
            if (withMembers) {
                notes.push({ target: id, text: tail.join('\n'), kind: 'annotation' });
            } else {
                warnings.push(`line ${line}: description/technology of "${alias}" ("${tail.join(' — ')}") dropped — a uuBml icon carries a caption only. Pass options.withMembers to keep it as an annotation`);
            }
        }
    }

    if (stack.length) {
        throw parseError(ctx.header.line, ctx.header.raw,
            `${stack.length} C4 boundary block(s) are never closed (missing "}")`);
    }

    const edges = [];
    for (const re of rawEdges) {
        const from = nodesByAlias.get(re.fromAlias);
        const to = nodesByAlias.get(re.toAlias);
        if (!from || !to) {
            throw parseError(re.line, re.raw,
                `relation endpoint "${from ? re.toAlias : re.fromAlias}" is not a declared C4 element`);
        }
        edges.push({ from: from.id, to: to.id, label: re.label, preset: 'arrow', lineStyle: 'solid', line: re.line });
    }

    return {
        kind: 'c4',
        direction: 'TD',
        title: meta.title,
        desc: meta.desc,
        nodes: Array.from(nodesByAlias.values()),
        edges: finalizeEdges(edges, warnings),
        groups: Array.from(groups.values()),
        notes,
        warnings
    };
}

// ============================================================================
// mindmap parser
// ============================================================================

/**
 * Leading-whitespace width of a source line, tabs counted as 4 columns.
 * @param {string} raw - the source line
 * @returns {number} indentation width
 */
function indentWidth(raw) {
    const lead = /^[\t ]*/.exec(String(raw))[0];
    return lead.replace(/\t/g, '    ').length;
}

/**
 * Read one tree-shaped node (mindmap / timeline): `id[Label]`, `root((X))`, or
 * a bare run of text that is both id and caption.
 * @param {string} text - statement text
 * @param {number} lineNo - 1-based line
 * @param {string} raw - source line
 * @param {Array<string>} warnings - warning sink
 * @returns {{name: string, label: string, shape: string|null}} the node spec
 */
function readTreeNodeSpec(text, lineNo, raw, warnings) {
    let i = 0;
    while (i < text.length && isIdChar(text[i])) i++;
    const idPart = text.slice(0, i);
    const rest = text.slice(i);

    if (idPart !== '' && rest === '') {
        return { name: idPart, label: idPart, shape: null };
    }
    if (/^\)/.test(rest)) {
        warnings.push(`line ${lineNo}: the mindmap "${rest.startsWith('))') ? '))bang((' : ')cloud('}" shape has no IR shape token — shape left unset (consumer falls back to "object")`);
        const inner = rest.replace(/^\)+/, '').replace(/\(+$/, '');
        return { name: idPart || inner, label: normalizeLabel(inner, { warnings, line: lineNo, id: idPart || 'node' }), shape: null };
    }
    for (const delim of SHAPE_DELIMS) {
        if (!rest.startsWith(delim.open)) continue;
        const found = findLabelEnd(text, i + delim.open.length, delim);
        if (!found) {
            throw parseError(lineNo, raw, `unterminated "${delim.open}" label`);
        }
        if (text.slice(found.next).trim() !== '') break;
        const label = normalizeLabel(text.slice(i + delim.open.length, found.end),
            { warnings, line: lineNo, id: idPart || 'node' });
        let shape = found.token;
        if (shape === '@odd') {
            warnings.push(`line ${lineNo}: the asymmetric ">text]" shape has no IR shape token — shape left unset (consumer falls back to "object")`);
            shape = null;
        }
        return { name: idPart !== '' ? idPart : label, label, shape };
    }
    return {
        name: text,
        label: normalizeLabel(text, { warnings, line: lineNo, id: 'node' }),
        shape: null
    };
}

/**
 * Parse the `mindmap` subset into the IR: indentation defines the tree, and one
 * edge is emitted per parent -> child pair.
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>,
 *          options: Object}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseMindmap(ctx) {
    const warnings = ctx.warnings;
    const ids = makeIdRegistry();
    const meta = { title: null, desc: null };
    const nodes = [];
    const rawEdges = [];
    const stack = [];
    const derived = [];
    let roots = 0;

    /**
     * Add one tree node at the given indentation.
     * @param {{name: string, label: string, shape: string|null}} spec - node spec
     * @param {number} indent - indentation width
     * @param {number} lineNo - 1-based line
     * @returns {void}
     */
    function push(spec, indent, lineNo) {
        while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
        const id = ids.claim(spec.name, 'node');
        if (id !== spec.name) derived.push(`"${spec.name}" -> "${id}"`);
        nodes.push(irNode(id, spec.label, { shape: spec.shape }));
        if (stack.length) {
            rawEdges.push({
                from: stack[stack.length - 1].id,
                to: id,
                label: null,
                preset: 'arrow',
                lineStyle: 'solid',
                line: lineNo
            });
        } else {
            roots += 1;
            if (roots > 1) {
                warnings.push(`line ${lineNo}: "${spec.label.replace(/\n/g, ' ')}" is a second top-level node — a mindmap has one root, so it was emitted as an unconnected node`);
            }
        }
        stack.push({ indent, id });
    }

    const headerRest = ctx.header.text.replace(/^mindmap\s*/, '').trim();
    if (headerRest !== '') {
        push(readTreeNodeSpec(headerRest, ctx.header.line, ctx.header.raw, warnings), -1, ctx.header.line);
    }

    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        if (readMetaStatement(text, line, meta, warnings)) continue;
        if (/^::icon\(/.test(text)) {
            warnings.push(`line ${line}: "${text}" ignored — mindmap icon decorations have no IR equivalent`);
            continue;
        }
        if (/^:::/.test(text)) {
            warnings.push(`line ${line}: "${text}" ignored — CSS classes have no IR equivalent`);
            continue;
        }
        push(readTreeNodeSpec(text, line, raw, warnings), indentWidth(raw), line);
    }

    if (!nodes.length) {
        throw parseError(ctx.header.line, ctx.header.raw, 'mindmap has no nodes');
    }
    if (derived.length) {
        warnings.push(`mermaid mindmap nodes carry no ids — ${derived.length} id(s) were derived from the node text (${derived.slice(0, 5).join(', ')}${derived.length > 5 ? ', ...' : ''})`);
    }

    return {
        kind: 'mindmap',
        direction: 'TD',
        title: meta.title,
        desc: meta.desc,
        nodes,
        edges: finalizeEdges(rawEdges, warnings),
        groups: [],
        notes: [],
        warnings
    };
}

// ============================================================================
// timeline parser
// ============================================================================

/**
 * Parse the `timeline` subset into the IR.
 *
 * A timeline is a two-level structure (period, then its events) that uuBml has
 * no notation for, so it is flattened into one document-order chain of
 * `activityState` icons — warned once — with each `section` becoming a Block.
 *
 * @param {{statements: Array<Object>, header: Object, warnings: Array<string>,
 *          options: Object}} ctx - pre-processed input
 * @returns {Object} the IR (unvalidated; parseMermaid validates)
 */
function parseTimeline(ctx) {
    const warnings = ctx.warnings;
    const ids = makeIdRegistry();
    const meta = { title: null, desc: null };
    const nodes = [];
    const groups = new Map();
    const rawEdges = [];
    let group = null;
    let previous = null;
    let flattened = false;

    const headerRest = ctx.header.text.replace(/^timeline\s*/, '').trim();
    if (headerRest !== '') {
        throw parseError(ctx.header.line, ctx.header.raw,
            `unsupported text after the "timeline" header ("${headerRest}") — put the caption in a "title" statement`);
    }

    /**
     * Append one entry to the chain.
     * @param {string} text - the entry's text
     * @param {number} lineNo - 1-based line
     * @param {string} raw - source line
     * @returns {void}
     */
    function chain(text, lineNo, raw) {
        const spec = readTreeNodeSpec(text, lineNo, raw, warnings);
        const id = ids.claim(spec.name, 'entry');
        nodes.push(irNode(id, spec.label, {
            shape: spec.shape || 'rect',
            type: 'activityState',
            group
        }));
        if (previous) {
            rawEdges.push({ from: previous, to: id, label: null, preset: 'arrow', lineStyle: 'solid', line: lineNo });
        }
        previous = id;
    }

    for (const st of ctx.statements) {
        const { text, line, raw } = st;

        if (readMetaStatement(text, line, meta, warnings)) continue;

        let m = /^section\s+([\s\S]+)$/i.exec(text);
        if (m) {
            const label = normalizeLabel(m[1], { warnings, line, id: 'section' });
            const id = ids.claim(label, 'section');
            groups.set(id, { id, label, parent: null, importance: null });
            group = id;
            continue;
        }

        const parts = splitTopLevel(text, ':').map((p) => p.text.trim()).filter((p) => p !== '');
        if (!parts.length) {
            throw parseError(line, raw, 'empty timeline entry');
        }
        if (parts.length > 1 && !flattened) {
            flattened = true;
            warnings.push(`line ${line}: timeline periods and their events are flattened into one document-order chain — uuBml has no timeline notation, so the period/event nesting is lost`);
        }
        for (const part of parts) chain(part, line, raw);
    }

    if (!nodes.length) {
        throw parseError(ctx.header.line, ctx.header.raw, 'timeline has no periods or events');
    }

    return {
        kind: 'timeline',
        direction: 'LR',
        title: meta.title,
        desc: meta.desc,
        nodes,
        edges: finalizeEdges(rawEdges, warnings),
        groups: Array.from(groups.values()),
        notes: [],
        warnings
    };
}

// ============================================================================
// Entry point
// ============================================================================

/**
 * Parse mermaid source into the Diagram IR.
 * @param {string} text - mermaid source (LF or CRLF)
 * @param {{lineOffset?: number, withMembers?: boolean}} [options] - lineOffset
 *        shifts reported line numbers, for sources lifted out of a markdown
 *        fence; withMembers keeps classDiagram/erDiagram members and C4
 *        descriptions as annotation notes instead of dropping them (mapping
 *        policy 7)
 * @returns {Object} IR per uubml-plan/diagram-ir-contract.md
 */
function parseMermaid(text, options = {}) {
    const offset = Number(options.lineOffset || 0);
    const src = normalizeNewlines(text);
    const pre = preprocess(src);
    const warnings = pre.warnings.slice();

    if (!pre.statements.length) {
        throw new Error('mermaid-parse: no mermaid statements found (the source is empty or all comments)');
    }

    const header = pre.statements[0];
    const headerText = header.text.trim();

    for (const entry of NOT_YET_SUPPORTED) {
        if (entry.re.test(headerText)) {
            throw parseError(header.line + offset, header.raw, entry.why
                ? `diagram type "${entry.name}" is not supported — ${entry.why}`
                : `diagram type "${entry.name}" is not yet supported — supported types are flowchart/graph, erDiagram, stateDiagram, classDiagram, C4Context/C4Container/C4Component, mindmap and timeline`);
        }
    }
    for (const entry of OUT_OF_SCOPE) {
        if (entry.re.test(headerText)) {
            throw parseError(header.line + offset, header.raw,
                `diagram type "${entry.name}" is not supported — it is a chart, not a node-link graph, and has no uuBml equivalent`);
        }
    }

    const dispatch = DIAGRAM_DISPATCH.find((d) => d.re.test(headerText));
    if (!dispatch) {
        throw parseError(header.line + offset, header.raw,
            `could not determine the diagram type from "${headerText}" — expected a header such as "flowchart TD" or "graph LR"`);
    }

    const ctx = {
        statements: pre.statements.slice(1).map((s) => ({
            text: s.text,
            line: s.line + offset,
            raw: s.raw
        })),
        header: { text: headerText, line: header.line + offset, raw: header.raw },
        warnings,
        options
    };

    const ir = dispatch.parse(ctx);

    // frontmatter title / config
    if (pre.frontmatter) {
        for (const [key, value] of Object.entries(pre.frontmatter)) {
            if (key === 'title') {
                if (!ir.title) ir.title = value;
            } else {
                warnings.push(`line ${pre.frontmatterLine + offset}: frontmatter key "${key}" ignored — no IR equivalent`);
            }
        }
    }

    // first comment seeds desc when nothing better is available
    if (!ir.desc && pre.firstComment) {
        ir.desc = pre.firstComment.text;
        warnings.push(`line ${pre.firstComment.line + offset}: first comment used as the diagram desc ("${pre.firstComment.text}")`);
    }

    validateIr(ir);
    return ir;
}

/**
 * Assert the IR contract's producer invariants. Throws on any violation —
 * a violation is a parser bug, never bad input.
 * @param {Object} ir - the IR to check
 * @returns {Object} the same IR, for chaining
 */
function validateIr(ir) {
    /**
     * @param {string} msg - what is wrong
     * @returns {void}
     */
    function bad(msg) {
        throw new Error(`mermaid-parse: IR contract violation — ${msg}`);
    }

    if (!ir || typeof ir !== 'object') bad('IR is not an object');
    if (typeof ir.kind !== 'string') bad('kind must be a string');
    if (!DIRECTIONS[ir.direction] || DIRECTIONS[ir.direction] !== ir.direction) {
        bad(`direction "${ir.direction}" is not one of TD/LR/BT/RL`);
    }
    if (ir.title !== null && typeof ir.title !== 'string') bad('title must be a string or null');
    if (ir.desc !== null && typeof ir.desc !== 'string') bad('desc must be a string or null');
    if (!Array.isArray(ir.nodes) || ir.nodes.length === 0) bad('nodes must be a non-empty array');
    if (!Array.isArray(ir.edges)) bad('edges must be an array');
    if (!Array.isArray(ir.groups)) bad('groups must be an array');
    if (!Array.isArray(ir.notes)) bad('notes must be an array');
    if (!Array.isArray(ir.warnings)) bad('warnings must be an array');

    const nodeIds = new Set();
    for (const n of ir.nodes) {
        if (typeof n.id !== 'string' || !/^[A-Za-z0-9_.:-]+$/.test(n.id)) {
            bad(`node id "${n.id}" does not match /^[A-Za-z0-9_.:-]+$/`);
        }
        if (nodeIds.has(n.id)) bad(`duplicate node id "${n.id}"`);
        nodeIds.add(n.id);
        if (typeof n.label !== 'string') bad(`node "${n.id}" label must be a string`);
        if (n.label.split('\n').length > 3) bad(`node "${n.id}" label has more than 3 lines`);
        if (n.shape !== null && !FLOWCHART_SHAPE_TOKENS.includes(n.shape) && !SHAPE_DEFAULT_TYPE[n.shape]) {
            bad(`node "${n.id}" has unknown shape token "${n.shape}"`);
        }
        if (n.importance !== null && !IMPORTANCES.includes(n.importance)) {
            bad(`node "${n.id}" has invalid importance "${n.importance}"`);
        }
        if (typeof n.plural !== 'boolean') bad(`node "${n.id}" plural must be a boolean`);
        if (n.textWidth !== null && ![64, 128, 192, 256].includes(n.textWidth)) {
            bad(`node "${n.id}" textWidth "${n.textWidth}" is not 64/128/192/256/null`);
        }
    }

    const groupIds = new Set();
    for (const g of ir.groups) {
        if (typeof g.id !== 'string' || !/^[A-Za-z0-9_.:-]+$/.test(g.id)) {
            bad(`group id "${g.id}" does not match /^[A-Za-z0-9_.:-]+$/`);
        }
        if (groupIds.has(g.id)) bad(`duplicate group id "${g.id}"`);
        if (nodeIds.has(g.id)) bad(`id "${g.id}" is used by both a node and a group`);
        groupIds.add(g.id);
        if (typeof g.label !== 'string') bad(`group "${g.id}" label must be a string`);
        if (g.importance !== null && !['normal', 'low'].includes(g.importance)) {
            bad(`group "${g.id}" importance "${g.importance}" is not normal/low/null`);
        }
    }
    for (const g of ir.groups) {
        if (g.parent === null) continue;
        if (!groupIds.has(g.parent)) bad(`group "${g.id}" parent "${g.parent}" is not a group`);
        const parent = ir.groups.find((x) => x.id === g.parent);
        if (parent.parent !== null) {
            bad(`group "${g.id}" nests deeper than the contract's max depth of ${MAX_GROUP_DEPTH}`);
        }
    }
    for (const n of ir.nodes) {
        if (n.group !== null && !groupIds.has(n.group)) {
            bad(`node "${n.id}" group "${n.group}" is not a group`);
        }
    }

    const edgeIds = new Set();
    const pairs = new Set();
    for (const e of ir.edges) {
        if (typeof e.id !== 'string' || !e.id) bad('edge id must be a non-empty string');
        if (edgeIds.has(e.id)) bad(`duplicate edge id "${e.id}"`);
        edgeIds.add(e.id);
        if (!nodeIds.has(e.from)) bad(`edge "${e.id}" from "${e.from}" is not a node`);
        if (!nodeIds.has(e.to)) bad(`edge "${e.id}" to "${e.to}" is not a node`);
        if (e.from === e.to) bad(`edge "${e.id}" is a self-edge on "${e.from}"`);
        if (e.label !== null && typeof e.label !== 'string') bad(`edge "${e.id}" label must be a string or null`);
        if (e.preset !== null && !PRESETS.includes(e.preset)) bad(`edge "${e.id}" preset "${e.preset}" is not allowed`);
        if (e.lineStyle !== null && !LINE_STYLES.includes(e.lineStyle)) {
            bad(`edge "${e.id}" lineStyle "${e.lineStyle}" is not allowed`);
        }
        if (typeof e.flow !== 'boolean') bad(`edge "${e.id}" flow must be a boolean`);
        const key = JSON.stringify([e.from, e.to, e.label || '']);
        if (pairs.has(key)) bad(`duplicate edge ${e.from} -> ${e.to} with the same label`);
        pairs.add(key);
    }

    for (const note of ir.notes) {
        if (note.target !== null && !nodeIds.has(note.target)) {
            bad(`note target "${note.target}" is not a node`);
        }
        if (typeof note.text !== 'string') bad('note text must be a string');
        if (!['callout', 'annotation'].includes(note.kind)) bad(`note kind "${note.kind}" is not callout/annotation`);
    }

    return ir;
}

// ============================================================================
// Markdown fences
// ============================================================================

/**
 * Pull every fenced code block out of markdown.
 * @param {string} markdown - markdown source (LF or CRLF)
 * @param {{all?: boolean}} [options] - when `all`, return non-mermaid fences too
 * @returns {Array<{lang: string, code: string, startLine: number}>} mermaid
 *          fences by default (startLine = 1-based line of the fence's first
 *          code line), every fence when `options.all` is set
 */
function extractFences(markdown, options = {}) {
    const lines = normalizeNewlines(markdown).split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
        const open = /^(\s*)(`{3,}|~{3,})\s*([^\s`~]*)/.exec(lines[i]);
        if (!open) { i++; continue; }
        const marker = open[2][0];
        const len = open[2].length;
        const lang = (open[3] || '').toLowerCase();
        const bodyStart = i + 1;
        let j = bodyStart;
        while (j < lines.length) {
            const close = new RegExp(`^\\s*${marker === '`' ? '`' : '~'}{${len},}\\s*$`);
            if (close.test(lines[j])) break;
            j++;
        }
        const code = lines.slice(bodyStart, j).join('\n');
        if (options.all || lang === 'mermaid') {
            out.push({ lang, code, startLine: bodyStart + 1 });
        }
        i = j + 1;
    }
    return out;
}

/**
 * Parse a file into the IR. For markdown, the mermaid fence at `options.fence`
 * (0-based, default 0) is used.
 * @param {string} filePath - path to a `.mmd`/`.mermaid` or `.md` file
 * @param {{fence?: number}} [options] - which mermaid fence to take from markdown
 * @returns {Object} the IR, with `sourceFence` describing the fence when one was used
 */
function parseFile(filePath, options = {}) {
    const resolved = path.resolve(filePath);
    const raw = fs.readFileSync(resolved, 'utf8');
    const ext = path.extname(resolved).toLowerCase();

    if (ext === '.md' || ext === '.markdown' || ext === '.mdx') {
        const fences = extractFences(raw);
        if (!fences.length) {
            throw new Error(`mermaid-parse: no \`\`\`mermaid fence found in ${resolved}`);
        }
        const index = Number(options.fence || 0);
        if (!Number.isInteger(index) || index < 0 || index >= fences.length) {
            throw new Error(`mermaid-parse: fence index ${index} is out of range — ${resolved} has ${fences.length} mermaid fence(s)`);
        }
        const fence = fences[index];
        const ir = parseMermaid(fence.code,
            Object.assign({}, options, { lineOffset: fence.startLine - 1 }));
        ir.sourceFence = { index, count: fences.length, startLine: fence.startLine };
        return ir;
    }
    return parseMermaid(raw, options);
}

// ============================================================================
// CLI
// ============================================================================

/**
 * Count occurrences of a field across a collection, for the CLI summary.
 * @param {Array<Object>} items - collection
 * @param {string} field - field name
 * @returns {string} `a 3, b 1` style tally
 */
function tally(items, field) {
    const counts = new Map();
    for (const item of items) {
        const key = item[field] === null || item[field] === undefined ? '(none)' : String(item[field]);
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') || '(none)';
}

/**
 * CLI entry point: `node mermaid-parse.js <file> [--json] [--fence N]`.
 * @param {Array<string>} argv - process.argv.slice(2)
 * @returns {number} process exit code
 */
function main(argv) {
    const args = argv.slice();
    let asJson = false;
    let fence = 0;
    const files = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--json') asJson = true;
        else if (args[i] === '--fence') fence = Number(args[++i]);
        else if (args[i].startsWith('--fence=')) fence = Number(args[i].slice('--fence='.length));
        else if (args[i] === '-h' || args[i] === '--help') {
            console.log('Usage: node mermaid-parse.js <file> [--json] [--fence N]');
            return 0;
        } else files.push(args[i]);
    }
    if (files.length !== 1) {
        console.error('Usage: node mermaid-parse.js <file> [--json] [--fence N]');
        return 2;
    }

    let ir;
    try {
        ir = parseFile(files[0], { fence });
    } catch (e) {
        console.error(e.message);
        return 1;
    }

    if (asJson) {
        console.log(JSON.stringify(ir, null, 2));
        return 0;
    }

    const lines = [];
    lines.push(`File:      ${files[0]}${ir.sourceFence ? ` (mermaid fence ${ir.sourceFence.index + 1} of ${ir.sourceFence.count}, line ${ir.sourceFence.startLine})` : ''}`);
    lines.push(`Parsed:    ${ir.kind} ${ir.direction} — ${ir.nodes.length} nodes, ${ir.edges.length} edges, ${ir.groups.length} groups, ${ir.notes.length} notes`);
    lines.push(`Shapes:    ${tally(ir.nodes, 'shape')}`);
    lines.push(`Presets:   ${tally(ir.edges, 'preset')}`);
    lines.push(`Line:      ${tally(ir.edges, 'lineStyle')}`);
    const withImportance = ir.nodes.filter((n) => n.importance);
    if (withImportance.length) lines.push(`Importance: ${tally(withImportance, 'importance')}`);
    if (ir.title) lines.push(`Title:     ${ir.title}`);
    if (ir.desc) lines.push(`Desc:      ${ir.desc}`);
    lines.push(`Warnings:  ${ir.warnings.length}`);
    for (const w of ir.warnings) lines.push(`  - ${w}`);
    console.log(lines.join('\n'));
    return 0;
}

if (require.main === module) {
    process.exit(main(process.argv.slice(2)));
}

module.exports = {
    // API
    parseMermaid,
    parseFile,
    extractFences,
    validateIr,

    // Tables (exported for tests and documentation)
    SHAPE_DEFAULT_TYPE,
    FLOWCHART_SHAPE_TOKENS,
    IMPORTANCE_RULES,
    AT_SHAPE_ALIASES,
    DIRECTIONS,
    MAX_GROUP_DEPTH,

    // Internals worth testing directly
    importanceFromFill,
    colorToHsl,
    normalizeLabel,
    main
};
