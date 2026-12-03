/**
 * bml-layout.js — layered (Sugiyama-style) auto-layout over the Diagram IR.
 *
 * Consumes the layout-free graph IR defined in the diagram-ir contract
 * (see diagram-ir-contract.md) and produces a ready DiagramBuilder
 * whose geometry satisfies the base skill's layout rules:
 *   - every icon on the 64px editor grid (checkLayout: icon-off-grid)
 *   - compact spacing (192px in-rank / rank gaps, 256 only where labels or
 *     several multiconnector trunks need the room — Rules 3, 14)
 *   - fan-out / fan-in via MultiConnector (Rules 1, 5, 6), trunks in the rank
 *     gaps on de-conflicted lanes (Rules 11, 15)
 *   - differently-labeled fan branches split into individual connectors
 *     (a multiconnector labels only its trunk — Rule 2b exception)
 *   - notes as Callouts/Annotations placed within pointer reach of their
 *     target, never covering lines (Rules 8, 8b, 9)
 *   - back edges (cycles) routed as C-shaped connectors on a free side
 *
 * The engine never mutates the input IR and never hand-writes diagram JSON:
 * every element is created through DiagramBuilder. The generator has no API
 * for custom connector waypoints or multiconnector anchor placement, so the
 * engine adjusts route-point / anchor POSITIONS on builder-created elements
 * (geometry tuning of existing points — the same thing the repair loop does).
 *
 * Usage:
 *   const { layoutDiagram } = require('./bml-layout.cjs');
 *   const { builder, report } = layoutDiagram(ir);
 *   fs.writeFileSync(outPath, builder.toUu5String());
 */

'use strict';

const {
    DiagramBuilder,
    STENCILS,
    ICON_SIZE_PX,
    snapToGrid,
    snapToIconGrid,
    textWidthForText,
    generateHexId,
    checkLayoutIssues,
    balanceMultiConnectorPlugs,
    iconCaptionLines,
    iconBottomOffset,
    calcPointerBase
} = require('./bml-generator.cjs');

// ============================================================================
// Constants
// ============================================================================

const IN_RANK_GAP = 192;        // default center-to-center delta inside a rank (2 empty cells)
const VIRTUAL_GAP = 128;        // delta between two virtual routing lanes
const RANK_GAP = 192;           // default rank-to-rank delta (2 empty cells, Rule 3)
const RANK_GAP_WIDE = 256;      // rank delta when the gap carries labels or >1 trunk
const LANE_STEP = 16;           // distance between routing lanes inside one rank gap
const NOTE_POINTER_MAX = 320;   // checkLayout: pointer-too-long threshold
const CAPTION_LINE_PX = 16;

const DIRECTIONS = ['TD', 'LR', 'BT', 'RL'];
const KINDS = ['flowchart', 'stateDiagram', 'classDiagram', 'erDiagram',
    'c4', 'mindmap', 'timeline', 'architecture'];
const IMPORTANCES = ['objective', 'highest', 'high', 'normal', 'low', 'problem'];
const PRESETS = ['arrow', 'association', 'skip', 'aggregation', 'composition',
    'inheritance', 'optional', 'reference', 'line'];
const LINE_STYLES = ['solid', 'dashed', 'dotted'];
const TEXT_WIDTHS = [64, 128, 192, 256];
const ID_PATTERN = /^[A-Za-z0-9_.:-]+$/;

