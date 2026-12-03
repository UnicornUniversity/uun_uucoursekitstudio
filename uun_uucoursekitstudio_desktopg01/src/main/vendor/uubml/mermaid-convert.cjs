#!/usr/bin/env node
/**
 * mermaid-convert.js — CLI that ties the Mermaid <-> uuBml pipeline together.
 *
 * This module does not implement any conversion logic itself: it wires three
 * existing, independently-tested libraries into one command-line entry point.
 *
 *   mermaid-parse.js  -> parseMermaid()/parseFile()   mermaid source -> Diagram IR
 *   bml-layout.js     -> layoutDiagram()              Diagram IR -> DiagramBuilder + report
 *   bml-to-mermaid.js -> readDiagramFile()/toMermaid() the reverse direction (verification),
 *                        toReadableMermaid() for a Mermaid transcription meant to be read
 *
 * See diagram-ir-contract.md for the IR shape and the layout report shape.
 *
 * The one piece of logic that lives here is the AI semantic overlay: a small
 * JSON document that supplies node/edge semantics a script cannot infer
 * (icon type, importance, badge, ...) without ever specifying geometry. See
 * `applyOverlay()` below for the exact rules.
 *
 * On success this CLI prints a compact report (~10 lines) and NEVER the
 * generated diagram content itself — the base skill's Ground Rule 2 forbids
 * loading generated diagram JSON/UU5 into model context. Every number in the
 * report is read off the parser's `warnings` and the layout `report`; nothing
 * is invented here.
 *
 * Usage:
 *   node mermaid-convert.js <input.mmd|input.md> --out <file.uu5|file.json> [options]
 *   node mermaid-convert.js --reverse <diagram.uu5|.json> [--summary | --readable] [--direction TD|LR]
 *
 * Zero dependencies — Node stdlib only.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const { parseMermaid, parseFile } = require('./mermaid-parse.cjs');
const { layoutDiagram } = require('./bml-layout.cjs');
const { readDiagramFile, parseDiagram, toMermaid, toReadableMermaid, summarize } = require('./bml-to-mermaid.cjs');

// ============================================================================
// Constants
// ============================================================================

const DIRECTIONS = ['TD', 'LR', 'BT', 'RL'];
const MD_EXTENSIONS = new Set(['.md', '.markdown', '.mdx']);
const OUT_EXTENSIONS = new Set(['.uu5', '.json']);

/** Keys that would encode geometry — banned anywhere in an overlay document. */
const GEOMETRY_KEYS = new Set(['position', 'size', 'x', 'y', 'rank']);

/** Overlay schema: the only top-level keys an overlay document may carry. */
const OVERLAY_TOP_KEYS = new Set(['nodes', 'edges', 'objective', 'notes', 'desc', 'title']);

/** Per-node overlay patch: the only properties a `nodes.<id>` entry may carry. */
const NODE_PATCH_KEYS = new Set(['type', 'importance', 'badge', 'plural', 'textWidth']);

/** Per-edge overlay patch: the only properties an `edges.<id>` entry may carry. */
const EDGE_PATCH_KEYS = new Set(['preset', 'label', 'lineStyle']);

/** Overlay note: the only properties one `notes[]` entry may carry. */
const NOTE_KEYS = new Set(['target', 'text', 'kind']);

// ============================================================================
// CLI argument parsing
// ============================================================================

function usage() {
    return [
        'Usage:',
        '  node mermaid-convert.js <input.mmd|input.md> --out <file.uu5|file.json> [options]',
        '',
        'Options:',
        '  --out <path>          Where to write. .uu5 writes toUu5String(), .json writes',
        '                        JSON.stringify(builder.build()). Required unless --emit-ir',
        '                        or --dry-run.',
        '  --fence <n>           Which ```mermaid fence to take from a markdown input',
        '                        (default: the first, i.e. 0).',
        '  --emit-ir             Print the IR as JSON to stdout and exit without laying out.',
        '  --overlay <path>      A JSON overlay applied to the IR before layout.',
        '  --direction <dir>     Override the direction the source declared (TD|LR|BT|RL).',
        '  --with-members        Pass withMembers: true through to the parser.',
        '  --dry-run             Do everything except write the output file.',
        '  --reverse <path>      Read a generated diagram (.uu5 or .json) and print Mermaid.',
        '  --summary             With --reverse, print the compact text summary instead.',
        '  --readable            With --reverse, print Mermaid meant for a reader: notes',
        '                        rendered, icon meaning kept, free connector ends snapped.',
        '                        For putting the diagram into documentation; the default',
        '                        output is for verification.',
        '  --help                Show this message.'
    ].join('\n');
}

