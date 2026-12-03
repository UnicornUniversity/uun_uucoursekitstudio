/**
 * BML Diagram -> Mermaid / Text Summary Verification Tool
 *
 * Cheap verification channel for generated uuBml diagrams. SKILL.md forbids
 * loading the 15-25KB generated diagram JSON into model context; this tool
 * instead renders a diagram's *topology* as ~20 lines of Mermaid flowchart
 * source (or an even more compact text summary) so an agent can sanity-check
 * a diagram without ever reading the raw JSON/UU5 string.
 *
 * `--readable` (toReadableMermaid) is the other use: a Mermaid transcription
 * meant to stand in for the picture in documentation — notes rendered, icon
 * meaning kept, free connector ends snapped. See the note above that function.
 *
 * Zero dependencies (Node stdlib only) — the plugin ships no package.json.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const { checkLayoutIssues } = require('./bml-generator.cjs');

// ============================================================================
// File reading — invert DiagramBuilder.toUu5String()/toEscapedJson()
// ============================================================================

// Exact template used by DiagramBuilder.toUu5String():
//   `<uu5string/><UuBml.Draw.Diagram value="<uu5json/>${escaped}"/>`
// where `escaped` is JSON.stringify(diagram) with backslashes doubled and
// then quotes backslash-escaped (in that order). Unwrapping must apply the
// exact inverse in the exact reverse order: unescape quotes first, then
// unescape backslashes.
const UU5_PREFIX = '<uu5string/><UuBml.Draw.Diagram value="<uu5json/>';
const UU5_SUFFIX = '"/>';

// What the wrapper looks like in the wild. The generator always writes the
// `<uu5string/>` marker first, but a diagram copied out of the uuBml editor or
// out of a BookKit page often arrives without it — the marker belongs to the
// page, not to the component. The tag itself may also be spelled with a space
// before the slash. Accept all of those: refusing them means a real, hand-drawn
// diagram cannot be read at all, which is the one input worth reading.
const UU5_OPEN_RE = /^(?:<uu5string\s*\/>)?\s*<UuBml\.Draw\.Diagram\s+value="<uu5json\s*\/>/;

/**
 * Reverse the escaping done by DiagramBuilder.toUu5String()/toEscapedJson().
 * @param {string} escaped - The escaped JSON text (backslashes doubled, then quotes escaped)
 * @returns {string} The original JSON text
 */
function unescapeUu5Json(escaped) {
    // Reverse order of the forward transform: unescape quotes, then backslashes.
    return escaped.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

/**
 * Strip the `[<uu5string/>]<UuBml.Draw.Diagram value="<uu5json/>...">` wrapper
 * and parse the embedded diagram JSON.
 * @param {string} content - Full trimmed contents of a .uu5 / .uubml file
 * @returns {Object} The plain diagram object
 */
function unwrapUu5(content) {
    const open = UU5_OPEN_RE.exec(content);
    if (!open) {
        throw new Error(
            `readDiagramFile: unrecognized uu5 wrapper — expected content to start with ${JSON.stringify(UU5_PREFIX)}`
            + ' (the leading <uu5string/> marker is optional)'
        );
    }
    if (!content.endsWith(UU5_SUFFIX)) {
        throw new Error(
            `readDiagramFile: unrecognized uu5 wrapper — expected content to end with ${JSON.stringify(UU5_SUFFIX)}`
        );
    }
    const escaped = content.slice(open[0].length, content.length - UU5_SUFFIX.length);
    const json = unescapeUu5Json(escaped);
    return JSON.parse(json);
}

/**
 * Read a generated diagram file — a raw .json (DiagramBuilder.build() output),
 * a .uu5 / .uubml file (DiagramBuilder.toUu5String() output, or a diagram
 * copied out of the uuBml editor) — and return the plain diagram object.
 * Detects format from the file extension, falling back to content sniffing.
 * @param {string} filePath - Absolute or relative path to the diagram file
 * @returns {Object} The plain diagram object (DiagramBuilder.build() shape)
 */
function readDiagramFile(filePath) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const trimmed = raw.trim();
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.uu5' || ext === '.uubml' || /^<(?:uu5string|UuBml\.Draw\.Diagram)/.test(trimmed)) {
        return unwrapUu5(trimmed);
    }
    return JSON.parse(trimmed);
}

// ============================================================================
// Small helpers
// ============================================================================

/**
 * Strip a leading `<uu5string/>` (or `<uu5string />`) marker from element text.
 * @param {*} text - Raw element text (may be null/undefined/non-string)
 * @returns {string} Text with the marker removed
 */
function stripUu5(text) {
    const t = text == null ? '' : String(text);
    return t.replace(/^<uu5string\s*\/>/, '');
}

/** Lowercase-safe stringify, mirroring the harness's `norm()`. */
function norm(v) {
    return String(v == null ? '' : v).toLowerCase();
}

/**
 * Resolve a connector-like element's plug reference to the element id it is
 * plugged into.
 */
function plugTarget(element, pointRef) {
    if (!pointRef) return null;
    const plug = element.plugMap && element.plugMap[pointRef.id];
    return plug ? plug.elementId : null;
}

// ============================================================================
// parseDiagram — plain diagram object -> queryable model
// ============================================================================

// Every element type that is an edge. `Transformation` is drawn by hand in the
// uuBml editor and never emitted by the generator, so it was missing here — and
// a missing type is not a warning, it is an edge that silently disappears from
// the export.
const CONNECTOR_ELEMENT_TYPES = new Set([
    'Connector', 'MultiConnector', 'Flow', 'MultiFlow', 'Transformation'
]);

/**
 * Build a connector-model entry from a raw Connector/MultiConnector/Flow/
 * MultiFlow element.
 *
 * BATTLE-TESTED fan-in handling: a `connectMultiIn` MultiConnector keeps the
 * shared icon on `startPoint` and sets `inverted: true` — the logical
 * direction is branches -> shared icon, i.e. `fromIds` are the branches and
 * `toIds` is the shared icon, even though the shared icon sits on
 * `startPoint` in the JSON.
 */