/** Source shape token -> default uuBml type (diagram-ir contract table). */
const SHAPE_TO_TYPE = {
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

// ============================================================================
// Small utilities
// ============================================================================

const snap8 = (v) => snapToGrid(v);
const snap64up = (v) => Math.ceil(v / 64) * 64;

function median(values) {
    if (!values.length) return null;
    const s = values.slice().sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Left median (an actual element) — keeps grid alignment for even sets. */
function leftMedian(values) {
    if (!values.length) return null;
    const s = values.slice().sort((a, b) => a - b);
    return s[Math.floor((s.length - 1) / 2)];
}

function escapeUu5Text(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br/>');
}

function fail(message) {
    throw new Error('IR validation: ' + message);
}

// ============================================================================
// 1. Validation (structural violations throw; enum-ish optional values degrade
//    to defaults with a warning — see resolveNode/resolveEdge)
// ============================================================================

/**
 * Validate the IR against the diagram-ir contract. Throws on structural
 * violations; returns nothing. Optional enum values are NOT validated here —
 * they degrade with a warning during resolution.
 * @param {Object} ir - Diagram IR
 */
function validateIr(ir) {
    if (!ir || typeof ir !== 'object') fail('IR must be an object');
    if (!KINDS.includes(ir.kind)) fail(`unknown kind "${ir.kind}" (expected one of ${KINDS.join(', ')})`);
    if (ir.direction != null && !DIRECTIONS.includes(ir.direction)) {
        fail(`unknown direction "${ir.direction}" (expected TD | LR | BT | RL)`);
    }
    if (!Array.isArray(ir.nodes) || ir.nodes.length === 0) fail('nodes must be a non-empty array');

    const nodeIds = new Set();
    for (const n of ir.nodes) {
        if (!n || typeof n !== 'object') fail('every node must be an object');
        if (typeof n.id !== 'string' || !ID_PATTERN.test(n.id)) {
            fail(`node id "${n && n.id}" must be a string matching ${ID_PATTERN}`);
        }
        if (nodeIds.has(n.id)) fail(`duplicate node id "${n.id}"`);
        nodeIds.add(n.id);
        if (typeof n.label !== 'string') fail(`node "${n.id}" is missing a string label`);
        if (String(n.label).split('\n').length > 3) fail(`node "${n.id}" label has more than 3 lines`);
    }

    const groupIds = new Set();
    for (const g of (ir.groups || [])) {
        if (!g || typeof g.id !== 'string') fail('every group needs a string id');
        if (groupIds.has(g.id)) fail(`duplicate group id "${g.id}"`);
        groupIds.add(g.id);
    }
    const groupById = new Map((ir.groups || []).map((g) => [g.id, g]));
    for (const g of (ir.groups || [])) {
        if (g.parent != null) {
            if (!groupById.has(g.parent)) fail(`group "${g.id}" has unknown parent "${g.parent}"`);
            const parent = groupById.get(g.parent);
            if (parent.parent != null) fail(`group "${g.id}" exceeds the max nesting depth of 2`);
            if (g.parent === g.id) fail(`group "${g.id}" is its own parent`);
        }
    }
    for (const n of ir.nodes) {
        if (n.group != null && !groupById.has(n.group)) {
            fail(`node "${n.id}" references unknown group "${n.group}"`);
        }
    }

    const edgeIds = new Set();
    const pairLabels = new Map();
    for (const e of (ir.edges || [])) {
        if (!e || typeof e.id !== 'string') fail('every edge needs a string id');
        if (edgeIds.has(e.id)) fail(`duplicate edge id "${e.id}"`);
        edgeIds.add(e.id);
        if (!nodeIds.has(e.from)) fail(`edge "${e.id}" references unknown node "${e.from}"`);
        if (!nodeIds.has(e.to)) fail(`edge "${e.id}" references unknown node "${e.to}"`);
        if (e.from === e.to) fail(`edge "${e.id}" is a self-edge (${e.from} -> ${e.to}) — uuBml has no self-loop notation`);
        const key = e.from + ' -> ' + e.to;
        const label = e.label == null ? '' : String(e.label);
        const seen = pairLabels.get(key);
        if (seen && seen.has(label)) fail(`duplicate edge "${e.id}" for pair ${e.from} -> ${e.to} with the same label`);
        (seen || pairLabels.set(key, new Set()).get(key)).add(label);
    }

    for (const note of (ir.notes || [])) {
        if (!note || typeof note.text !== 'string') fail('every note needs a string text');
        if (note.target != null && !nodeIds.has(note.target)) {
            fail(`note targets unknown node "${note.target}"`);
        }
    }
}

// ============================================================================
// 2. Node / edge resolution (types, defaults, degrade-with-warning)
// ============================================================================

/**
 * Resolve the uuBml icon type for one IR node per the contract table.
 * @returns {{ type: string|Object, source: 'fromType'|'fromShape'|'fallback' }}
 */
function resolveTypeForNode(node, warnings) {
    if (node.type != null) {
        if (typeof node.type === 'string') {
            if (STENCILS[node.type]) return { type: node.type, source: 'fromType' };
            warnings.push(`node "${node.id}": unknown type key "${node.type}" — fell back to 'object'`);
            return { type: 'object', source: 'fallback' };
        }
        if (typeof node.type === 'object' && node.type.stencil && node.type.icon) {
            return { type: { stencil: node.type.stencil, icon: node.type.icon }, source: 'fromType' };
        }
        warnings.push(`node "${node.id}": malformed type ${JSON.stringify(node.type)} — fell back to 'object'`);
        return { type: 'object', source: 'fallback' };
    }
    if (node.shape != null && SHAPE_TO_TYPE[node.shape]) {
        return { type: SHAPE_TO_TYPE[node.shape], source: 'fromShape' };
    }
    if (node.shape != null) {
        warnings.push(`node "${node.id}": unknown shape token "${node.shape}" — fell back to 'object'`);
    }
    return { type: 'object', source: 'fallback' };
}

function resolveNode(node, warnings) {
    const { type, source } = resolveTypeForNode(node, warnings);
    let importance = node.importance == null ? 'normal' : node.importance;
    if (!IMPORTANCES.includes(importance)) {
        warnings.push(`node "${node.id}": invalid importance "${importance}" — using 'normal'`);
        importance = 'normal';
    }
    const lines = String(node.label).split('\n');
    let textWidth = node.textWidth;
    if (textWidth != null && !TEXT_WIDTHS.includes(textWidth)) {
        warnings.push(`node "${node.id}": textWidth ${textWidth} is not an editor width — auto-computing`);
        textWidth = null;
    }
    if (textWidth == null) {
        textWidth = textWidthForText(lines.reduce((a, b) => (b.length > a.length ? b : a), ''));
    }
    return {
        id: node.id,
        label: node.label,
        type,
        typeSource: source,
        importance,
        badge: node.badge || null,
        plural: node.plural === true,
        textWidth,
        captionLines: Math.min(lines.length, 3),
        group: node.group || null,
        groupPath: [],          // filled in by buildGroups
        rank: 0,
        order: 0,
        minor: 0,
        pos: null,              // final {x, y}
        icon: null              // builder element
    };
}

function resolveEdge(edge, warnings) {
    let preset = edge.preset == null ? 'arrow' : edge.preset;
    if (!PRESETS.includes(preset)) {
        warnings.push(`edge "${edge.id}": unknown preset "${preset}" — using 'arrow'`);
        preset = 'arrow';
    }
    let lineStyle = edge.lineStyle == null ? null : edge.lineStyle;
    if (lineStyle != null && !LINE_STYLES.includes(lineStyle)) {
        warnings.push(`edge "${edge.id}": unknown lineStyle "${lineStyle}" — ignoring`);
        lineStyle = null;
    }
    return {
        id: edge.id,
        from: edge.from,
        to: edge.to,
        label: edge.label == null || edge.label === '' ? null : String(edge.label),
        preset,
        lineStyle,
        flow: edge.flow === true,
        reversed: false,        // set by breakCycles
        kind: 'short',          // 'short' | 'long' | 'back'
        chain: []               // virtual node ids for long edges
    };
}

// ============================================================================
// 3. Groups
// ============================================================================

function buildGroups(ir, nodes, warnings) {
    const groups = (ir.groups || []).map((g) => ({
        id: g.id,
        label: g.label || g.id,
        parent: g.parent || null,
        importance: g.importance === 'low' ? 'low' : 'normal',
        depth: g.parent ? 2 : 1,
        members: [],            // node ids whose innermost group is this one
        childGroups: []
    }));
    const byId = new Map(groups.map((g) => [g.id, g]));
    for (const g of groups) {
        if (g.parent) byId.get(g.parent).childGroups.push(g.id);
    }
    for (const node of nodes.values()) {
        if (!node.group) continue;
        const inner = byId.get(node.group);
        inner.members.push(node.id);
        node.groupPath = inner.parent ? [inner.parent, inner.id] : [inner.id];
    }
    const used = groups.filter((g) => {
        const hasContent = g.members.length > 0
            || g.childGroups.some((cid) => byId.get(cid).members.length > 0);
        if (!hasContent) warnings.push(`group "${g.id}" has no member nodes — skipped`);
        return hasContent;
    });
    return { groups: used, groupById: byId };
}

// ============================================================================
// 4. Cycle breaking (DFS, reverse back edges)
// ============================================================================

/**
 * DFS-based cycle breaking. Marks back edges (`edge.reversed = true`,
 * `edge.kind = 'back'`); the layout ranks the graph as if those edges pointed
 * the other way, and they are restored at the end as side-routed connectors.
 * @param {Array} nodeIds - node ids in IR order
 * @param {Array} edges - resolved edges (mutated: reversed/kind flags)
 */
function breakCycles(nodeIds, edges) {
    const out = new Map(nodeIds.map((id) => [id, []]));
    for (const e of edges) out.get(e.from).push(e);
    const state = new Map(); // 0 unseen, 1 on stack, 2 done
    const visit = (id) => {
        state.set(id, 1);
        for (const e of out.get(id)) {
            const s = state.get(e.to) || 0;
            if (s === 1) {
                e.reversed = true;
                e.kind = 'back';
            } else if (s === 0) {
                visit(e.to);
            }
        }
        state.set(id, 2);
    };
    // Prefer roots (in-degree 0) so the DFS follows the natural flow.
    const inDeg = new Map(nodeIds.map((id) => [id, 0]));
    for (const e of edges) inDeg.set(e.to, inDeg.get(e.to) + 1);
    const roots = nodeIds.filter((id) => inDeg.get(id) === 0);
    for (const id of roots.concat(nodeIds)) {
        if ((state.get(id) || 0) === 0) visit(id);
    }
    return edges.filter((e) => e.reversed);
}

// ============================================================================
// 5. Rank assignment — longest path + tighten
// ============================================================================

/** Layout-direction endpoints of an edge (back edges are treated reversed). */
function layoutEnds(edge) {
    return edge.reversed
        ? { from: edge.to, to: edge.from }
        : { from: edge.from, to: edge.to };
}

/**
 * Longest-path layering over the acyclic (reversed) graph, then a tighten
 * pass pulling nodes down toward their successors so ranks stay compact.
 * @returns {number} number of ranks
 */
function assignRanks(nodes, edges, warnings = []) {
    const ids = [...nodes.keys()];
    const out = new Map(ids.map((id) => [id, []]));
    const inn = new Map(ids.map((id) => [id, []]));
    for (const e of edges) {
        const { from, to } = layoutEnds(e);
        out.get(from).push(to);
        inn.get(to).push(from);
    }
    // Topological order (graph is acyclic after breakCycles)
    const indeg = new Map(ids.map((id) => [id, inn.get(id).length]));
    const queue = ids.filter((id) => indeg.get(id) === 0);
    const topo = [];
    while (queue.length) {
        const id = queue.shift();
        topo.push(id);
        for (const w of out.get(id)) {
            indeg.set(w, indeg.get(w) - 1);
            if (indeg.get(w) === 0) queue.push(w);
        }
    }
    for (const id of topo) {
        const node = nodes.get(id);
        node.rank = inn.get(id).length
            ? Math.max(...inn.get(id).map((p) => nodes.get(p).rank)) + 1
            : 0;
    }
    // Tighten: pull nodes toward their successors (reverse topo, 2 passes).
    for (let pass = 0; pass < 2; pass++) {
        for (let i = topo.length - 1; i >= 0; i--) {
            const id = topo[i];
            const succ = out.get(id);
            if (!succ.length) continue;
            const target = Math.min(...succ.map((s) => nodes.get(s).rank)) - 1;
            if (target > nodes.get(id).rank) nodes.get(id).rank = target;
        }
    }
    // Rule 17: pull independent peer groups back onto one rank (tighten above
    // is what pulls them apart). Runs before normalization so it works on the
    // raw ranks; may leave gaps, which normalization then closes.
    alignPeerRanks(nodes, out, inn, topo, warnings);

    // Normalize to contiguous 0-based ranks.
    const usedRanks = [...new Set([...nodes.values()].map((n) => n.rank))].sort((a, b) => a - b);
    const remap = new Map(usedRanks.map((r, i) => [r, i]));
    for (const n of nodes.values()) n.rank = remap.get(n.rank);
    return usedRanks.length;
}

/**
 * Descendant sets over the layout DAG, so peers can be told from ordered nodes.
 * @param {Array<string>} topo - Topological order of node ids
 * @param {Map} out - id -> successor ids
 * @returns {Map<string, Set<string>>} id -> everything reachable from it
 */
function descendantSets(topo, out) {
    const desc = new Map();
    for (let i = topo.length - 1; i >= 0; i--) {
        const id = topo[i];
        const set = new Set();
        for (const w of out.get(id)) {
            set.add(w);
            for (const d of desc.get(w) || []) set.add(d);
        }
        desc.set(id, set);
    }
    return desc;
}

/**
 * SKILL.md Rule 17: independent children of one parent belong on ONE rank.
 *
 * The tighten pass in assignRanks() pulls each node toward its own successors,
 * which staggers a peer group whenever its members have tails of different
 * depth — the classic case being a decision node whose `yes` branch is short
 * and whose `no` branch is long. Rule 17 is explicit that the routing gets
 * fixed, never the peer row, so this pass pulls such peers back together.
 *
 * Only MUTUALLY UNREACHABLE children are peers. Two children with a path
 * between them are topologically ordered and can never share a rank — trying
 * to align those would be a bug, not a fix.
 *
 * Each node is moved only inside the window its own neighbours allow
 * (`max(pred rank) + 1 .. min(succ rank) - 1`, recomputed from current ranks),
 * so every edge stays strictly increasing and the DAG invariant holds
 * throughout. The lowest feasible rank wins, which seats the peer row directly
 * below its parent.
 *
 * @param {Map} nodes - id -> node (mutated: `rank`)
 * @param {Map} out - id -> successor ids
 * @param {Map} inn - id -> predecessor ids
 * @param {Array<string>} topo - Topological order
 * @param {Array<string>} warnings - Collector for peers that could not align
 * @returns {number} how many peer groups were aligned
 */
function alignPeerRanks(nodes, out, inn, topo, warnings) {
    const desc = descendantSets(topo, out);
    const rankOf = (id) => nodes.get(id).rank;
    const window = (id) => {
        const preds = inn.get(id);
        const succs = out.get(id);
        return {
            lo: preds.length ? Math.max(...preds.map(rankOf)) + 1 : 0,
            hi: succs.length ? Math.min(...succs.map(rankOf)) - 1 : Infinity
        };
    };
    let aligned = 0;

    for (const parent of topo) {
        const children = [...new Set(out.get(parent))];
        if (children.length < 2) continue;
        // The peer group is a MAXIMAL set of mutually unreachable children,
        // taken lowest-rank first so the group forms the row directly under the
        // parent. Simply discarding every child involved in a sibling ordering
        // would be wrong: given `p -> {a, b, c}` with `b -> c`, {a, b} still
        // reads as a peer row and only c is the ordered tail.
        const peers = [];
        for (const c of [...children].sort((x, y) => rankOf(x) - rankOf(y))) {
            if (peers.some((o) => desc.get(c).has(o) || desc.get(o).has(c))) continue;
            peers.push(c);
        }
        if (peers.length < 2) continue;
        if (new Set(peers.map(rankOf)).size === 1) continue;   // already on one rank

        const windows = new Map(peers.map((c) => [c, window(c)]));
        const lo = Math.max(...peers.map((c) => windows.get(c).lo));
        const hi = Math.min(...peers.map((c) => windows.get(c).hi));

        let target = null;
        let subset = peers;
        if (lo <= hi) {
            target = lo;
        } else {
            // No rank suits every peer — align the largest subset that shares one.
            const candidates = [...new Set(peers.flatMap((c) => {
                const w = windows.get(c);
                return Number.isFinite(w.hi) ? [w.lo, w.hi] : [w.lo];
            }))].sort((a, b) => a - b);
            let best = null;
            for (const r of candidates) {
                const fits = peers.filter((c) => {
                    const w = windows.get(c);
                    return r >= w.lo && r <= w.hi;
                });
                if (fits.length >= 2 && (!best || fits.length > best.fits.length)) {
                    best = { r, fits };
                }
            }
            if (!best) {
                // Independent peers whose rank windows are disjoint: the graph
                // shape forbids the peer row. Say so rather than staggering silently.
                warnings.push(
                    `Rule 17: peers of "${nodes.get(parent).label || parent}" cannot share a rank`
                    + ` — their rank windows are disjoint (`
                    + peers.map((c) => {
                        const w = windows.get(c);
                        return `"${nodes.get(c).label || c}" ${w.lo}..${Number.isFinite(w.hi) ? w.hi : '*'}`;
                    }).join(', ')
                    + '); left staggered'
                );
                continue;
            }
            target = best.r;
            subset = best.fits;
            const stranded = peers.filter((c) => !subset.includes(c));
            warnings.push(
                `Rule 17: peers of "${nodes.get(parent).label || parent}" could not all share a rank`
                + ` — aligned ${subset.length} of ${peers.length};`
                + ` ${stranded.map((c) => `"${nodes.get(c).label || c}"`).join(', ')} kept its own rank`
            );
        }

        let moved = false;
        for (const c of subset) {
            if (nodes.get(c).rank !== target) { nodes.get(c).rank = target; moved = true; }
        }
        if (moved) aligned += 1;
    }
    return aligned;
}

// ============================================================================
// 6. Virtual nodes for rank-spanning edges
// ============================================================================

function insertVirtualNodes(nodes, edges, virtuals) {
    for (const e of edges) {
        if (e.kind === 'back') continue;
        const { from, to } = layoutEnds(e);
        const span = nodes.get(to).rank - nodes.get(from).rank;
        if (span <= 1) { e.kind = 'short'; continue; }
        e.kind = 'long';
        const a = nodes.get(from);
        const b = nodes.get(to);
        // Virtual lane inherits the endpoints' common group prefix so the lane
        // stays inside a block when both ends are in it.
        const common = [];
        for (let i = 0; i < Math.min(a.groupPath.length, b.groupPath.length); i++) {
            if (a.groupPath[i] === b.groupPath[i]) common.push(a.groupPath[i]);
            else break;
        }
        for (let r = a.rank + 1; r < b.rank; r++) {
            const vid = `__v_${e.id}_${r}`;
            virtuals.set(vid, { id: vid, rank: r, groupPath: common, minor: 0, order: 0 });
            e.chain.push(vid);
        }
    }
}

// ============================================================================
// 7. Ordering within ranks — barycenter sweeps with group contiguity
// ============================================================================

/** A "unit" is a real node or a virtual routing node. */
function unitInfo(id, nodes, virtuals) {
    return nodes.get(id) || virtuals.get(id);
}

/**
 * Segment graph for ordering/crossing purposes: every short edge is one
 * segment; long edges contribute their virtual-chain segments.
 * @returns {Array<{ up: string, down: string }>} segments (up rank -> down rank)
 */
function buildSegments(nodes, edges) {
    const segments = [];
    for (const e of edges) {
        if (e.kind === 'back') continue;
        const { from, to } = layoutEnds(e);
        const chain = [from, ...e.chain, to];
        for (let i = 0; i < chain.length - 1; i++) {
            segments.push({ up: chain[i], down: chain[i + 1] });
        }
    }
    return segments;
}

/** Cluster-constrained stable sort: same-group units stay contiguous. */
function clusterSort(unitIds, bary, currentIndex, nodes, virtuals, level = 0) {
    const blocks = [];
    const blockByKey = new Map();
    for (const id of unitIds) {
        const path = unitInfo(id, nodes, virtuals).groupPath || [];
        const key = level < path.length ? 'g:' + path[level] : 'n:' + id;
        let block = blockByKey.get(key);
        if (!block) {
            block = { key, ids: [], grouped: level < path.length };
            blockByKey.set(key, block);
            blocks.push(block);
        }
        block.ids.push(id);
    }
    const score = (ids) => {
        const withBary = ids.filter((id) => bary.get(id) != null);
        const values = withBary.length ? withBary.map((id) => bary.get(id)) : ids.map((id) => currentIndex.get(id));
        return values.reduce((a, b) => a + b, 0) / values.length;
    };
    blocks.sort((a, b) => score(a.ids) - score(b.ids));
    const result = [];
    for (const block of blocks) {
        if (block.grouped && block.ids.length > 1) {
            result.push(...clusterSort(block.ids, bary, currentIndex, nodes, virtuals, level + 1));
        } else {
            block.ids.sort((a, b) => {
                const av = bary.get(a) != null ? bary.get(a) : currentIndex.get(a);
                const bv = bary.get(b) != null ? bary.get(b) : currentIndex.get(b);
                return av - bv;
            });
            result.push(...block.ids);
        }
    }
    return result;
}

function countCrossings(rankUnits, segments, indexOf) {
    let crossings = 0;
    const byGap = new Map();
    for (const s of segments) {
        const gap = Math.min(indexOf.rankOf.get(s.up), indexOf.rankOf.get(s.down));
        if (!byGap.has(gap)) byGap.set(gap, []);
        byGap.get(gap).push([indexOf.pos.get(s.up), indexOf.pos.get(s.down)]);
    }
    for (const list of byGap.values()) {
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const [a1, a2] = list[i];
                const [b1, b2] = list[j];
                if ((a1 - b1) * (a2 - b2) < 0) crossings++;
            }
        }
    }
    return crossings;
}