/**
 * Read the value that follows a `--flag value` or `--flag=value` argument.
 * @param {Array<string>} args - full argv
 * @param {number} i - index of the flag
 * @param {string} flag - flag name, for error messages
 * @returns {{ value: string, next: number }} the value and the next index to resume at
 */
function readValue(args, i, flag) {
    const arg = args[i];
    const eq = arg.indexOf('=');
    if (eq >= 0) return { value: arg.slice(eq + 1), next: i + 1 };
    if (i + 1 >= args.length) {
        throw new Error(`mermaid-convert: ${flag} requires a value`);
    }
    return { value: args[i + 1], next: i + 2 };
}

/**
 * Parse CLI arguments into an options object. Throws on unrecognized flags.
 * @param {Array<string>} argv - process.argv.slice(2)
 * @returns {Object} parsed options
 */
function parseArgs(argv) {
    const opts = {
        input: null,
        out: null,
        fence: 0,
        emitIr: false,
        overlayPath: null,
        direction: null,
        withMembers: false,
        dryRun: false,
        reverse: null,
        summary: false,
        readable: false,
        help: false
    };
    const positionals = [];
    let i = 0;
    while (i < argv.length) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') { opts.help = true; i++; continue; }
        if (arg === '--emit-ir') { opts.emitIr = true; i++; continue; }
        if (arg === '--with-members') { opts.withMembers = true; i++; continue; }
        if (arg === '--dry-run') { opts.dryRun = true; i++; continue; }
        if (arg === '--summary') { opts.summary = true; i++; continue; }
        if (arg === '--readable') { opts.readable = true; i++; continue; }
        if (arg === '--out' || arg.startsWith('--out=')) {
            const r = readValue(argv, i, '--out'); opts.out = r.value; i = r.next; continue;
        }
        if (arg === '--fence' || arg.startsWith('--fence=')) {
            const r = readValue(argv, i, '--fence'); opts.fence = Number(r.value); i = r.next; continue;
        }
        if (arg === '--overlay' || arg.startsWith('--overlay=')) {
            const r = readValue(argv, i, '--overlay'); opts.overlayPath = r.value; i = r.next; continue;
        }
        if (arg === '--direction' || arg.startsWith('--direction=')) {
            const r = readValue(argv, i, '--direction'); opts.direction = String(r.value).toUpperCase(); i = r.next; continue;
        }
        if (arg === '--reverse' || arg.startsWith('--reverse=')) {
            const r = readValue(argv, i, '--reverse'); opts.reverse = r.value; i = r.next; continue;
        }
        if (arg.startsWith('--')) {
            throw new Error(`mermaid-convert: unrecognized option "${arg}"`);
        }
        positionals.push(arg);
        i++;
    }
    if (positionals.length > 1) {
        throw new Error(`mermaid-convert: too many input files given (${positionals.join(', ')})`);
    }
    opts.input = positionals[0] || null;
    return opts;
}

// ============================================================================
// Overlay — the AI semantic layer, with NO geometry of any kind
// ============================================================================

/**
 * Recursively search a value for a banned geometry key.
 * @param {*} value - overlay (sub)value
 * @param {Array<string>} trail - path segments accumulated so far
 * @returns {string|null} dotted path to the first offending key, or null
 */
function findGeometryKey(value, trail) {
    if (value === null || typeof value !== 'object') return null;
    if (Array.isArray(value)) {
        for (let idx = 0; idx < value.length; idx++) {
            const hit = findGeometryKey(value[idx], trail.concat(`[${idx}]`));
            if (hit) return hit;
        }
        return null;
    }
    for (const [key, v] of Object.entries(value)) {
        if (GEOMETRY_KEYS.has(key)) return trail.concat(key).join('.');
        const hit = findGeometryKey(v, trail.concat(key));
        if (hit) return hit;
    }
    return null;
}