function buildConnectorModel(e) {
    const multi = e.elementType === 'MultiConnector' || e.elementType === 'MultiFlow';
    const isFlow = e.elementType === 'Flow' || e.elementType === 'MultiFlow';
    const isTransformation = e.elementType === 'Transformation';
    const startId = plugTarget(e, e.startPoint);
    const branchIds = multi
        ? (e.endPointList || []).map((p) => plugTarget(e, p)).filter(Boolean)
        : [plugTarget(e, e.endPoint)].filter(Boolean);
    const inverted = multi && e.inverted === true;
    const fromIds = inverted ? branchIds : [startId].filter(Boolean);
    const toIds = inverted ? [startId].filter(Boolean) : branchIds;

    // Does an arrowhead point INTO the logical target end? Flow/MultiFlow carry
    // no pointer field at all (the animation itself carries direction), so they
    // are always treated as directional. A Transformation carries `arrowsNumber`
    // instead of a pointer, and is directional whenever it draws any arrow.
    let hasArrow;
    if (isFlow) {
        hasArrow = true;
    } else if (isTransformation) {
        hasArrow = e.arrowsNumber == null ? true : Number(e.arrowsNumber) > 0;
    } else if (multi) {
        hasArrow = inverted
            ? !!(e.startPoint && e.startPoint.pointer)
            : (e.endPointList || []).some((p) => p && p.pointer);
    } else {
        hasArrow = !!(e.endPoint && e.endPoint.pointer);
    }

    // Labels: a plain Connector has one element-level label; a MultiConnector
    // has one label per branch (endPointList[i].label) and no element-level label.
    let label = null;
    let branchLabels = [];
    if (multi) {
        branchLabels = (e.endPointList || []).map((p) => (p && p.label) || null);
    } else {
        label = e.label || null;
    }

    return {
        id: e.id,
        elementType: e.elementType,
        multi,
        inverted,
        isFlow,
        fromIds,
        toIds,
        relationType: norm(e.relationType)
            || (isFlow ? 'flow' : (isTransformation ? 'transformation' : 'general')),
        lineStyle: norm(e.lineStyle) || 'solid',
        importance: e.importance || 'normal',
        hasArrow,
        breakpoints: (e.middlePointList || []).length,
        label,
        branchLabels,
        raw: e
    };
}

/**
 * Parse a plain diagram object (DiagramBuilder.build() output, or the object
 * returned by readDiagramFile()) into a compact, queryable model.
 * @param {Object} diagram - Plain diagram object
 * @returns {Object} model { icons, blocks, connectors, callouts, annotations,
 *   starbursts, labels, pairs, size, desc, name, elementMap }
 */
function parseDiagram(diagram) {
    if (!diagram || typeof diagram !== 'object' || !diagram.elementMap) {
        throw new Error('parseDiagram: not a diagram object (missing elementMap)');
    }
    const elementMap = diagram.elementMap;
    const elements = Object.values(elementMap);

    const icons = elements
        .filter((e) => e.elementType === 'Icon')
        .map((e) => ({
            id: e.id,
            code: e.uuBmlIconCode || '',
            stencil: e.sourceUuBmlStencil || '',
            text: e.text || '',
            x: (e.position && e.position.x) || 0,
            y: (e.position && e.position.y) || 0,
            importance: e.importance || 'normal',
            state: e.state || {},
            label: e.label || {},
            raw: e
        }));

    const blocks = elements
        .filter((e) => e.elementType === 'Block')
        .map((e) => ({
            id: e.id,
            text: e.text || '',
            position: e.position || { x: 0, y: 0 },
            size: e.size || { width: 0, height: 0 },
            importance: e.importance || 'normal',
            raw: e
        }));

    const callouts = elements.filter((e) => e.elementType === 'Callout');
    const annotations = elements.filter((e) => e.elementType === 'Annotation');
    const starbursts = elements.filter((e) => e.elementType === 'Starburst');
    // Defensive: the generator never emits a standalone 'Label' elementType
    // (addLabel() is sugar over addIcon()), but a hand-authored/native diagram
    // could carry one — keep the model shape symmetric with the harness's.
    const labels = elements.filter((e) => e.elementType === 'Label');

    const connectors = elements
        .filter((e) => CONNECTOR_ELEMENT_TYPES.has(e.elementType))
        .map(buildConnectorModel);

    // Flat edge list: one entry per source->target pair, multiconnectors
    // expanded, per-branch labels attributed to the correct pair.
    const pairs = [];
    for (const c of connectors) {
        if (!c.multi) {
            if (c.fromIds[0] && c.toIds[0]) {
                pairs.push({
                    connectorId: c.id,
                    fromId: c.fromIds[0],
                    toId: c.toIds[0],
                    relationType: c.relationType,
                    lineStyle: c.lineStyle,
                    hasArrow: c.hasArrow,
                    multi: false,
                    inverted: false,
                    isFlow: c.isFlow,
                    breakpoints: c.breakpoints,
                    label: c.label
                });
            }
        } else if (c.inverted) {
            // Fan-in: branches (fromIds) -> shared target (toIds[0]).
            c.fromIds.forEach((fromId, i) => {
                pairs.push({
                    connectorId: c.id,
                    fromId,
                    toId: c.toIds[0],
                    relationType: c.relationType,
                    lineStyle: c.lineStyle,
                    hasArrow: c.hasArrow,
                    multi: true,
                    inverted: true,
                    isFlow: c.isFlow,
                    breakpoints: c.breakpoints,
                    label: c.branchLabels[i] || null
                });
            });
        } else {
            // Fan-out: shared source (fromIds[0]) -> branches (toIds).
            c.toIds.forEach((toId, i) => {
                pairs.push({
                    connectorId: c.id,
                    fromId: c.fromIds[0],
                    toId,
                    relationType: c.relationType,
                    lineStyle: c.lineStyle,
                    hasArrow: c.hasArrow,
                    multi: true,
                    inverted: false,
                    isFlow: c.isFlow,
                    breakpoints: c.breakpoints,
                    label: c.branchLabels[i] || null
                });
            });
        }
    }

    return {
        icons,
        blocks,
        connectors,
        callouts,
        annotations,
        starbursts,
        labels,
        pairs,
        size: diagram.size || { width: 0, height: 0 },
        desc: diagram.desc || '',
        name: diagram.name || '',
        elementMap
    };
}