/**
 * Order units within each rank: DFS-order init, then median/barycenter sweeps
 * plus an adjacent-transpose pass, all under the group-contiguity constraint.
 * @returns {{ rankUnits: Array<Array<string>>, crossings: number }}
 */
function orderRanks(nodes, virtuals, edges, rankCount) {
    const segments = buildSegments(nodes, edges);
    const upN = new Map();
    const downN = new Map();
    for (const s of segments) {
        if (!downN.has(s.up)) downN.set(s.up, []);
        downN.get(s.up).push(s.down);
        if (!upN.has(s.down)) upN.set(s.down, []);
        upN.get(s.down).push(s.up);
    }

    // Initial order: DFS from roots over layout-direction edges.
    const rankUnits = Array.from({ length: rankCount }, () => []);
    const seen = new Set();
    const pushUnit = (id) => {
        if (seen.has(id)) return;
        seen.add(id);
        rankUnits[unitInfo(id, nodes, virtuals).rank].push(id);
        for (const w of downN.get(id) || []) pushUnit(w);
    };
    const inCount = new Map();
    for (const s of segments) inCount.set(s.down, (inCount.get(s.down) || 0) + 1);
    for (const id of [...nodes.keys(), ...virtuals.keys()]) {
        if (!(inCount.get(id) > 0)) pushUnit(id);
    }
    for (const id of [...nodes.keys(), ...virtuals.keys()]) pushUnit(id);

    const indexOf = () => {
        const pos = new Map();
        const rankOf = new Map();
        rankUnits.forEach((units, r) => units.forEach((id, i) => { pos.set(id, i); rankOf.set(id, r); }));
        return { pos, rankOf };
    };

    // Barycenter sweeps (down, then up), cluster-constrained.
    const SWEEPS = 6;
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
        const downward = sweep % 2 === 0;
        const rankOrderList = downward
            ? Array.from({ length: rankCount }, (_, i) => i)
            : Array.from({ length: rankCount }, (_, i) => rankCount - 1 - i);
        for (const r of rankOrderList) {
            const { pos } = indexOf();
            const neighborsOf = downward ? upN : downN;
            const bary = new Map();
            for (const id of rankUnits[r]) {
                const neigh = (neighborsOf.get(id) || []).map((n) => pos.get(n));
                bary.set(id, neigh.length ? neigh.reduce((a, b) => a + b, 0) / neigh.length : null);
            }
            rankUnits[r] = clusterSort(rankUnits[r], bary, pos, nodes, virtuals);
        }
    }

    // Transpose: swap adjacent same-cluster units when that reduces crossings.
    const pathKey = (id) => (unitInfo(id, nodes, virtuals).groupPath || []).join('/');
    let improved = true;
    let guard = 0;
    while (improved && guard++ < 8) {
        improved = false;
        for (let r = 0; r < rankCount; r++) {
            const units = rankUnits[r];
            for (let i = 0; i < units.length - 1; i++) {
                if (pathKey(units[i]) !== pathKey(units[i + 1])) continue;
                const before = countCrossings(rankUnits, segments, indexOf());
                [units[i], units[i + 1]] = [units[i + 1], units[i]];
                const after = countCrossings(rankUnits, segments, indexOf());
                if (after < before) improved = true;
                else [units[i], units[i + 1]] = [units[i + 1], units[i]];
            }
        }
    }

    // Bias back-edge endpoints toward the end of their ranks so the C-shaped
    // side route has a clear horizontal run (see routeBackEdge).
    for (const e of edges) {
        if (e.kind !== 'back') continue;
        for (const endpoint of [e.from, e.to]) {
            const node = nodes.get(endpoint);
            const units = rankUnits[node.rank];
            const key = pathKey(endpoint);
            if (key === '') {
                const idx = units.indexOf(endpoint);
                units.splice(idx, 1);
                units.push(endpoint);
            } else {
                // Move the endpoint's whole top-level cluster to the rank end,
                // then the endpoint to the end of its innermost run.
                const top = 'g:' + node.groupPath[0];
                const inCluster = units.filter((id) => {
                    const p = unitInfo(id, nodes, virtuals).groupPath || [];
                    return p.length && 'g:' + p[0] === top;
                });
                const rest = units.filter((id) => !inCluster.includes(id));
                const sameRun = inCluster.filter((id) => pathKey(id) === key && id !== endpoint);
                const others = inCluster.filter((id) => pathKey(id) !== key);
                rankUnits[node.rank] = rest.concat(others, sameRun, [endpoint]);
            }
        }
    }

    const idx = indexOf();
    rankUnits.forEach((units, r) => units.forEach((id, i) => {
        const u = unitInfo(id, nodes, virtuals);
        u.order = i;
    }));
    return { rankUnits, crossings: countCrossings(rankUnits, segments, idx), segments, upN, downN };
}

// ============================================================================
// 8. Connection planning (fans, splits, buckets)
// ============================================================================

/**
 * Partition non-back, non-long edges into connection groups:
 * - unlabeled edges with identical options form fan-out/fan-in candidates
 *   (grouped later via builder.classifyConnections)
 * - labeled edges from one source (or into one target) are SPLIT into
 *   individual connectors: a multiconnector labels only its trunk, so
 *   differently-labeled branches cannot share one (Rule 2b exception).
 * @returns {{ buckets: Map, singles: Array, labelledBranchSplits: number }}
 */
function planConnections(nodes, edges) {
    const short = edges.filter((e) => e.kind === 'short');
    const buckets = new Map();  // signature -> { options, edges: [] }
    const singles = [];
    for (const e of short) {
        if (e.label != null) { singles.push(e); continue; }
        const sig = `${e.preset}|${e.lineStyle || ''}|${e.flow ? 'f' : ''}`;
        if (!buckets.has(sig)) {
            buckets.set(sig, {
                options: {
                    preset: e.preset,
                    ...(e.lineStyle ? { lineStyle: e.lineStyle } : {})
                },
                flow: e.flow,
                edges: []
            });
        }
        buckets.get(sig).edges.push(e);
    }
    // Count split fan-outs among the labeled edges (decision branches).
    const labeledBySource = new Map();
    for (const e of singles) {
        labeledBySource.set(e.from, (labeledBySource.get(e.from) || 0) + 1);
    }
    const labelledBranchSplits = [...labeledBySource.values()].filter((c) => c >= 2).length;
    return { buckets, singles, labelledBranchSplits };
}

/**
 * Abstract fan grouping mirroring builder.classifyConnections() — used before
 * icons exist, for rank-gap sizing (trunk-lane counts).
 */
function abstractFans(bucketEdges) {
    const fromCounts = new Map();
    const toCounts = new Map();
    for (const e of bucketEdges) {
        fromCounts.set(e.from, (fromCounts.get(e.from) || 0) + 1);
        toCounts.set(e.to, (toCounts.get(e.to) || 0) + 1);
    }
    const processed = new Set();
    const fans = [];
    for (const [source, count] of fromCounts) {
        if (count > 1) {
            const members = bucketEdges.filter((e) => e.from === source);
            fans.push({ type: 'fan-out', source, edges: members });
            members.forEach((e) => processed.add(e));
        }
    }
    for (const [target, count] of toCounts) {
        if (count > 1) {
            const members = bucketEdges.filter((e) => e.to === target && !processed.has(e));
            if (members.length > 1) {
                fans.push({ type: 'fan-in', target, edges: members });
                members.forEach((e) => processed.add(e));
            }
        }
    }
    const ones = bucketEdges.filter((e) => !processed.has(e));
    return { fans, ones };
}