/**
 * Assert an object has no keys outside an allowed set.
 * @param {Object} obj - object to check
 * @param {Set<string>} allowed - allowed key set
 * @param {string} what - description for the error message (e.g. `node "A"`)
 * @returns {void}
 */
function assertKeys(obj, allowed, what) {
    for (const key of Object.keys(obj)) {
        if (!allowed.has(key)) {
            throw new Error(`overlay: ${what} has unknown property "${key}" (expected one of ${[...allowed].join(', ')})`);
        }
    }
}

/**
 * Apply a semantic overlay to a Diagram IR, returning a new IR (the input is
 * never mutated). An empty overlay `{}` — or no overlay at all — must produce
 * an IR whose content is byte-identical to skipping this step entirely; every
 * rule below is additive and touches only fields the overlay explicitly names.
 *
 * @param {Object} ir - Diagram IR (see diagram-ir-contract.md)
 * @param {Object|null} overlay - parsed overlay JSON, or null/undefined for none
 * @returns {Object} a new IR with the overlay applied
 */
function applyOverlay(ir, overlay) {
    if (overlay == null) return ir;
    if (typeof overlay !== 'object' || Array.isArray(overlay)) {
        throw new Error('overlay: the overlay document must be a JSON object');
    }

    const geometryHit = findGeometryKey(overlay, []);
    if (geometryHit) {
        throw new Error(
            `overlay: "${geometryHit}" looks like layout geometry — position/size/x/y/rank belong to the `
            + 'layout engine, never to the overlay'
        );
    }

    assertKeys(overlay, OVERLAY_TOP_KEYS, 'the overlay document');

    // Deep clone: applying an empty overlay must be indistinguishable from
    // applying none, so nothing here may touch the IR unless the overlay
    // explicitly names it.
    const out = JSON.parse(JSON.stringify(ir));
    const nodeById = new Map(out.nodes.map((n) => [n.id, n]));
    const edgeById = new Map((out.edges || []).map((e) => [e.id, e]));

    const explicitObjectiveNodes = [];

    if (overlay.nodes != null) {
        if (typeof overlay.nodes !== 'object' || Array.isArray(overlay.nodes)) {
            throw new Error('overlay: "nodes" must be an object keyed by node id');
        }
        for (const [id, patch] of Object.entries(overlay.nodes)) {
            const node = nodeById.get(id);
            if (!node) {
                throw new Error(`overlay: unknown node id "${id}" in "nodes" — no such node in the parsed diagram`);
            }
            if (patch == null || typeof patch !== 'object' || Array.isArray(patch)) {
                throw new Error(`overlay: nodes.${id} must be an object`);
            }
            assertKeys(patch, NODE_PATCH_KEYS, `node "${id}"`);
            if (patch.type !== undefined) node.type = patch.type;
            if (patch.importance !== undefined) {
                node.importance = patch.importance;
                if (patch.importance === 'objective') explicitObjectiveNodes.push(id);
            }
            if (patch.badge !== undefined) node.badge = patch.badge;
            if (patch.plural !== undefined) node.plural = patch.plural;
            if (patch.textWidth !== undefined) node.textWidth = patch.textWidth;
        }
    }

    if (overlay.edges != null) {
        if (typeof overlay.edges !== 'object' || Array.isArray(overlay.edges)) {
            throw new Error('overlay: "edges" must be an object keyed by edge id');
        }
        for (const [id, patch] of Object.entries(overlay.edges)) {
            const edge = edgeById.get(id);
            if (!edge) {
                throw new Error(`overlay: unknown edge id "${id}" in "edges" — no such edge in the parsed diagram`);
            }
            if (patch == null || typeof patch !== 'object' || Array.isArray(patch)) {
                throw new Error(`overlay: edges.${id} must be an object`);
            }
            assertKeys(patch, EDGE_PATCH_KEYS, `edge "${id}"`);
            if (patch.preset !== undefined) edge.preset = patch.preset;
            if (patch.label !== undefined) edge.label = patch.label;
            if (patch.lineStyle !== undefined) edge.lineStyle = patch.lineStyle;
        }
    }

    if (overlay.objective != null) {
        const targetId = overlay.objective;
        if (typeof targetId !== 'string') {
            throw new Error('overlay: "objective" must be a node id string');
        }
        const node = nodeById.get(targetId);
        if (!node) {
            throw new Error(`overlay: "objective" references unknown node id "${targetId}"`);
        }
        const conflicting = explicitObjectiveNodes.filter((id) => id !== targetId);
        if (conflicting.length) {
            throw new Error(
                `overlay: "objective" would set node "${targetId}" to importance "objective", but node `
                + `"${conflicting[0]}" already has importance "objective" set explicitly in "nodes" — `
                + 'a diagram can have only one objective node'
            );
        }
        const explicitPatch = overlay.nodes && overlay.nodes[targetId];
        if (explicitPatch && explicitPatch.importance !== undefined && explicitPatch.importance !== 'objective') {
            throw new Error(
                `overlay: "objective" would set node "${targetId}" to importance "objective", but `
                + `nodes.${targetId}.importance is explicitly "${explicitPatch.importance}" — remove one`
            );
        }
        node.importance = 'objective';
    }

    if (overlay.notes != null) {
        if (!Array.isArray(overlay.notes)) {
            throw new Error('overlay: "notes" must be an array');
        }
        overlay.notes.forEach((note, idx) => {
            if (note == null || typeof note !== 'object' || Array.isArray(note)) {
                throw new Error(`overlay: notes[${idx}] must be an object`);
            }
            assertKeys(note, NOTE_KEYS, `notes[${idx}]`);
            if (typeof note.text !== 'string' || note.text === '') {
                throw new Error(`overlay: notes[${idx}] is missing a non-empty "text"`);
            }
            let target = null;
            if (note.target != null) {
                if (!nodeById.has(note.target)) {
                    throw new Error(`overlay: notes[${idx}] targets unknown node id "${note.target}"`);
                }
                target = note.target;
            }
            const kind = note.kind == null ? 'callout' : note.kind;
            if (kind !== 'callout' && kind !== 'annotation') {
                throw new Error(`overlay: notes[${idx}].kind "${note.kind}" must be "callout" or "annotation"`);
            }
            out.notes.push({ target, text: note.text, kind });
        });
    }

    if (overlay.desc !== undefined) out.desc = overlay.desc;
    if (overlay.title !== undefined) out.title = overlay.title;

    return out;
}