// ============================================================================
// toMermaid — model -> Mermaid flowchart source
// ============================================================================

/**
 * Escape text for embedding as a quoted Mermaid label: real newlines become
 * `<br/>`, embedded quotes are escaped, and a leading `<uu5string/>` marker
 * is stripped first.
 *
 * Mermaid renders a label as HTML, so a literal `<` opens a tag and everything
 * up to the next `>` is swallowed: a UML stereotype like `<<uuCmd>>` — which is
 * what half the captions in a hand-drawn uuBml architecture diagram look like —
 * renders as nothing at all. Plain text therefore gets its markup characters
 * escaped.
 *
 * Text that carries the `<uu5string/>` marker is the exception: it IS markup,
 * already entity-escaped by whoever wrote it (`&lt;&lt;uuSubApp&gt;&gt;`), and
 * its `<br/>` is a deliberate line break. Escaping that again would show the
 * reader `&amp;lt;` and a literal `<br/>`.
 */
function escapeMermaidLabel(text) {
    const raw = text == null ? '' : String(text);
    const isMarkup = /^<uu5string\s*\/>/.test(raw);
    let out = stripUu5(raw).replace(/\r\n/g, '\n');
    if (!isMarkup) {
        out = out.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
    return out
        .replace(/\n/g, '<br/>')
        .replace(/"/g, '&quot;');
}

/**
 * Map a uuBml icon code back toward a Mermaid node shape where there is an
 * obvious inverse. Everything else falls back to a plain rectangle — the
 * original icon code is always preserved as a `%%` comment on the line ABOVE
 * the node, so nothing is lost even when the shape mapping is lossy.
 *
 * The comment goes on its own line because Mermaid only accepts `%%` at the
 * start of a line: a trailing comment is a parse error, which made every
 * exported diagram unrenderable.
 */
function shapeForIconCode(code) {
    const c = norm(code);
    if (c === 'activitycondition') return 'diamond';
    if (c === 'database' || c === 'uuappobjectstore') return 'cylinder';
    if (c === 'usecase' || c === 'businessusecase' || c === 'actor') return 'stadium';
    if (c === 'command') return 'subroutine';
    if (c === 'document') return 'parallelogram';
    if (c === 'umlinitialstate' || c === 'umlfinalstate') return 'circle';
    return 'rect';
}

/** Wrap a Mermaid node id + quoted label in the delimiters for a given shape. */
function wrapNodeShape(shape, id, quotedLabel) {
    switch (shape) {
        case 'diamond': return `${id}{${quotedLabel}}`;
        case 'cylinder': return `${id}[(${quotedLabel})]`;
        case 'stadium': return `${id}([${quotedLabel}])`;
        case 'subroutine': return `${id}[[${quotedLabel}]]`;
        case 'parallelogram': return `${id}[/${quotedLabel}/]`;
        case 'circle': return `${id}((${quotedLabel}))`;
        default: return `${id}[${quotedLabel}]`;
    }
}

/** Assign deterministic, safe Mermaid ids (n1.., b1..) sorted by y then x. */
function assignMermaidIds(model) {
    const iconIdMap = new Map();
    model.icons
        .slice()
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .forEach((icon, i) => iconIdMap.set(icon.id, `n${i + 1}`));

    const blockIdMap = new Map();
    model.blocks
        .slice()
        .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
        .forEach((block, i) => blockIdMap.set(block.id, `b${i + 1}`));

    return { iconIdMap, blockIdMap };
}

function blockRect(b) {
    return { x: b.position.x, y: b.position.y, w: b.size.width, h: b.size.height };
}

function iconRect(icon) {
    return { x: icon.x, y: icon.y, w: 64, h: 64 };
}

function rectContainsRect(outer, inner) {
    return inner.x >= outer.x
        && inner.y >= outer.y
        && inner.x + inner.w <= outer.x + outer.w
        && inner.y + inner.h <= outer.y + outer.h;
}

/**
 * Determine block/icon subgraph membership by geometric containment: an icon
 * belongs to the smallest block whose rect contains it (icon position + 64
 * box inside the block's position/size rect); a block nests inside the
 * smallest other block that contains its full rect. `null` parent = top level.
 */
function buildContainment(model) {
    const blockParent = new Map();
    for (const b of model.blocks) {
        let best = null;
        let bestArea = Infinity;
        const rb = blockRect(b);
        for (const other of model.blocks) {
            if (other.id === b.id) continue;
            const ro = blockRect(other);
            if (rectContainsRect(ro, rb)) {
                const area = ro.w * ro.h;
                if (area < bestArea) {
                    bestArea = area;
                    best = other.id;
                }
            }
        }
        blockParent.set(b.id, best);
    }

    const iconParent = new Map();
    for (const icon of model.icons) {
        let best = null;
        let bestArea = Infinity;
        const ri = iconRect(icon);
        for (const b of model.blocks) {
            const rb = blockRect(b);
            if (rectContainsRect(rb, ri)) {
                const area = rb.w * rb.h;
                if (area < bestArea) {
                    bestArea = area;
                    best = b.id;
                }
            }
        }
        iconParent.set(icon.id, best);
    }

    return { blockParent, iconParent };
}

/**
 * The `%%` annotation and the node statement, as separate lines. Mermaid only
 * accepts `%%` at the start of a line, so the annotation cannot ride along on
 * the statement itself.
 */
/**
 * A name for an icon that carries no text of its own. Mermaid rejects an empty
 * label (`n1[""]` is a parse error), and a bare id renders as "n1", which says
 * nothing — so fall back to what the element *is*.
 */
function labelForUnnamedIcon(code) {
    const c = norm(code);
    if (c === 'umlinitialstate') return 'start';
    if (c === 'umlfinalstate') return 'end';
    return code || 'unnamed';
}

function nodeLines(icon, ids) {
    const id = ids.iconIdMap.get(icon.id);
    const shape = shapeForIconCode(icon.code);
    const text = escapeMermaidLabel(icon.text);
    const label = `"${text || escapeMermaidLabel(labelForUnnamedIcon(icon.code))}"`;
    return [
        `%% ${icon.code || '(no icon code)'}`,
        wrapNodeShape(shape, id, label)
    ];
}

/** Recursively render one containment scope (top level = parentBlockId null). */
function renderScope(parentBlockId, model, ids, containment, indent) {
    const lines = [];
    const childIcons = model.icons.filter((i) => containment.iconParent.get(i.id) === parentBlockId);
    const childBlocks = model.blocks.filter((b) => containment.blockParent.get(b.id) === parentBlockId);
    const items = [
        ...childIcons.map((icon) => ({ kind: 'icon', y: icon.y, x: icon.x, icon })),
        ...childBlocks.map((block) => ({ kind: 'block', y: block.position.y, x: block.position.x, block }))
    ].sort((a, b) => a.y - b.y || a.x - b.x);

    const pad = '    '.repeat(indent);
    for (const item of items) {
        if (item.kind === 'icon') {
            for (const line of nodeLines(item.icon, ids)) lines.push(pad + line);
        } else {
            const block = item.block;
            const bid = ids.blockIdMap.get(block.id);
            lines.push(`${pad}subgraph ${bid}["${escapeMermaidLabel(block.text)}"]`);
            lines.push(...renderScope(block.id, model, ids, containment, indent + 1));
            lines.push(`${pad}end`);
        }
    }
    return lines;
}

/**
 * Map relation type / line style to a Mermaid edge arrow token.
 *
 * Only **flowchart** tokens may be emitted here, because that is what this
 * exporter produces. Mermaid's class-diagram arrows (`--|>`, `*--`, `o--`) are
 * parse errors inside a flowchart, so `inheritance` becomes a plain arrow and
 * `composition*`/`aggregation*` become `--o`, the nearest flowchart ending.
 * Nothing is lost: the exact relation type is named in the `%%` comment on the
 * line above every edge.
 *
 * Everything else falls back to line-style-driven shape: a plain line with no
 * pointer at all renders `---`, dashed/dotted both collapse onto Mermaid's
 * single dotted-arrow token `-.->` (noted separately), anything else is a
 * plain `-->` arrow.
 */
function arrowForPair(pair, collapseNote) {
    const rt = pair.relationType;
    if (rt === 'inheritance') return '-->';
    if (rt.indexOf('composition') === 0) return '--o';
    if (rt.indexOf('aggregation') === 0) return '--o';
    if (pair.lineStyle === 'dashed' || pair.lineStyle === 'dotted') {
        collapseNote.used = true;
        collapseNote.styles.add(pair.lineStyle);
        return '-.->';
    }
    if (!pair.hasArrow) return '---';
    return '-->';
}

function renderEdges(model, ids) {
    const iconById = new Map(model.icons.map((i) => [i.id, i]));
    const sortedPairs = model.pairs.slice().sort((a, b) => {
        const fa = iconById.get(a.fromId) || { y: 0, x: 0 };
        const fb = iconById.get(b.fromId) || { y: 0, x: 0 };
        const ta = iconById.get(a.toId) || { y: 0, x: 0 };
        const tb = iconById.get(b.toId) || { y: 0, x: 0 };
        return fa.y - fb.y || fa.x - fb.x || ta.y - tb.y || ta.x - tb.x
            || String(a.connectorId).localeCompare(String(b.connectorId));
    });

    const collapseNote = { used: false, styles: new Set() };
    const lines = [];
    const blockEnded = [];
    let dangling = 0;
    for (const pair of sortedPairs) {
        const fromId = ids.iconIdMap.get(pair.fromId);
        const toId = ids.iconIdMap.get(pair.toId);
        // An endpoint that is not an icon. Two different cases, and both used to
        // vanish without a trace — which is how a hand-drawn diagram quietly
        // loses edges on export:
        //
        //  - a Block: legal in Mermaid (an edge may end on a subgraph id) but not
        //    expressible in this pipeline, because mermaid-parse.js rejects an id
        //    shared by a node and a group. Written out as a comment naming both
        //    ends, so the reader can see exactly what is missing from the picture.
        //  - anything else: a plug still pointing at a deleted element, or a
        //    connector plugged into another connector. Counted in a note.
        if (!fromId || !toId) {
            const fromBlock = ids.blockIdMap.get(pair.fromId);
            const toBlock = ids.blockIdMap.get(pair.toId);
            if ((fromId || fromBlock) && (toId || toBlock)) {
                blockEnded.push(`${fromId || fromBlock} ${arrowForPair(pair, collapseNote)} ${toId || toBlock}`);
            } else {
                dangling += 1;
            }
            continue;
        }

        const arrow = arrowForPair(pair, collapseNote);
        const labelText = pair.label ? escapeMermaidLabel(pair.label) : null;
        const arrowPart = labelText ? `${arrow}|"${labelText}"|` : arrow;

        const bits = [pair.relationType];
        if (pair.lineStyle !== 'solid') bits.push(pair.lineStyle);
        if (pair.multi) bits.push(pair.inverted ? 'multiconnector fan-in' : 'multiconnector fan-out');
        if (pair.isFlow) bits.push('animated flow');
        if (pair.breakpoints) bits.push(`${pair.breakpoints} breakpoint(s)`);

        // Own line, above the edge: Mermaid rejects a trailing `%%` comment.
        lines.push(`    %% ${bits.join(', ')}`);
        lines.push(`    ${fromId} ${arrowPart} ${toId}`);
    }

    if (blockEnded.length) {
        lines.push(
            `    %% note: ${blockEnded.length} edge(s) end on a block (subgraph) and are not drawn:`
        );
        for (const e of blockEnded) lines.push(`    %%   ${e}`);
    }
    if (dangling) {
        lines.unshift(
            `    %% note: ${dangling} connector end(s) not exported — an endpoint is neither icon nor block`
            + ' (plug pointing at a deleted element, or a connector plugged into a connector)'
        );
    }
    if (collapseNote.used) {
        lines.unshift(
            `    %% note: dashed/dotted line styles (${[...collapseNote.styles].sort().join(', ')}) both render as -.-> in Mermaid`
        );
    }
    return lines;
}

function renderNotes(model, ids) {
    const items = [
        ...model.callouts.map((c) => ({ el: c, kind: 'Callout' })),
        ...model.annotations.map((a) => ({ el: a, kind: 'Annotation' }))
    ].sort((a, b) => {
        const ay = (a.el.position && a.el.position.y) || 0;
        const by = (b.el.position && b.el.position.y) || 0;
        const ax = (a.el.position && a.el.position.x) || 0;
        const bx = (b.el.position && b.el.position.x) || 0;
        return ay - by || ax - bx;
    });

    const lines = [];
    for (const { el, kind } of items) {
        let target = 'floating';
        const pointerEnd = el.pointerEnd;
        if (pointerEnd && pointerEnd.id && el.plugMap && el.plugMap[pointerEnd.id]) {
            const plug = el.plugMap[pointerEnd.id];
            const elementId = plug.elementId;
            if (elementId) {
                target = ids.iconIdMap.get(elementId) || ids.blockIdMap.get(elementId) || elementId;
            }
        }
        // Keep the comment on one physical line — collapse any <br/> back to a separator.
        const text = escapeMermaidLabel(el.text || '').replace(/<br\/>/g, ' / ');
        lines.push(`%% ${kind} -> ${target}: "${text}"`);
    }
    return lines;
}

/**
 * Render a diagram model as Mermaid flowchart source.
 * @param {Object} model - Output of parseDiagram()
 * @param {Object} [options] - { direction?: 'TD'|'LR'|... }
 * @returns {string} Mermaid flowchart source
 */
function toMermaid(model, options) {
    const opts = options || {};
    const width = (model.size && model.size.width) || 0;
    const height = (model.size && model.size.height) || 0;

    let direction = opts.direction ? String(opts.direction).toUpperCase() : null;
    const lines = [];
    if (!direction) {
        const inferred = inferDirection(model, width, height);
        direction = inferred.direction;
        lines.push(`%% direction inferred as ${direction} from ${inferred.basis}`);
    }
    lines.push(`flowchart ${direction}`);

    const ids = assignMermaidIds(model);
    const containment = buildContainment(model);
    lines.push(...renderScope(null, model, ids, containment, 1));

    const edgeLines = renderEdges(model, ids);
    if (edgeLines.length) lines.push(...edgeLines);

    const noteLines = renderNotes(model, ids);
    if (noteLines.length) lines.push(...noteLines);

    return lines.join('\n');
}

/**
 * Infer the reading direction of a diagram.
 *
 * Edge geometry is the honest signal: a diagram whose connectors mostly run
 * downward is TD, mostly rightward is LR. The canvas is only a fallback, and a
 * poor one — an un-fitted diagram keeps the default 2048x2048 square, which
 * says nothing about how it reads.
 *
 * @param {Object} model - Parsed diagram model
 * @param {number} width - Canvas width
 * @param {number} height - Canvas height
 * @returns {{direction: string, basis: string}} Direction and how it was decided
 */
function inferDirection(model, width, height) {
    let vertical = 0;
    let horizontal = 0;
    for (const pair of model.pairs) {
        const from = model.icons.find((i) => i.id === pair.fromId);
        const to = model.icons.find((i) => i.id === pair.toId);
        if (!from || !to) continue;
        const dx = Math.abs(to.x - from.x);
        const dy = Math.abs(to.y - from.y);
        if (dy > dx) vertical += 1;
        else if (dx > dy) horizontal += 1;
    }
    const counted = vertical + horizontal;
    if (counted) {
        const direction = horizontal > vertical ? 'LR' : 'TD';
        return {
            direction,
            basis: `edge geometry (${vertical} vertical, ${horizontal} horizontal of ${counted} directional edges)`
        };
    }
    // No usable edges (single node, or every edge perfectly diagonal): fall back
    // to the content bounding box, then to the canvas.
    if (model.icons.length > 1) {
        const xs = model.icons.map((i) => i.x);
        const ys = model.icons.map((i) => i.y);
        const spanX = Math.max(...xs) - Math.min(...xs);
        const spanY = Math.max(...ys) - Math.min(...ys);
        if (spanX !== spanY) {
            return {
                direction: spanX > spanY ? 'LR' : 'TD',
                basis: `icon bounding box (${spanX}x${spanY}; no directional edges)`
            };
        }
    }
    return {
        direction: width > height ? 'LR' : 'TD',
        basis: `canvas aspect ratio (${width}x${height}; no directional edges or content span)`
    };
}

// ============================================================================
// toReadableMermaid — model -> Mermaid meant for a human reader
// ============================================================================
//
// toMermaid() above is a *verification* channel: it keeps every detail as a
// `%%` comment so an agent can diff topology without seeing a picture. That is
// the wrong shape for a diagram that has to stand in for the original in a
// knowledge base. A reader never sees the comments, so callouts, icon meaning
// and connector ends that were not plugged in all vanish from the rendered
// picture. This mode renders them:
//
//  - a Callout/Annotation attached to an icon becomes a second line of that
//    icon's label (or a linked note node when it is long); a floating note
//    becomes a note node inside the block it sits in;
//  - an icon with no caption is named by what it means (okay → ✓, bad → ✗,
//    andSoOnEtc → …) and dropped when nothing points at it;
//  - a connector end that is not plugged into anything snaps to the nearest
//    icon or block under it — hand-drawn diagrams rely on this all the time;
//  - edges may end on a block (Mermaid allows a subgraph id as an edge end);
//  - self-loops, duplicate edges and uu5string markup in labels are removed,
//    an empty block title becomes a single space (`[""]` is a parse error),
//    inheritance edges are labelled "is a";
//  - the first line names the source diagram: `%% uubml <diagram id>`, so a
//    later pass can find the block again after a re-run.

const READABLE_ICON_NAMES = {
    okay: '✓',
    bad: '✗',
    andsoonetc: '…',
    andsoonetc2: '…',
    umlinitialstate: 'start',
    umlfinalstate: 'end',
    addition: '+',
    equals: '='
};

const READABLE_WRAP = 34;          // characters per label line before wrapping
const READABLE_INLINE_NOTE = 140;  // longer attached notes become note nodes
const SNAP_ICON_DISTANCE = 48;     // px from a free connector end to an icon box
const SNAP_BLOCK_DISTANCE = 24;    // px from a free connector end to a block edge

/**
 * Label text -> plain lines.
 *
 * Text that carries the `<uu5string/>` marker IS markup (the same rule
 * escapeMermaidLabel() applies): lists become bullets, block elements and
 * <br> become line breaks, all other tags are dropped, entities are decoded.
 * Text without the marker is plain, and its angle brackets are content — a
 * hand-drawn architecture diagram captions half its icons `<<uuCmd>>`, and
 * treating that as a tag left the reader a lone `>`.
 *
 * Zero-width joiners (the uuBml editor sprinkles them) are removed either way.
 */
function readableLines(raw) {
    const src = raw == null ? '' : String(raw);
    const isMarkup = /^<uu5string\s*\/>/.test(src);
    let t = stripUu5(src).replace(/\r\n?/g, '\n');
    if (isMarkup) {
        t = stripTagAttributes(t);
        t = t.replace(/<li\b[^>]*>/gi, '\n• ');
        t = t.replace(/<\/(?:li|p|div|ul|ol|h\d)>/gi, '\n');
        t = t.replace(/<br\s*\/?>/gi, '\n');
        t = t.replace(/<[^>]*>/g, '');
        t = t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
            .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
    }
    t = t.replace(/[\u200B-\u200D\uFEFF]/g, '');
    return t.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/**
 * Remove attribute values from tags. Rich-text labels carry uu5json styles
 * (`style="<uu5json/>{\"lineHeight\":\"13px\"}"`, often with the quotes
 * entity-encoded) whose '>' and quotes would defeat a plain tag regex.
 */
function stripTagAttributes(text) {
    let out = '';
    let i = 0;
    const re = /\s[A-Za-z-]+=(&quot;|")/g;
    let m;
    while ((m = re.exec(text))) {
        const start = m.index;
        const delim = m[1];
        let j = re.lastIndex;
        // find the closing delimiter that is not escaped with a backslash
        for (;;) {
            const k = text.indexOf(delim, j);
            if (k < 0) { j = text.length; break; }
            if (text[k - 1] === '\\') { j = k + delim.length; continue; }
            j = k + delim.length;
            break;
        }
        out += text.slice(i, start);
        i = j;
        re.lastIndex = j;
    }
    return out + text.slice(i);
}

/** Wrap one line on word boundaries at READABLE_WRAP characters. */
function wrapLine(line, width) {
    const words = line.split(' ');
    const out = [];
    let cur = '';
    for (const w of words) {
        if (cur && (cur + ' ' + w).length > width) {
            out.push(cur);
            cur = w;
        } else {
            cur = cur ? cur + ' ' + w : w;
        }
    }
    if (cur) out.push(cur);
    return out;
}

/** Plain lines -> one quoted Mermaid label body (entities escaped, <br/> joins). */
function readableLabel(lines, wrap) {
    const width = wrap || READABLE_WRAP;
    const wrapped = [];
    for (const l of lines) wrapped.push(...wrapLine(l, width));
    return wrapped
        // `#35;` is Mermaid's own entity form for a literal '#'; `&#35;` is not,
        // Mermaid rewrites its `#35;` tail and the reader sees `&#`.
        .map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/#/g, '#35;'))
        .join('<br/>');
}

function distanceToRect(px, py, r) {
    const dx = px < r.x ? r.x - px : (px > r.x + r.w ? px - (r.x + r.w) : 0);
    const dy = py < r.y ? r.y - py : (py > r.y + r.h ? py - (r.y + r.h) : 0);
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Resolve a connector end to an element id. A plugged end is taken as is; a
 * free end snaps to the nearest icon (its 64x64 box plus caption area) within
 * SNAP_ICON_DISTANCE, else to a block it lies in or touches.
 */
function resolveEnd(model, connector, pointRef) {
    if (!pointRef) return null;
    const plug = connector.plugMap && connector.plugMap[pointRef.id];
    if (plug && plug.elementId) return plug.elementId;
    const pos = plug && plug.position;
    if (!pos) return null;
    let best = null;
    let bestDist = Infinity;
    for (const icon of model.icons) {
        const d = distanceToRect(pos.x, pos.y, { x: icon.x, y: icon.y, w: 64, h: 96 });
        if (d < bestDist) { bestDist = d; best = icon.id; }
    }
    if (best && bestDist <= SNAP_ICON_DISTANCE) return best;
    best = null;
    bestDist = Infinity;
    for (const b of model.blocks) {
        const r = blockRect(b);
        const d = distanceToRect(pos.x, pos.y, r);
        if (d <= SNAP_BLOCK_DISTANCE) {
            const area = r.w * r.h;
            if (area < bestDist) { bestDist = area; best = b.id; }
        }
    }
    return best;
}

/** Edge list for the readable rendering: snapped ends, no self-loops, no duplicates. */
function readablePairs(model) {
    const out = [];
    const seen = new Set();
    const push = (p) => {
        if (!p.fromId || !p.toId || p.fromId === p.toId) return;
        const key = `${p.fromId}>${p.toId}|${p.relationType}|${p.lineStyle}|${p.label || ''}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push(p);
    };
    for (const c of model.connectors) {
        const e = c.raw;
        if (c.multi) {
            const startId = resolveEnd(model, e, e.startPoint);
            (e.endPointList || []).forEach((p, i) => {
                const branchId = resolveEnd(model, e, p);
                const fromId = c.inverted ? branchId : startId;
                const toId = c.inverted ? startId : branchId;
                push({ fromId, toId, relationType: c.relationType, lineStyle: c.lineStyle, hasArrow: c.hasArrow, label: c.branchLabels[i] || null, isFlow: c.isFlow });
            });
        } else {
            push({
                fromId: resolveEnd(model, e, e.startPoint),
                toId: resolveEnd(model, e, e.endPoint),
                relationType: c.relationType,
                lineStyle: c.lineStyle,
                hasArrow: c.hasArrow,
                label: c.label,
                isFlow: c.isFlow
            });
        }
    }
    return out;
}

function readableArrow(pair) {
    const rt = pair.relationType;
    const dotted = pair.lineStyle === 'dashed' || pair.lineStyle === 'dotted';
    if (rt === 'bidirectional') return '<-->';
    if (rt.indexOf('composition') === 0 || rt.indexOf('aggregation') === 0) return '--o';
    if (dotted) return pair.hasArrow || rt === 'inheritance' ? '-.->' : '-.-';
    if (!pair.hasArrow && rt !== 'inheritance') return '---';
    return '-->';
}

/** Target element id of a Callout/Annotation, or null when floating. */
function noteTarget(el) {
    const ref = el.pointerEnd;
    if (!ref || !ref.id || !el.plugMap) return null;
    const plug = el.plugMap[ref.id];
    return plug && plug.elementId ? plug.elementId : null;
}

/** Which block (innermost) geometrically holds a point. */
function blockAt(model, x, y) {
    let best = null;
    let bestArea = Infinity;
    for (const b of model.blocks) {
        const r = blockRect(b);
        if (x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h && r.w * r.h < bestArea) {
            bestArea = r.w * r.h;
            best = b.id;
        }
    }
    return best;
}

/**
 * Render a diagram model as Mermaid meant for reading (see the note above).
 * @param {Object} model - Output of parseDiagram()
 * @param {Object} [options] - { direction?: 'TD'|'LR', id?: string }
 * @returns {string} Mermaid source, or '' for a diagram with nothing to show
 */
function toReadableMermaid(model, options) {
    const opts = options || {};
    if (!model.icons.length && !model.blocks.length) return '';

    const ids = assignMermaidIds(model);
    const containment = buildContainment(model);
    const pairs = readablePairs(model);

    // Notes: attached ones go to their target, floating ones to their block.
    const attached = new Map();   // element id -> [lines]
    const floating = [];          // { lines, blockId, y, x }
    const noteElements = [
        ...model.callouts, ...model.annotations, ...model.starbursts
    ].sort((a, b) => ((a.position && a.position.y) || 0) - ((b.position && b.position.y) || 0)
        || ((a.position && a.position.x) || 0) - ((b.position && b.position.x) || 0));
    for (const el of noteElements) {
        const lines = readableLines(el.text);
        if (!lines.length) continue;
        const target = el.elementType === 'Starburst' ? null : noteTarget(el);
        if (target && (ids.iconIdMap.has(target) || ids.blockIdMap.has(target))) {
            if (!attached.has(target)) attached.set(target, []);
            attached.get(target).push(...lines);
        } else {
            const x = (el.position && el.position.x) || 0;
            const y = (el.position && el.position.y) || 0;
            floating.push({ lines, blockId: blockAt(model, x, y), y, x });
        }
    }

    const touched = new Set();
    for (const p of pairs) { touched.add(p.fromId); touched.add(p.toId); }

    const noteNodes = [];        // { id, lines, scope, linkTo }
    let noteCount = 0;
    const newNote = (lines, scope, linkTo) => {
        noteCount += 1;
        const id = `x${noteCount}`;
        noteNodes.push({ id, lines, scope, linkTo });
        return id;
    };

    const iconLabel = (icon) => {
        let lines = readableLines(icon.text);
        if (!lines.length) {
            const named = READABLE_ICON_NAMES[norm(icon.code)];
            if (named) lines = [named];
            else if (touched.has(icon.id) || attached.has(icon.id)) lines = [`(${icon.code || 'icon'})`];
            else return null; // decoration only: nothing named, nothing connected
        }
        const note = attached.get(icon.id);
        if (note) {
            const noteText = note.join(' ');
            if (noteText.length <= READABLE_INLINE_NOTE) {
                lines = [...lines, ...note];
            } else {
                newNote(note, containment.iconParent.get(icon.id), ids.iconIdMap.get(icon.id));
            }
        }
        return lines;
    };

    const scopeLines = (parentBlockId, indent) => {
        const lines = [];
        const pad = '    '.repeat(indent);
        const items = [
            ...model.icons.filter((i) => containment.iconParent.get(i.id) === parentBlockId)
                .map((icon) => ({ kind: 'icon', y: icon.y, x: icon.x, icon })),
            ...model.blocks.filter((b) => containment.blockParent.get(b.id) === parentBlockId)
                .map((block) => ({ kind: 'block', y: block.position.y, x: block.position.x, block }))
        ].sort((a, b) => a.y - b.y || a.x - b.x);
        for (const item of items) {
            if (item.kind === 'icon') {
                const label = iconLabel(item.icon);
                if (!label) continue;
                const id = ids.iconIdMap.get(item.icon.id);
                lines.push(pad + wrapNodeShape(shapeForIconCode(item.icon.code), id, `"${readableLabel(label)}"`));
            } else {
                const block = item.block;
                const bid = ids.blockIdMap.get(block.id);
                let title = readableLines(block.text);
                const note = attached.get(block.id);
                if (note) {
                    if (note.join(' ').length <= READABLE_INLINE_NOTE) title = [...title, ...note];
                    else newNote(note, containment.blockParent.get(block.id), bid);
                }
                const titleText = title.length ? readableLabel(title, 60) : ' ';
                lines.push(`${pad}subgraph ${bid}["${titleText}"]`);
                lines.push(...scopeLines(block.id, indent + 1));
                for (const f of floating.filter((n) => n.blockId === block.id)) {
                    const id = newNote(f.lines, block.id, null);
                    lines.push(`${pad}    ${id}["${readableLabel(f.lines, 44)}"]:::note`);
                }
                lines.push(`${pad}end`);
            }
        }
        return lines;
    };

    const body = scopeLines(null, 1);
    for (const f of floating.filter((n) => n.blockId === null)) {
        const id = newNote(f.lines, null, null);
        body.push(`    ${id}["${readableLabel(f.lines, 44)}"]:::note`);
    }
    // Long attached notes rendered as separate nodes, linked to their target.
    for (const n of noteNodes.filter((n) => n.linkTo)) {
        body.push(`    ${n.id}["${readableLabel(n.lines, 44)}"]:::note`);
        body.push(`    ${n.linkTo} -.- ${n.id}`);
    }

    const edgeLines = [];
    for (const p of pairs) {
        const from = ids.iconIdMap.get(p.fromId) || ids.blockIdMap.get(p.fromId);
        const to = ids.iconIdMap.get(p.toId) || ids.blockIdMap.get(p.toId);
        if (!from || !to) continue;
        const labelLines = readableLines(p.label);
        if (!labelLines.length && p.relationType === 'inheritance') labelLines.push('is a');
        const arrow = readableArrow(p);
        const arrowPart = labelLines.length ? `${arrow}|"${readableLabel(labelLines)}"|` : arrow;
        edgeLines.push(`    ${from} ${arrowPart} ${to}`);
    }

    const width = (model.size && model.size.width) || 0;
    const height = (model.size && model.size.height) || 0;
    const direction = opts.direction
        ? String(opts.direction).toUpperCase()
        : inferDirection(model, width, height).direction;

    const out = [];
    if (opts.id) out.push(`%% uubml ${opts.id}`);
    out.push(`flowchart ${direction}`);
    out.push(...body, ...edgeLines);
    if (noteNodes.length) out.push('    classDef note fill:#fff8e1,stroke:#f9a825,color:#333');
    return out.join('\n');
}

// ============================================================================
// summarize — model -> compact text summary
// ============================================================================

/**
 * Render a compact, human/LLM-readable text summary of a diagram model:
 * positions, importance, badges, connections, and checkLayout() status. This
 * is the other half of the cheap verification channel — even smaller than
 * the Mermaid rendering, at the cost of losing the visual topology.
 * @param {Object} model - Output of parseDiagram()
 * @returns {string} Text summary
 */
function summarize(model) {
    const lines = [];
    lines.push(`desc: ${model.desc || '(none)'}`);
    lines.push(`canvas: ${model.size.width}x${model.size.height}`);
    lines.push('');

    lines.push(`ICONS (${model.icons.length}) — id | icon code | position | importance | caption`);
    for (const icon of model.icons.slice().sort((a, b) => a.y - b.y || a.x - b.x)) {
        const chips = [
            icon.state && icon.state.uuBmlIconStateCode ? `state:${icon.state.uuBmlIconStateCode}` : null,
            icon.label && icon.label.uuBmlIconLabelCode ? `badge:${icon.label.uuBmlIconLabelCode}` : null
        ].filter(Boolean).join(' ');
        const text = stripUu5(icon.text).replace(/\n/g, '\\n');
        lines.push(`  ${icon.id} | ${icon.code} | (${icon.x},${icon.y}) | ${icon.importance} | "${text}"${chips ? ' | ' + chips : ''}`);
    }

    if (model.blocks.length) {
        lines.push('');
        lines.push(`BLOCKS (${model.blocks.length})`);
        for (const b of model.blocks) {
            lines.push(`  ${b.id} | "${stripUu5(b.text)}" | (${b.position.x},${b.position.y}) ${b.size.width}x${b.size.height} | ${b.importance}`);
        }
    }

    lines.push('');
    lines.push(`CONNECTIONS (${model.pairs.length} pairs in ${model.connectors.length} connectors)`);
    const iconById = new Map(model.icons.map((i) => [i.id, i]));
    for (const c of model.connectors) {
        const caption = (id) => `"${(iconById.get(id) && stripUu5(iconById.get(id).text)) || id}"`;
        const sources = c.fromIds.map(caption).join(', ');
        const targets = c.toIds.map(caption).join(', ');
        const bits = [c.relationType, c.lineStyle];
        if (c.multi) bits.push(c.inverted ? 'multiconnector (fan-in)' : 'multiconnector (fan-out)');
        if (c.isFlow) bits.push('animated');
        if (c.breakpoints) bits.push(`${c.breakpoints} breakpoint(s)`);
        const labelList = c.multi ? c.branchLabels.filter(Boolean) : (c.label ? [c.label] : []);
        if (labelList.length) bits.push(`label: ${labelList.map((l) => `"${stripUu5(l)}"`).join('/')}`);
        lines.push(`  ${sources} -> ${targets} [${bits.join(', ')}]`);
    }

    for (const [name, list] of [
        ['CALLOUTS', model.callouts],
        ['ANNOTATIONS', model.annotations],
        ['STARBURSTS', model.starbursts],
        ['FREE LABELS', model.labels]
    ]) {
        if (!list.length) continue;
        lines.push('');
        lines.push(`${name} (${list.length})`);
        for (const e of list) {
            const x = (e.position && e.position.x) || 0;
            const y = (e.position && e.position.y) || 0;
            lines.push(`  ${e.id} | "${stripUu5(e.text || '').replace(/\n/g, '\\n')}" | (${x},${y})`);
        }
    }

    const issues = checkLayoutIssues(model.elementMap);
    lines.push('');
    lines.push(`checkLayout: ${issues.length ? issues.map((i) => i.type).join(', ') : 'clean'}`);
    return lines.join('\n');
}

// ============================================================================
// CLI
// ============================================================================

function printUsage() {
    console.error('Usage: node bml-to-mermaid.js <file> [--summary | --readable] [--direction TD|LR]');
}

function main(argv) {
    const args = argv.slice(2);
    if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
        printUsage();
        process.exit(args.length === 0 ? 1 : 0);
    }

    const filePath = args[0];
    let summaryMode = false;
    let readableMode = false;
    let direction = null;

    for (let i = 1; i < args.length; i++) {
        if (args[i] === '--summary') {
            summaryMode = true;
        } else if (args[i] === '--readable') {
            readableMode = true;
        } else if (args[i] === '--direction') {
            direction = args[i + 1];
            i++;
        } else {
            console.error(`Unrecognized argument: ${args[i]}`);
            printUsage();
            process.exit(1);
        }
    }

    let diagram;
    try {
        diagram = readDiagramFile(filePath);
    } catch (err) {
        console.error(`Failed to read diagram file: ${err.message}`);
        process.exit(1);
    }

    const model = parseDiagram(diagram);
    if (summaryMode) {
        console.log(summarize(model));
    } else if (readableMode) {
        console.log(toReadableMermaid(model, { direction: direction || undefined, id: diagram.id }));
    } else {
        console.log(toMermaid(model, direction ? { direction } : {}));
    }
}

if (require.main === module) {
    main(process.argv);
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
    readDiagramFile,
    parseDiagram,
    toMermaid,
    toReadableMermaid,
    summarize,
    inferDirection
};