// ============================================================================
// 9. Coordinates
// ============================================================================

/** Per-gap layout facts used for rank spacing and lane allocation. */
function gapFacts(nodes, edges, plan, rankCount, direction) {
    const facts = Array.from({ length: Math.max(0, rankCount - 1) }, () => ({
        trunks: 0, longRuns: 0, labeled: false
    }));
    const gapOf = (upperRank) => facts[upperRank];
    for (const { edges: bucketEdges } of plan.buckets.values()) {
        const { fans } = abstractFans(bucketEdges);
        for (const fan of fans) {
            const anyEdge = fan.edges[0];
            const { from, to } = layoutEnds(anyEdge);
            const gap = Math.min(nodes.get(from).rank, nodes.get(to).rank);
            if (facts[gap]) facts[gap].trunks++;
        }
    }
    for (const e of edges) {
        if (e.kind === 'long') {
            const { from, to } = layoutEnds(e);
            for (let r = nodes.get(from).rank; r < nodes.get(to).rank; r++) {
                if (facts[r]) facts[r].longRuns++;
            }
            if (e.label != null) {
                const last = nodes.get(to).rank - 1;
                if (facts[last]) facts[last].labeled = true;
            }
        } else if (e.kind === 'short' && e.label != null) {
            const { from, to } = layoutEnds(e);
            const gap = Math.min(nodes.get(from).rank, nodes.get(to).rank);
            if (facts[gap]) facts[gap].labeled = true;
        }
    }
    return { facts, gapOf };
}

/**
 * Rank positions along the major axis. Gap width: 192 default; 256 when the
 * gap carries edge labels or more than one multiconnector trunk; wider only
 * when captions + routing lanes genuinely need the room.
 * @returns {Array<number>} major coordinate per rank (multiples of 64)
 */
function assignRankMajors(nodes, rankUnits, facts, direction) {
    const rankCount = rankUnits.length;
    const majors = [0];
    const vertical = direction === 'TD' || direction === 'BT';
    const maxLines = (r) => Math.max(1, ...rankUnits[r]
        .map((id) => nodes.get(id))
        .filter(Boolean)
        .map((n) => n.captionLines));
    const maxTw = (r) => Math.max(64, ...rankUnits[r]
        .map((id) => nodes.get(id))
        .filter(Boolean)
        .map((n) => n.textWidth));
    for (let r = 0; r < rankCount - 1; r++) {
        const f = facts[r];
        const lanes = f.trunks + f.longRuns;
        const base = (f.labeled || f.trunks > 1) ? RANK_GAP_WIDE : RANK_GAP;
        let need;
        if (vertical) {
            // Captions hang below icons: only the (finally) upper rank obstructs.
            const upper = direction === 'TD' ? r : r + 1;
            const capBottom = 64 + maxLines(upper) * CAPTION_LINE_PX + 8;
            need = capBottom + LANE_STEP * (lanes + 1) + 16;
        } else {
            const left = direction === 'LR' ? r : r + 1;
            const right = direction === 'LR' ? r + 1 : r;
            const capRight = Math.max(64, 32 + maxTw(left) / 2);
            const capLeftOver = Math.max(0, maxTw(right) / 2 - 32);
            need = capRight + 8 + LANE_STEP * (lanes + 1) + capLeftOver + 8;
        }
        majors.push(majors[r] + Math.max(base, snap64up(need)));
    }
    return majors;
}

/**
 * Minimum center-to-center delta between two adjacent units in a rank.
 * Caption width matters only when the minor axis is horizontal (TD/BT) —
 * vertically stacked icons (LR/RL) never collide on caption width.
 */
function minDelta(aId, bId, nodes, virtuals, noteSlotExtra, minorIsX) {
    const a = nodes.get(aId);
    const b = nodes.get(bId);
    let delta;
    if (!a && !b) delta = VIRTUAL_GAP;
    else if (!a || !b) {
        const icon = a || b;
        delta = minorIsX
            ? Math.max(VIRTUAL_GAP, snap64up(icon.textWidth / 2 + 40))
            : Math.max(VIRTUAL_GAP, snap64up(64 + icon.captionLines * CAPTION_LINE_PX + 24));
    } else {
        delta = minorIsX
            ? Math.max(IN_RANK_GAP, snap64up((a.textWidth + b.textWidth) / 2 + 32))
            : Math.max(IN_RANK_GAP, snap64up(64 + a.captionLines * CAPTION_LINE_PX + 24));
        const pa = a.groupPath.join('/');
        const pb = b.groupPath.join('/');
        if (pa !== pb) delta += 64; // room for block borders between clusters
    }
    delta += noteSlotExtra.get(bId) || 0;
    return delta;
}

/**
 * Median-based minor-axis placement with overlap resolution.
 * Positions end as multiples of 64.
 */
function assignMinors(rankUnits, nodes, virtuals, upN, downN, noteSlotExtra, minorIsX) {
    const posOf = new Map();
    // Initial: order index spread.
    for (const units of rankUnits) {
        units.forEach((id, i) => posOf.set(id, i * IN_RANK_GAP));
    }
    // Cross-rank cluster cohesion: a grouped unit with no edge neighbors is
    // pulled toward its top-level cluster's mean, so a group's members land
    // in one compact band instead of drifting apart across ranks.
    const clusterKey = (id) => {
        const p = unitInfo(id, nodes, virtuals).groupPath || [];
        return p.length ? p[0] : null;
    };
    const clusterMeans = () => {
        const sums = new Map();
        for (const [id, v] of posOf) {
            const ck = clusterKey(id);
            if (!ck) continue;
            const s = sums.get(ck) || { total: 0, count: 0 };
            s.total += v;
            s.count++;
            sums.set(ck, s);
        }
        const means = new Map();
        for (const [ck, s] of sums) means.set(ck, s.total / s.count);
        return means;
    };
    const place = (units, desired) => {
        if (!units.length) return;
        const deltas = units.map((id, i) => (i === 0 ? 0 : minDelta(units[i - 1], id, nodes, virtuals, noteSlotExtra, minorIsX)));
        const fwd = [];
        for (let i = 0; i < units.length; i++) {
            const want = desired[i] != null ? desired[i] : posOf.get(units[i]);
            fwd.push(i === 0 ? want : Math.max(want, fwd[i - 1] + deltas[i]));
        }
        const bwd = [];
        for (let i = units.length - 1; i >= 0; i--) {
            const want = desired[i] != null ? desired[i] : posOf.get(units[i]);
            bwd[i] = i === units.length - 1 ? want : Math.min(want, bwd[i + 1] - deltas[i + 1]);
        }
        for (let i = 0; i < units.length; i++) {
            let v = (fwd[i] + bwd[i]) / 2;
            if (i > 0) v = Math.max(v, posOf.get(units[i - 1]) + deltas[i]);
            posOf.set(units[i], v);
        }
    };
    const sweep = (downward, useFloatMedian) => {
        const order = downward
            ? rankUnits.map((_, i) => i)
            : rankUnits.map((_, i) => rankUnits.length - 1 - i);
        const means = clusterMeans();
        for (const r of order) {
            const units = rankUnits[r];
            const neighborsOf = downward ? upN : downN;
            const desired = units.map((id) => {
                const neigh = (neighborsOf.get(id) || []).map((n) => posOf.get(n)).filter((v) => v != null);
                if (!neigh.length) {
                    const ck = clusterKey(id);
                    return ck != null && means.has(ck) ? means.get(ck) : null;
                }
                return useFloatMedian ? median(neigh) : leftMedian(neigh);
            });
            place(units, desired);
        }
    };
    sweep(true, true);
    sweep(false, true);
    sweep(true, true);
    sweep(false, true);

    // Final grid pass: snap to 64 using grid-aware medians of BOTH sides.
    const finalMeans = clusterMeans();
    for (let r = 0; r < rankUnits.length; r++) {
        const units = rankUnits[r];
        const deltas = units.map((id, i) => (i === 0 ? 0 : minDelta(units[i - 1], id, nodes, virtuals, noteSlotExtra, minorIsX)));
        let prev = -Infinity;
        for (let i = 0; i < units.length; i++) {
            const id = units[i];
            const neigh = [...(upN.get(id) || []), ...(downN.get(id) || [])]
                .map((n) => posOf.get(n)).filter((v) => v != null);
            let want;
            if (neigh.length) {
                const avg = median(neigh);
                // Rule 5: prefer the exact average when it lands on the grid,
                // otherwise align to an actual neighbor position (left median).
                want = (avg % 64 === 0) ? avg : leftMedian(neigh);
            } else {
                const ck = clusterKey(id);
                // Isolated ungrouped units pack right next to their rank-mates
                // instead of keeping a drifted float position (Rule 14).
                want = ck != null && finalMeans.has(ck)
                    ? finalMeans.get(ck)
                    : (i === 0 ? 0 : prev + deltas[i]);
            }
            const snapped = Math.max(snapToIconGrid(want), prev + deltas[i]);
            posOf.set(id, snapped);
            prev = snapped;
        }
    }
    for (const [id, v] of posOf) {
        const u = unitInfo(id, nodes, virtuals);
        u.minor = snapToIconGrid(v);
    }
}

/** Map (rank major, minor) into final canvas coordinates per direction. */
function toCanvas(direction, majors) {
    const maxMajor = majors[majors.length - 1] || 0;
    return (rank, minor) => {
        const m = majors[rank];
        switch (direction) {
            case 'LR': return { x: m, y: minor };
            case 'RL': return { x: maxMajor - m, y: minor };
            case 'BT': return { x: minor, y: maxMajor - m };
            case 'TD':
            default: return { x: minor, y: m };
        }
    };
}

// ============================================================================
// 10. Blocks (bounding boxes) + foreign-icon eviction
// ============================================================================

function iconExtent(node) {
    const { x, y } = node.pos;
    const capHalf = node.textWidth / 2;
    return {
        x0: Math.min(x, x + 32 - capHalf),
        x1: Math.max(x + 64, x + 32 + capHalf),
        y0: y,
        y1: y + 64 + node.captionLines * CAPTION_LINE_PX + 8
    };
}

function computeBlockBoxes(groups, nodes) {
    const boxes = new Map();
    const depth2 = groups.filter((g) => g.depth === 2);
    const depth1 = groups.filter((g) => g.depth === 1);
    const compute = (g, childBoxes) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const id of g.members) {
            const ext = iconExtent(nodes.get(id));
            x0 = Math.min(x0, ext.x0); y0 = Math.min(y0, ext.y0);
            x1 = Math.max(x1, ext.x1); y1 = Math.max(y1, ext.y1);
        }
        for (const cb of childBoxes) {
            x0 = Math.min(x0, cb.x0); y0 = Math.min(y0, cb.y0 - 24);
            x1 = Math.max(x1, cb.x1); y1 = Math.max(y1, cb.y1);
        }
        const pad = 16;
        return {
            x0: snap8(x0 - pad), y0: snap8(y0 - pad - 24),
            x1: snap8(x1 + pad), y1: snap8(y1 + pad)
        };
    };
    for (const g of depth2) boxes.set(g.id, compute(g, []));
    for (const g of depth1) {
        boxes.set(g.id, compute(g, g.childGroups.filter((c) => boxes.has(c)).map((c) => boxes.get(c))));
    }
    return boxes;
}