// ============================================================================
// Report — the only thing that may enter model context on success
// ============================================================================

function pluralize(n, one, many) {
    return n === 1 ? one : many;
}

/**
 * Build the compact success report. Every number here comes straight off
 * `ir` (the exact document handed to layoutDiagram) and the layout `report` —
 * nothing is invented, and layout issues / crossings are never rounded down
 * to "clean" when they are non-zero.
 * @param {Object} params
 * @param {string} params.inputPath - the input file as given on the command line
 * @param {Object} params.ir - final IR (post direction override + overlay)
 * @param {Object} params.report - layoutDiagram()'s report
 * @param {string} params.outPath - --out value, or null
 * @param {boolean} params.dryRun - whether the write was skipped
 * @param {Buffer|string|null} params.content - the bytes that were (or would be) written
 * @returns {string} the report text
 */
function buildReport({ inputPath, ir, report, outPath, dryRun, content }) {
    const lines = [];

    let sourceLine = `Source:      ${inputPath} (${ir.kind} ${ir.direction})`;
    if (ir.sourceFence) {
        sourceLine += ` [fence ${ir.sourceFence.index + 1} of ${ir.sourceFence.count}]`;
    }
    lines.push(sourceLine);

    lines.push(
        `Parsed:      ${report.nodes} nodes, ${report.edges} edges, ${report.groups} groups, `
        + `${report.notes} ${pluralize(report.notes, 'note', 'notes')}`
    );

    const ts = report.typeSource;
    lines.push(`Icon types:  ${ts.fromShape} from shape, ${ts.fromType} from overlay, ${ts.fallback} fallback`);

    const c = report.connections;
    lines.push(
        `Connections: ${c.fanOut} fan-out, ${c.fanIn} fan-in, ${c.oneToOne} direct, `
        + `${c.labelledBranchSplits} labelled-branch splits, ${c.backEdges} back edges`
    );

    const issueWord = report.layoutIssues.length
        ? `${report.layoutIssues.length} issue${report.layoutIssues.length === 1 ? '' : 's'}`
        : 'clean';
    lines.push(
        `Layout:      ${report.ranks} ranks, ${report.crossings} crossings, ${report.repairs.length} repairs, `
        + `checkLayout ${issueWord}`
    );
    if (report.layoutIssues.length) {
        lines.push(`  - layout issues: ${report.layoutIssues.map((issue) => issue.type).join(', ')}`);
    }

    lines.push(`Warnings:    ${report.warnings.length}`);
    for (const w of report.warnings) lines.push(`  - ${w}`);

    if (!outPath) {
        lines.push('Written:     (no --out given)');
    } else {
        const bytes = Buffer.byteLength(content, 'utf8');
        lines.push(`Written:     ${outPath} (${bytes} bytes)${dryRun ? ' [dry run — not written]' : ''}`);
    }

    return lines.join('\n');
}

// ============================================================================
// Forward direction: mermaid -> IR -> (overlay) -> layout -> uu5/json
// ============================================================================

function runForward(opts) {
    if (!opts.input) {
        throw new Error('mermaid-convert: an input file is required (or use --reverse / --help)');
    }
    if (!opts.emitIr && !opts.dryRun && !opts.out) {
        throw new Error('mermaid-convert: --out is required unless --emit-ir or --dry-run is given');
    }
    if (opts.out) {
        const ext = path.extname(opts.out).toLowerCase();
        if (!OUT_EXTENSIONS.has(ext)) {
            throw new Error(`mermaid-convert: --out must end in .uu5 or .json (got "${opts.out}")`);
        }
    }
    if (opts.direction && !DIRECTIONS.includes(opts.direction)) {
        throw new Error(`mermaid-convert: --direction must be one of ${DIRECTIONS.join('/')} (got "${opts.direction}")`);
    }

    const parseOptions = {};
    if (opts.withMembers) parseOptions.withMembers = true;

    const ext = path.extname(opts.input).toLowerCase();
    let ir;
    if (MD_EXTENSIONS.has(ext)) {
        ir = parseFile(opts.input, { fence: opts.fence, ...parseOptions });
    } else {
        const raw = fs.readFileSync(opts.input, 'utf8');
        ir = parseMermaid(raw, parseOptions);
    }

    if (opts.direction) ir.direction = opts.direction;

    if (opts.overlayPath) {
        const raw = fs.readFileSync(opts.overlayPath, 'utf8');
        let overlay;
        try {
            overlay = JSON.parse(raw);
        } catch (e) {
            throw new Error(`mermaid-convert: could not parse overlay JSON at "${opts.overlayPath}": ${e.message}`);
        }
        ir = applyOverlay(ir, overlay);
    }

    if (opts.emitIr) {
        console.log(JSON.stringify(ir, null, 2));
        return 0;
    }

    const { builder, report } = layoutDiagram(ir);

    let content = null;
    if (opts.out) {
        const outExt = path.extname(opts.out).toLowerCase();
        content = outExt === '.uu5' ? builder.toUu5String() : JSON.stringify(builder.build());
        if (!opts.dryRun) {
            fs.writeFileSync(opts.out, content, 'utf8');
        }
    }

    console.log(buildReport({
        inputPath: opts.input,
        ir,
        report,
        outPath: opts.out,
        dryRun: opts.dryRun,
        content
    }));
    return 0;
}

// ============================================================================
// Reverse direction: generated diagram -> Mermaid / summary (verification)
// ============================================================================

function runReverse(opts) {
    const diagram = readDiagramFile(opts.reverse);
    const model = parseDiagram(diagram);
    if (opts.summary) {
        console.log(summarize(model));
    } else if (opts.readable) {
        console.log(toReadableMermaid(model, { direction: opts.direction || undefined, id: diagram.id }));
    } else {
        console.log(toMermaid(model, opts.direction ? { direction: opts.direction } : {}));
    }
    return 0;
}

// ============================================================================
// Entry point
// ============================================================================

function main(argv) {
    let opts;
    try {
        opts = parseArgs(argv);
    } catch (e) {
        console.error(e.message);
        return 2;
    }
    if (opts.help) {
        console.log(usage());
        return 0;
    }
    try {
        return opts.reverse ? runReverse(opts) : runForward(opts);
    } catch (e) {
        console.error(e.message);
        return 1;
    }
}

if (require.main === module) {
    process.exit(main(process.argv.slice(2)));
}

module.exports = {
    main,
    parseArgs,
    applyOverlay,
    findGeometryKey,
    buildReport
};