/**
 * Guarantee that group blocks enclose only their own icons (and never overlap
 * each other) by separating top-level groups into disjoint MINOR-axis bands
 * where their rank spans intersect, and pushing ungrouped intruders out.
 * Groups move as rigid bodies (never member-by-member), so every move is
 * monotone along the minor axis and the pass count stays bounded.
 */
function separateGroups(groups, nodes, rankUnits, virtuals, direction, noteSlotExtra) {
    const minorIsX = direction === 'TD' || direction === 'BT';
    const topGroups = groups.filter((g) => g.depth === 1);
    const familyOf = (g) => {
        const fam = new Set([g.id, ...g.childGroups]);
        return [...nodes.values()].filter((n) => n.groupPath.some((p) => fam.has(p)));
    };
    // Minor-axis extent of one icon including its caption and block padding.
    const lowOverhang = (n) => (minorIsX ? Math.max(0, n.textWidth / 2 - 32) : 24);
    const highOverhang = (n) => (minorIsX
        ? 64 + Math.max(0, n.textWidth / 2 - 32)
        : 64 + n.captionLines * CAPTION_LINE_PX + 8);
    const bandOf = (members) => ({
        lo: Math.min(...members.map((n) => n.minor - lowOverhang(n))) - 16,
        hi: Math.max(...members.map((n) => n.minor + highOverhang(n))) + 16,
        rankLo: Math.min(...members.map((n) => n.rank)),
        rankHi: Math.max(...members.map((n) => n.rank))
    });

    for (let pass = 0; pass < 3; pass++) {
        let moved = false;

        // 1. Separate group bands where rank spans intersect (rigid shifts,
        //    processed left-to-right, so shifts only ever go one way).
        const entries = topGroups
            .map((g) => ({ g, members: familyOf(g) }))
            .filter((e) => e.members.length)
            .map((e) => ({ ...e, band: bandOf(e.members) }))
            .sort((a, b) => a.band.lo - b.band.lo);
        for (let i = 0; i < entries.length; i++) {
            let shift = 0;
            for (let j = 0; j < i; j++) {
                const a = entries[j].band;
                const b = entries[i].band;
                if (a.rankHi < b.rankLo || b.rankHi < a.rankLo) continue; // disjoint ranks
                if (b.lo + shift < a.hi + 32) shift = a.hi + 32 - b.lo;
            }
            if (shift > 0) {
                const snapped = snap64up(shift);
                for (const n of entries[i].members) n.minor += snapped;
                entries[i].band.lo += snapped;
                entries[i].band.hi += snapped;
                moved = true;
            }
        }

        // 2. Push ungrouped icons out of any group band they intrude into.
        for (const { members, band } of entries) {
            const memberSet = new Set(members.map((n) => n.id));
            for (const node of nodes.values()) {
                if (node.groupPath.length || memberSet.has(node.id)) continue;
                if (node.rank < band.rankLo || node.rank > band.rankHi) continue;
                const lo = node.minor - lowOverhang(node);
                const hi = node.minor + highOverhang(node);
                if (hi <= band.lo || lo >= band.hi) continue;
                node.minor = snap64up(band.hi + lowOverhang(node) + 8);
                moved = true;
            }
        }

        if (!moved) break;

        // 3. Re-establish rank order and min gaps after the shifts.
        for (const units of rankUnits) {
            units.sort((a, b) => unitInfo(a, nodes, virtuals).minor - unitInfo(b, nodes, virtuals).minor);
            for (let i = 1; i < units.length; i++) {
                const prev = unitInfo(units[i - 1], nodes, virtuals);
                const cur = unitInfo(units[i], nodes, virtuals);
                const d = minDelta(units[i - 1], units[i], nodes, virtuals, noteSlotExtra, minorIsX);
                if (cur.minor < prev.minor + d) cur.minor = prev.minor + d;
            }
            units.forEach((id, i) => { unitInfo(id, nodes, virtuals).order = i; });
        }
    }
}

// ============================================================================
// 11. Routing lanes inside rank gaps (trunks + long-edge runs, Rule 11)
// ============================================================================

/**
 * Lane allocator for one axis-aligned corridor. Lanes are LANE_STEP apart;
 * spans on the same lane must not overlap (Rule 11 / trunk-overlap).
 */
class GapLanes {
    constructor(lo, hi) {
        this.lo = snap8(lo);
        this.hi = snap8(hi);
        const center = snap8((this.lo + this.hi) / 2);
        this.positions = [center];
        for (let step = LANE_STEP; ; step += LANE_STEP) {
            const below = center - step;
            const above = center + step;
            let added = false;
            if (below >= this.lo) { this.positions.push(below); added = true; }
            if (above <= this.hi) { this.positions.push(above); added = true; }
            if (!added) break;
        }
        this.used = new Map(); // position -> [{lo, hi}]
    }

    allocate(spanLo, spanHi) {
        const margin = 12;
        for (const pos of this.positions) {
            const intervals = this.used.get(pos) || [];
            const clash = intervals.some((iv) => Math.min(iv.hi, spanHi) - Math.max(iv.lo, spanLo) > -margin);
            if (!clash) {
                intervals.push({ lo: spanLo, hi: spanHi });
                this.used.set(pos, intervals);
                return pos;
            }
        }
        // Corridor exhausted — reuse the least-loaded lane (reported honestly
        // by checkLayout as trunk-overlap if it actually clashes).
        const fallback = this.positions[0];
        (this.used.get(fallback) || this.used.set(fallback, []).get(fallback)).push({ lo: spanLo, hi: spanHi });
        return fallback;
    }
}

function buildGapLanes(rankUnits, nodes, majors, direction) {
    const vertical = direction === 'TD' || direction === 'BT';
    const lanes = [];
    const maxLines = (r) => Math.max(1, ...rankUnits[r]
        .map((id) => nodes.get(id)).filter(Boolean).map((n) => n.captionLines));
    const maxTw = (r) => Math.max(64, ...rankUnits[r]
        .map((id) => nodes.get(id)).filter(Boolean).map((n) => n.textWidth));
    for (let r = 0; r < rankUnits.length - 1; r++) {
        // Which of the two ranks sits at the smaller final major coordinate?
        const flipped = direction === 'BT' || direction === 'RL';
        const firstRank = flipped ? r + 1 : r;
        const secondRank = flipped ? r : r + 1;
        const maxMajor = majors[majors.length - 1];
        const firstPos = flipped ? maxMajor - majors[r + 1] : majors[r];
        const secondPos = flipped ? maxMajor - majors[r] : majors[r + 1];
        let lo, hi;
        if (vertical) {
            lo = firstPos + 64 + maxLines(firstRank) * CAPTION_LINE_PX + 16;
            hi = secondPos - 16;
        } else {
            lo = firstPos + Math.max(64, 32 + maxTw(firstRank) / 2) + 8;
            hi = secondPos - Math.max(0, maxTw(secondRank) / 2 - 32) - 8;
        }
        if (hi < lo) hi = lo;
        lanes.push(new GapLanes(lo, hi));
    }
    return lanes;
}

// ============================================================================
// 12. Route rewriting (back edges, long edges) and anchor adjustment
// ============================================================================

/** Replace a connector's breakpoints with the given ordered route points. */
function rewriteConnectorRoute(conn, points) {
    // Drop consecutive duplicates and collinear middles.
    const cleaned = [];
    for (const p of points) {
        const q = { x: snap8(p.x), y: snap8(p.y) };
        const last = cleaned[cleaned.length - 1];
        if (last && last.x === q.x && last.y === q.y) continue;
        cleaned.push(q);
    }
    conn.socketMap = {};
    conn.middlePointList = [];
    for (const p of cleaned) {
        const sid = generateHexId();
        conn.socketMap[sid] = { id: sid, position: p, plugList: [] };
        conn.middlePointList.push(sid);
    }
    if (conn.label != null && conn.label !== '') {
        conn.labelPosition = Math.ceil((cleaned.length + 1) / 2);
    }
}

// ============================================================================
// 13. Notes (Callouts / Annotations) — Rules 8, 8b, 9
// ============================================================================

/** Size a note box to its text: ~17 chars/line per 144px width, 16px/line. */
function noteBoxSize(text) {
    const parts = String(text).split('\n');
    for (const w of [144, 192, 256]) {
        const cpl = Math.max(1, Math.floor((17 * w) / 144));
        const lines = parts.reduce((s, p) => s + Math.max(1, Math.ceil(p.length / cpl)), 0);
        if (lines <= (w === 256 ? 6 : 3)) {
            return { width: w, height: Math.min(136, snap8(lines * 16 + 40)) };
        }
    }
    return { width: 256, height: 136 };
}

/** Mirror of the generator's private collectLineSegments (read-only checks). */
function collectSegmentsLocal(elementMap) {
    const segments = [];
    for (const e of Object.values(elementMap)) {
        if (e.elementType === 'Connector' || e.elementType === 'Flow') {
            const start = e.plugMap[e.startPoint.id];
            const end = e.plugMap[e.endPoint.id];
            if (!start || !end) continue;
            const pts = [start.position];
            (e.middlePointList || []).forEach((sid) => {
                if (e.socketMap && e.socketMap[sid]) pts.push(e.socketMap[sid].position);
            });
            pts.push(end.position);
            for (let i = 0; i < pts.length - 1; i++) segments.push({ a: pts[i], b: pts[i + 1] });
        } else if (e.elementType === 'MultiConnector' || e.elementType === 'MultiFlow') {
            const anchor = Object.values(e.anchorMap || {})[0];
            if (!anchor) continue;
            const plugs = [e.plugMap[e.startPoint.id]]
                .concat((e.endPointList || []).map((p) => e.plugMap[p.id]))
                .filter(Boolean);
            const vertical = (e.direction === 'vertical');
            for (const p of plugs) {
                segments.push({
                    a: p.position,
                    b: vertical ? { x: p.position.x, y: anchor.position.y } : { x: anchor.position.x, y: p.position.y }
                });
            }
            const coords = plugs.map((p) => (vertical ? p.position.x : p.position.y));
            segments.push(vertical
                ? { a: { x: Math.min(...coords), y: anchor.position.y }, b: { x: Math.max(...coords), y: anchor.position.y } }
                : { a: { x: anchor.position.x, y: Math.min(...coords) }, b: { x: anchor.position.x, y: Math.max(...coords) } });
        }
    }
    return segments;
}

function rectsOverlap(a, b, slack = 0) {
    return a.x < b.x + b.w - slack && a.x + a.w > b.x + slack
        && a.y < b.y + b.h - slack && a.y + a.h > b.y + slack;
}

function segIntersectsRect(a, b, rect) {
    const inside = (p) => p.x > rect.x && p.x < rect.x + rect.w && p.y > rect.y && p.y < rect.y + rect.h;
    if (inside(a) || inside(b)) return true;
    let t0 = 0, t1 = 1;
    const dx = b.x - a.x, dy = b.y - a.y;
    const clip = (p, q) => {
        if (p === 0) return q > 0;
        const r = q / p;
        if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
        else { if (r < t0) return false; if (r < t1) t1 = r; }
        return true;
    };
    if (clip(-dx, a.x - rect.x) && clip(dx, rect.x + rect.w - a.x)
        && clip(-dy, a.y - rect.y) && clip(dy, rect.y + rect.h - a.y)) {
        return t0 < t1;
    }
    return false;
}

function segsIntersect(a1, a2, b1, b2) {
    const d1x = a2.x - a1.x, d1y = a2.y - a1.y;
    const d2x = b2.x - b1.x, d2y = b2.y - b1.y;
    const denom = d1x * d2y - d1y * d2x;
    const ex = b1.x - a1.x, ey = b1.y - a1.y;
    if (denom === 0) return null;
    const t = (ex * d2y - ey * d2x) / denom;
    const u = (ex * d1y - ey * d1x) / denom;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

function iconCaptionRectLocal(icon) {
    const lines = iconCaptionLines(icon);
    if (!lines) return null;
    const tw = Number.isFinite(icon.textWidth) ? icon.textWidth : 128;
    return {
        x: icon.position.x + 32 - tw / 2,
        y: icon.position.y + 64,
        w: tw,
        h: lines * CAPTION_LINE_PX + 8
    };
}

/** Candidate box positions for a note near its target icon (final space). */
function noteCandidates(targetIcon, size, preferredFirst) {
    const x = targetIcon.position.x;
    const y = targetIcon.position.y;
    const tw = targetIcon.textWidth || 128;
    const lines = iconCaptionLines(targetIcon);
    const { width: w, height: h } = size;
    const xLeft = snap8(x - 24 - w);
    const xRight = snap8(x + 32 + tw / 2 + 16);
    const yCenter = snap8(y + 32 - h / 2);
    const yUp = snap8(y - 24 - h);
    const yDown = snap8(y + 64 + lines * CAPTION_LINE_PX + 16);
    const all = {
        left: { x: xLeft, y: yCenter },
        right: { x: xRight, y: yCenter },
        above: { x: snap8(x + 32 - w / 2), y: yUp },
        below: { x: snap8(x + 32 - w / 2), y: yDown },
        // Diagonal spots — often the only clear cells next to a busy icon.
        leftUp: { x: xLeft, y: yUp },
        rightUp: { x: xRight, y: yUp },
        leftDown: { x: xLeft, y: yDown },
        rightDown: { x: xRight, y: yDown },
        farLeft: { x: snap8(x - 96 - w), y: yCenter },
        farRight: { x: snap8(x + 32 + tw / 2 + 88), y: yCenter },
        farAbove: { x: snap8(x + 32 - w / 2), y: snap8(y - 96 - h) },
        farBelow: { x: snap8(x + 32 - w / 2), y: snap8(yDown + 72) }
    };
    const order = [...new Set([...(preferredFirst || []),
        'left', 'right', 'above', 'below',
        'leftUp', 'rightUp', 'leftDown', 'rightDown',
        'farLeft', 'farRight', 'farAbove', 'farBelow'])];
    return order.filter((k) => all[k]).map((k) => ({ side: k, ...all[k] }));
}

/** Check one candidate box (and its predicted pointer) against the diagram. */
function noteCandidateFits(candidate, size, targetIcon, elementMap) {
    const box = { x: candidate.x, y: candidate.y, w: size.width, h: size.height };
    // Segments are tested against a slightly inflated box so the note keeps a
    // visible clearance from lines instead of border-kissing them.
    const inflated = { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 };
    const segments = collectSegmentsLocal(elementMap);
    for (const seg of segments) {
        if (segIntersectsRect(seg.a, seg.b, inflated)) return false;
    }
    for (const e of Object.values(elementMap)) {
        if (e.elementType === 'Icon') {
            const rect = { x: e.position.x, y: e.position.y, w: 64, h: 64 };
            if (rectsOverlap(box, rect)) return false;
            const cap = iconCaptionRectLocal(e);
            if (cap && rectsOverlap(box, cap, 8)) return false;
        } else if (e.elementType === 'Callout' || e.elementType === 'Annotation') {
            const rect = { x: e.position.x, y: e.position.y, w: e.size.width, h: e.size.height };
            if (rectsOverlap(box, rect)) return false;
        }
    }
    if (!targetIcon) return true;
    // Predict the pointer: target side facing the box, middle socket.
    const boxCx = box.x + box.w / 2;
    const boxCy = box.y + box.h / 2;
    const iconCx = targetIcon.position.x + 32;
    const iconCy = targetIcon.position.y + 32;
    const dx = boxCx - iconCx;
    const dy = boxCy - iconCy;
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
    const ix = targetIcon.position.x, iy = targetIcon.position.y;
    const tip = side === 'top' ? { x: ix + 32, y: iy }
        : side === 'bottom' ? { x: ix + 32, y: iy + iconBottomOffset(targetIcon) }
            : side === 'left' ? { x: ix, y: iy + 32 }
                : { x: ix + 64, y: iy + 32 };
    const base = calcPointerBase({ position: { x: box.x, y: box.y }, size: { width: box.w, height: box.h } }, tip).base;
    if (Math.hypot(tip.x - base.x, tip.y - base.y) > NOTE_POINTER_MAX) return false;
    for (const seg of segments) {
        const hit = segsIntersect(base, tip, seg.a, seg.b);
        if (hit && Math.hypot(hit.x - tip.x, hit.y - tip.y) > 24) return false;
    }
    for (const e of Object.values(elementMap)) {
        if (e.elementType !== 'Icon' || e.id === targetIcon.id) continue;
        const rect = { x: e.position.x, y: e.position.y, w: 64, h: 64 };
        if (segIntersectsRect(base, tip, rect)) return false;
        const cap = iconCaptionRectLocal(e);
        if (cap && segIntersectsRect(base, tip, cap)) return false;
    }
    return true;
}

// ============================================================================
// 14. Builder-level element removal (targeted repairs only)
// ============================================================================

function removeElement(builder, elementId) {
    delete builder.elements[elementId];
    const zi = builder.zOrder.indexOf(elementId);
    if (zi >= 0) builder.zOrder.splice(zi, 1);
    for (const el of Object.values(builder.elements)) {
        if (el.elementType !== 'Icon' || !el.pluggedSocketsMap) continue;
        for (const [sid, refs] of Object.entries(el.pluggedSocketsMap)) {
            const kept = refs.filter((r) => r.elementId !== elementId);
            if (kept.length) el.pluggedSocketsMap[sid] = kept;
            else delete el.pluggedSocketsMap[sid];
        }
    }
}

// ============================================================================
// The main entry point
// ============================================================================

/**
 * Lay out a Diagram IR into a ready DiagramBuilder.
 *
 * @param {Object} ir - Diagram IR (see diagram-ir-contract.md).
 *   Never mutated.
 * @param {Object} [options]
 * @param {Object} [options.fitOptions] - Auto-fit options
 *   (default { padding: 72, minWidth: 768, minHeight: 512 }).
 * @param {boolean} [options.resetIds] - Reset the generator's id counter.
 * @returns {{ builder: DiagramBuilder, report: Object }}
 */
function layoutDiagram(ir, options = {}) {
    validateIr(ir);
    const warnings = [...(ir.warnings || [])];
    const direction = ir.direction || 'TD';

    // --- Resolve nodes / edges / groups (working copies; IR untouched) ------
    const nodes = new Map();
    for (const n of ir.nodes) nodes.set(n.id, resolveNode(n, warnings));
    const edges = (ir.edges || []).map((e) => resolveEdge(e, warnings));
    const { groups } = buildGroups(ir, nodes, warnings);
    const typeSource = { fromType: 0, fromShape: 0, fallback: 0 };
    for (const n of nodes.values()) typeSource[n.typeSource]++;

    // --- Steps 2-5: cycles, ranks, virtual nodes, ordering ------------------
    const backEdges = breakCycles([...nodes.keys()], edges);
    const rankCount = assignRanks(nodes, edges, warnings);
    const virtuals = new Map();
    insertVirtualNodes(nodes, edges, virtuals);
    const { rankUnits, crossings, upN, downN } = orderRanks(nodes, virtuals, edges, rankCount);

    // --- Step 8/10 prep: notes reserve their margin BEFORE coordinates ------
    const notes = (ir.notes || []).map((note, i) => ({
        index: i,
        target: note.target || null,
        text: String(note.text),
        kind: note.kind === 'callout' ? 'callout' : 'annotation',
        size: noteBoxSize(String(note.text)),
        elementId: null,
        candidates: null,
        candIdx: 0
    }));
    const noteSlotExtra = new Map();   // unitId -> extra minor-axis gap on its low side
    const notePreferred = new Map();   // nodeId -> preferred candidate sides
    // The minor axis is horizontal for TD/BT and vertical for LR/RL — reserved
    // note slots and outer-edge preferences follow the minor axis.
    const minorIsX = direction === 'TD' || direction === 'BT';
    const lowSide = minorIsX ? 'left' : 'above';
    const highSide = minorIsX ? 'right' : 'below';
    for (const note of notes) {
        if (!note.target) continue;
        const node = nodes.get(note.target);
        const units = rankUnits[node.rank];
        const idx = units.indexOf(node.id);
        if (idx === 0) {
            notePreferred.set(node.id, [lowSide, minorIsX ? 'above' : 'left']);
        } else if (idx === units.length - 1) {
            notePreferred.set(node.id, [highSide, minorIsX ? 'above' : 'left']);
        } else if (!noteSlotExtra.has(node.id)) {
            // Interior node: reserve a free slot on its low-minor side (Rule 8's
            // "reserve a callout column" — the margin is a layout input).
            noteSlotExtra.set(node.id, snap64up((minorIsX ? note.size.width : note.size.height) + 96));
            notePreferred.set(node.id, [lowSide, minorIsX ? 'above' : 'left']);
        }
    }

    // --- Step 9: connection plan (needed for gap sizing) ---------------------
    const plan = planConnections(nodes, edges);
    const { facts } = gapFacts(nodes, edges, plan, rankCount, direction);

    // --- Step 6: coordinates -------------------------------------------------
    const majors = assignRankMajors(nodes, rankUnits, facts, direction);
    assignMinors(rankUnits, nodes, virtuals, upN, downN, noteSlotExtra, minorIsX);
    const canvas = toCanvas(direction, majors);
    for (const node of nodes.values()) {
        node.pos = canvas(node.rank, node.minor);
    }
    for (const v of virtuals.values()) v.pos = canvas(v.rank, v.minor);
    if (groups.length) {
        separateGroups(groups, nodes, rankUnits, virtuals, direction, noteSlotExtra);
        // Separation shifts minors (including virtual routing lanes, whose
        // minors are re-enforced with their rank) — re-sync canvas positions.
        for (const node of nodes.values()) node.pos = canvas(node.rank, node.minor);
        for (const v of virtuals.values()) v.pos = canvas(v.rank, v.minor);
    }

    // --- Builder ----------------------------------------------------------
    const fitOptions = { padding: 72, minWidth: 768, minHeight: 512, ...(options.fitOptions || {}) };
    const builder = new DiagramBuilder({
        width: 2048,
        height: 2048,
        autoFit: true,
        fitOptions,
        ...(options.resetIds ? { resetIds: true } : {}),
        ...(ir.title ? { name: ir.title } : {}),
        ...(ir.desc ? { desc: ir.desc } : {})
    });

    // Step 8: blocks first (deepest first so outer blocks end up backmost).
    const blockBoxes = computeBlockBoxes(groups, nodes);
    const sortedGroups = groups.slice().sort((a, b) => b.depth - a.depth);
    for (const g of sortedGroups) {
        const box = blockBoxes.get(g.id);
        builder.addBlock({
            position: { x: box.x0, y: box.y0 },
            size: { width: box.x1 - box.x0, height: box.y1 - box.y0 },
            text: '<uu5string/>' + escapeUu5Text(g.label),
            importance: g.importance
        });
    }

    // Icons.
    for (const units of rankUnits) {
        for (const id of units) {
            const node = nodes.get(id);
            if (!node) continue; // virtual
            node.icon = builder.addIcon({
                type: node.type,
                position: { x: node.pos.x, y: node.pos.y },
                text: node.label,
                importance: node.importance,
                textWidth: node.textWidth,
                plural: node.plural,
                ...(node.badge ? { label: { uuBmlIconLabelCode: node.badge } } : {})
            });
        }
    }

    // --- Step 9: connections -------------------------------------------------
    const connections = { fanOut: 0, fanIn: 0, oneToOne: 0, backEdges: 0, labelledBranchSplits: plan.labelledBranchSplits };
    const connectorMeta = new Map();   // element id -> metadata for repairs
    const gapLanes = buildGapLanes(rankUnits, nodes, majors, direction);
    const laneVertical = direction === 'TD' || direction === 'BT'; // lanes are horizontal lines
    const gapIndexOf = (edge) => {
        const { from, to } = layoutEnds(edge);
        return Math.min(nodes.get(from).rank, nodes.get(to).rank);
    };

    // 9a. Fans + unlabeled 1:1, per option bucket, MultiConnectors first so
    // plain connectors spread their exit sockets around occupied middles.
    const pendingOnes = [];
    const fanElements = [];
    for (const bucket of plan.buckets.values()) {
        const pairs = bucket.edges.map((e) => ({ from: nodes.get(e.from).icon, to: nodes.get(e.to).icon, edge: e }));
        const classified = builder.classifyConnections(pairs);
        for (const step of classified) {
            if (step.type === 'fan-out' || step.type === 'fan-in') {
                // Respect the 16-branch editor limit by chunking.
                const targets = step.type === 'fan-out' ? step.to : step.from;
                for (let i = 0; i < targets.length; i += 16) {
                    const chunk = targets.slice(i, i + 16);
                    let element;
                    if (chunk.length === 1) {
                        pendingOnes.push({ bucket, from: step.type === 'fan-out' ? step.from : chunk[0], to: step.type === 'fan-out' ? chunk[0] : step.to, edge: null });
                        continue;
                    }
                    // Force the trunk perpendicular to the rank axis: a wide
                    // lateral spread would otherwise auto-detect 'horizontal'
                    // and drive the trunk through the icon row (Rule 15).
                    const fanDirection = laneVertical ? 'vertical' : 'horizontal';
                    if (step.type === 'fan-out') {
                        element = bucket.flow
                            ? builder.flowMulti(step.from, chunk, { direction: fanDirection })
                            : builder.connectMulti(step.from, chunk, { ...bucket.options, direction: fanDirection });
                        connections.fanOut++;
                    } else {
                        element = bucket.flow
                            ? builder.flowMulti(step.to, chunk, { inverted: true, direction: fanDirection })
                            : builder.connectMultiIn(chunk, step.to, { ...bucket.options, direction: fanDirection });
                        connections.fanIn++;
                    }
                    const memberEdges = bucket.edges.filter((e) => (step.type === 'fan-out'
                        ? e.from === idOfIcon(step.from, nodes) && chunk.some((c) => idOfIcon(c, nodes) === e.to)
                        : e.to === idOfIcon(step.to, nodes) && chunk.some((c) => idOfIcon(c, nodes) === e.from)));
                    const gap = memberEdges.length ? gapIndexOf(memberEdges[0]) : 0;
                    connectorMeta.set(element.id, { kind: 'fan', gap });
                    fanElements.push(element);
                }
            } else {
                pendingOnes.push({ bucket, from: step.from, to: step.to });
            }
        }
    }

    // Trunk lane allocation (Rule 11): distinct lane per overlapping span.
    for (const element of fanElements) {
        const anchor = Object.values(element.anchorMap)[0];
        if (!anchor) continue;
        const meta = connectorMeta.get(element.id);
        const lanes = gapLanes[meta.gap];
        if (!lanes) continue;
        const vertical = element.direction === 'vertical';
        // Gap lanes run across the rank gap; a fan whose trunk is parallel to
        // the rank axis (rare wide-lateral fan) keeps the library's anchor.
        if (vertical !== laneVertical) continue;
        const plugs = Object.values(element.plugMap);
        const coords = plugs.map((p) => (vertical ? p.position.x : p.position.y));
        const lane = lanes.allocate(Math.min(...coords), Math.max(...coords));
        if (vertical) anchor.position.y = lane;
        else anchor.position.x = lane;
        meta.corridor = { lo: lanes.lo, hi: lanes.hi, vertical };
    }

    // 9b. Unlabeled 1:1 connectors from the classified plans.
    for (const one of pendingOnes) {
        const element = one.bucket.flow
            ? builder.flow(one.from, one.to, {})
            : builder.connect(one.from, one.to, one.bucket.options);
        connections.oneToOne++;
        connectorMeta.set(element.id, { kind: '1:1', from: one.from, to: one.to, options: one.bucket.options, flow: one.bucket.flow });
    }

    // 9c. Labeled short edges — individual connectors (split branches).
    // Create the most-aligned branch first so it gets the middle exit socket.
    const singlesSorted = plan.singles.slice().sort((a, b) => {
        const off = (e) => {
            const pa = nodes.get(e.from).pos, pb = nodes.get(e.to).pos;
            return laneVertical ? Math.abs(pb.x - pa.x) : Math.abs(pb.y - pa.y);
        };
        return off(a) - off(b);
    });
    for (const e of singlesSorted) {
        const opts = {
            preset: e.preset,
            ...(e.lineStyle ? { lineStyle: e.lineStyle } : {}),
            label: e.label
        };
        const element = e.flow
            ? builder.flow(nodes.get(e.from).icon, nodes.get(e.to).icon, { label: e.label })
            : builder.connect(nodes.get(e.from).icon, nodes.get(e.to).icon, opts);
        connections.oneToOne++;
        connectorMeta.set(element.id, { kind: '1:1', from: nodes.get(e.from).icon, to: nodes.get(e.to).icon, options: opts, flow: e.flow });
    }

    // 9d. Long edges — routed through their reserved virtual lanes.
    const longSides = {
        TD: { fromSide: 'bottom', toSide: 'top' },
        BT: { fromSide: 'top', toSide: 'bottom' },
        LR: { fromSide: 'right', toSide: 'left' },
        RL: { fromSide: 'left', toSide: 'right' }
    }[direction];
    for (const e of edges) {
        if (e.kind !== 'long') continue;
        const fromNode = nodes.get(e.from);
        const toNode = nodes.get(e.to);
        const opts = {
            preset: e.preset,
            ...(e.lineStyle ? { lineStyle: e.lineStyle } : {}),
            ...(e.label ? { label: e.label } : {}),
            ...longSides
        };
        const element = e.flow
            ? builder.flow(fromNode.icon, toNode.icon, { ...(e.label ? { label: e.label } : {}), ...longSides })
            : builder.connect(fromNode.icon, toNode.icon, opts);
        connections.oneToOne++;
        // Staircase route through the virtual lane, horizontal runs on gap lanes.
        const startPlug = element.plugMap[element.startPoint.id].position;
        const endPlug = element.plugMap[element.endPoint.id].position;
        const minorOf = (p) => (laneVertical ? p.x : p.y);
        const stops = [...e.chain.map((vid) => virtuals.get(vid))];
        const points = [];
        let prevMinor = minorOf(startPlug);
        const gapsCrossed = [];
        const { from: lf } = layoutEnds(e);
        const startRank = nodes.get(lf).rank;
        for (let i = 0; i <= stops.length; i++) {
            const gap = startRank + i;
            const nextMinor = i < stops.length
                ? (laneVertical ? stops[i].pos.x + 32 : stops[i].pos.y + 32)
                : minorOf(endPlug);
            const lanes = gapLanes[gap];
            if (prevMinor !== nextMinor && lanes) {
                const lane = lanes.allocate(Math.min(prevMinor, nextMinor), Math.max(prevMinor, nextMinor));
                points.push(
                    laneVertical ? { x: prevMinor, y: lane } : { x: lane, y: prevMinor },
                    laneVertical ? { x: nextMinor, y: lane } : { x: lane, y: nextMinor }
                );
                gapsCrossed.push({ gap, lane });
            }
            prevMinor = nextMinor;
        }
        rewriteConnectorRoute(element, points);
        connectorMeta.set(element.id, { kind: 'long', edge: e, gaps: gapsCrossed });
    }

    // 9e. Back edges — C-shaped route on the free side of the diagram.
    const backSide = laneVertical ? 'right' : 'bottom';
    let backOffset = 0;
    for (const e of edges) {
        if (e.kind !== 'back') continue;
        const fromNode = nodes.get(e.from);
        const toNode = nodes.get(e.to);
        const opts = {
            preset: e.preset,
            ...(e.lineStyle ? { lineStyle: e.lineStyle } : {}),
            ...(e.label ? { label: e.label } : {}),
            fromSide: backSide,
            toSide: backSide
        };
        const element = e.flow
            ? builder.flow(fromNode.icon, toNode.icon, { ...(e.label ? { label: e.label } : {}), fromSide: backSide, toSide: backSide })
            : builder.connect(fromNode.icon, toNode.icon, opts);
        connections.backEdges++;
        // Route beyond ALL content on that side so the long run is clear.
        let extreme = -Infinity;
        for (const n of nodes.values()) {
            const ext = iconExtent(n);
            extreme = Math.max(extreme, laneVertical ? ext.x1 : ext.y1);
        }
        const routePos = snap8(extreme + 48 + backOffset);
        backOffset += 24;
        const startPlug = element.plugMap[element.startPoint.id].position;
        const endPlug = element.plugMap[element.endPoint.id].position;
        // An endpoint whose row (TD/BT: same final y, larger x) is clear gets
        // the straight C-shape arm; a blocked one jogs through the adjacent
        // rank-gap lane corridor, which is icon- and caption-free.
        const rowClear = (node) => {
            for (const other of nodes.values()) {
                if (other === node) continue;
                if (laneVertical) {
                    if (other.pos.y === node.pos.y && other.pos.x > node.pos.x) return false;
                } else if (other.pos.x === node.pos.x && other.pos.y > node.pos.y) {
                    return false;
                }
            }
            return true;
        };
        // The drawn connector runs e.from -> e.to; ranking reversed it, so
        // e.from sits at the DEEPER rank. Its escape lane is the gap toward
        // the target (rs - 1); the target's is the gap toward the source (rt).
        const rs = fromNode.rank;
        const rt = toNode.rank;
        const gapForNode = (node) => (node === fromNode ? gapLanes[rs - 1] : gapLanes[rt]);
        const points = [];
        const armPoints = (node, plug, intoRoute) => {
            if (rowClear(node)) {
                return [laneVertical
                    ? { x: routePos, y: plug.y }
                    : { x: plug.x, y: routePos }];
            }
            const lanes = gapForNode(node);
            const jog = laneVertical
                ? snap8(node.pos.x + 80)
                : snap8(node.pos.y + 64 + node.captionLines * CAPTION_LINE_PX + 16);
            const lane = lanes
                ? lanes.allocate(Math.min(jog, routePos), Math.max(jog, routePos))
                : (laneVertical ? snap8(node.pos.y - 48) : snap8(node.pos.x - 48));
            const arm = laneVertical
                ? [{ x: jog, y: plug.y }, { x: jog, y: lane }, { x: routePos, y: lane }]
                : [{ x: plug.x, y: jog }, { x: lane, y: jog }, { x: lane, y: routePos }];
            return intoRoute ? arm : arm.reverse();
        };
        points.push(...armPoints(fromNode, startPlug, true));
        points.push(...armPoints(toNode, endPlug, false));
        rewriteConnectorRoute(element, points);
        connectorMeta.set(element.id, { kind: 'back', edge: e, routePos, extreme });
    }

    // --- Step 10: notes ------------------------------------------------------
    balanceMultiConnectorPlugs(builder.elements);
    const placeNote = (note) => {
        const targetNode = note.target ? nodes.get(note.target) : null;
        const targetIcon = targetNode ? targetNode.icon : null;
        let position;
        if (targetIcon) {
            if (!note.candidates) {
                note.candidates = noteCandidates(targetIcon, note.size, notePreferred.get(note.target));
            }
            let chosen = null;
            for (; note.candIdx < note.candidates.length; note.candIdx++) {
                const c = note.candidates[note.candIdx];
                if (noteCandidateFits(c, note.size, targetIcon, builder.elements)) { chosen = c; break; }
            }
            position = chosen || note.candidates[0];
        } else {
            // Floating note: below (or beside) all content.
            let maxY = 0, minX = Infinity;
            for (const n of nodes.values()) {
                const ext = iconExtent(n);
                maxY = Math.max(maxY, ext.y1);
                minX = Math.min(minX, ext.x0);
            }
            const already = notes.filter((n2) => n2.index < note.index && !n2.target);
            const offset = already.reduce((s, n2) => s + n2.size.width + 32, 0);
            position = { x: snap8(Math.max(0, minX) + offset), y: snap8(maxY + 48) };
        }
        const config = {
            position: { x: position.x, y: position.y },
            size: { width: note.size.width, height: note.size.height },
            text: '<uu5string/>' + escapeUu5Text(note.text),
            ...(targetIcon ? { targetIcon } : {})
        };
        const element = targetIcon
            ? (note.kind === 'callout'
                ? builder.addCallout({ ...config, importance: 'normal' })
                : builder.addAnnotation(config))
            : (note.kind === 'callout'
                ? builder.addFloatingCallout({ ...config, importance: 'normal' })
                : builder.addFloatingAnnotation(config));
        note.elementId = element.id;
        return element;
    };
    for (const note of notes) placeNote(note);
    const noteByElementId = () => new Map(notes.map((n) => [n.elementId, n]));

    // --- Step 11: verify + bounded repair loop -------------------------------
    const repairs = [];
    const seenIssueKeys = new Set();
    for (let pass = 0; pass < 4; pass++) {
        balanceMultiConnectorPlugs(builder.elements);
        const issues = checkLayoutIssues(builder.elements);
        if (!issues.length) break;
        let fixedAny = false;
        const noteMap = noteByElementId();
        for (const issue of issues) {
            const key = `${issue.type}|${issue.box}|${issue.other}`;
            if (seenIssueKeys.has(key)) continue;

            // (a) Note-box problems: move the note to its next candidate spot.
            const noteId = noteMap.has(issue.box) ? issue.box
                : noteMap.has(issue.other) ? issue.other : null;
            if (noteId && ['line-under-box', 'box-over-icon', 'box-over-label', 'box-overlap',
                'pointer-too-long', 'pointer-crosses-line', 'pointer-crosses-icon',
                'pointer-crosses-label', 'pointer-on-line-socket'].includes(issue.type)) {
                const note = noteMap.get(noteId);
                if (note.candidates && note.candIdx < note.candidates.length - 1) {
                    removeElement(builder, note.elementId);
                    note.candIdx++;
                    placeNote(note);
                    repairs.push(`re-placed note ${note.index} (${issue.type})`);
                    fixedAny = true;
                    continue;
                }
                seenIssueKeys.add(key);
                continue;
            }

            // (b) Trunk overlap / trunk through content: shift the anchor lane.
            const meta = connectorMeta.get(issue.box) || connectorMeta.get(issue.other);
            if (issue.type === 'trunk-overlap'
                || (meta && meta.kind === 'fan' && ['line-crosses-icon', 'line-crosses-label'].includes(issue.type))) {
                const fanId = connectorMeta.has(issue.box) ? issue.box : issue.other;
                const fanMeta = connectorMeta.get(fanId);
                const el = builder.elements[fanId];
                if (el && fanMeta && fanMeta.corridor) {
                    const anchor = Object.values(el.anchorMap)[0];
                    const axis = fanMeta.corridor.vertical ? 'y' : 'x';
                    const current = anchor.position[axis];
                    const tryPositions = [current + 16, current - 16, current + 32, current - 32]
                        .filter((p) => p >= fanMeta.corridor.lo && p <= fanMeta.corridor.hi);
                    if (tryPositions.length) {
                        anchor.position[axis] = snap8(tryPositions[0]);
                        repairs.push(`moved trunk lane of ${fanId} (${issue.type})`);
                        fixedAny = true;
                        continue;
                    }
                }
                seenIssueKeys.add(key);
                continue;
            }

            // (c) Back-edge route clipped content: push the route further out.
            if (meta && meta.kind === 'back' && ['line-crosses-icon', 'line-crosses-label'].includes(issue.type)) {
                const el = builder.elements[connectorMeta.has(issue.box) ? issue.box : issue.other];
                meta.routePos = snap8(meta.routePos + 64);
                const startPlug = el.plugMap[el.startPoint.id].position;
                const endPlug = el.plugMap[el.endPoint.id].position;
                const points = laneVertical
                    ? [{ x: meta.routePos, y: startPlug.y }, { x: meta.routePos, y: endPlug.y }]
                    : [{ x: startPlug.x, y: meta.routePos }, { x: endPlug.x, y: meta.routePos }];
                rewriteConnectorRoute(el, points);
                repairs.push(`pushed back-edge route of ${el.id} outward (${issue.type})`);
                fixedAny = true;
                continue;
            }

            // (d) Plain connector (or flow) through an icon: try alternates,
            // keep whichever routing scores the fewest issues.
            if (meta && meta.kind === '1:1' && ['line-crosses-icon', 'line-crosses-label',
                'shared-exit-socket'].includes(issue.type)) {
                const elId = connectorMeta.has(issue.box) ? issue.box : issue.other;
                const el = builder.elements[elId];
                if (el) {
                    const alternates = [{}, { diagonal: true },
                        laneVertical ? { fromSide: 'right', toSide: 'right' } : { fromSide: 'bottom', toSide: 'bottom' },
                        laneVertical ? { fromSide: 'left', toSide: 'left' } : { fromSide: 'top', toSide: 'top' }];
                    const countMine = (id) => checkLayoutIssues(builder.elements)
                        .filter((i2) => i2.box === id || i2.other === id).length;
                    const remake = (alt) => (meta.flow
                        ? builder.flow(meta.from, meta.to, { ...meta.options, ...alt })
                        : builder.connect(meta.from, meta.to, { ...meta.options, ...alt }));
                    let bestId = elId;
                    let bestScore = countMine(elId);
                    let bestAlt = null;
                    for (const alt of alternates.slice(1)) {
                        removeElement(builder, bestId);
                        if (bestId !== elId) connectorMeta.delete(bestId);
                        const candidate = remake(alt);
                        connectorMeta.set(candidate.id, meta);
                        const score = countMine(candidate.id);
                        bestId = candidate.id;
                        if (score < bestScore) { bestScore = score; bestAlt = alt; }
                        if (score === 0) { bestAlt = alt; break; }
                    }
                    if (bestScore > 0) {
                        // No alternate was clean — settle on the best one found.
                        removeElement(builder, bestId);
                        connectorMeta.delete(bestId);
                        const finalEl = remake(bestAlt || {});
                        connectorMeta.set(finalEl.id, meta);
                    }
                    repairs.push(`rerouted connector ${elId} (${issue.type})`);
                    fixedAny = true;
                    continue;
                }
            }

            // (e) Defensive: an icon somehow off grid — snap it.
            if (issue.type === 'icon-off-grid') {
                const el = builder.elements[issue.box];
                if (el) {
                    el.position.x = snapToIconGrid(el.position.x);
                    el.position.y = snapToIconGrid(el.position.y);
                    repairs.push(`snapped icon ${issue.box} to the 64px grid`);
                    fixedAny = true;
                    continue;
                }
            }

            seenIssueKeys.add(key);
        }
        if (!fixedAny) break;
    }

    balanceMultiConnectorPlugs(builder.elements);
    const layoutIssues = checkLayoutIssues(builder.elements);

    const report = {
        nodes: ir.nodes.length,
        edges: (ir.edges || []).length,
        groups: (ir.groups || []).length,
        notes: (ir.notes || []).length,
        typeSource,
        connections,
        ranks: rankCount,
        crossings,
        layoutIssues,
        repairs,
        warnings
    };
    return { builder, report };
}

/** Reverse lookup: builder icon -> IR node id (icons are created 1:1). */
function idOfIcon(icon, nodes) {
    for (const [id, node] of nodes) {
        if (node.icon === icon) return id;
    }
    return null;
}

module.exports = {
    layoutDiagram,
    // exported for unit tests
    validateIr,
    resolveTypeForNode,
    breakCycles,
    assignRanks,
    alignPeerRanks,
    descendantSets,
    noteBoxSize,
    SHAPE_TO_TYPE
};
