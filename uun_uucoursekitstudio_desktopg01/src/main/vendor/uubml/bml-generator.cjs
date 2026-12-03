/**
 * BML Diagram Generator Library
 * 
 * Provides deterministic, reusable functions for generating UuBml diagrams.
 */

// ============================================================================
// ID Generation
// ============================================================================

let idCounter = 0;

/**
 * Generate a unique ID with optional prefix
 * @param {string} prefix - Optional prefix for the ID
 * @returns {string} Unique identifier
 */
function generateId(prefix = 'elem') {
    idCounter++;
    return `${prefix}_${idCounter.toString(16).padStart(4, '0')}`;
}

/**
 * Generate a random hexadecimal ID (8 characters)
 * Format matches BML native IDs like "74c07a7a", "e4749b9a"
 * @returns {string} Random hex identifier
 */
function generateHexId() {
    const chars = '0123456789abcdef';
    let result = '';
    for (let i = 0; i < 8; i++) {
        result += chars[Math.floor(Math.random() * 16)];
    }
    return result;
}

/**
 * Generate an array of unique hex IDs
 * @param {number} count - Number of IDs to generate
 * @returns {Array<string>} Array of unique hex identifiers
 */
function generateHexIds(count) {
    const ids = new Set();
    while (ids.size < count) {
        ids.add(generateHexId());
    }
    return Array.from(ids);
}

/**
 * Reset the ID counter (useful for deterministic output)
 */
function resetIdCounter() {
    idCounter = 0;
}

// ============================================================================
// Grid Constants
// ============================================================================

/**
 * BML Grid System:
 * - Tile: 8×8 pixels (one tile side = 8 pixels)
 * - Icon: 8 tiles × 8 tiles = 64×64 pixels
 * - Gap: 8 pixels (one tile side) minimum between icons
 * - Standard spacing: 72 pixels (64 icon + 8 gap) - but often use 128 for visual clarity
 * - Grid has ~50 tiles in each direction
 */
const TILE_SIDE = 8;           // One tile side = 8 pixels
const TILE_AREA = 64;          // One tile = 8×8 = 64 square pixels
const ICON_SIZE_TILES = 8;     // Icon is 8×8 tiles
const ICON_SIZE_PX = 64;       // Icon = 8 tiles × 8 pixels = 64 pixels
const MIN_GAP = 8;             // Minimum gap = 1 tile side = 8 pixels
const MIN_SPACING = 72;        // 64 (icon) + 8 (gap) = 72 pixels
const STANDARD_SPACING = 128;  // Common spacing for visual clarity (64 + 64)

// Legacy aliases for backwards compatibility
const GRID_UNIT = TILE_SIDE;
const TILE_SIZE = TILE_SIDE;

// ============================================================================
// Block Grid Constants
// ============================================================================

/**
 * Block Grid System:
 * Blocks are positioned on a grid that aligns with icon placement.
 * 
 * Key measurements (all in 8px tiles):
 * - Block padding: 40px (5 tiles) from canvas edge
 * - Standard block size: 176×176px (22×22 tiles)
 * - Gap between blocks: 16px (2 tiles)
 * - Step between block positions: 192px (24 tiles)
 * 
 * Corner-to-Icon alignment:
 * - Block corner moved 8px inward aligns with potential icon edge
 * - First icon position inside block: corner + 8px
 * - Icon center at corner + 8 + 32 = corner + 40px
 * 
 * Socket distribution:
 * - Sockets placed every 8px along block edges
 * - Horizontal (top/bottom): (width / 8) + 1 sockets
 * - Vertical (left/right): ((height - 8) / 8) + 1 sockets
 */
const BLOCK_PADDING = 40;           // Starting offset from canvas edge (5 tiles)
const BLOCK_STANDARD_SIZE = 176;    // Standard block = 22 tiles (176px)
const BLOCK_GAP = 16;               // Gap between blocks = 2 tiles (16px)
const BLOCK_STEP = 192;             // Step size = 24 tiles (192px = block + gap)
const BLOCK_CORNER_INSET = 8;       // Corner inset for icon alignment (1 tile)

// ============================================================================
// Position Helpers
// ============================================================================

/**
 * Round position to tile boundary (8-pixel grid)
 * All positions in BML should be multiples of 8 (tile side)
 * @param {number} value - Position value
 * @returns {number} Tile-aligned value (multiple of 8)
 */
function snapToGrid(value) {
    return Math.round(value / TILE_SIDE) * TILE_SIDE;
}

/**
 * Alias for snapToGrid - snaps to 8-pixel tile boundary
 * @param {number} value - Position value
 * @returns {number} Tile-aligned value (multiple of 8)
 */
function snapToTile(value) {
    return snapToGrid(value);
}

/**
 * Snap to icon boundary (64-pixel grid)
 * Use for positioning icons to ensure they align with full icon slots
 * @param {number} value - Position value
 * @returns {number} Icon-aligned value (multiple of 64)
 */
function snapToIconGrid(value) {
    return Math.round(value / ICON_SIZE_PX) * ICON_SIZE_PX;
}

/**
 * Pick the editor textWidth (64/128/192/256) that fits the given label text.
 * Formula per skill Rule 10: ~7px per character, rounded up to the nearest
 * predefined width. Texts longer than ~36 chars should be shortened instead.
 * @param {string} text - Icon label text
 * @returns {number} One of 64, 128, 192, 256
 */
function textWidthForText(text) {
    // +12 safety margin: len*7 underestimates wide glyphs at bucket boundaries —
    // verified in a real render, 8-char "Command?" (56px estimated, ~68px actual)
    // truncated at width 64; +8 was still not enough (56+8 lands back on 64).
    const needed = (text || '').length * 7 + 12;
    return [64, 128, 192, 256].find((w) => w >= needed) || 256;
}

/**
 * Calculate positions for elements in a circle
 * Positions are snapped to 128px grid boundaries for BML
 * @param {number} count - Number of elements
 * @param {Object} options - Configuration options
 * @returns {Array<{x: number, y: number}>} Array of positions
 */
function circleLayout(count, options = {}) {
    const {
        centerX = 960,           // Center of 2048 canvas
        centerY = 896,           // Center of 2048 canvas (accounting for Y starting at 0)
        radius = 384,            // 3 grid cells radius (3 × 128)
        startAngle = -90,        // Start from top
        clockwise = true
    } = options;

    const positions = [];
    const angleStep = (clockwise ? 1 : -1) * (360 / count);

    for (let i = 0; i < count; i++) {
        const angle = (startAngle + i * angleStep) * (Math.PI / 180);
        // Snap to 128px grid positions (64 + n*128 for X, n*128 for Y)
        const rawX = centerX + radius * Math.cos(angle);
        const rawY = centerY + radius * Math.sin(angle);
        positions.push({
            x: snapToGridPosition(rawX),
            y: snapToGridPositionY(rawY)
        });
    }

    return positions;
}

/**
 * Snap X coordinate to BML grid (64 + n*128)
 * @param {number} value - X position value
 * @returns {number} Grid-aligned X value
 */
function snapToGridPosition(value) {
    const n = Math.round((value - 64) / STANDARD_SPACING);
    return 64 + n * STANDARD_SPACING;
}

/**
 * Snap Y coordinate to BML grid (n*128)
 * @param {number} value - Y position value
 * @returns {number} Grid-aligned Y value
 */
function snapToGridPositionY(value) {
    const n = Math.round(value / STANDARD_SPACING);
    return n * STANDARD_SPACING;
}

/**
 * Calculate positions for elements in a grid
 * Uses BML grid positions: X starts at 64, Y starts at 0, spacing 128px
 * @param {number} count - Number of elements
 * @param {Object} options - Configuration options
 * @returns {Array<{x: number, y: number}>} Array of positions
 */
function gridLayout(count, options = {}) {
    const {
        startX = 64,             // BML grid: X starts at 64
        startY = 0,              // BML grid: Y starts at 0
        columns = 3,
        spacingX = STANDARD_SPACING,  // 128px grid spacing
        spacingY = STANDARD_SPACING   // 128px grid spacing
    } = options;

    const positions = [];
    for (let i = 0; i < count; i++) {
        const col = i % columns;
        const row = Math.floor(i / columns);
        positions.push({
            x: snapToTile(startX + col * spacingX),
            y: snapToTile(startY + row * spacingY)
        });
    }

    return positions;
}

/**
 * Calculate positions for elements in a horizontal line
 * Uses BML grid positions: X starts at 64, spacing 128px
 * @param {number} count - Number of elements
 * @param {Object} options - Configuration options
 * @returns {Array<{x: number, y: number}>} Array of positions
 */
function horizontalLayout(count, options = {}) {
    const {
        startX = 64,             // BML grid: X starts at 64
        y = 0,                   // BML grid: Y starts at 0
        spacing = STANDARD_SPACING  // 128px grid spacing
    } = options;

    const positions = [];
    for (let i = 0; i < count; i++) {
        positions.push({
            x: snapToTile(startX + i * spacing),
            y: snapToTile(y)
        });
    }

    return positions;
}

/**
 * Calculate positions for elements in a vertical line
 * Uses BML grid positions: Y starts at 0, spacing 128px
 * @param {number} count - Number of elements
 * @param {Object} options - Configuration options
 * @returns {Array<{x: number, y: number}>} Array of positions
 */
function verticalLayout(count, options = {}) {
    const {
        x = 64,                  // BML grid: X starts at 64
        startY = 0,              // BML grid: Y starts at 0
        spacing = STANDARD_SPACING  // 128px grid spacing
    } = options;

    const positions = [];
    for (let i = 0; i < count; i++) {
        positions.push({
            x: snapToTile(x),
            y: snapToTile(startY + i * spacing)
        });
    }

    return positions;
}

// ============================================================================
// Block Position Helpers
// ============================================================================

/**
 * Calculate block position on the block grid
 * Blocks start at (40, 40) and step by 192px
 * @param {number} col - Column index (0-based)
 * @param {number} row - Row index (0-based)
 * @returns {Object} Position {x, y}
 */
function blockPosition(col, row) {
    return {
        x: BLOCK_PADDING + col * BLOCK_STEP,
        y: BLOCK_PADDING + row * BLOCK_STEP
    };
}

/**
 * Calculate block size from grid units
 * Each unit spans one block step (192px), minus the gap (16px)
 * @param {number} cols - Number of columns to span (1 = 176px, 2 = 368px, etc.)
 * @param {number} rows - Number of rows to span
 * @returns {Object} Size {width, height}
 */
function blockSize(cols, rows) {
    return {
        width: cols * BLOCK_STEP - BLOCK_GAP,  // 176, 368, 560, 752...
        height: rows * BLOCK_STEP - BLOCK_GAP
    };
}

/**
 * Calculate icon position inside a block.
 *
 * Icons live on the 64px icon grid, blocks on the 8px fine grid, so the raw
 * "block corner + 8px inset" offset is NOT a legal icon position (it lands on
 * 48, 176, … and checkLayout() reports icon-off-grid). The inset is therefore
 * rounded UP to the next multiple of 64, which keeps the icon inside the block
 * and on the grid at the same time.
 *
 * @param {Object} block - Block element or block position
 * @param {number} col - Column within block (0-based)
 * @param {number} row - Row within block (0-based)
 * @returns {Object} Position {x, y} — always a multiple of 64
 */
function iconPositionInBlock(block, col = 0, row = 0) {
    const blockPos = block.position || block;
    const up = (v) => Math.ceil(v / ICON_SIZE_PX) * ICON_SIZE_PX;
    return {
        x: up(blockPos.x + BLOCK_CORNER_INSET) + col * STANDARD_SPACING,
        y: up(blockPos.y + BLOCK_CORNER_INSET) + row * STANDARD_SPACING
    };
}

/**
 * Generate socket lists for block edges
 * Sockets are distributed evenly along each edge at ~8px intervals
 * 
 * Based on actual BML block socket counts:
 * - 176px width → 23 top/bottom sockets
 * - 176px height → 21 left/right sockets
 * - 240px width → 31 top/bottom sockets
 * - 304px height → 37 left/right sockets
 * 
 * @param {Object} size - Block size {width, height}
 * @returns {Object} Socket lists for all four sides
 */
function generateBlockSockets(size) {
    const { width, height } = size;
    
    // Horizontal sides (top/bottom): floor(width / 8) + 1
    // 176/8 + 1 = 22 + 1 = 23 ✓
    // 240/8 + 1 = 30 + 1 = 31 ✓
    const horizontalCount = Math.floor(width / TILE_SIDE) + 1;
    
    // Vertical sides (left/right): floor(height / 8) - 1
    // 176/8 - 1 = 22 - 1 = 21 ✓
    // 304/8 - 1 = 38 - 1 = 37 ✓
    const verticalCount = Math.floor(height / TILE_SIDE) - 1;
    
    return {
        topSocketList: generateHexIds(horizontalCount),
        bottomSocketList: generateHexIds(horizontalCount),
        leftSocketList: generateHexIds(verticalCount),
        rightSocketList: generateHexIds(verticalCount)
    };
}

/**
 * Generate anchor position map for block corners and midpoints
 * Anchors are used for connection routing to specific block positions
 * @returns {Object} Anchor position map with hex IDs
 */
function generateBlockAnchors() {
    return {
        topLeft: generateHexId(),
        topMiddle: generateHexId(),
        topRight: generateHexId(),
        right: generateHexId(),
        bottomRight: generateHexId(),
        bottomMiddle: generateHexId(),
        bottomLeft: generateHexId(),
        left: generateHexId()
    };
}

/**
 * Get socket position on a block edge
 * @param {Object} block - Block element
 * @param {string} side - 'top', 'right', 'bottom', 'left'
 * @param {number} index - Socket index (0-based)
 * @returns {Object} Position {x, y}
 */
function getBlockSocketPosition(block, side, index) {
    const { x, y } = block.position;
    const { width, height } = block.size;
    
    // Sockets are spaced 8px apart starting from the edge
    const offset = index * TILE_SIDE;
    
    switch (side) {
        case 'top':
            return { x: x + offset, y: y };
        case 'bottom':
            return { x: x + offset, y: y + height };
        case 'left':
            return { x: x, y: y + offset };
        case 'right':
            return { x: x + width, y: y + offset };
        default:
            return { x: x + width / 2, y: y + height / 2 };
    }
}

// ============================================================================
// Element Factories
// ============================================================================

/**
 * Common stencils reference
 */
const STENCILS = {
    // Application components (uuappcommon)
    server: { stencil: 'uubmlitstuff', icon: 'applicationServer' },
    command: { stencil: 'uuappcommon', icon: 'command' },
    activity: { stencil: 'uuappcommon', icon: 'activity' },
    activityState: { stencil: 'uuappcommon', icon: 'activityState' },
    activityAction: { stencil: 'uuappcommon', icon: 'activityAction' },
    activityCondition: { stencil: 'uuappcommon', icon: 'activityCondition' },
    uusubapp: { stencil: 'uuappcommon', icon: 'uusubapp' },
    // NOTE: 'document' does not exist in uuappcommon — its canonical home is the
    // uuconference stencil (confirmed by the icon library's own migration map).
    document: { stencil: 'uuconference', icon: 'document' },
    folder: { stencil: 'uuappcommon', icon: 'folder' },
    folderOpened: { stencil: 'uuappcommon', icon: 'folderopened' },
    folderInterface: { stencil: 'uuappcommon', icon: 'folderInterface' },
    object: { stencil: 'uuappcommon', icon: 'object' },
    objectTemplate: { stencil: 'uuappcommon', icon: 'objectTemplate' },
    role: { stencil: 'uuappcommon', icon: 'role' },
    useCase: { stencil: 'uuappcommon', icon: 'useCase' },
    useCaseObject: { stencil: 'uuappcommon', icon: 'useCaseObject' },
    businessUseCase: { stencil: 'uuappcommon', icon: 'businessUseCase' },
    elementaryActivity: { stencil: 'uuappcommon', icon: 'elementaryActivity' },
    runScript: { stencil: 'uuappcommon', icon: 'runScript' },
    scheduledCommand: { stencil: 'uuappcommon', icon: 'scheduledAsynchronousCommand' },
    userEntrypoint: { stencil: 'uuappcommon', icon: 'userVisualEntrypoint' },
    activityItem: { stencil: 'uuappcommon', icon: 'uuactivityitem' },
    json: { stencil: 'uuappcommon', icon: 'uujson' },
    vote: { stencil: 'uuappcommon', icon: 'vote' },
    uuappBox: { stencil: 'uuappcommon', icon: 'uuappBox' },
    accessRightUnit: { stencil: 'uuappcommon', icon: 'accessRightUnit' },
    accessRights: { stencil: 'uuappcommon', icon: 'accessRights' },
    accessRole: { stencil: 'uuappcommon', icon: 'accessRole' },
    actor: { stencil: 'uuappcommon', icon: 'actor' },
    artifact: { stencil: 'uuappcommon', icon: 'artifact' },
    artifactInterface: { stencil: 'uuappcommon', icon: 'artifactInterface' },
    artifactState: { stencil: 'uuappcommon', icon: 'artifactState' },
    asynchronousCommand: { stencil: 'uuappcommon', icon: 'asynchronousCommand' },
    attachment: { stencil: 'uuappcommon', icon: 'attachment' },
    businessAccessRole: { stencil: 'uuappcommon', icon: 'businessAccessRole' },
    businessGroup: { stencil: 'uuappcommon', icon: 'businessGroup' },
    businessRole: { stencil: 'uuappcommon', icon: 'businessRole' },
    button: { stencil: 'uuappcommon', icon: 'button' },
    chart1ContentComponent: { stencil: 'uuappcommon', icon: 'chart1ContentComponent' },
    chart2ContentComponent: { stencil: 'uuappcommon', icon: 'chart2ContentComponent' },
    controlPanel: { stencil: 'uuappcommon', icon: 'controlPanel' },
    contentComponent: { stencil: 'uuappcommon', icon: 'contentComponent' },
    comment: { stencil: 'uuappcommon', icon: 'comment' },
    doIt: { stencil: 'uuappcommon', icon: 'doIt' },
    decide: { stencil: 'uuappcommon', icon: 'decide' },
    dataTable: { stencil: 'uuappcommon', icon: 'dataTable' },
    dataRow: { stencil: 'uuappcommon', icon: 'dataRow' },
    emailUser: { stencil: 'uuappcommon', icon: 'emailUser' },
    emailGroup: { stencil: 'uuappcommon', icon: 'emailGroup' },
    emailCompany: { stencil: 'uuappcommon', icon: 'emailCompany' },
    emotionContentComponent: { stencil: 'uuappcommon', icon: 'emotionContentComponent' },
    imageContentComponent: { stencil: 'uuappcommon', icon: 'imageContentComponent' },
    help: { stencil: 'uuappcommon', icon: 'help' },
    guideline: { stencil: 'uuappcommon', icon: 'guideline' },
    group: { stencil: 'uuappcommon', icon: 'group' },
    meeting: { stencil: 'uuappcommon', icon: 'meeting' },
    locationContentComponent: { stencil: 'uuappcommon', icon: 'locationContentComponent' },
    lifeCycle: { stencil: 'uuappcommon', icon: 'lifeCycle' },
    interface: { stencil: 'uuappcommon', icon: 'interface' },
    notice: { stencil: 'uuappcommon', icon: 'notice' },
    message: { stencil: 'uuappcommon', icon: 'message' },
    method: { stencil: 'uuappcommon', icon: 'method' },
    process: { stencil: 'uuappcommon', icon: 'process' },
    personalRoleFolder: { stencil: 'uuappcommon', icon: 'personalRoleFolder' },
    task: { stencil: 'uuappcommon', icon: 'task' },
    visualUseCase2: { stencil: 'uuappcommon', icon: 'visualUseCase2' },
    uuxml: { stencil: 'uuappcommon', icon: 'uuxml' },
    uusubappDataStore: { stencil: 'uuappcommon', icon: 'uusubappdatastore' },
    uuIotNode: { stencil: 'uuappcommon', icon: 'uuIotNode' },
    uuappMetaFolder: { stencil: 'uuappcommon', icon: 'uuappMetaFolder' },
    uuappWorkspace: { stencil: 'uuappcommon', icon: 'uuappWorkspace' },
    uuappBinaryStore: { stencil: 'uuappcommon', icon: 'uuappbinarystore' },
    uubinary: { stencil: 'uuappcommon', icon: 'uubinary' },
    uudigitalOperator: { stencil: 'uuappcommon', icon: 'uudigitaloperator' },
    uuee: { stencil: 'uuappcommon', icon: 'uuee' },
    uunode: { stencil: 'uuappcommon', icon: 'uunode' },
    uuobc: { stencil: 'uuappcommon', icon: 'uuobc' },
    uuelc: { stencil: 'uuappcommon', icon: 'uuelc' },
    uuapp: { stencil: 'uuappcommon', icon: 'uuapp' },
    uuappComponent: { stencil: 'uuappcommon', icon: 'uuappComponent' },
    uuappObjectStore: { stencil: 'uuappcommon', icon: 'uuappobjectstore' },
    uuScript: { stencil: 'uuappcommon', icon: 'uuscript' },
    uuPerson: { stencil: 'uuappcommon', icon: 'uuperson' },
    uuThing: { stencil: 'uuappcommon', icon: 'uuthing' },
    uuAi: { stencil: 'uuappcommon', icon: 'uuai' },
    milestone: { stencil: 'uuappcommon', icon: 'milestone' },
    package: { stencil: 'uuappcommon', icon: 'package' },
    request: { stencil: 'uuappcommon', icon: 'request' },
    reply: { stencil: 'uuappcommon', icon: 'reply' },
    search: { stencil: 'uuappcommon', icon: 'search' },
    organizationalUnit: { stencil: 'uuappcommon', icon: 'organizationalUnit' },
    sheet: { stencil: 'uuappcommon', icon: 'sheet' },
    tableContentComponent: { stencil: 'uuappcommon', icon: 'tableContentComponent' },
    visualUseCase: { stencil: 'uuappcommon', icon: 'visualUseCase' },

    // UML state symbols (uubmlsymbols) — state/flow diagrams
    umlInitialState: { stencil: 'uubmlsymbols', icon: 'umlInitialState' },
    umlFinalState: { stencil: 'uubmlsymbols', icon: 'umlFinalState' },
    umlDecision: { stencil: 'uubmlsymbols', icon: 'umlDecision' },
    umlOngoingState: { stencil: 'uubmlsymbols', icon: 'umlOngoingState' },

    // External products
    product: { stencil: 'uuplus4umall', icon: 'product' },
    
    // Company icons
    plus4u: { stencil: 'uubmlcompanyicons', icon: 'plus4u' },
    
    // Cloud & Infrastructure
    file: { stencil: 'uubinarycontent', icon: 'file' },
    database: { stencil: 'uucloudmongodboperator', icon: 'database' },
    messageBus: { stencil: 'uucloudoperationregistry', icon: 'messageBus' },
    jobBroker: { stencil: 'uuasyncjob', icon: 'jobBroker' },
    asyncQueue: { stencil: 'uuasyncjob', icon: 'queue' },
    asyncCommand: { stencil: 'uuasyncjob', icon: 'command' },
    
    // BookKit
    book: { stencil: 'uubookkit', icon: 'book' },
    page: { stencil: 'uubookkit', icon: 'page' },
    section: { stencil: 'uubookkit', icon: 'section' },
    bookKit: { stencil: 'uubookkit', icon: 'uuBookKit' },
    caption: { stencil: 'uubookkit', icon: 'caption' },
    trash: { stencil: 'uubookkit', icon: 'trash' },
    
    // uuCloud infrastructure / deployment topology (uugateway stencil)
    uuGateway: { stencil: 'uugateway', icon: 'uu-gateway' },
    loadBalancer: { stencil: 'uugateway', icon: 'load-balancer' },
    router: { stencil: 'uugateway', icon: 'router' },
    uuCloud: { stencil: 'uugateway', icon: 'uucloud' },
    uuNodeSet: { stencil: 'uugateway', icon: 'uunode-set' },
    uuRegion: { stencil: 'uugateway', icon: 'uuregion' },
    uuSubAppInstance: { stencil: 'uugateway', icon: 'uusubapp-instance' },
    uuSubAppSpp: { stencil: 'uugateway', icon: 'uu-sub-app-spp' },

    // Client devices (aliases for the geoinformatics device icons, which is
    // where the browser/phone/tablet/desktop glyphs actually live)
    mobilePhone: { stencil: 'geoinformatics', icon: 'mobilePhone' },
    mobileClient: { stencil: 'geoinformatics', icon: 'mobilePhone' },

    // Other products
    appModelKit: { stencil: 'uuappmodelkit', icon: 'uuAppModelKit' },
    managementKit: { stencil: 'uumanagementkit', icon: 'managementKit' },
    fls: { stencil: 'uufls', icon: 'uuFls' },
    
    // AI
    businessChat: { stencil: 'uuAiChat', icon: 'uuBusinessChat' },
    uuAi: { stencil: 'uuAiChat', icon: 'uuAi' },
    
    // Testing & Time Series
    testcase: { stencil: 'uutestman', icon: 'testcase' },
    tsStore: { stencil: 'uutsstore', icon: 'tsStore' },
    tsType: { stencil: 'uutsmetamodel', icon: 'tsType' },
    tsMetaModel: { stencil: 'uutsmetamodel', icon: 'tsMetaModel' },
    
    // Energy (domain-specific)
    powerStation: { stencil: 'energyicons', icon: 'powerStation' },
    ecpClient: { stencil: 'energyicons', icon: 'ecpClient' },
    ecpNode: { stencil: 'energyicons', icon: 'ecpNode' },
    trader: { stencil: 'energyicons', icon: 'trader' },
    electricity: { stencil: 'energyicons', icon: 'electricity' },
    dsoB: { stencil: 'energyicons', icon: 'dsoB' },
    fuel: { stencil: 'energyicons', icon: 'fuel' },
    lowVoltageLine: { stencil: 'energyicons', icon: 'lowVoltageLine' },
    res: { stencil: 'energyicons', icon: 'res' },
    
    // Enterprise Platform
    enterpriseUuAppPlatform: { stencil: 'enterpriseuuappplatform', icon: 'enterpriseuuappplatform' },
    
    // Geoinformatics
    geoApplicationProcess: { stencil: 'geoinformatics', icon: 'applicationProcess' },
    geoPlace: { stencil: 'geoinformatics', icon: 'place' },
    geoProduct: { stencil: 'geoinformatics', icon: 'product' },
    geoUser: { stencil: 'geoinformatics', icon: 'user' },
    geoUserVisualEntrypoint: { stencil: 'geoinformatics', icon: 'userVisualEntrypoint' },
    geoWebpage: { stencil: 'geoinformatics', icon: 'webpage' },
    geoTablet: { stencil: 'geoinformatics', icon: 'tablet' },
    geoMobilePhone: { stencil: 'geoinformatics', icon: 'mobilePhone' },
    geoDesktop: { stencil: 'geoinformatics', icon: 'desktop' },
    geoCity: { stencil: 'geoinformatics', icon: 'city' },
    geoBuilding: { stencil: 'geoinformatics', icon: 'building' },
    
    // Pipeline
    uuAppPipeline: { stencil: 'uuapppipeline', icon: 'uuAppPipeline' },
    
    // WebKit
    homepage: { stencil: 'uuwebkit', icon: 'homepage' },
    webkitWebpage: { stencil: 'uuwebkit', icon: 'webpage' },
    website: { stencil: 'uuwebkit', icon: 'website' },
    
    // Territory (uuterritory)
    territoryActivity: { stencil: 'uuterritory', icon: 'activity' },
    territoryElementaryActivity: { stencil: 'uuterritory', icon: 'elementaryActivity' },
    territoryElementaryDecide: { stencil: 'uuterritory', icon: 'elementaryDecide' },
    territoryElementaryChat: { stencil: 'uuterritory', icon: 'elementaryChat' },
    territoryInfo: { stencil: 'uuterritory', icon: 'info' },
    territoryUuai: { stencil: 'uuterritory', icon: 'uuai' },
    territoryUuappTypeProfile: { stencil: 'uuterritory', icon: 'uuappTypeProfile' },
    territoryUuartifact: { stencil: 'uuterritory', icon: 'uuartifact' },
    territoryUubusinessAccessRole: { stencil: 'uuterritory', icon: 'uubusinessAccessRole' },
    territoryUugroup: { stencil: 'uuterritory', icon: 'uugroup' },
    territoryUuobject: { stencil: 'uuterritory', icon: 'uuobject' },
    territoryUuunit: { stencil: 'uuterritory', icon: 'uuunit' },
    territoryUuwhiteList: { stencil: 'uuterritory', icon: 'uuwhiteList' },
    territoryUuthing: { stencil: 'uuterritory', icon: 'uuthing' },
    territoryUurole: { stencil: 'uuterritory', icon: 'uurole' },
    territoryUuObjectRoleProfile: { stencil: 'uuterritory', icon: 'uuObjectRoleProfile' },
    territoryUupermission: { stencil: 'uuterritory', icon: 'uupermission' },
    territoryUumyTerritory: { stencil: 'uuterritory', icon: 'uumyTerritory' },
    territoryUuAtcRoleProfile: { stencil: 'uuterritory', icon: 'uuAtcRoleProfile' },
    territoryUuawidee: { stencil: 'uuterritory', icon: 'uuawidee' },
    
    // Cloud Log Store
    log: { stencil: 'uucloudlogstore', icon: 'log' },
    logRecord: { stencil: 'uucloudlogstore', icon: 'logRecord' },
    uuCloudLogstore: { stencil: 'uucloudlogstore', icon: 'uuCloudLogstore' },
    
    // OS Common
    controller: { stencil: 'uuoscommon', icon: 'controller' },
    systemMessage: { stencil: 'uuoscommon', icon: 'systemMessage' },
    uuBusinessClub: { stencil: 'uuoscommon', icon: 'uuBusinessClub' },
    uuclub: { stencil: 'uuoscommon', icon: 'uuclub' },
    uuconsole: { stencil: 'uuoscommon', icon: 'uuconsole' },
    club: { stencil: 'uuoscommon', icon: 'club' },
    
    // Script Engine
    uuScriptEngine: { stencil: 'uuscriptengine', icon: 'uuScriptEngine' },
    
    // Booking Engine
    uuBookingEngine: { stencil: 'uubookingengine', icon: 'uuBookingEngine' },
    
    // Console
    uuConsole: { stencil: 'uuconsole', icon: 'uuConsole' },
    
    // Client-side (uu5 / HI) component diagrams — official convention uses the 'uu5'
    // stencil for components and 'uuappmodelkit/uu5Route' for routes (confirmed from
    // the "Client side uuApp Model conventions" book page's native diagrams).
    uu5VisualComponent: { stencil: 'uu5', icon: 'visualComponent' },
    uu5NonVisualComponent: { stencil: 'uu5', icon: 'nonVisualComponent' },
    uu5Route: { stencil: 'uuappmodelkit', icon: 'uu5Route' },

    // Software Development (uupproductionsoftwaredevelopement)
    swComponent: { stencil: 'uupproductionsoftwaredevelopement', icon: 'component' },
    swFile: { stencil: 'uupproductionsoftwaredevelopement', icon: 'file' },
    nonVisualComponent: { stencil: 'uupproductionsoftwaredevelopement', icon: 'nonVisualComponent' },
    swModule: { stencil: 'uupproductionsoftwaredevelopement', icon: 'module' },
    subsystem: { stencil: 'uupproductionsoftwaredevelopement', icon: 'subsystem' },
    userPolicy: { stencil: 'uupproductionsoftwaredevelopement', icon: 'userPolicy' },
    visualComponent: { stencil: 'uupproductionsoftwaredevelopement', icon: 'visualComponent' },
    swUserVisualEntrypoint: { stencil: 'uupproductionsoftwaredevelopement', icon: 'userVisualEntrypoint' },
    thread: { stencil: 'uupproductionsoftwaredevelopement', icon: 'thread' },
    methodology2: { stencil: 'uupproductionsoftwaredevelopement', icon: 'methodology2' },
    directoryTree: { stencil: 'uupproductionsoftwaredevelopement', icon: 'directoryTree' },
    dataStructure: { stencil: 'uupproductionsoftwaredevelopement', icon: 'dataStructure' },
    browser: { stencil: 'uupproductionsoftwaredevelopement', icon: 'browser' },
    cache: { stencil: 'uupproductionsoftwaredevelopement', icon: 'cache' },
    swDatabase: { stencil: 'uupproductionsoftwaredevelopement', icon: 'database' },
    
    // Transport (uubmltransport)
    airplane: { stencil: 'uubmltransport', icon: 'airplane' },
    bus: { stencil: 'uubmltransport', icon: 'bus' },
    car: { stencil: 'uubmltransport', icon: 'car' },
    offRoad: { stencil: 'uubmltransport', icon: 'offRoad' },
    roadster: { stencil: 'uubmltransport', icon: 'roadster' },
    sailboat: { stencil: 'uubmltransport', icon: 'sailboat' },
    smallMotorBoat: { stencil: 'uubmltransport', icon: 'smallMotorBoat' },
    tanker: { stencil: 'uubmltransport', icon: 'tanker' },
    tractor: { stencil: 'uubmltransport', icon: 'tractor' },
    train: { stencil: 'uubmltransport', icon: 'train' },
    truck: { stencil: 'uubmltransport', icon: 'truck' },
    truckLoaded: { stencil: 'uubmltransport', icon: 'truckLoaded' },
    
    // Electronic stuff (uubmlelectronicstuff)
    antenna: { stencil: 'uubmlelectronicstuff', icon: 'antenna' },
    audio: { stencil: 'uubmlelectronicstuff', icon: 'audio' },
    audioFile: { stencil: 'uubmlelectronicstuff', icon: 'audioFile' },
    camera: { stencil: 'uubmlelectronicstuff', icon: 'camera' },
    camera2: { stencil: 'uubmlelectronicstuff', icon: 'camera2' },
    compass: { stencil: 'uubmlelectronicstuff', icon: 'compass' },
    flashDisc: { stencil: 'uubmlelectronicstuff', icon: 'flashDisc' },
    gps: { stencil: 'uubmlelectronicstuff', icon: 'gps' },
    handycam: { stencil: 'uubmlelectronicstuff', icon: 'handycam' },
    headphones: { stencil: 'uubmlelectronicstuff', icon: 'headphones' },
    microphone: { stencil: 'uubmlelectronicstuff', icon: 'microphone' },
    movie: { stencil: 'uubmlelectronicstuff', icon: 'movie' },
    notebook: { stencil: 'uubmlelectronicstuff', icon: 'notebook' },
    photo: { stencil: 'uubmlelectronicstuff', icon: 'photo' },
    tablet: { stencil: 'uubmlelectronicstuff', icon: 'tablet' },
    television: { stencil: 'uubmlelectronicstuff', icon: 'television' },
    video: { stencil: 'uubmlelectronicstuff', icon: 'video' },
    videoFile: { stencil: 'uubmlelectronicstuff', icon: 'videoFile' },
    
    // Buildings & Equipment (uubmlbuildingsandequipment)
    appliance: { stencil: 'uubmlbuildingsandequipment', icon: 'appliance' },
    building: { stencil: 'uubmlbuildingsandequipment', icon: 'building' },
    city: { stencil: 'uubmlbuildingsandequipment', icon: 'city' },
    hotel: { stencil: 'uubmlbuildingsandequipment', icon: 'hotel' },
    house: { stencil: 'uubmlbuildingsandequipment', icon: 'house' },
    houseAndCar: { stencil: 'uubmlbuildingsandequipment', icon: 'houseAndCar' },
    houseAndSun: { stencil: 'uubmlbuildingsandequipment', icon: 'houseAndSun' },
    restaurant: { stencil: 'uubmlbuildingsandequipment', icon: 'restaurant' },
    key: { stencil: 'uubmlbuildingsandequipment', icon: 'key' },
    machine: { stencil: 'uubmlbuildingsandequipment', icon: 'machine' },
    
    // Office stuff (uubmlofficestuff)
    calendar: { stencil: 'uubmlofficestuff', icon: 'calendar' },
    clipboard: { stencil: 'uubmlofficestuff', icon: 'clipboard' },
    clock: { stencil: 'uubmlofficestuff', icon: 'clock' },
    desktop: { stencil: 'uubmlofficestuff', icon: 'desktop' },
    fax: { stencil: 'uubmlofficestuff', icon: 'fax' },
    officeFile: { stencil: 'uubmlofficestuff', icon: 'file' },
    fileFolder: { stencil: 'uubmlofficestuff', icon: 'fileFolder' },
    ipPhone: { stencil: 'uubmlofficestuff', icon: 'ipPhone' },
    monitor: { stencil: 'uubmlofficestuff', icon: 'monitor' },
    office: { stencil: 'uubmlofficestuff', icon: 'office' },
    printer: { stencil: 'uubmlofficestuff', icon: 'printer' },
    
    // Miscellaneous (uubmlmiscellaneous)
    exclamation: { stencil: 'uubmlmiscellaneous', icon: 'exclamation' },
    infoMisc: { stencil: 'uubmlmiscellaneous', icon: 'info' },
    okMisc: { stencil: 'uubmlmiscellaneous', icon: 'ok' },
    questionMisc: { stencil: 'uubmlmiscellaneous', icon: 'question' },
    stopMisc: { stencil: 'uubmlmiscellaneous', icon: 'stop' },
    universe: { stencil: 'uubmlmiscellaneous', icon: 'universe' },
    
    // ChargeUp / eMobility (uuchargeup)
    aggregator: { stencil: 'uuchargeup', icon: 'aggregator' },
    chargingApp: { stencil: 'uuchargeup', icon: 'application' },
    chargingStation: { stencil: 'uuchargeup', icon: 'chargingStation' },
    evDriver: { stencil: 'uuchargeup', icon: 'evDriver' },
    invoice: { stencil: 'uuchargeup', icon: 'invoice' },
    report: { stencil: 'uuchargeup', icon: 'report' },
    reservation: { stencil: 'uuchargeup', icon: 'reservation' },
    chargingSystem: { stencil: 'uuchargeup', icon: 'system' },
    tariff: { stencil: 'uuchargeup', icon: 'tariff' },
    transaction: { stencil: 'uuchargeup', icon: 'transaction' }
};

/**
 * Convert an icon pair's code to the camelCase form the renderer needs.
 * @param {{stencil: string, icon: string}} pair
 * @returns {{stencil: string, icon: string}}
 */
function camelCaseIconCode(pair) {
    const icon = String(pair.icon || '').replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
    return icon === pair.icon ? pair : { ...pair, icon };
}

/**
 * Create an Icon element
 * Icons are 64x64 pixels and should be positioned on the BML grid
 * X positions: 64 + n*128 (64, 192, 320, 448...)
 * Y positions: n*128 (0, 128, 256, 384...)
 * @param {Object} config - Icon configuration
 * @returns {Object} Icon element
 */
function createIcon(config) {
    const {
        id = generateId('icon'),
        type = 'activityState', // Key from STENCILS or custom {stencil, icon}
        position = { x: 64, y: 0 },  // Default at first grid position
        text = '',
        importance = 'normal',
        textWidth = 128,
        plural = false,
        state = {},
        label = {},
        link = null
    } = config;

    // Resolve stencil
    let stencilConfig;
    if (typeof type === 'string' && STENCILS[type]) {
        // Normalize here too: a kebab-case value in the STENCILS map would
        // otherwise pass straight through and render as a blank placeholder.
        stencilConfig = camelCaseIconCode(STENCILS[type]);
    } else if (typeof type === 'object') {
        // The renderer expects camelCase uuBmlIconCode values (it derives the
        // kebab-case font key from them; hyphenated codes render as a blank
        // placeholder — verified on demo renders). The icon catalog lists the
        // library's kebab-case keys, so convert them automatically.
        const icon = String(type.icon || '').replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
        stencilConfig = { stencil: type.stencil, icon };
    } else {
        stencilConfig = STENCILS.activityState;
    }

    // Snap position to the 64px ICON grid, not the 8px tile grid.
    //
    // `checkLayout()` reports `icon-off-grid` for any icon coordinate that is
    // not a multiple of 64, so an 8px-snapped position is a position the editor
    // rejects — the builder used to accept it silently and let the check fail
    // later. Snapping here makes that class of defect unreachable: every
    // downstream computation (connector plugs, callout anchors, canvas bounds)
    // reads the stored position, so it stays consistent with the snap.
    //
    // This is a no-op for any caller that was already producing a clean diagram,
    // since an off-grid icon could never pass checkLayout() in the first place.
    const snappedPosition = {
        x: snapToIconGrid(position.x),
        y: snapToIconGrid(position.y)
    };

    // The editor offers only predefined text widths (64/128/192/256) — snap up to the nearest.
    const TEXT_WIDTHS = [64, 128, 192, 256];
    const snappedTextWidth = TEXT_WIDTHS.find(w => w >= textWidth) || 256;

    // Generate socket IDs for all sides using random hex IDs (8-9 sockets per side like native BML)
    // Top/bottom have 9 sockets (wider), left/right have 8 sockets
    const topPointList = generateHexIds(9);
    const bottomPointList = generateHexIds(9);
    const leftPointList = generateHexIds(8);
    const rightPointList = generateHexIds(8);

    const icon = {
        id,
        elementType: 'Icon',
        sourceUuBmlStencil: stencilConfig.stencil,
        uuBmlIconCode: stencilConfig.icon,
        position: snappedPosition,
        uuIdentity: null,
        text,
        searchKey: '',
        textHidden: false,
        textWidth: snappedTextWidth,
        importance,
        plural,
        state,
        label,
        topPointList,
        rightPointList,
        bottomPointList,
        leftPointList,
        textBackgroundVisible: false,
        pluggedSocketsMap: {}
    };

    // Add link if provided
    if (link) {
        icon.link = {
            type: link.type || 'uu5string',
            link: link.link || '',
            target: link.target || 'modal'
        };
    }

    return icon;
}

/**
 * Create a Block element
 * Blocks are positioned on the block grid (starting at 40,40, step 192px)
 * Standard block size is 176×176 (22×22 tiles)
 * 
 * Block Grid Positioning:
 * - Use blockPosition(col, row) for grid-aligned placement
 * - Use blockSize(cols, rows) for grid-aligned sizing
 * - Blocks have sockets every 8px along edges for connections
 * 
 * @param {Object} config - Block configuration
 * @param {string} config.id - Unique identifier (auto-generated if not provided)
 * @param {Object} config.position - Position {x, y} (default: first grid position at 40,40)
 * @param {Object} config.size - Size {width, height} (default: 176×176)
 * @param {string} config.text - Block title text
 * @param {string} config.textLocation - Text position: 'top', 'bottom', 'left', 'right'
 * @param {string} config.importance - Visual importance level
 * @returns {Object} Block element
 */
function createBlock(config) {
    const {
        id = generateHexId(),
        position = { x: BLOCK_PADDING, y: BLOCK_PADDING },
        size = { width: BLOCK_STANDARD_SIZE, height: BLOCK_STANDARD_SIZE },
        text = '<uu5string/>Block',
        textLocation = 'top',
        importance = 'normal'
    } = config;

    // Snap position and size to 8px tile grid
    const snappedPosition = {
        x: snapToGrid(position.x),
        y: snapToGrid(position.y)
    };
    const snappedSize = {
        width: snapToGrid(size.width),
        height: snapToGrid(size.height)
    };

    // Generate socket lists based on block size
    const sockets = generateBlockSockets(snappedSize);
    
    // Generate anchor positions for corners and midpoints
    const anchors = generateBlockAnchors();

    return {
        id,
        elementType: 'Block',
        searchKey: '',
        size: snappedSize,
        position: snappedPosition,
        importance,
        text,
        textLocation,
        topSocketList: sockets.topSocketList,
        bottomSocketList: sockets.bottomSocketList,
        leftSocketList: sockets.leftSocketList,
        rightSocketList: sockets.rightSocketList,
        anchorPositionMap: anchors,
        pluggedSocketsMap: {}
    };
}

/**
 * Create a Uu5Component element (embedded UU5 content)
 * @param {Object} config - Component configuration
 * @returns {Object} Uu5Component element
 */
function createUu5Component(config) {
    const {
        id = generateId('uu5comp'),
        position = { x: 64, y: 0 },       // Default at first grid position
        size = { width: 256, height: 128 }, // 2x1 grid cells
        text = '<uu5string/>Content',
        textLocation = 'top',
        importance = 'normal'
    } = config;

    const snappedSize = { width: snapToGrid(size.width), height: snapToGrid(size.height) };

    // Same socket lane formulas as Block (official: width/8 + 1 top/bottom, height/8 - 1 left/right)
    const sockets = generateBlockSockets(snappedSize);

    return {
        id,
        elementType: 'Uu5Component',
        searchKey: '',
        size: snappedSize,
        position: { x: snapToGrid(position.x), y: snapToGrid(position.y) },
        importance,
        text,
        textLocation,
        topSocketList: sockets.topSocketList,
        bottomSocketList: sockets.bottomSocketList,
        leftSocketList: sockets.leftSocketList,
        rightSocketList: sockets.rightSocketList,
        anchorPositionMap: {
            bottomMiddle: generateHexId(),
            topLeft: generateHexId(),
            topMiddle: generateHexId(),
            topRight: generateHexId(),
            right: generateHexId(),
            bottomRight: generateHexId(),
            bottomLeft: generateHexId(),
            left: generateHexId()
        },
        pluggedSocketsMap: {}
    };
}

/**
 * Official Callout/Annotation pointer-base geometry (uu_bml_drawg04-iso
 * schema/callout.js _calcPointerVertices). The renderer picks the box side
 * facing the plug — the side with the LARGEST distance to the plug among the
 * allowed sides — and attaches the pointer at 1/4, 1/2 or 3/4 of that side
 * (vertical sides of boxes <= 48px tall always attach at the midpoint).
 * The two polygon vertices straddle the attachment point by ±8px.
 *
 * @param {Object} box - { position: {x,y}, size: {width,height} }
 * @param {Object} plugPos - Pointer tip position {x, y}
 * @param {Array<string>} [allowedSides] - Candidate sides (default all four)
 * @returns {{side: string, base: {x,y}, points: Array<{x,y}>, orderInPolygon: number}}
 */
function calcPointerBase(box, plugPos, allowedSides) {
    const { x, y } = box.position;
    const w = box.size.width, h = box.size.height;
    const dist = {
        left: x - plugPos.x,
        top: y - plugPos.y,
        right: plugPos.x - (x + w),
        bottom: plugPos.y - (y + h)
    };
    const candidates = (Array.isArray(allowedSides) && allowedSides.length
        ? allowedSides.filter((s) => s in dist)
        : Object.keys(dist));
    const side = candidates.reduce((a, b) => (dist[b] > dist[a] ? b : a));
    const qx = plugPos.x < x + w / 4 ? x + w / 4 : plugPos.x > x + (3 * w) / 4 ? x + (3 * w) / 4 : x + w / 2;
    const qy = h <= 48 ? y + h / 2
        : plugPos.y < y + h / 4 ? y + h / 4 : plugPos.y > y + (3 * h) / 4 ? y + (3 * h) / 4 : y + h / 2;
    let base, points;
    switch (side) {
        case 'top':    base = { x: qx, y };        points = [{ x: qx + 8, y }, { x: qx - 8, y }]; break;
        case 'bottom': base = { x: qx, y: y + h }; points = [{ x: qx - 8, y: y + h }, { x: qx + 8, y: y + h }]; break;
        case 'left':   base = { x, y: qy };        points = [{ x, y: qy - 8 }, { x, y: qy + 8 }]; break;
        case 'right':  default:
                       base = { x: x + w, y: qy }; points = [{ x: x + w, y: qy + 8 }, { x: x + w, y: qy - 8 }]; break;
    }
    return { side, base, points, orderInPolygon: { top: 1, right: 2, bottom: 3, left: 4 }[side] };
}

/**
 * Create an Annotation element (speech bubble with pointer)
 * Annotations are callout boxes with text that point to other elements.
 * 
 * Pointer sides (orderInPolygon mapping):
 * - 1: top
 * - 2: right
 * - 3: bottom
 * - 4: left
 * 
 * @param {Object} config - Annotation configuration
 * @param {Object} config.position - Position {x, y} of the annotation box
 * @param {Object} config.size - Size {width, height} of the annotation box
 * @param {string} config.text - Text content (UU5 string format)
 * @param {Object} config.targetIcon - Target icon to point to (optional)
 * @param {string} config.pointerSide - Side to start pointer from: 'top', 'right', 'bottom', 'left'
 * @param {string} config.targetSide - Side of target icon to point to (auto-detected if not provided)
 * @returns {Object} Annotation element
 */
function createAnnotation(config) {
    const {
        id = generateId('annot'),
        position = { x: 64, y: 0 },
        size = { width: 200, height: 72 },
        text = '<uu5string/><div>Annotation text</div>',
        targetIcon = null,
        pointerSide = 'right',
        targetSide = null,
        importance = 'normal',
        pointerHidden = false,
        link = null
    } = config;

    // Snap position and size to grid
    const snappedPosition = {
        x: snapToGrid(position.x),
        y: snapToGrid(position.y)
    };
    const snappedSize = {
        width: snapToGrid(size.width),
        height: snapToGrid(size.height)
    };

    // Generate anchor position map
    const anchorPositionMap = {
        topLeft: generateHexId(),
        topMiddle: generateHexId(),
        topRight: generateHexId(),
        right: generateHexId(),
        bottomRight: generateHexId(),
        bottomMiddle: generateHexId(),
        bottomLeft: generateHexId(),
        left: generateHexId()
    };

    // Map side names to orderInPolygon values
    const sideToOrder = {
        top: 1,
        right: 2,
        bottom: 3,
        left: 4
    };

    // Calculate pointer start position (edge of annotation box)
    const getPointerStartPos = (side) => {
        const { x, y } = snappedPosition;
        const { width, height } = snappedSize;
        switch (side) {
            case 'top':
                return { x: x + width / 2, y: y };
            case 'bottom':
                return { x: x + width / 2, y: y + height };
            case 'left':
                return { x: x, y: y + height / 2 };
            case 'right':
            default:
                return { x: x + width, y: y + height / 2 };
        }
    };

    // Build the annotation element
    // NOTE: Annotation does NOT support 'importance' — that axis is Callout-only.
    // A hidden pointer is expressed the official way: positionOnAnnotation = []
    // and no plug (uu_bml_drawg04-iso schema/annotation.js).
    const annotation = {
        id,
        elementType: 'Annotation',
        searchKey: '',
        size: snappedSize,
        position: snappedPosition,
        text,
        pointerStart: {
            positionOnAnnotation: pointerHidden ? [] : ['bottom', 'left', 'top', 'right'],
            pointList: [],
            orderInPolygon: sideToOrder[pointerSide] || 2
        },
        pointerEnd: {},
        plugMap: {},
        anchorPositionMap
    };

    // Add link if provided
    if (link) {
        annotation.link = {
            type: link.type || 'uu5string',
            link: link.link || '',
            target: link.target || 'modal'
        };
    }

    // Pointer plugs attach to a real socket on the target icon (elementId + socketId),
    // same as connectors — a free-floating plug is not anchored in the editor.
    if (targetIcon && !pointerHidden) {
        const pointerPlugId = generateHexId();

        // Auto-detect which side of the TARGET ICON to anchor to
        const annotCX = snappedPosition.x + snappedSize.width / 2;
        const annotCY = snappedPosition.y + snappedSize.height / 2;
        const iconCX = targetIcon.position.x + 32;
        const iconCY = targetIcon.position.y + 32;
        const dx = annotCX - iconCX;
        const dy = annotCY - iconCY;

        let targetSideActual;
        if (Math.abs(dx) > Math.abs(dy)) {
            targetSideActual = dx > 0 ? 'right' : 'left';
        } else {
            targetSideActual = dy > 0 ? 'bottom' : 'top';
        }

        // Plug position at the TARGET ICON's edge
        const ix = targetIcon.position.x;
        const iy = targetIcon.position.y;
        let plugPos;
        switch (targetSideActual) {
            case 'top':    plugPos = { x: ix + 32, y: iy };       break;
            case 'bottom': plugPos = { x: ix + 32, y: iy + iconBottomOffset(targetIcon) };  break;
            case 'left':   plugPos = { x: ix,      y: iy + 32 };  break;
            case 'right':  plugPos = { x: ix + 64, y: iy + 32 };  break;
        }

        const annotSideToList = {
            top: 'topPointList',
            right: 'rightPointList',
            bottom: 'bottomPointList',
            left: 'leftPointList'
        };
        const annotPointList = targetIcon[annotSideToList[targetSideActual]];
        let annotSocketId = null;
        if (Array.isArray(annotPointList) && annotPointList.length > 0) {
            // Spread off an occupied socket (e.g. one feeding a connector), stepping toward the box
            const annotSpreadDir = (targetSideActual === 'top' || targetSideActual === 'bottom')
                ? Math.sign(snappedPosition.x + Math.floor(snappedSize.width / 2) - (ix + 32))
                : Math.sign(snappedPosition.y + Math.floor(snappedSize.height / 2) - (iy + 32));
            const socketIndex = getAvailableSocketIndex(targetIcon, targetSideActual, getSocketIndex(targetSideActual), { spread: true, direction: annotSpreadDir });
            annotSocketId = annotPointList[socketIndex];
            plugPos = getSocketPositionAtIndex(targetIcon, targetSideActual, socketIndex);
        }

        // Pointer base on the annotation edge — official geometry, single candidate
        // side for deterministic rendering (see calcPointerBase).
        const snappedPlugPos = { x: snapToGrid(plugPos.x), y: snapToGrid(plugPos.y) };
        const ptr = calcPointerBase({ position: snappedPosition, size: snappedSize }, snappedPlugPos);
        annotation.pointerStart.positionOnAnnotation = [ptr.side];
        annotation.pointerStart.orderInPolygon = ptr.orderInPolygon;
        annotation.pointerStart.pointList = ptr.points;
        annotation.pointerEnd = { pointType: 'Plug', id: pointerPlugId };
        annotation.plugMap[pointerPlugId] = {
            id: pointerPlugId,
            position: snappedPlugPos,
            ...(annotSocketId ? { elementId: targetIcon.id, socketId: annotSocketId } : {})
        };
        if (annotSocketId) {
            if (!targetIcon.pluggedSocketsMap) targetIcon.pluggedSocketsMap = {};
            if (!targetIcon.pluggedSocketsMap[annotSocketId]) targetIcon.pluggedSocketsMap[annotSocketId] = [];
            targetIcon.pluggedSocketsMap[annotSocketId].push({ elementId: id, plugId: pointerPlugId });
        }
    }

    return annotation;
}

/**
 * Create a standalone annotation without pointer (floating callout)
 * Use addAnnotation with targetIcon for connected annotations
 * @param {Object} config - Annotation configuration
 * @returns {Object} Annotation element
 */
function createFloatingAnnotation(config) {
    const {
        id = generateId('annot'),
        position = { x: 64, y: 0 },
        size = { width: 200, height: 72 },
        text = '<uu5string/><div>Annotation text</div>',
        importance = 'normal',
        link = null
    } = config;

    const snappedPosition = {
        x: snapToGrid(position.x),
        y: snapToGrid(position.y)
    };
    const snappedSize = {
        width: snapToGrid(size.width),
        height: snapToGrid(size.height)
    };

    const annotation = {
        id,
        elementType: 'Annotation',
        searchKey: '',
        size: snappedSize,
        position: snappedPosition,
        text,
        pointerStart: {
            positionOnAnnotation: []
        },
        pointerEnd: {},
        plugMap: {},
        anchorPositionMap: {
            topLeft: generateHexId(),
            topMiddle: generateHexId(),
            topRight: generateHexId(),
            right: generateHexId(),
            bottomRight: generateHexId(),
            bottomMiddle: generateHexId(),
            bottomLeft: generateHexId(),
            left: generateHexId()
        }
    };

    // Add link if provided
    if (link) {
        annotation.link = {
            type: link.type || 'uu5string',
            link: link.link || '',
            target: link.target || 'modal'
        };
    }

    return annotation;
}

/**
 * Create a Callout element (speech bubble with pointer and importance-based styling)
 * Callouts are visually distinct from Annotations — they render as colored speech bubbles
 * whose color follows the importance level (highest=red, high=orange, normal=blue, low=gray).
 * 
 * The schema is similar to Annotation but uses:
 * - elementType: "Callout" (not "Annotation")
 * - positionOnCallout (not positionOnAnnotation)
 * - importance directly affects visual appearance
 * 
 * @param {Object} config - Callout configuration
 * @param {Object} config.position - Position {x, y} of the callout box
 * @param {Object} config.size - Size {width, height} of the callout box
 * @param {string} config.text - Text content (UU5 string format)
 * @param {string} config.importance - Visual importance: 'objective'|'highest'|'high'|'normal'|'low'|'problem'
 * @param {Object} config.targetIcon - Target icon to point to (optional)
 * @param {string} config.pointerSide - Side to start pointer from: 'top', 'right', 'bottom', 'left'
 * @param {string} config.targetSide - Side of target icon to point to (auto-detected if not provided)
 * @param {Object} config.link - Optional link {type, link, target}
 * @returns {Object} Callout element
 */
function createCallout(config) {
    const {
        id = generateId('callout'),
        position = { x: 64, y: 0 },
        size = { width: 200, height: 72 },
        text = '<uu5string/>Callout text',
        importance = 'normal',
        targetIcon = null,
        pointerSide = 'right',
        targetSide = null,
        link = null
    } = config;

    // Snap position and size to grid
    const snappedPosition = {
        x: snapToGrid(position.x),
        y: snapToGrid(position.y)
    };
    const snappedSize = {
        width: snapToGrid(size.width),
        height: snapToGrid(size.height)
    };

    // Generate anchor position map
    const anchorPositionMap = {
        topLeft: generateHexId(),
        topMiddle: generateHexId(),
        topRight: generateHexId(),
        right: generateHexId(),
        bottomRight: generateHexId(),
        bottomMiddle: generateHexId(),
        bottomLeft: generateHexId(),
        left: generateHexId()
    };

    // Map side names to orderInPolygon values
    const sideToOrder = {
        top: 1,
        right: 2,
        bottom: 3,
        left: 4
    };

    // Calculate pointer start position (edge of callout box)
    const getPointerStartPos = (side) => {
        const { x, y } = snappedPosition;
        const { width, height } = snappedSize;
        switch (side) {
            case 'top':
                return { x: x + width / 2, y: y };
            case 'bottom':
                return { x: x + width / 2, y: y + height };
            case 'left':
                return { x: x, y: y + height / 2 };
            case 'right':
            default:
                return { x: x + width, y: y + height / 2 };
        }
    };

    // Build the callout element
    const callout = {
        id,
        elementType: 'Callout',
        searchKey: '',
        size: snappedSize,
        position: snappedPosition,
        importance,
        text,
        pointerStart: {
            positionOnCallout: ['bottom', 'left', 'top', 'right'],
            pointList: [],
            orderInPolygon: sideToOrder[pointerSide] || 2
        },
        pointerEnd: null,
        plugMap: {},
        anchorPositionMap
    };

    // Add link if provided
    if (link) {
        callout.link = {
            type: link.type || 'uu5string',
            link: link.link || '',
            target: link.target || 'modal'
        };
    }

    // Create pointer — plugs are FREE-FLOATING (only id + position).
    const pointerPlugId = generateHexId();

    if (targetIcon) {
        // Auto-detect which side of the TARGET ICON to anchor to
        const calloutCX = snappedPosition.x + snappedSize.width / 2;
        const calloutCY = snappedPosition.y + snappedSize.height / 2;
        const iconCX = targetIcon.position.x + 32;
        const iconCY = targetIcon.position.y + 32;
        const dx = calloutCX - iconCX;
        const dy = calloutCY - iconCY;

        // Pick icon side closest to the callout
        let targetSideActual;
        if (Math.abs(dx) > Math.abs(dy)) {
            targetSideActual = dx > 0 ? 'right' : 'left';
        } else {
            targetSideActual = dy > 0 ? 'bottom' : 'top';
        }

        // Calculate plug position at the TARGET ICON's edge (not center!)
        const ix = targetIcon.position.x;
        const iy = targetIcon.position.y;
        let plugPos;
        switch (targetSideActual) {
            case 'top':    plugPos = { x: ix + 32, y: iy };       break;
            case 'bottom': plugPos = { x: ix + 32, y: iy + iconBottomOffset(targetIcon) };  break;
            case 'left':   plugPos = { x: ix,      y: iy + 32 };  break;
            case 'right':  plugPos = { x: ix + 64, y: iy + 32 };  break;
        }

        // Attach the plug to a real socket on the target icon (elementId + socketId),
        // same as connectors do. A free-floating plug renders a pointer that is not
        // anchored — it stays behind when the icon is moved in the editor.
        const calloutSideToList = {
            top: 'topPointList',
            right: 'rightPointList',
            bottom: 'bottomPointList',
            left: 'leftPointList'
        };
        const calloutPointList = targetIcon[calloutSideToList[targetSideActual]];
        let calloutSocketId = null;
        if (Array.isArray(calloutPointList) && calloutPointList.length > 0) {
            // Spread off an occupied socket (e.g. one feeding a connector), stepping toward the box
            const calloutSpreadDir = (targetSideActual === 'top' || targetSideActual === 'bottom')
                ? Math.sign(snappedPosition.x + Math.floor(snappedSize.width / 2) - (ix + 32))
                : Math.sign(snappedPosition.y + Math.floor(snappedSize.height / 2) - (iy + 32));
            const socketIndex = getAvailableSocketIndex(targetIcon, targetSideActual, getSocketIndex(targetSideActual), { spread: true, direction: calloutSpreadDir });
            calloutSocketId = calloutPointList[socketIndex];
            plugPos = getSocketPositionAtIndex(targetIcon, targetSideActual, socketIndex);
        }

        // Pointer base on the callout edge — official geometry: the renderer picks
        // the side facing the plug and quantizes the attachment to 1/4, 1/2 or 3/4
        // of the side. Emitting a SINGLE candidate side keeps rendering deterministic
        // (with all four candidates the renderer may pick a different side than the
        // layout was checked against).
        const snappedPlugPos = { x: snapToGrid(plugPos.x), y: snapToGrid(plugPos.y) };
        const ptr = calcPointerBase({ position: snappedPosition, size: snappedSize }, snappedPlugPos);
        callout.pointerStart.positionOnCallout = [ptr.side];
        callout.pointerStart.orderInPolygon = ptr.orderInPolygon;
        callout.pointerStart.pointList = ptr.points;
        callout.pointerEnd = { pointType: 'Plug', id: pointerPlugId };
        callout.plugMap[pointerPlugId] = {
            id: pointerPlugId,
            position: snappedPlugPos,
            ...(calloutSocketId ? { elementId: targetIcon.id, socketId: calloutSocketId } : {})
        };
        if (calloutSocketId) {
            if (!targetIcon.pluggedSocketsMap) targetIcon.pluggedSocketsMap = {};
            if (!targetIcon.pluggedSocketsMap[calloutSocketId]) targetIcon.pluggedSocketsMap[calloutSocketId] = [];
            targetIcon.pluggedSocketsMap[calloutSocketId].push({ elementId: id, plugId: pointerPlugId });
        }
    } else {
        // No target — minimal valid pointer structure on the requested side
        const edgeCenter = getPointerStartPos(pointerSide);
        callout.pointerStart.positionOnCallout = [pointerSide];
        callout.pointerEnd = { pointType: 'Plug', id: pointerPlugId };
        callout.pointerStart.pointList = [
            { x: snapToGrid(edgeCenter.x - 8), y: snapToGrid(edgeCenter.y) },
            { x: snapToGrid(edgeCenter.x + 8), y: snapToGrid(edgeCenter.y) }
        ];
        callout.plugMap[pointerPlugId] = {
            id: pointerPlugId,
            position: { x: snapToGrid(edgeCenter.x), y: snapToGrid(edgeCenter.y + 32) }
        };
    }

    return callout;
}

/**
 * Create a floating Callout (no pointer) — a colored speech bubble without connection.
 * @param {Object} config - Callout configuration
 * @returns {Object} Callout element
 */
function createFloatingCallout(config) {
    const {
        id = generateId('callout'),
        position = { x: 64, y: 0 },
        size = { width: 200, height: 72 },
        text = '<uu5string/>Callout text',
        importance = 'normal',
        link = null
    } = config;

    const snappedPosition = {
        x: snapToGrid(position.x),
        y: snapToGrid(position.y)
    };
    const snappedSize = {
        width: snapToGrid(size.width),
        height: snapToGrid(size.height)
    };

    // Even floating callouts need a valid pointerEnd with a plug — the BML
    // renderer reads pointerEnd.id unconditionally and crashes on null.
    const pointerPlugId = generateHexId();

    const callout = {
        id,
        elementType: 'Callout',
        searchKey: '',
        size: snappedSize,
        position: snappedPosition,
        importance,
        text,
        pointerStart: {
            positionOnCallout: [],
            pointList: [],
            orderInPolygon: 0
        },
        pointerEnd: {
            pointType: 'Plug',
            id: pointerPlugId
        },
        plugMap: {
            [pointerPlugId]: {
                id: pointerPlugId,
                position: { x: snappedPosition.x + Math.floor(snappedSize.width / 2), y: snappedPosition.y + snappedSize.height }
            }
        },
        anchorPositionMap: {
            topLeft: generateHexId(),
            topMiddle: generateHexId(),
            topRight: generateHexId(),
            right: generateHexId(),
            bottomRight: generateHexId(),
            bottomMiddle: generateHexId(),
            bottomLeft: generateHexId(),
            left: generateHexId()
        }
    };

    if (link) {
        callout.link = {
            type: link.type || 'uu5string',
            link: link.link || '',
            target: link.target || 'modal'
        };
    }

    return callout;
}

/**
 * Create a Starburst element (star-shaped highlight/callout)
 * Starbursts are star-shaped elements used for drawing attention or marking important items.
 * They have configurable spike count and shape.
 * 
 * @param {Object} config - Starburst configuration
 * @param {Object} config.position - Position {x, y}
 * @param {Object} config.size - Size {width, height}
 * @param {string} config.text - Text content (UU5 string format)
 * @param {string} config.importance - Visual importance level
 * @param {string} config.spikesNumber - Spike density: 'less' | 'normal' | 'more' (default: 'normal').
 *   This is the official editor enum — it is NOT a numeric count. Legacy numbers are coerced.
 * @param {Object} config.link - Optional link {type, link, target}
 * @returns {Object} Starburst element
 */
function createStarburst(config) {
    const {
        id = generateId('starburst'),
        position = { x: 64, y: 0 },
        size = { width: 128, height: 128 },
        text = '<uu5string/>!',
        importance = 'highest',
        spikesNumber = 'normal',
        link = null
    } = config;

    // Official enum (uu_bml_drawg04-iso schema/starburst.js): 'less' | 'normal' | 'more'.
    // Coerce legacy numeric values so old callers keep working.
    const SPIKES_VALUES = ['less', 'normal', 'more'];
    let spikes = spikesNumber;
    if (typeof spikes === 'number') spikes = spikes < 10 ? 'less' : spikes <= 14 ? 'normal' : 'more';
    if (!SPIKES_VALUES.includes(spikes)) spikes = 'normal';

    const snappedPosition = {
        x: snapToGrid(position.x),
        y: snapToGrid(position.y)
    };
    const snappedSize = {
        width: snapToGrid(size.width),
        height: snapToGrid(size.height)
    };

    const starburst = {
        id,
        elementType: 'Starburst',
        searchKey: '',
        size: snappedSize,
        position: snappedPosition,
        importance,
        text,
        spikesNumber: spikes,
        anchorPositionMap: {
            topLeft: generateHexId(),
            topMiddle: generateHexId(),
            topRight: generateHexId(),
            right: generateHexId(),
            bottomRight: generateHexId(),
            bottomMiddle: generateHexId(),
            bottomLeft: generateHexId(),
            left: generateHexId()
        }
    };

    if (link) {
        starburst.link = {
            type: link.type || 'uu5string',
            link: link.link || '',
            target: link.target || 'modal'
        };
    }

    return starburst;
}

// ============================================================================
// Connection Helpers
// ============================================================================

/**
 * Relation Types
 * Define the visual style of connection endpoints (arrows, diamonds, etc.)
 * 
 * Usage patterns:
 * - 'general': Standard arrow (→). Use for: method calls, data flow, general dependencies
 * - 'association1': Association with "1" multiplicity (◇—1). Use for: parent-child, containment
 * - 'associationN': Association with "N" multiplicity. Use for: one-to-many relationships
 * - 'aggregation1': Aggregation (hollow diamond ◇). Use for: "has-a" relationships
 * - 'aggregationN': Aggregation with N multiplicity
 * - 'composition1': Composition (filled diamond ◆). Use for: strong ownership
 * - 'compositionN': Composition with N multiplicity  
 * - 'inheritance': Inheritance arrow (△). Use for: extends/implements
 */
const RELATION_TYPES = {
    general: 'general',
    association1: 'association1',
    associationN: 'associationN',
    aggregation1: 'aggregation1',
    aggregationN: 'aggregationN',
    composition1: 'composition1',
    compositionN: 'compositionN',
    inheritance: 'inheritance'
};

/**
 * Pointer Types
 * Define what appears at each end of a connector
 * 
 * - null: No decoration (plain line end)
 * - 'general': Standard arrow pointer (→)
 * - 'one': Multiplicity "1" marker
 * - 'association': Association diamond marker (◇)
 * - 'aggregation': Aggregation hollow diamond (◇)
 * - 'composition': Composition filled diamond (◆)
 * - 'inheritance': Inheritance triangle (△)
 */
const POINTER_TYPES = {
    none: null,
    general: 'general',
    one: 'one',
    association: 'association',
    aggregation: 'aggregation',
    composition: 'composition',
    inheritance: 'inheritance'
};

/**
 * Line Styles
 * 
 * - 'solid': Continuous line. Use for: direct relationships, standard connections
 * - 'dashed': Dashed line (- - -). Use for: indirect/skip relationships, optional paths
 * - 'dotted': Dotted line (···). Use for: weak dependencies, references
 */
const LINE_STYLES = {
    solid: 'solid',
    dashed: 'dashed',
    dotted: 'dotted'
};

/**
 * Predefined connection presets for common diagram patterns
 * These combine relationType, lineStyle, and pointer settings
 */
const CONNECTION_PRESETS = {
    // General arrow (→): standard dependency, method call
    arrow: {
        relationType: 'general',
        lineStyle: 'solid',
        startPointer: null,
        endPointer: 'general'
    },
    // Association (◇—1): parent-child, containment
    association: {
        relationType: 'association1',
        lineStyle: 'solid',
        startPointer: 'one',
        endPointer: 'association'
    },
    // Skip/indirect association (dashed): components between
    skip: {
        relationType: 'association1',
        lineStyle: 'dashed',
        startPointer: 'one',
        endPointer: 'association'
    },
    // Aggregation (has-a): hollow diamond
    aggregation: {
        relationType: 'aggregation1',
        lineStyle: 'solid',
        startPointer: null,
        endPointer: 'aggregation'
    },
    // Composition (owns): filled diamond
    composition: {
        relationType: 'composition1',
        lineStyle: 'solid',
        startPointer: null,
        endPointer: 'composition'
    },
    // Inheritance (extends): triangle
    inheritance: {
        relationType: 'inheritance',
        lineStyle: 'solid',
        startPointer: null,
        endPointer: 'inheritance'
    },
    // Dashed general arrow: optional/conditional
    optional: {
        relationType: 'general',
        lineStyle: 'dashed',
        startPointer: null,
        endPointer: 'general'
    },
    // Dotted line: weak reference
    reference: {
        relationType: 'general',
        lineStyle: 'dotted',
        startPointer: null,
        endPointer: 'general'
    },
    // Plain line (no arrows): neutral connection
    line: {
        relationType: 'general',
        lineStyle: 'solid',
        startPointer: null,
        endPointer: null
    }
};

/**
 * Icon dimensions (standard BML icon size)
 */
const ICON_SIZE = 64;

/**
 * Padding around icons for collision detection
 * Connectors should not pass within this distance of icon edges
 */
const ICON_COLLISION_PADDING = 16;

/**
 * Spacing to route around obstacles
 */
const ROUTE_AROUND_SPACING = 24;

/**
 * How far a detour steps straight off an icon's edge before it turns. Half a large
 * grid square: long enough that the endpoint marker reads as pointing INTO the icon,
 * short enough not to widen the layout.
 */
const ROUTE_STANDOFF = 32;

/**
 * BML Socket Position Offsets
 * These values determine where connectors visually attach to icons.
 * Icons are 64x64 pixels but connectors attach at specific offsets
 * that account for the icon's visual center and label space.
 * 
 * All values are multiples of 8 (tile boundaries).
 */
const SOCKET_OFFSET_HORIZONTAL_CENTER = 32;  // x offset for top/bottom sockets (icon center)
const SOCKET_OFFSET_LEFT_RIGHT_Y = 32;       // y offset for left/right sockets (icon body center; confirmed by production diagrams)
const SOCKET_OFFSET_BOTTOM_Y = 80;           // y offset for bottom socket with a one-line caption (see iconBottomOffset)
const CAPTION_LINE_PX = 16;                  // caption height per text line (ISO: 2 * pointSize)

/**
 * Caption line count of an icon — the official editor counts explicit newlines,
 * capped at 3 lines, and 0 when the text is hidden or empty
 * (uu_bml_drawg04-iso schema/icon.js _textLinesCount).
 */
function iconCaptionLines(icon) {
    if (!icon || icon.textHidden || !icon.text) return 0;
    return Math.min(String(icon.text).split('\n').length, 3);
}

/**
 * Bottom-socket y offset from the icon's top edge. The official editor places
 * bottom sockets BELOW the caption: 64 + 16px per caption line (0 lines when
 * textHidden). The common one-line caption gives the familiar +80.
 */
function iconBottomOffset(icon) {
    return ICON_SIZE + iconCaptionLines(icon) * CAPTION_LINE_PX;
}

// ============================================================================
// Collision Detection and Obstacle-Aware Routing
// ============================================================================

/**
 * Get the bounding box of an icon including padding for connectors
 * @param {Object} icon - Icon element
 * @param {number} padding - Extra padding around icon
 * @returns {Object} Bounding box {minX, minY, maxX, maxY}
 */
function getIconBounds(icon, padding = ICON_COLLISION_PADDING) {
    const x = snapToGrid(icon.position.x);
    const y = snapToGrid(icon.position.y);
    return {
        minX: x - padding,
        minY: y - padding,
        maxX: x + ICON_SIZE + padding,
        maxY: y + iconBottomOffset(icon) + padding  // icon body + caption space
    };
}

/**
 * Check if a point is inside an icon's bounding box
 * @param {Object} point - Point {x, y}
 * @param {Object} bounds - Bounding box from getIconBounds
 * @returns {boolean} True if point is inside bounds
 */
function pointInBounds(point, bounds) {
    return point.x > bounds.minX && point.x < bounds.maxX &&
           point.y > bounds.minY && point.y < bounds.maxY;
}

/**
 * Check if a line segment intersects with a bounding box
 * Uses a simplified approach checking if the line passes through the rectangle
 * @param {Object} p1 - Start point {x, y}
 * @param {Object} p2 - End point {x, y}
 * @param {Object} bounds - Bounding box {minX, minY, maxX, maxY}
 * @returns {boolean} True if line intersects bounds
 */
function lineIntersectsBounds(p1, p2, bounds) {
    // Check if either endpoint is inside
    if (pointInBounds(p1, bounds) || pointInBounds(p2, bounds)) {
        return true;
    }
    
    // Check if line is entirely outside on any axis
    const minX = Math.min(p1.x, p2.x);
    const maxX = Math.max(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    
    if (maxX < bounds.minX || minX > bounds.maxX ||
        maxY < bounds.minY || minY > bounds.maxY) {
        return false;
    }
    
    // For orthogonal lines (which is what we use), check intersection more precisely
    // Horizontal line
    if (p1.y === p2.y) {
        return p1.y > bounds.minY && p1.y < bounds.maxY &&
               minX < bounds.maxX && maxX > bounds.minX;
    }
    // Vertical line
    if (p1.x === p2.x) {
        return p1.x > bounds.minX && p1.x < bounds.maxX &&
               minY < bounds.maxY && maxY > bounds.minY;
    }
    
    // For diagonal lines (used in component hierarchy diagrams)
    // Use simple bounding box overlap
    return !(maxX < bounds.minX || minX > bounds.maxX ||
             maxY < bounds.minY || minY > bounds.maxY);
}

/**
 * Check if a connector path would collide with any icons
 * @param {Array<Object>} path - Array of points forming the path
 * @param {Array<Object>} icons - Array of icon elements to check against
 * @param {Set<string>} excludeIds - Icon IDs to exclude (source and target)
 * @returns {Object|null} First icon that would be hit, or null if path is clear
 */
function findPathCollision(path, icons, excludeIds = new Set()) {
    for (let i = 0; i < path.length - 1; i++) {
        const p1 = path[i];
        const p2 = path[i + 1];
        
        for (const icon of icons) {
            if (excludeIds.has(icon.id)) continue;
            if (icon.elementType !== 'Icon') continue;
            
            const bounds = getIconBounds(icon);
            if (lineIntersectsBounds(p1, p2, bounds)) {
                return icon;
            }
        }
    }
    return null;
}

/**
 * Calculate a route around an obstacle icon
 * @param {Object} fromPos - Start position
 * @param {Object} toPos - End position  
 * @param {Object} obstacle - Icon to route around
 * @param {string} fromSide - Exit side from source
 * @param {string} toSide - Entry side to target
 * @returns {Array<Object>} Array of middle points for routing around obstacle
 */
function routeAroundObstacle(fromPos, toPos, obstacle, fromSide, toSide) {
    const bounds = getIconBounds(obstacle, ROUTE_AROUND_SPACING);

    // Determine best way to go around the obstacle
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    // A plug sitting on a LEFT/RIGHT edge must leave and arrive HORIZONTALLY; one on
    // a TOP/BOTTOM edge must leave and arrive VERTICALLY. Step perpendicularly off
    // each edge first, then do the detour between those two stubs.
    //
    // Getting this backwards is invisible in the payload and obvious on the picture:
    // the end segment runs PARALLEL to the edge it lands on, so the diamond/arrow
    // points along the icon instead of into it, and the line extended past its
    // endpoint misses the icon centre (the "Sockets and the Center-Aim Rule" in
    // SKILL.md). Every branch of this function used to do exactly that.
    const isHorizontalEdge = (side) => side === 'left' || side === 'right';
    const stub = (pos, side) => (isHorizontalEdge(side)
        ? { x: snapToGrid(side === 'right' ? pos.x + ROUTE_STANDOFF : pos.x - ROUTE_STANDOFF), y: pos.y }
        : { x: pos.x, y: snapToGrid(side === 'bottom' ? pos.y + ROUTE_STANDOFF : pos.y - ROUTE_STANDOFF) });

    const fromStub = stub(fromPos, fromSide);
    const toStub = stub(toPos, toSide);

    // Detour between the two stubs, around whichever face of the obstacle is free.
    const detour = [];
    if (Math.abs(fromPos.y - toPos.y) < Math.abs(fromPos.x - toPos.x)) {
        // Mostly horizontal travel: go over the top or under the bottom.
        const goTop = fromStub.y < centerY && toStub.y < centerY;
        const routeY = snapToGrid(goTop ? bounds.minY : bounds.maxY);
        detour.push({ x: fromStub.x, y: routeY }, { x: toStub.x, y: routeY });
    } else {
        // Mostly vertical travel: go around the left or the right face. Clear the
        // obstacle's CAPTION too, not just its body — a caption is `textWidth` wide
        // and centred on a 64px icon, so it sticks out ~64px each side at the
        // default width. Clearing only the body puts the detour straight through
        // the text and earns a `line-crosses-label` issue.
        const captionWidth = Number.isFinite(obstacle.textWidth) ? obstacle.textWidth : 128;
        const iconCentreX = snapToGrid(obstacle.position.x) + ICON_SIZE / 2;
        const clearMinX = Math.min(bounds.minX, iconCentreX - captionWidth / 2 - ROUTE_AROUND_SPACING);
        const clearMaxX = Math.max(bounds.maxX, iconCentreX + captionWidth / 2 + ROUTE_AROUND_SPACING);
        const goLeft = fromStub.x < centerX && toStub.x < centerX;
        const routeX = snapToGrid(goLeft ? clearMinX : clearMaxX);
        detour.push({ x: routeX, y: fromStub.y }, { x: routeX, y: toStub.y });
    }

    // Drop points that repeat or sit on a straight run — a breakpoint mid-line is a
    // socket other elements can plug into, so redundant ones are not harmless.
    const path = [fromPos, fromStub, ...detour, toStub, toPos]
        .map((p) => ({ x: snapToGrid(p.x), y: snapToGrid(p.y) }));
    const pruned = [];
    for (const p of path) {
        const last = pruned[pruned.length - 1];
        if (last && last.x === p.x && last.y === p.y) continue;
        const prev = pruned[pruned.length - 2];
        if (last && prev && ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y))) {
            pruned[pruned.length - 1] = p;   // collinear: extend instead of adding a bend
            continue;
        }
        pruned.push(p);
    }
    return pruned.slice(1, -1);   // middle points only; the plugs are added by the caller
}

/**
 * Get available socket index based on which sockets are already in use
 * @param {Object} icon - Icon element
 * @param {string} side - Side of icon ('top', 'right', 'bottom', 'left')
 * @param {number} preferredIndex - Preferred socket index
 * @returns {number} Best available socket index
 */
function getAvailableSocketIndex(icon, side, preferredIndex = 4, options = {}) {
    // uuBml conventions (user-confirmed):
    // - At the TARGET (arrow) end plugs converge on the middle socket — arrows
    //   aim at the middle of the icon, so never spread there.
    // - But several lines LEAVING one icon side must depart from DIFFERENT
    //   points to stay cleanly distinguishable. When `spread` is requested and
    //   the preferred socket is already occupied, step outward in 16px steps
    //   (2 socket indexes), preferring the direction the line travels.
    const { spread = false, direction = 0 } = options;
    if (!spread) return preferredIndex;
    const list = icon[side + 'PointList'] || [];
    const maxIndex = list.length ? list.length - 1 : ((side === 'top' || side === 'bottom') ? 8 : 7);
    const occupied = (idx) => {
        const sid = list[idx];
        return !!(sid && icon.pluggedSocketsMap && icon.pluggedSocketsMap[sid] && icon.pluggedSocketsMap[sid].length > 0);
    };
    if (!occupied(preferredIndex)) return preferredIndex;
    const dir = direction < 0 ? -1 : 1;
    for (let step = 2; step <= maxIndex; step += 2) {
        for (const candidate of [preferredIndex + dir * step, preferredIndex - dir * step]) {
            if (candidate >= 0 && candidate <= maxIndex && !occupied(candidate)) return candidate;
        }
    }
    return preferredIndex;
}

/**
 * Get socket position with specific index offset (for spreading connections)
 * @param {Object} icon - Icon element
 * @param {string} side - Side of icon
 * @param {number} index - Socket index (0-8 for top/bottom, 0-7 for left/right)
 * @returns {Object} Position {x, y}
 */
function getSocketPositionAtIndex(icon, side, index) {
    const x = snapToGrid(icon.position.x);
    const y = snapToGrid(icon.position.y);
    
    // Socket layout confirmed from production editor data:
    // - top/bottom: 9 sockets at x, x+8 … x+64 (8px steps), middle index 4 = x+32
    // - left/right: 8 sockets at y+8 … y+64 (8px steps), middle index 3 = y+32
    switch (side) {
        case 'top':
            return {
                x: snapToGrid(x + index * 8),
                y: y
            };
        case 'bottom':
            return {
                x: snapToGrid(x + index * 8),
                y: y + iconBottomOffset(icon)
            };
        case 'left':
            return {
                x: x,
                y: snapToGrid(y + 8 + index * 8)
            };
        case 'right':
            return {
                x: x + ICON_SIZE,
                y: snapToGrid(y + 8 + index * 8)
            };
        default:
            return { x: x + SOCKET_OFFSET_HORIZONTAL_CENTER, y: y + SOCKET_OFFSET_LEFT_RIGHT_Y };
    }
}

/**
 * Get the position where a connector attaches to an icon's socket.
 * Icons are 64x64 pixels. Socket positions MUST be on 8-pixel grid.
 * 
 * BML socket attachment positions (all multiples of 8):
 * - Top: x + 32 (horizontal center), y (icon top edge)
 * - Bottom: x + 32 (horizontal center), y + 64 + 16px per caption line (below icon + caption)
 * - Left: x (icon left edge), y + 32 (icon body center)
 * - Right: x + 64 (icon right edge), y + 32 (icon body center)
 * 
 * @param {Object} icon - Icon element
 * @param {string} side - 'top', 'right', 'bottom', 'left'
 * @param {number} index - Socket index (not used, kept for API compatibility)
 * @returns {Object} Position {x, y} - always grid-aligned (multiples of 8)
 */
function getSocketPosition(icon, side, index = 2) {
    // Icon positions should already be grid-aligned, but ensure it
    const x = snapToGrid(icon.position.x);
    const y = snapToGrid(icon.position.y);
    
    // All offsets are multiples of 8 to maintain grid alignment
    switch (side) {
        case 'top':
            return { x: x + SOCKET_OFFSET_HORIZONTAL_CENTER, y: y };
        case 'bottom':
            return { x: x + SOCKET_OFFSET_HORIZONTAL_CENTER, y: y + iconBottomOffset(icon) };
        case 'left':
            return { x: x, y: y + SOCKET_OFFSET_LEFT_RIGHT_Y };
        case 'right':
            return { x: x + ICON_SIZE, y: y + SOCKET_OFFSET_LEFT_RIGHT_Y };
        default:
            return { x: x + SOCKET_OFFSET_HORIZONTAL_CENTER, y: y + SOCKET_OFFSET_LEFT_RIGHT_Y };
    }
}

/**
 * Pick the socket index where the straight line between two icon centers
 * crosses the given side of an icon.
 *
 * uuBml convention: a connector line points AT THE MIDDLE OF THE ICON — the
 * line, extended, passes through the icon's center. For diagonal (direct)
 * lines that means the attachment point is the intersection of the
 * center-to-center segment with the icon side, NOT the middle socket of that
 * side. Sockets are spread along each side precisely so this crossing point
 * can be honored.
 *
 * @param {Object} icon - Icon whose side is being attached
 * @param {string} side - 'top', 'right', 'bottom', 'left'
 * @param {Object} ownCenter - This icon's visual center {x, y}
 * @param {Object} otherCenter - The other icon's visual center {x, y}
 * @returns {number} Socket index on that side (clamped to valid range)
 */
function getCenterAimedSocketIndex(icon, side, ownCenter, otherCenter) {
    const ix = snapToGrid(icon.position.x);
    const iy = snapToGrid(icon.position.y);
    const dx = otherCenter.x - ownCenter.x;
    const dy = otherCenter.y - ownCenter.y;

    if (side === 'top' || side === 'bottom') {
        const edgeY = side === 'top' ? iy : iy + iconBottomOffset(icon);
        if (dy === 0) return 4;
        const t = (edgeY - ownCenter.y) / dy;
        const xCross = ownCenter.x + t * dx;
        // 9 sockets spaced 8px across the 64px side
        return Math.max(0, Math.min(8, Math.round((xCross - ix) / 8)));
    }
    const edgeX = side === 'left' ? ix : ix + ICON_SIZE;
    if (dx === 0) return 3;
    const t = (edgeX - ownCenter.x) / dx;
    const yCross = ownCenter.y + t * dy;
    // 8 sockets at y+8 … y+64 in 8px steps (middle index 3 = y+32)
    return Math.max(0, Math.min(7, Math.round((yCross - iy - 8) / 8)));
}

/**
 * Get the correct socket index for a given side (0-based)
 * Uses middle socket for centered connections
 * - Top/bottom have 9 sockets: middle is index 4
 * - Left/right have 8 sockets: middle is index 3 or 4
 *
 * @param {string} side - 'top', 'right', 'bottom', 'left'
 * @returns {number} Socket index (0-based)
 */
function getSocketIndex(side) {
    // top/bottom (9 sockets at x…x+64): middle is index 4 (= x+32)
    // left/right (8 sockets at y+8…y+64): middle is index 3 (= y+32)
    if (side === 'left' || side === 'right') {
        return 3;
    }
    return 4;
}

/**
 * Determine the best connection sides and create routing between two icons.
 * 
 * Routing modes:
 * - Orthogonal (default): All segments are strictly horizontal or vertical.
 *   Breakpoints form L-shaped or S-shaped routes. Routes around obstacles.
 * - Diagonal (opt-in via `diagonal: true`): Direct straight line from socket to socket.
 *   No breakpoints. This is standard in official uuBml component hierarchy diagrams
 *   where children connect from their top-center to the parent's bottom-center.
 * 
 * @param {Object} fromIcon - Source icon element
 * @param {Object} toIcon - Target icon element
 * @param {Array<Object>} allIcons - All icons for collision detection (optional, orthogonal only)
 * @param {Object} routingOptions - Routing options
 * @param {boolean} routingOptions.diagonal - Use direct diagonal line (no breakpoints)
 * @returns {Object} Connection info with sockets, positions, and breakpoints
 */
function determineConnectionPoints(fromIcon, toIcon, allIcons = [], routingOptions = {}) {
    // Ensure icon positions are grid-aligned
    const fx = snapToGrid(fromIcon.position.x) + 32; // Icon center X
    const fy = snapToGrid(fromIcon.position.y) + 32; // Icon center Y
    const tx = snapToGrid(toIcon.position.x) + 32;
    const ty = snapToGrid(toIcon.position.y) + 32;

    const dx = tx - fx;
    const dy = ty - fy;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    let fromSide, toSide;

    // Allow forced sides (e.g., fromSide:'right', toSide:'right' for C-shaped feedback loops)
    if (routingOptions.fromSide && routingOptions.toSide) {
        fromSide = routingOptions.fromSide;
        toSide = routingOptions.toSide;
    } else {
        // Determine optimal connection sides based on relative positions.
        // VERTICAL BIAS: For near-diagonal connections (angle > ~33° from horizontal),
        // prefer vertical routing. Vertical-first routes are cleaner because their
        // horizontal breakpoint segments land between rows (empty space), whereas
        // horizontal-first routes create S-shapes that cut through occupied icon rows.
        // Threshold: use vertical when absDy >= 0.65 * absDx (angle >= ~33°).
        const VERTICAL_BIAS = 0.65;
        
        if (absDx === 0) {
            if (dy > 0) { fromSide = 'bottom'; toSide = 'top'; }
            else { fromSide = 'top'; toSide = 'bottom'; }
        } else if (absDy === 0) {
            if (dx > 0) { fromSide = 'right'; toSide = 'left'; }
            else { fromSide = 'left'; toSide = 'right'; }
        } else if (absDy >= absDx * VERTICAL_BIAS) {
            if (dy > 0) { fromSide = 'bottom'; toSide = 'top'; }
            else { fromSide = 'top'; toSide = 'bottom'; }
        } else {
            if (dx > 0) { fromSide = 'right'; toSide = 'left'; }
            else { fromSide = 'left'; toSide = 'right'; }
        }
    }

    // Socket indices: the FROM side spreads to a free socket when several lines
    // leave the same side (stepping toward the target direction); the TO side
    // always keeps the middle socket so arrows converge on the icon center.
    const preferredFromIndex = getSocketIndex(fromSide);
    const preferredToIndex = getSocketIndex(toSide);
    const fromSpreadDirection = (fromSide === 'top' || fromSide === 'bottom') ? Math.sign(dx) : Math.sign(dy);
    const fromSocketIndex = getAvailableSocketIndex(fromIcon, fromSide, preferredFromIndex, { spread: true, direction: fromSpreadDirection });
    const toSocketIndex = getAvailableSocketIndex(toIcon, toSide, preferredToIndex);

    // Get socket positions with specific index
    const fromPos = getSocketPositionAtIndex(fromIcon, fromSide, fromSocketIndex);
    const toPos = getSocketPositionAtIndex(toIcon, toSide, toSocketIndex);

    // Diagonal mode: direct line with no breakpoints (standard for component hierarchies).
    // The line must point AT THE MIDDLE OF THE ICON: attach where the center-to-center
    // segment crosses each icon's side, not at the side's middle socket.
    if (routingOptions.diagonal) {
        const sideToList = {
            top: 'topPointList',
            right: 'rightPointList',
            bottom: 'bottomPointList',
            left: 'leftPointList'
        };
        const fromCenter = { x: snapToGrid(fromIcon.position.x) + 32, y: snapToGrid(fromIcon.position.y) + 32 };
        const toCenter = { x: snapToGrid(toIcon.position.x) + 32, y: snapToGrid(toIcon.position.y) + 32 };
        const aimedFromIndex = getCenterAimedSocketIndex(fromIcon, fromSide, fromCenter, toCenter);
        const aimedToIndex = getCenterAimedSocketIndex(toIcon, toSide, toCenter, fromCenter);
        return {
            fromSocket: fromIcon[sideToList[fromSide]][aimedFromIndex],
            toSocket: toIcon[sideToList[toSide]][aimedToIndex],
            fromSide,
            toSide,
            fromSocketIndex: aimedFromIndex,
            toSocketIndex: aimedToIndex,
            fromPosition: getSocketPositionAtIndex(fromIcon, fromSide, aimedFromIndex),
            toPosition: getSocketPositionAtIndex(toIcon, toSide, aimedToIndex),
            middlePoints: []
        };
    }

    // Orthogonal mode: breakpoints for strict horizontal/vertical routing
    let middlePoints = [];

    const isHorizontalExit = (fromSide === 'right' || fromSide === 'left');
    const isVerticalExit = (fromSide === 'top' || fromSide === 'bottom');
    const isHorizontalEntry = (toSide === 'right' || toSide === 'left');
    const isVerticalEntry = (toSide === 'top' || toSide === 'bottom');

    // Same-side routing: C-shaped path that routes OUTSIDE both icons.
    // Used for feedback loops (e.g., fromSide:'right', toSide:'right')
    const SAME_SIDE_OFFSET = 48; // Offset beyond the outermost socket
    
    if (fromSide === toSide) {
        // Same-side: route out, across, and back in
        if (fromSide === 'right') {
            const routeX = snapToGrid(Math.max(fromPos.x, toPos.x) + SAME_SIDE_OFFSET);
            middlePoints = [
                { x: routeX, y: fromPos.y },
                { x: routeX, y: toPos.y }
            ];
        } else if (fromSide === 'left') {
            const routeX = snapToGrid(Math.min(fromPos.x, toPos.x) - SAME_SIDE_OFFSET);
            middlePoints = [
                { x: routeX, y: fromPos.y },
                { x: routeX, y: toPos.y }
            ];
        } else if (fromSide === 'bottom') {
            const routeY = snapToGrid(Math.max(fromPos.y, toPos.y) + SAME_SIDE_OFFSET);
            middlePoints = [
                { x: fromPos.x, y: routeY },
                { x: toPos.x, y: routeY }
            ];
        } else if (fromSide === 'top') {
            const routeY = snapToGrid(Math.min(fromPos.y, toPos.y) - SAME_SIDE_OFFSET);
            middlePoints = [
                { x: fromPos.x, y: routeY },
                { x: toPos.x, y: routeY }
            ];
        }

    } else if (isHorizontalExit && isHorizontalEntry) {
        // H -> H (opposing): S-shaped route (H -> V -> H)
        if (fromPos.y !== toPos.y) {
            const midX = snapToGrid((fromPos.x + toPos.x) / 2);
            middlePoints = [
                { x: midX, y: fromPos.y },
                { x: midX, y: toPos.y }
            ];
        }
        
    } else if (isVerticalExit && isVerticalEntry) {
        // V -> V (opposing): S-shaped route (V -> H -> V)
        if (fromPos.x !== toPos.x) {
            const midY = snapToGrid((fromPos.y + toPos.y) / 2);
            middlePoints = [
                { x: fromPos.x, y: midY },
                { x: toPos.x, y: midY }
            ];
        }
        
    } else if (isHorizontalExit && isVerticalEntry) {
        // H -> V: L-shaped route
        middlePoints = [
            { x: toPos.x, y: fromPos.y }
        ];
        
    } else if (isVerticalExit && isHorizontalEntry) {
        // V -> H: L-shaped route
        middlePoints = [
            { x: fromPos.x, y: toPos.y }
        ];
    }

    // Ensure all breakpoints are strictly grid-aligned
    middlePoints = middlePoints.map(p => ({
        x: snapToGrid(p.x),
        y: snapToGrid(p.y)
    }));

    // Check for collisions with other icons and adjust route if needed
    if (allIcons.length > 0) {
        const excludeIds = new Set([fromIcon.id, toIcon.id]);
        const fullPath = [fromPos, ...middlePoints, toPos];
        
        let collision = findPathCollision(fullPath, allIcons, excludeIds);
        let attempts = 0;
        const maxAttempts = 5; // Prevent infinite loops
        
        while (collision && attempts < maxAttempts) {
            // Route around the obstacle
            const adjustedMiddlePoints = routeAroundObstacle(
                fromPos, toPos, collision, fromSide, toSide
            );
            
            if (adjustedMiddlePoints.length > 0) {
                middlePoints = adjustedMiddlePoints;
            }
            
            // Check if new route still has collisions
            const newPath = [fromPos, ...middlePoints, toPos];
            collision = findPathCollision(newPath, allIcons, excludeIds);
            attempts++;
        }
    }

    // Get socket IDs from the point lists
    const sideToList = {
        top: 'topPointList',
        right: 'rightPointList',
        bottom: 'bottomPointList',
        left: 'leftPointList'
    };

    const fromSocket = fromIcon[sideToList[fromSide]][fromSocketIndex];
    const toSocket = toIcon[sideToList[toSide]][toSocketIndex];

    return {
        fromSocket,
        toSocket,
        fromSide,
        toSide,
        fromSocketIndex,
        toSocketIndex,
        fromPosition: fromPos,
        toPosition: toPos,
        middlePoints
    };
}

/**
 * Create a Connector between two icons.
 * All positions are guaranteed to be on the 8-pixel grid.
 * 
 * Routing:
 * - Default (orthogonal): strict horizontal/vertical segments with collision-aware routing.
 * - `diagonal: true`: direct straight line (no breakpoints). Standard for component
 *   hierarchy diagrams where children connect to parent with straight lines.
 * 
 * Connection Types (use `preset` for common patterns):
 * - 'arrow': Standard arrow (→) - default
 * - 'association': Parent-child with multiplicity (◇—1)
 * - 'skip': Dashed association for indirect relationships
 * - 'aggregation': Has-a relationship (hollow diamond)
 * - 'composition': Owns relationship (filled diamond)
 * - 'inheritance': Extends/implements (triangle)
 * - 'optional': Dashed arrow for optional paths
 * - 'reference': Dotted line for weak references
 * - 'line': Plain line without arrows
 * 
 * @param {Object} fromIcon - Source icon element
 * @param {Object} toIcon - Target icon element
 * @param {Object} options - Connector options
 * @param {string} options.preset - Connection preset name (see CONNECTION_PRESETS)
 * @param {string} options.label - Text label to display on the connector
 * @param {number} options.labelPosition - Position of label along connector (1, 2, 3, etc.)
 * @param {string} options.lineStyle - Line style: 'solid', 'dashed', 'dotted'
 * @param {string} options.relationType - Relation type: 'general', 'association1', etc.
 * @param {string|null} options.startPointer - Start point decoration: null, 'one', 'general', etc.
 * @param {string|null} options.endPointer - End point decoration: null, 'general', 'association', etc.
 * @param {boolean} options.diagonal - Use direct diagonal line instead of orthogonal routing
 * @param {Array<Object>} options.allIcons - All icons for collision detection (orthogonal only)
 * @returns {Object} Connector element
 */
function createConnector(fromIcon, toIcon, options = {}) {
    const {
        id = generateId('conn'),
        importance = 'normal',
        preset,
        lineStyle: explicitLineStyle,
        relationType: explicitRelationType,
        startPointer: explicitStartPointer,
        endPointer: explicitEndPointer,
        label = null,
        labelPosition = null,
        diagonal = false,
        allIcons = [],
        fromSide: forcedFromSide,
        toSide: forcedToSide
    } = options;

    // Apply preset if specified, then allow explicit overrides.
    // Structural relationType without preset: use pointer defaults matching UuBml conventions.
    // Convention: connect(child/part, parent/owner) — symbol at endPoint (parent), multiplicity at startPoint.
    // "*1" variants: startPointer='one'; "*N" variants: startPointer=null (N rendered by relationType).
    const STRUCTURAL_POINTER_DEFAULTS = {
        composition1:  { lineStyle: 'solid', startPointer: 'one', endPointer: 'composition' },
        compositionN:  { lineStyle: 'solid', startPointer: null, endPointer: 'composition' },
        aggregation1:  { lineStyle: 'solid', startPointer: 'one', endPointer: 'aggregation' },
        aggregationN:  { lineStyle: 'solid', startPointer: null, endPointer: 'aggregation' },
        association1:  { lineStyle: 'solid', startPointer: 'one', endPointer: 'association' },
        associationN:  { lineStyle: 'solid', startPointer: null, endPointer: 'association' },
        inheritance:   { lineStyle: 'solid', startPointer: null, endPointer: 'inheritance' }
    };
    const presetConfig = preset && CONNECTION_PRESETS[preset]
        ? CONNECTION_PRESETS[preset]
        : (explicitRelationType && STRUCTURAL_POINTER_DEFAULTS[explicitRelationType]
            ? STRUCTURAL_POINTER_DEFAULTS[explicitRelationType]
            : CONNECTION_PRESETS.arrow);
    
    const lineStyle = explicitLineStyle !== undefined ? explicitLineStyle : presetConfig.lineStyle;
    const relationType = explicitRelationType !== undefined ? explicitRelationType : presetConfig.relationType;
    const startPointer = explicitStartPointer !== undefined ? explicitStartPointer : presetConfig.startPointer;
    const endPointer = explicitEndPointer !== undefined ? explicitEndPointer : presetConfig.endPointer;

    const conn = determineConnectionPoints(fromIcon, toIcon, allIcons, { diagonal, fromSide: forcedFromSide, toSide: forcedToSide });
    const plugA = `${id}_pa`;
    const plugB = `${id}_pb`;

    // Ensure all positions are grid-aligned (defensive - should already be aligned)
    const fromPosition = {
        x: snapToGrid(conn.fromPosition.x),
        y: snapToGrid(conn.fromPosition.y)
    };
    const toPosition = {
        x: snapToGrid(conn.toPosition.x),
        y: snapToGrid(conn.toPosition.y)
    };

    // Create socket map for middle points (breakpoints) using hex IDs
    // All breakpoints must be grid-aligned
    const socketMap = {};
    const middlePointList = [];
    
    conn.middlePoints.forEach((point, index) => {
        const socketId = generateHexId();
        const snappedPoint = {
            x: snapToGrid(point.x),
            y: snapToGrid(point.y)
        };
        socketMap[socketId] = {
            id: socketId,
            position: snappedPoint,
            plugList: []
        };
        middlePointList.push(socketId);
    });

    // Update pluggedSocketsMap on icons (optional - for tracking)
    if (!fromIcon.pluggedSocketsMap[conn.fromSocket]) {
        fromIcon.pluggedSocketsMap[conn.fromSocket] = [];
    }
    fromIcon.pluggedSocketsMap[conn.fromSocket].push({ elementId: id, plugId: plugA });

    if (!toIcon.pluggedSocketsMap[conn.toSocket]) {
        toIcon.pluggedSocketsMap[conn.toSocket] = [];
    }
    toIcon.pluggedSocketsMap[conn.toSocket].push({ elementId: id, plugId: plugB });

    return {
        id,
        elementType: 'Connector',
        searchKey: '',
        plugMap: {
            [plugA]: {
                id: plugA,
                position: fromPosition,  // Use grid-snapped position
                elementId: fromIcon.id,
                socketId: conn.fromSocket
            },
            [plugB]: {
                id: plugB,
                position: toPosition,  // Use grid-snapped position
                elementId: toIcon.id,
                socketId: conn.toSocket
            }
        },
        socketMap,
        middlePointList,
        importance,
        lineStyle,
        relationType,
        startPoint: { pointType: 'Plug', id: plugA, pointer: startPointer },
        endPoint: { pointType: 'Plug', id: plugB, pointer: endPointer },
        label,
        // labelPosition is a 1-based SEGMENT index into [start, ...breakpoints, end]
        // (official semantics; it is NOT a start/middle/end enum). A label with
        // labelPosition null OR 0 CRASHES the uuBmlDraw renderer when the connector
        // has breakpoints (pointList[-1]) — verified by render bisection and the ISO
        // source. Labeled lines therefore always get the middle segment, and explicit
        // values are clamped into the valid 1..segments range.
        labelPosition: label != null
            ? Math.min(Math.max(1, labelPosition == null ? Math.ceil((middlePointList.length + 1) / 2) : labelPosition), middlePointList.length + 1)
            : labelPosition
    };
}

/**
 * Create a MultiConnector for fan-out/fan-in patterns (one source to multiple targets)
 * 
 * MultiConnector creates a branching connection from one icon to multiple icons.
 * The connector uses an anchor point where the lines branch.
 * 
 * Direction determines the primary axis:
 * - 'vertical': Source above/below targets, lines branch horizontally
 * - 'horizontal': Source left/right of targets, lines branch vertically
 * 
 * Connection Types (use `preset` for common patterns):
 * - 'arrow': Standard arrows to all targets
 * - 'association': Parent-child with multiplicity (for component hierarchies)
 * - 'skip': Dashed association for indirect relationships
 * 
 * @param {Object} fromIcon - Source icon element
 * @param {Array<Object>} toIcons - Target icon elements
 * @param {Object} options - MultiConnector options
 * @param {string} options.preset - Connection preset name (see CONNECTION_PRESETS)
 * @param {string} options.direction - 'vertical' or 'horizontal' (default: auto-detected)
 * @param {boolean} options.inverted - Reverse arrow direction (default: false)
 * @param {boolean} options.bidirectional - Arrows on both ends (default: false)
 * @param {string} options.lineStyle - Line style: 'solid', 'dashed', 'dotted'
 * @param {string} options.relationType - Relation type: 'general', 'association1', etc.
 * @param {string|null} options.startPointer - Start point decoration
 * @param {string|null} options.endPointer - End point decoration (applied to all endpoints)
 * @returns {Object} MultiConnector element
 */
function createMultiConnector(fromIcon, toIcons, options = {}) {
    const {
        id = generateId('mconn'),
        importance = 'normal',
        preset,
        lineStyle: explicitLineStyle,
        relationType: explicitRelationType,
        startPointer: explicitStartPointer,
        endPointer: explicitEndPointer,
        direction: explicitDirection,
        inverted = false,
        bidirectional = false,
        labels = []
    } = options;

    // Official branch limits (ISO schema/multi-connector.js): 2..16 endpoints.
    if (!Array.isArray(toIcons) || toIcons.length < 2) {
        throw new Error('MultiConnector needs at least 2 targets — use connect() for a single line.');
    }
    if (toIcons.length > 16) {
        throw new Error(`MultiConnector supports at most 16 branches (got ${toIcons.length}) — split into several fans.`);
    }

    // Apply preset if specified, then allow explicit overrides.
    // Structural relationType without preset: use pointer defaults matching UuBml conventions.
    const STRUCTURAL_POINTER_DEFAULTS = {
        composition1:  { lineStyle: 'solid', startPointer: 'one', endPointer: 'composition' },
        compositionN:  { lineStyle: 'solid', startPointer: null, endPointer: 'composition' },
        aggregation1:  { lineStyle: 'solid', startPointer: 'one', endPointer: 'aggregation' },
        aggregationN:  { lineStyle: 'solid', startPointer: null, endPointer: 'aggregation' },
        association1:  { lineStyle: 'solid', startPointer: 'one', endPointer: 'association' },
        associationN:  { lineStyle: 'solid', startPointer: null, endPointer: 'association' },
        inheritance:   { lineStyle: 'solid', startPointer: null, endPointer: 'inheritance' }
    };
    const presetConfig = preset && CONNECTION_PRESETS[preset]
        ? CONNECTION_PRESETS[preset]
        : (explicitRelationType && STRUCTURAL_POINTER_DEFAULTS[explicitRelationType]
            ? STRUCTURAL_POINTER_DEFAULTS[explicitRelationType]
            : CONNECTION_PRESETS.arrow);
    
    const lineStyle = explicitLineStyle !== undefined ? explicitLineStyle : presetConfig.lineStyle;
    const relationType = explicitRelationType !== undefined ? explicitRelationType : presetConfig.relationType;
    const startPointer = explicitStartPointer !== undefined ? explicitStartPointer : presetConfig.startPointer;
    const endPointer = explicitEndPointer !== undefined ? explicitEndPointer : presetConfig.endPointer;

    // Calculate positions for auto-detecting direction
    const fromX = snapToGrid(fromIcon.position.x) + 32; // Icon center
    const fromY = snapToGrid(fromIcon.position.y) + 32;
    const avgTargetX = toIcons.reduce((sum, icon) => sum + snapToGrid(icon.position.x) + 32, 0) / toIcons.length;
    const avgTargetY = toIcons.reduce((sum, icon) => sum + snapToGrid(icon.position.y) + 32, 0) / toIcons.length;
    
    const dx = avgTargetX - fromX;
    const dy = avgTargetY - fromY;
    
    // Auto-detect direction based on relative positions.
    // Vertical bias: prefer vertical when angle >= ~33° from horizontal (same
    // threshold as single-connector routing in determineConnectionPoints).
    // 'vertical' = source above/below targets (branching on horizontal axis)
    // 'horizontal' = source left/right of targets (branching on vertical axis)
    const VERTICAL_BIAS = 0.65;
    const direction = explicitDirection || (Math.abs(dy) >= Math.abs(dx) * VERTICAL_BIAS ? 'vertical' : 'horizontal');
    
    // Determine connection sides based on direction and positions
    let fromSide, toSide;
    if (direction === 'vertical') {
        fromSide = dy > 0 ? 'bottom' : 'top';
        toSide = dy > 0 ? 'top' : 'bottom';
    } else {
        fromSide = dx > 0 ? 'right' : 'left';
        toSide = dx > 0 ? 'left' : 'right';
    }

    // Get socket list name for the side
    const sideToList = {
        top: 'topPointList',
        right: 'rightPointList',
        bottom: 'bottomPointList',
        left: 'leftPointList'
    };

    // Get source socket (use middle socket)
    const fromSocketIndex = getSocketIndex(fromSide);
    const fromSocketId = fromIcon[sideToList[fromSide]][fromSocketIndex];
    const fromPos = getSocketPositionAtIndex(fromIcon, fromSide, fromSocketIndex);
    const startPlugId = generateHexId();

    // Snap source position to grid
    const snappedFromPos = {
        x: snapToGrid(fromPos.x),
        y: snapToGrid(fromPos.y)
    };

    // Create plug for source icon
    const plugMap = {
        [startPlugId]: {
            id: startPlugId,
            position: snappedFromPos,
            elementId: fromIcon.id,
            socketId: fromSocketId
        }
    };

    // Update source icon's pluggedSocketsMap
    if (!fromIcon.pluggedSocketsMap[fromSocketId]) {
        fromIcon.pluggedSocketsMap[fromSocketId] = [];
    }
    fromIcon.pluggedSocketsMap[fromSocketId].push({ elementId: id, plugId: startPlugId });

    // Create plugs for all target icons
    const endPointList = toIcons.map((toIcon, index) => {
        // Socket selection strategy:
        // - If this is the ONLY connector on this side → use CENTER socket
        // - If the icon ALREADY has connectors on this side → push to the EDGE
        //   toward the hub icon, maximizing gap between sockets.
        //   (First connector gets center; second gets pushed to the edge on the hub side)
        const sidePointList = toIcon[sideToList[toSide]];
        const pluggedMap = toIcon.pluggedSocketsMap || {};
        const hasExistingOnSide = sidePointList.some(socketId =>
            pluggedMap[socketId] && pluggedMap[socketId].length > 0
        );
        
        let preferredSocketIndex;
        if (hasExistingOnSide) {
            // Another line already uses this side: sit ONE socket (8px) off
            // center toward the hub — edge placement looks detached from the
            // icon. When both lines belong to multiconnectors, the builder's
            // balanceMultiConnectorPlugs() post-pass re-seats them
            // symmetrically around the center (mid-1 / mid+1).
            const hubCenterX = snapToGrid(fromIcon.position.x) + 32;
            const hubCenterY = snapToGrid(fromIcon.position.y) + 32;
            const toIconCenterX = snapToGrid(toIcon.position.x) + 32;
            const toIconCenterY = snapToGrid(toIcon.position.y) + 32;
            const mid = getSocketIndex(toSide);

            if (direction === 'vertical') {
                const dx = hubCenterX - toIconCenterX;
                preferredSocketIndex = mid + (dx >= 0 ? 1 : -1);
            } else {
                const dy = hubCenterY - toIconCenterY;
                preferredSocketIndex = mid + (dy >= 0 ? 1 : -1);
            }
        } else {
            // Single connector on this side: use center socket
            preferredSocketIndex = getSocketIndex(toSide);
        }
        
        const toSocketIndex = getAvailableSocketIndex(toIcon, toSide, preferredSocketIndex);
        const toSocketId = toIcon[sideToList[toSide]][toSocketIndex];
        const toPos = getSocketPositionAtIndex(toIcon, toSide, toSocketIndex);
        const plugId = generateHexId();
        
        // Snap target position to grid
        const snappedToPos = {
            x: snapToGrid(toPos.x),
            y: snapToGrid(toPos.y)
        };
        
        plugMap[plugId] = {
            id: plugId,
            position: snappedToPos,
            elementId: toIcon.id,
            socketId: toSocketId
        };

        // Update target icon's pluggedSocketsMap
        if (!toIcon.pluggedSocketsMap[toSocketId]) {
            toIcon.pluggedSocketsMap[toSocketId] = [];
        }
        toIcon.pluggedSocketsMap[toSocketId].push({ elementId: id, plugId: plugId });

        return {
            pointType: 'Plug',
            id: plugId,
            label: labels[index] || '',
            // Official pointer assignment (ISO setRelationType): bidirectional puts
            // the end-pointer (arrow) on BOTH ends; inverted swaps the two.
            pointer: (bidirectional || !inverted) ? endPointer : startPointer
        };
    });

    // Calculate anchor position (branching point)
    // For vertical: anchor is between source Y and closest target Y, at midpoint X of targets
    // For horizontal: anchor is between source X and closest target X, at midpoint Y of targets
    const anchorId = generateHexId();
    let anchorX, anchorY;

    if (direction === 'vertical') {
        // Vertical: branch point between source and targets on Y axis
        const targetYs = toIcons.map(i => snapToGrid(i.position.y) + (toSide === 'top' ? 0 : iconBottomOffset(i)));
        const closestTargetY = dy > 0 ? Math.min(...targetYs) : Math.max(...targetYs);
        anchorY = snapToGrid((snappedFromPos.y + closestTargetY) / 2);
        // X position at midpoint of target range
        const targetXs = toIcons.map(i => snapToGrid(i.position.x) + 32);
        anchorX = snapToGrid((Math.min(...targetXs) + Math.max(...targetXs)) / 2);
    } else {
        // Horizontal: branch point between source and targets on X axis
        const targetXs = toIcons.map(i => snapToGrid(i.position.x) + (toSide === 'left' ? 0 : 64));
        const closestTargetX = dx > 0 ? Math.min(...targetXs) : Math.max(...targetXs);
        anchorX = snapToGrid((snappedFromPos.x + closestTargetX) / 2);
        // Y position at midpoint of target range
        const targetYs = toIcons.map(i => snapToGrid(i.position.y) + 40);
        anchorY = snapToGrid((Math.min(...targetYs) + Math.max(...targetYs)) / 2);
    }

    return {
        id,
        elementType: 'MultiConnector',
        plugMap,
        socketMap: {},
        anchorMap: {
            [anchorId]: {
                id: anchorId,
                positionOnMultiConnector: direction,
                position: { x: anchorX, y: anchorY }
            }
        },
        importance,
        direction,
        bidirectional,
        inverted,
        lineStyle,
        searchKey: '',
        relationType,
        startPoint: {
            pointType: 'Plug',
            id: startPlugId,
            pointer: (bidirectional || inverted) ? endPointer : startPointer
        },
        endPointList
    };
}

/**
 * Connect icons in a chain (A → B → C → ...)
 * @param {Array<Object>} icons - Array of icon elements
 * @param {Object} options - Connector options
 * @returns {Array<Object>} Array of connector elements
 */
function connectChain(icons, options = {}) {
    const connectors = [];
    for (let i = 0; i < icons.length - 1; i++) {
        connectors.push(createConnector(icons[i], icons[i + 1], options));
    }
    return connectors;
}

/**
 * Connect icons in a cycle (A → B → C → ... → A)
 * @param {Array<Object>} icons - Array of icon elements
 * @param {Object} options - Connector options
 * @returns {Array<Object>} Array of connector elements
 */
function connectCycle(icons, options = {}) {
    const connectors = connectChain(icons, options);
    // Connect last to first
    connectors.push(createConnector(icons[icons.length - 1], icons[0], options));
    return connectors;
}

/**
 * Connect one icon to multiple icons (fan-out) using individual connectors
 * @param {Object} fromIcon - Source icon
 * @param {Array<Object>} toIcons - Target icons
 * @param {Object} options - Connector options
 * @returns {Array<Object>} Array of connector elements
 */
function connectFanOut(fromIcon, toIcons, options = {}) {
    return toIcons.map(toIcon => createConnector(fromIcon, toIcon, options));
}

/**
 * Connect one icon to multiple icons (fan-out) using MultiConnector
 * Creates cleaner one-to-many connections with a single branching element
 * @param {Object} fromIcon - Source icon
 * @param {Array<Object>} toIcons - Target icons
 * @param {Object} options - MultiConnector options
 * @returns {Object} MultiConnector element
 */
function connectFanOutMulti(fromIcon, toIcons, options = {}) {
    return createMultiConnector(fromIcon, toIcons, options);
}

/**
 * Connect multiple icons to one icon (fan-in) using MultiConnector
 * Creates a many-to-one connection with inverted arrow direction
 * @param {Array<Object>} fromIcons - Source icons
 * @param {Object} toIcon - Target icon
 * @param {Object} options - MultiConnector options
 * @returns {Object} MultiConnector element
 */
function connectFanInMulti(fromIcons, toIcon, options = {}) {
    // For fan-in, we create the MultiConnector from target to sources with inverted=true
    return createMultiConnector(toIcon, fromIcons, { ...options, inverted: true });
}

// ============================================================================
// Content Bounds and Auto-Fit Helpers
// ============================================================================

/**
 * Create an empty bounds structure.
 * @returns {Object} Bounds object
 */
function createEmptyBounds() {
    return {
        minX: Number.POSITIVE_INFINITY,
        minY: Number.POSITIVE_INFINITY,
        maxX: Number.NEGATIVE_INFINITY,
        maxY: Number.NEGATIVE_INFINITY
    };
}

/**
 * Check if bounds contain any points.
 * @param {Object} bounds - Bounds object
 * @returns {boolean} True if bounds are valid
 */
function hasValidBounds(bounds) {
    return Number.isFinite(bounds.minX) &&
        Number.isFinite(bounds.minY) &&
        Number.isFinite(bounds.maxX) &&
        Number.isFinite(bounds.maxY);
}

/**
 * Expand bounds with a point.
 * @param {Object} bounds - Bounds object
 * @param {number} x - X coordinate
 * @param {number} y - Y coordinate
 */
function addPointToBounds(bounds, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.maxY = Math.max(bounds.maxY, y);
}

/**
 * Expand bounds with a rectangle.
 * @param {Object} bounds - Bounds object
 * @param {number} x - Left coordinate
 * @param {number} y - Top coordinate
 * @param {number} width - Width
 * @param {number} height - Height
 */
function addRectToBounds(bounds, x, y, width, height) {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    addPointToBounds(bounds, x, y);
    addPointToBounds(bounds, x + width, y + height);
}

/**
 * Recursively collect all coordinate-like points (objects with numeric x/y).
 * @param {*} value - Any value
 * @param {Object} bounds - Bounds accumulator
 */
function collectCoordinatePoints(value, bounds) {
    if (!value) return;

    if (Array.isArray(value)) {
        value.forEach((entry) => collectCoordinatePoints(entry, bounds));
        return;
    }

    if (typeof value !== "object") return;

    if (typeof value.x === "number" && typeof value.y === "number") {
        addPointToBounds(bounds, value.x, value.y);
    }

    Object.values(value).forEach((entry) => collectCoordinatePoints(entry, bounds));
}

/**
 * Add a single diagram element bounds into the accumulator.
 * @param {Object} element - Diagram element
 * @param {Object} bounds - Bounds accumulator
 */
function collectElementBounds(element, bounds) {
    if (!element || typeof element !== "object") return;

    // Include all explicit point coordinates (plugs, sockets, anchors, pointers).
    collectCoordinatePoints(element, bounds);

    // Include element rectangular extents where available.
    if (element.position && element.size) {
        addRectToBounds(
            bounds,
            element.position.x,
            element.position.y,
            element.size.width,
            element.size.height
        );
    }

    if (element.elementType === "Icon" && element.position) {
        const x = element.position.x;
        const y = element.position.y;
        const textWidth = Number.isFinite(element.textWidth) ? element.textWidth : 128;

        // Icon shape + caption + bottom-socket area (64 + 16px per caption line).
        addRectToBounds(bounds, x, y, ICON_SIZE, iconBottomOffset(element) + 16);

        // Caption spans textWidth centered under the icon.
        const labelX = x + SOCKET_OFFSET_HORIZONTAL_CENTER - textWidth / 2;
        addRectToBounds(bounds, labelX, y + ICON_SIZE, textWidth, iconCaptionLines(element) * CAPTION_LINE_PX + 16);
    }

    if (element.elementType === "Block" && element.position && element.size) {
        // Keep room for block caption and border stroke.
        addRectToBounds(
            bounds,
            element.position.x - 8,
            element.position.y - 24,
            element.size.width + 16,
            element.size.height + 32
        );
    }
}

/**
 * Calculate content bounds of all elements.
 * @param {Object<string, Object>} elementMap - Diagram element map
 * @param {Object} fallbackSize - Size used if no elements exist
 * @returns {Object} Bounds {minX, minY, maxX, maxY}
 */
function calculateContentBounds(elementMap, fallbackSize = { width: 2048, height: 2048 }) {
    const bounds = createEmptyBounds();

    Object.values(elementMap || {}).forEach((element) => collectElementBounds(element, bounds));

    if (!hasValidBounds(bounds)) {
        return {
            minX: 0,
            minY: 0,
            maxX: fallbackSize.width,
            maxY: fallbackSize.height
        };
    }

    return bounds;
}

/**
 * Shift all coordinate-like points in place.
 * @param {*} value - Any value
 * @param {number} dx - X offset
 * @param {number} dy - Y offset
 */
function shiftCoordinatesInPlace(value, dx, dy) {
    if (!value) return;

    if (Array.isArray(value)) {
        value.forEach((entry) => shiftCoordinatesInPlace(entry, dx, dy));
        return;
    }

    if (typeof value !== "object") return;

    if (typeof value.x === "number" && typeof value.y === "number") {
        value.x = snapToGrid(value.x + dx);
        value.y = snapToGrid(value.y + dy);
    }

    Object.values(value).forEach((entry) => shiftCoordinatesInPlace(entry, dx, dy));
}

/**
 * Create a fitted snapshot of elementMap and diagram size.
 * Crops excessive whitespace and keeps a consistent outer padding.
 *
 * @param {Object<string, Object>} elementMap - Original element map
 * @param {Object} currentSize - Current diagram size {width, height}
 * @param {Object} options - Fit options
 * @returns {Object} { elementMap, size }
 */
function fitDiagramContent(elementMap, currentSize, options = {}) {
    const {
        padding = 64,
        minWidth = 768,
        minHeight = 512,
        maxWidth = 2048,
        maxHeight = 2048
    } = options;

    const clonedElements = JSON.parse(JSON.stringify(elementMap || {}));
    const initialBounds = calculateContentBounds(clonedElements, currentSize);

    // Shift MUST be a multiple of the 64px icon grid, otherwise fitting knocks
    // every icon off the editor grid (icons at multiples of 64 stay on it only
    // when translated by multiples of 64). Padding may therefore vary by ±32px.
    const shiftX = snapToIconGrid(padding - initialBounds.minX);
    const shiftY = snapToIconGrid(padding - initialBounds.minY);

    Object.values(clonedElements).forEach((element) => {
        shiftCoordinatesInPlace(element, shiftX, shiftY);
    });

    const fittedBounds = calculateContentBounds(clonedElements, currentSize);
    const normalizedMinWidth = snapToGrid(minWidth);
    const normalizedMinHeight = snapToGrid(minHeight);
    const normalizedMaxWidth = Number.isFinite(maxWidth) ? snapToGrid(maxWidth) : Number.POSITIVE_INFINITY;
    const normalizedMaxHeight = Number.isFinite(maxHeight) ? snapToGrid(maxHeight) : Number.POSITIVE_INFINITY;

    let width = snapToGrid(fittedBounds.maxX + padding);
    let height = snapToGrid(fittedBounds.maxY + padding);

    width = Math.max(normalizedMinWidth, width);
    height = Math.max(normalizedMinHeight, height);
    width = Math.min(normalizedMaxWidth, width);
    height = Math.min(normalizedMaxHeight, height);

    return {
        elementMap: clonedElements,
        size: { width, height }
    };
}

// ============================================================================
// Semantic relation roles
// ============================================================================

/**
 * Role-key names the semantic relation helpers own. A key from this list that
 * does not belong to the call being made is a reversed or mixed-up relation, not
 * a connector option, so it throws instead of passing through to connect().
 */
const RELATION_ROLE_KEYS = ['whole', 'part', 'one', 'n', 'storing', 'target', 'parent', 'child',
    // plural roles, used by the fan helpers (composeMulti / aggregateMulti / inheritMulti / associateMulti)
    'parts', 'children', 'ns', 'ones'];

/**
 * A fan role must be a non-empty array of icons. One target is a plain
 * connector, not a rake — say so rather than building a one-branch
 * MultiConnector, which the editor rejects (2..16 branches).
 * @param {string} method - Calling method name, for the error message
 * @param {string} key - The plural role key being checked
 * @param {*} value - Whatever the caller passed for it
 * @returns {Array<Object>} The validated icon list
 */
function assertRoleList(method, key, value) {
    if (!Array.isArray(value) || value.length === 0) {
        throw new Error(`${method}() needs \`${key}\` to be a non-empty array of icons.`);
    }
    if (value.some((el) => el === undefined || el === null)) {
        throw new Error(`${method}() got an empty slot in \`${key}\` — every entry must be an icon element.`);
    }
    if (value.length === 1) {
        const single = { composeMulti: 'compose', aggregateMulti: 'aggregate', inheritMulti: 'inherit', associateMulti: 'associate' }[method];
        throw new Error(`${method}() got one icon in \`${key}\` — a fan needs 2 or more branches. `
            + `Use ${single}() for a single relation.`);
    }
    return value;
}

/** Positional names that mean the caller reached for connect()'s argument order. */
const POSITIONAL_ROLE_ALIASES = ['from', 'to', 'fromIcon', 'toIcon', 'source'];

/**
 * Render the accepted role key sets for an error message,
 * e.g. "{ one, n } or { storing, target }".
 * @param {Array<Array<string>>} roleSets - Accepted role key sets
 * @returns {string} Human-readable list of the accepted key sets
 */
function describeRoleSets(roleSets) {
    return roleSets.map(set => `{ ${set.join(', ')} }`).join(' or ');
}

/**
 * Validate one semantic relation call (aggregate/compose/associate/inherit) and
 * split its single options object into the named icons, the cardinality, and the
 * options that pass through to connect().
 *
 * Every failure throws. A relation stated backwards is geometrically perfect and
 * invisible to checkLayout(), so the call itself is the only place it can be
 * caught — silence here would ship a semantically wrong diagram.
 *
 * @param {string} method - Calling method name, used in the error messages
 * @param {Object} options - The single options object the caller passed
 * @param {Array<Array<string>>} roleSets - Accepted role key sets, in order
 * @param {boolean} allowCardinality - Whether `cardinality` is legal for this method
 * @param {string} hint - One line naming the end the marker lands on
 * @returns {{roles: Object, cardinality: string, rest: Object}} Roles, cardinality, pass-through options
 */
function resolveRelationRoles(method, options, roleSets, allowCardinality, hint) {
    const accepted = describeRoleSets(roleSets);
    const tail = `${hint} For a plain arrow use connect(from, to).`;
    if (options === null || typeof options !== 'object' || Array.isArray(options)) {
        throw new Error(`${method}() takes ONE options object with named roles — ${accepted}. `
            + `It is not positional. ${tail}`);
    }
    const given = Object.keys(options);
    const matched = roleSets.filter(set => set.some(key => key in options));
    if (matched.length !== 1) {
        throw new Error(`${method}() needs ${accepted} — got { ${given.join(', ')} }. ${tail}`);
    }
    const roleSet = matched[0];
    const foreign = given.filter(key => !roleSet.includes(key)
        && (RELATION_ROLE_KEYS.includes(key) || POSITIONAL_ROLE_ALIASES.includes(key)));
    if (foreign.length) {
        throw new Error(`${method}() does not take { ${foreign.join(', ')} } — it needs ${accepted}. ${tail}`);
    }
    const missing = roleSet.filter(key => options[key] === undefined || options[key] === null);
    if (missing.length) {
        throw new Error(`${method}() is missing { ${missing.join(', ')} } — it needs ${accepted}, `
            + `each one an icon element. ${tail}`);
    }
    if ('preset' in options) {
        throw new Error(`${method}() does not take a preset — every preset in CONNECTION_PRESETS pins the `
            + `relation to its "1" variant and would silently override the cardinality. `
            + `Drop preset, or call connect() directly.`);
    }
    if (!allowCardinality && 'cardinality' in options) {
        throw new Error(`${method}() does not take a cardinality — the role keys ${accepted} already say `
            + `which multiplicity is meant.`);
    }
    const { cardinality = '1:N', ...rest } = options;
    if (allowCardinality && cardinality !== '1:N' && cardinality !== '1:1') {
        throw new Error(`${method}() got cardinality "${cardinality}" — it accepts only '1:N' (the default) `
            + `or '1:1'.`);
    }
    const roles = {};
    for (const key of roleSet) {
        roles[key] = options[key];
        delete rest[key];
    }
    return { roles, cardinality, rest };
}

// ============================================================================
// Diagram Builder
// ============================================================================

/**
 * BML Diagram Builder class
 * Provides a fluent API for building diagrams
 */
class DiagramBuilder {
    constructor(options = {}) {
        if (options.resetIds) {
            resetIdCounter();
        }

        this.options = {
            id: options.id || generateId('diagram'),
            author: options.author || '15-0000-1',
            width: options.width || 2048,
            height: options.height || 2048,
            autoFit: options.autoFit || false,
            fitOptions: options.fitOptions ? { ...options.fitOptions } : {},
            name: options.name,
            desc: options.desc !== undefined ? options.desc : options.description,
            // Description is visible by default; pass false to hide it in presentation mode
            descriptionVisible: options.descriptionVisible !== undefined ? options.descriptionVisible : true
        };
        this.elements = {};
        this.zOrder = [];
    }

    /**
     * Set diagram name and/or description.
     * Best practice: always set a short `desc` saying what the diagram shows;
     * usually omit `name` (it renders as an extra section-like header).
     * @param {Object} info - { name?, desc?, descriptionVisible? }
     * @returns {DiagramBuilder} Builder instance
     */
    setInfo(info = {}) {
        if (info.name !== undefined) this.options.name = info.name;
        if (info.desc !== undefined) this.options.desc = info.desc;
        if (info.description !== undefined && info.desc === undefined) this.options.desc = info.description;
        if (info.descriptionVisible !== undefined) this.options.descriptionVisible = info.descriptionVisible;
        return this;
    }

    /**
     * Enable auto-fit mode with optional configuration.
     * @param {Object} options - Auto-fit options
     * @returns {DiagramBuilder} Builder instance
     */
    fitToContent(options = {}) {
        this.options.autoFit = true;
        this.options.fitOptions = { ...this.options.fitOptions, ...options };
        return this;
    }

    /**
     * Toggle auto-fit mode.
     * @param {boolean} enabled - Enable or disable auto-fit
     * @param {Object} options - Optional fit options to merge
     * @returns {DiagramBuilder} Builder instance
     */
    setAutoFit(enabled = true, options = {}) {
        this.options.autoFit = Boolean(enabled);
        if (options && typeof options === "object") {
            this.options.fitOptions = { ...this.options.fitOptions, ...options };
        }
        return this;
    }

    /**
     * Add an icon to the diagram.
     * If textWidth is not provided, it is auto-calculated from the text length.
     * @param {Object} config - Icon configuration
     * @returns {Object} The created icon element
     */
    addIcon(config) {
        // Auto-calculate textWidth from text if not explicitly provided
        if (config.text && config.textWidth === undefined) {
            config = { ...config, textWidth: textWidthForText(config.text) };
        }
        const icon = createIcon(config);
        this.elements[icon.id] = icon;
        this.zOrder.push(icon.id);
        return icon;
    }

    /**
     * Add a text label icon — a low-importance icon optimized for readable text.
     * Uses 'document' type by default (neutral rectangular shape, less visually noisy
     * than activityCondition diamonds). Auto-calculates textWidth.
     *
     * @param {Object} config - Label configuration
     * @param {string} config.text - Label text (required)
     * @param {Object} config.position - Position {x, y}
     * @param {string} [config.type='document'] - Icon type (document, activityCondition, etc.)
     * @param {string} [config.importance='low'] - Visual importance
     * @returns {Object} The created icon element
     */
    addLabel(config) {
        const {
            text,
            position,
            type = 'document',
            importance = 'low',
            ...rest
        } = config;
        return this.addIcon({
            text,
            position,
            type,
            importance,
            textWidth: textWidthForText(text),
            ...rest
        });
    }

    /**
     * Add a horizontal lane (swim lane) — a labeled block row containing icons.
     *
     * Creates a Block with a title, then centers the strategy icons horizontally
     * inside the block. Optionally adds a question label on the left and a
     * result label on the right.
     *
     * Icon centering: icons are distributed evenly across the block width,
     * with 2-column (256px) spacing between them, centered in the available space.
     *
     * @param {Object} config - Lane configuration
     * @param {string} config.title - Block title (e.g., "Level 1: Workspace Authorization")
     * @param {number} config.row - Grid row for the lane top edge (each row = 128px)
     * @param {string} [config.question] - Question label for the left side
     * @param {string} [config.result] - Result label for the right side
     * @param {Array<Object>} [config.items] - Icons to place inside the lane
     *   Each item: { text, type, importance } — positioned automatically
     * @param {Object} [config.blockOptions] - Extra block options (width, height, x, importance)
     * @returns {Object} { block, questionLabel, resultLabel, icons: [...] }
     */
    addLane(config) {
        const {
            title,
            row,
            question,
            result,
            items = [],
            blockOptions = {}
        } = config;

        const laneY = row * STANDARD_SPACING;
        const blockHeight = blockOptions.height || 192;
        const blockWidth = blockOptions.width || 1400;
        const blockX = blockOptions.x || 80;
        const iconSpacing = blockOptions.iconSpacing || (STANDARD_SPACING * 2); // 256px between icons

        // Create the block
        const block = this.addBlock({
            position: { x: blockX, y: laneY },
            size: { width: blockWidth, height: blockHeight },
            text: `<uu5string/>${title}`,
            importance: blockOptions.importance || 'normal'
        });

        // Lane icons and labels must sit on the 64px icon grid (checkLayout: icon-off-grid),
        // so snap with snapToIconGrid, not the 8px tile grid.
        const iconY = snapToIconGrid(laneY + Math.floor(blockHeight / 2) - 32);

        // Center items in the block: calculate total span and offset
        const itemCount = items.length;
        const totalItemSpan = (itemCount - 1) * iconSpacing; // distance from first to last icon center
        const centerX = blockX + Math.floor(blockWidth / 2);
        const firstIconX = snapToIconGrid(centerX - Math.floor(totalItemSpan / 2));

        // Add content icons — centered in the block
        const icons = items.map((item, i) => {
            const iconX = snapToIconGrid(firstIconX + i * iconSpacing);
            return this.addIcon({
                text: item.text,
                type: item.type || 'activityState',
                importance: item.importance || 'high',
                position: { x: iconX, y: iconY },
                ...(item.textWidth ? { textWidth: item.textWidth } : {})
            });
        });

        // Add question label on the left (inside the block, left-aligned)
        let questionLabel = null;
        if (question) {
            questionLabel = this.addLabel({
                text: question,
                position: { x: Math.ceil((blockX + 16) / ICON_SIZE_PX) * ICON_SIZE_PX, y: iconY },
                type: 'help',
                importance: 'low'
            });
        }

        // Add result label on the right (inside the block, right-aligned)
        let resultLabel = null;
        if (result) {
            const tw = textWidthForText(result);
            resultLabel = this.addLabel({
                text: result,
                position: { x: Math.floor((blockX + blockWidth - tw - 40) / ICON_SIZE_PX) * ICON_SIZE_PX, y: iconY },
                type: 'activityState',
                importance: 'low'
            });
        }

        return { block, questionLabel, resultLabel, icons };
    }

    /**
     * Add multiple icons with automatic layout
     * @param {Array<Object>} configs - Array of icon configurations (without positions)
     * @param {string} layout - Layout type: 'circle', 'grid', 'horizontal', 'vertical'
     * @param {Object} layoutOptions - Layout options
     * @returns {Array<Object>} Array of created icon elements
     */
    addIcons(configs, layout = 'horizontal', layoutOptions = {}) {
        let positions;
        switch (layout) {
            case 'circle':
                positions = circleLayout(configs.length, layoutOptions);
                break;
            case 'grid':
                positions = gridLayout(configs.length, layoutOptions);
                break;
            case 'vertical':
                positions = verticalLayout(configs.length, layoutOptions);
                break;
            case 'horizontal':
            default:
                positions = horizontalLayout(configs.length, layoutOptions);
        }

        return configs.map((config, i) => {
            return this.addIcon({ ...config, position: positions[i] });
        });
    }

    /**
     * Add a block to the diagram
     * @param {Object} config - Block configuration
     * @returns {Object} The created block element
     */
    addBlock(config) {
        const block = createBlock(config);
        this.elements[block.id] = block;
        // Blocks should be at the bottom of z-order
        this.zOrder.unshift(block.id);
        return block;
    }

    /**
     * Add a Uu5Component to the diagram (embedded UU5 content)
     * @param {Object} config - Component configuration
     * @returns {Object} The created Uu5Component element
     */
    addUu5Component(config) {
        const component = createUu5Component(config);
        this.elements[component.id] = component;
        this.zOrder.push(component.id);
        return component;
    }

    /**
     * Add an Annotation (speech bubble/callout) to the diagram
     * Annotations are text boxes with optional pointers to other elements.
     * 
     * @param {Object} config - Annotation configuration
     * @param {Object} config.position - Position {x, y} of the annotation
     * @param {Object} config.size - Size {width, height} of the annotation box
     * @param {string} config.text - Text content (UU5 string format)
     * @param {Object} config.targetIcon - Target icon to point to (optional)
     * @param {string} config.pointerSide - Side to start pointer: 'top', 'right', 'bottom', 'left'
     * @returns {Object} The created Annotation element
     * 
     * @example
     * // Annotation pointing to an icon
     * const icon = builder.addIcon({ type: 'command', position: {x: 192, y: 128} });
     * builder.addAnnotation({
     *     position: { x: 300, y: 100 },
     *     size: { width: 200, height: 72 },
     *     text: '<uu5string/><div>This command handles user requests</div>',
     *     targetIcon: icon,
     *     pointerSide: 'left'
     * });
     */
    addAnnotation(config) {
        const annotation = createAnnotation(config);
        this.elements[annotation.id] = annotation;
        // Annotations should be near the top of z-order (above icons, below connectors)
        this.zOrder.push(annotation.id);
        return annotation;
    }

    /**
     * Add a floating annotation (no pointer) to the diagram
     * Use for labels or notes that don't point to specific elements.
     * 
     * @param {Object} config - Annotation configuration
     * @param {Object} config.position - Position {x, y}
     * @param {Object} config.size - Size {width, height}
     * @param {string} config.text - Text content (UU5 string format)
     * @returns {Object} The created Annotation element
     */
    addFloatingAnnotation(config) {
        const annotation = createFloatingAnnotation(config);
        this.elements[annotation.id] = annotation;
        this.zOrder.push(annotation.id);
        return annotation;
    }

    /**
     * Add a Callout (colored speech bubble) to the diagram.
     * Callouts are visually styled by importance (highest=red, high=orange, normal=blue, low=gray).
     * They render as rounded speech bubbles with optional pointers to target icons.
     * 
     * @param {Object} config - Callout configuration
     * @param {Object} config.position - Position {x, y} of the callout
     * @param {Object} config.size - Size {width, height} of the callout box
     * @param {string} config.text - Text content (UU5 string format)
     * @param {string} config.importance - Visual importance: 'objective'|'highest'|'high'|'normal'|'low'|'problem'
     * @param {Object} config.targetIcon - Target icon to point to (optional)
     * @param {string} config.pointerSide - Side to start pointer: 'top', 'right', 'bottom', 'left'
     * @param {Object} config.link - Optional clickable link {type, link, target}
     * @returns {Object} The created Callout element
     * 
     * @example
     * // Callout pointing to an icon
     * const icon = builder.addIcon({ type: 'command', position: {x: 192, y: 128} });
     * builder.addCallout({
     *     position: { x: 350, y: 100 },
     *     size: { width: 200, height: 80 },
     *     text: '<uu5string/>This explains the command',
     *     importance: 'normal',
     *     targetIcon: icon,
     *     pointerSide: 'left'
     * });
     */
    addCallout(config) {
        const callout = createCallout(config);
        this.elements[callout.id] = callout;
        // Callouts should be near the top of z-order (above icons)
        this.zOrder.push(callout.id);
        return callout;
    }

    /**
     * Add a floating callout (no pointer) to the diagram.
     * Use for standalone colored text boxes without connections.
     * 
     * @param {Object} config - Callout configuration
     * @param {Object} config.position - Position {x, y}
     * @param {Object} config.size - Size {width, height}
     * @param {string} config.text - Text content
     * @param {string} config.importance - Visual importance level
     * @returns {Object} The created Callout element
     */
    addFloatingCallout(config) {
        const callout = createFloatingCallout(config);
        this.elements[callout.id] = callout;
        this.zOrder.push(callout.id);
        return callout;
    }

    /**
     * Add a Starburst (star-shaped highlight) to the diagram.
     * Starbursts are attention-grabbing star shapes for marking important items,
     * new features, warnings, or any content that needs visual emphasis.
     * 
     * @param {Object} config - Starburst configuration
     * @param {Object} config.position - Position {x, y}
     * @param {Object} config.size - Size {width, height} (default: 128x128)
     * @param {string} config.text - Text content
     * @param {string} config.importance - Visual importance level (default: 'highest')
     * @param {string} config.spikesNumber - Spike density 'less' | 'normal' | 'more' (default: 'normal')
     * @returns {Object} The created Starburst element
     *
     * @example
     * builder.addStarburst({
     *     position: { x: 192, y: 128 },
     *     size: { width: 128, height: 128 },
     *     text: '<uu5string/>NEW!',
     *     importance: 'highest',
     *     spikesNumber: 'normal'
     * });
     */
    addStarburst(config) {
        const starburst = createStarburst(config);
        this.elements[starburst.id] = starburst;
        this.zOrder.push(starburst.id);
        return starburst;
    }

    /**
     * Get all icon elements from the diagram
     * @returns {Array<Object>} Array of icon elements
     */
    getAllIcons() {
        return Object.values(this.elements).filter(el => el.elementType === 'Icon');
    }

    /**
     * Connect two icons
     * @param {Object} fromIcon - Source icon
     * @param {Object} toIcon - Target icon
     * @param {Object} options - Connector options (including `diagonal: true` for direct lines)
     * @returns {Object} The created connector element
     */
    connect(fromIcon, toIcon, options = {}) {
        // Automatically include all icons for collision detection (orthogonal mode only)
        const allIcons = options.diagonal ? [] : this.getAllIcons();
        const connector = createConnector(fromIcon, toIcon, { ...options, allIcons });
        this.elements[connector.id] = connector;
        this.zOrder.push(connector.id);
        return connector;
    }

    /**
     * Connect with association style (◇—1): parent-child containment
     * Used for visual component hierarchies, containment relationships
     * @param {Object} fromIcon - Child icon
     * @param {Object} toIcon - Parent icon
     * @param {Object} options - Additional connector options
     * @returns {Object} The created connector element
     */
    connectAssociation(fromIcon, toIcon, options = {}) {
        return this.connect(fromIcon, toIcon, { preset: 'association', ...options });
    }

    /**
     * Connect with skip/dashed association: indirect relationship
     * Used when there are intermediate components between source and target
     * @param {Object} fromIcon - Source icon
     * @param {Object} toIcon - Target icon (with intermediate components between)
     * @param {Object} options - Additional connector options
     * @returns {Object} The created connector element
     */
    connectSkip(fromIcon, toIcon, options = {}) {
        return this.connect(fromIcon, toIcon, { preset: 'skip', ...options });
    }

    /**
     * Connect with aggregation style (◇): has-a relationship
     * @param {Object} fromIcon - Part icon
     * @param {Object} toIcon - Whole icon
     * @param {Object} options - Additional connector options
     * @returns {Object} The created connector element
     */
    connectAggregation(fromIcon, toIcon, options = {}) {
        return this.connect(fromIcon, toIcon, { preset: 'aggregation', ...options });
    }

    /**
     * Connect with composition style (◆): owns relationship
     * @param {Object} fromIcon - Owned icon
     * @param {Object} toIcon - Owner icon
     * @param {Object} options - Additional connector options
     * @returns {Object} The created connector element
     */
    connectComposition(fromIcon, toIcon, options = {}) {
        return this.connect(fromIcon, toIcon, { preset: 'composition', ...options });
    }

    /**
     * Connect with inheritance style (△): extends/implements
     * @param {Object} fromIcon - Subclass/implementer icon
     * @param {Object} toIcon - Superclass/interface icon
     * @param {Object} options - Additional connector options
     * @returns {Object} The created connector element
     */
    connectInheritance(fromIcon, toIcon, options = {}) {
        return this.connect(fromIcon, toIcon, { preset: 'inheritance', ...options });
    }

    /* ------------------------------------------------------------------------
     * Semantic relation helpers: aggregate / compose / associate / inherit
     *
     * connect(from, to) is positional, and the convention is connect(part, whole)
     * — the ◆ ◇ △ marker is drawn at the SECOND argument's end. Reversing the two
     * arguments produces a diagram that is geometrically perfect and semantically
     * backwards, and checkLayout() cannot detect it. The helpers below take ONE
     * options object with the roles NAMED, so the direction cannot be stated
     * wrongly: there is no argument order to get wrong, and a missing, foreign or
     * contradictory role throws instead of drawing.
     *
     * They are SINGLE-connector helpers. A fan of several same-type relations is
     * still ONE MultiConnector (Rule 1) — use the *Multi forms below
     * (composeMulti / aggregateMulti / inheritMulti / associateMulti) rather
     * than a raw connectMulti, which marks the branch ends and so inverts every
     * whole-part and inheritance fan.
     * --------------------------------------------------------------------- */

    /**
     * Aggregation (◇ hollow diamond, has-a): the marker lands on `whole`.
     * @param {Object} options - { whole, part, cardinality: '1:N' | '1:1', ...connect() options }
     * @returns {Object} The created connector element
     */
    aggregate(options = {}) {
        const { roles, cardinality, rest } = resolveRelationRoles('aggregate', options,
            [['whole', 'part']], true, "The diamond lands on 'whole'.");
        return this.connect(roles.part, roles.whole, {
            relationType: cardinality === '1:1' ? 'aggregation1' : 'aggregationN',
            ...rest
        });
    }

    /**
     * Composition (◆ filled diamond, owns): the marker lands on `whole`.
     * @param {Object} options - { whole, part, cardinality: '1:N' | '1:1', ...connect() options }
     * @returns {Object} The created connector element
     */
    compose(options = {}) {
        const { roles, cardinality, rest } = resolveRelationRoles('compose', options,
            [['whole', 'part']], true, "The diamond lands on 'whole'.");
        return this.connect(roles.part, roles.whole, {
            relationType: cardinality === '1:1' ? 'composition1' : 'compositionN',
            ...rest
        });
    }

    /**
     * Association: the marker lands on `one` in the 1:N form, on `target` in the 1:1
     * form (the side that is referenced, not the side that stores the reference).
     * @param {Object} options - { one, n } for 1:N, or { storing, target } for 1:1, plus connect() options
     * @returns {Object} The created connector element
     */
    associate(options = {}) {
        const { roles, rest } = resolveRelationRoles('associate', options,
            [['one', 'n'], ['storing', 'target']], false,
            "The marker lands on 'one' (1:N) or on 'target' (1:1).");
        return 'one' in roles
            ? this.connect(roles.n, roles.one, { relationType: 'associationN', ...rest })
            : this.connect(roles.storing, roles.target, { relationType: 'association1', ...rest });
    }

    /**
     * Inheritance (△ triangle, extends/implements): the marker lands on `parent`.
     * @param {Object} options - { parent, child, ...connect() options }
     * @returns {Object} The created connector element
     */
    inherit(options = {}) {
        const { roles, rest } = resolveRelationRoles('inherit', options,
            [['parent', 'child']], false, "The triangle lands on 'parent'.");
        return this.connect(roles.child, roles.parent, { relationType: 'inheritance', ...rest });
    }

    /**
     * Connect with plain line (no arrows): neutral connection
     * @param {Object} fromIcon - First icon
     * @param {Object} toIcon - Second icon
     * @param {Object} options - Additional connector options
     * @returns {Object} The created connector element
     */
    connectLine(fromIcon, toIcon, options = {}) {
        return this.connect(fromIcon, toIcon, { preset: 'line', ...options });
    }

    /**
     * Connect icons in a chain with collision-aware routing
     * @param {Array<Object>} icons - Icons to connect
     * @param {Object} options - Connector options
     * @returns {Array<Object>} Created connectors
     */
    connectChain(icons, options = {}) {
        const allIcons = this.getAllIcons();
        const connectors = [];
        for (let i = 0; i < icons.length - 1; i++) {
            const connector = createConnector(icons[i], icons[i + 1], { ...options, allIcons });
            this.elements[connector.id] = connector;
            this.zOrder.push(connector.id);
            connectors.push(connector);
        }
        return connectors;
    }

    /**
     * Connect icons in a cycle with collision-aware routing
     * @param {Array<Object>} icons - Icons to connect
     * @param {Object} options - Connector options
     * @returns {Array<Object>} Created connectors
     */
    connectCycle(icons, options = {}) {
        const connectors = this.connectChain(icons, options);
        // Connect last to first
        const allIcons = this.getAllIcons();
        const lastConnector = createConnector(icons[icons.length - 1], icons[0], { ...options, allIcons });
        this.elements[lastConnector.id] = lastConnector;
        this.zOrder.push(lastConnector.id);
        connectors.push(lastConnector);
        return connectors;
    }

    /**
     * Connect one icon to multiple icons using MultiConnector (fan-out)
     * Creates a branching connection from one source to multiple targets.
     * 
     * @param {Object} fromIcon - Source icon
     * @param {Array<Object>} toIcons - Target icons
     * @param {Object} options - MultiConnector options
     * @param {string} options.preset - Connection preset: 'arrow', 'association', 'skip', etc.
     * @param {string} options.direction - 'vertical' or 'horizontal' (auto-detected if omitted)
     * @param {boolean} options.bidirectional - Arrows on both ends (default: false)
     * @param {Array<string>} options.labels - Per-endpoint labels (one per target icon)
     * @returns {Object} Created MultiConnector
     */
    connectMulti(fromIcon, toIcons, options = {}) {
        const multiConn = createMultiConnector(fromIcon, toIcons, options);
        this.elements[multiConn.id] = multiConn;
        this.zOrder.push(multiConn.id);
        return multiConn;
    }

    /**
     * Connect one icon to multiple icons using association MultiConnector
     * Used for parent-child hierarchies with selection (one-of-many)
     * 
     * @param {Object} fromIcon - Parent icon
     * @param {Array<Object>} toIcons - Child icons
     * @param {Object} options - Additional MultiConnector options
     * @returns {Object} Created MultiConnector
     */
    connectMultiAssociation(fromIcon, toIcons, options = {}) {
        return this.connectMulti(fromIcon, toIcons, { preset: 'association', ...options });
    }

    /**
     * Connect multiple icons to one icon using MultiConnector (fan-in)
     * Creates a branching connection from multiple sources to one target.
     * Arrows point toward the target.
     * 
     * @param {Array<Object>} fromIcons - Source icons
     * @param {Object} toIcon - Target icon
     * @param {Object} options - MultiConnector options
     * @param {string} options.preset - Connection preset: 'arrow', 'association', etc.
     * @param {string} options.direction - 'vertical' or 'horizontal' (auto-detected if omitted)
     * @param {boolean} options.bidirectional - Arrows on both ends (default: false)
     * @param {Array<string>} options.labels - Per-endpoint labels (one per source icon)
     * @returns {Object} Created MultiConnector
     */
    connectMultiIn(fromIcons, toIcon, options = {}) {
        const multiConn = connectFanInMulti(fromIcons, toIcon, options);
        this.elements[multiConn.id] = multiConn;
        this.zOrder.push(multiConn.id);
        return multiConn;
    }

    /* ------------------------------------------------------------------------
     * Semantic relation FANS: composeMulti / aggregateMulti / inheritMulti /
     * associateMulti
     *
     * Same argument as the single-connector helpers, one level up. A raw
     * MultiConnector puts its marker on the BRANCH ends, so
     * connectMulti(vehicle, [car, van, moto], { relationType: 'inheritance' })
     * draws the triangle on the three CHILDREN — an inverted hierarchy that
     * renders perfectly. The correct call is connectMultiIn(children, vehicle,
     * …), because a fan-in marks the hub. That asymmetry is not memorable and
     * is exactly the reversal these helpers exist to remove: name the roles and
     * the right topology is chosen for you.
     *
     * Association is the one relation with two legitimate topologies, so it has
     * two role forms:
     *   associateMulti({ one, ns })   many entities referencing one  → fan-in
     *   associateMulti({ n, ones })   one entity referencing many    → fan-out
     * --------------------------------------------------------------------- */

    /**
     * Composition fan (◆ filled diamond): the marker lands on `whole`.
     * @param {Object} options - { whole, parts: [], cardinality: '1:N' | '1:1', ...connectMulti options }
     * @returns {Object} The created MultiConnector element
     */
    composeMulti(options = {}) {
        const { roles, cardinality, rest } = resolveRelationRoles('composeMulti', options,
            [['whole', 'parts']], true, "The diamond lands on 'whole'.");
        return this.connectMultiIn(assertRoleList('composeMulti', 'parts', roles.parts), roles.whole, {
            relationType: cardinality === '1:1' ? 'composition1' : 'compositionN',
            ...rest
        });
    }

    /**
     * Aggregation fan (◇ hollow diamond): the marker lands on `whole`.
     * @param {Object} options - { whole, parts: [], cardinality: '1:N' | '1:1', ...connectMulti options }
     * @returns {Object} The created MultiConnector element
     */
    aggregateMulti(options = {}) {
        const { roles, cardinality, rest } = resolveRelationRoles('aggregateMulti', options,
            [['whole', 'parts']], true, "The diamond lands on 'whole'.");
        return this.connectMultiIn(assertRoleList('aggregateMulti', 'parts', roles.parts), roles.whole, {
            relationType: cardinality === '1:1' ? 'aggregation1' : 'aggregationN',
            ...rest
        });
    }

    /**
     * Inheritance fan (△ triangle): the marker lands on `parent`. This is the
     * one call for "these N types are all a kind of X" — Rule 1 wants one rake,
     * not N connectors.
     * @param {Object} options - { parent, children: [], ...connectMulti options }
     * @returns {Object} The created MultiConnector element
     */
    inheritMulti(options = {}) {
        const { roles, rest } = resolveRelationRoles('inheritMulti', options,
            [['parent', 'children']], false, "The triangle lands on 'parent'.");
        return this.connectMultiIn(assertRoleList('inheritMulti', 'children', roles.children),
            roles.parent, { relationType: 'inheritance', ...rest });
    }

    /**
     * Association fan: the marker lands on the "1" side either way.
     * `{ one, ns }` fans IN (many entities reference one); `{ n, ones }` fans OUT
     * (one entity references many).
     * @param {Object} options - { one, ns: [] } or { n, ones: [] }, plus connectMulti options
     * @returns {Object} The created MultiConnector element
     */
    associateMulti(options = {}) {
        const { roles, rest } = resolveRelationRoles('associateMulti', options,
            [['one', 'ns'], ['n', 'ones']], false,
            "The marker lands on the '1' side: 'one' when fanning in, each of 'ones' when fanning out.");
        return 'one' in roles
            ? this.connectMultiIn(assertRoleList('associateMulti', 'ns', roles.ns), roles.one,
                { relationType: 'associationN', ...rest })
            : this.connectMulti(roles.n, assertRoleList('associateMulti', 'ones', roles.ones),
                { relationType: 'associationN', ...rest });
    }

    /**
     * Create a Flow — an ANIMATED connector (moving dashes instead of a static line).
     * Use sparingly: only when the diagram should show that a process/progress is
     * actively happening (data transfer, running pipeline). The animation runs from
     * startPoint (fromElement) toward endPoint (toElement); swap arguments to flip it.
     * A Flow has no lineStyle/relationType/pointer decorations — the movement itself
     * carries the meaning. Importance: normal | low only, like other connectors.
     *
     * @param {Object} fromElement - Source icon/block element
     * @param {Object} toElement - Target icon/block element
     * @param {Object} options - Same targeting options as connect(): diagonal, fromSide, toSide, label, labelPosition, importance
     * @returns {Object} Created Flow element
     */
    flow(fromElement, toElement, options = {}) {
        const allIcons = options.diagonal ? [] : this.getAllIcons();
        const { preset, relationType, lineStyle, startPointer, endPointer, ...rest } = options;
        const conn = createConnector(fromElement, toElement, { ...rest, allIcons });
        conn.elementType = 'Flow';
        delete conn.lineStyle;
        delete conn.relationType;
        conn.startPoint = { pointType: 'Plug', id: conn.startPoint.id };
        conn.endPoint = { pointType: 'Plug', id: conn.endPoint.id };
        this.elements[conn.id] = conn;
        this.zOrder.push(conn.id);
        return conn;
    }

    /**
     * Create a MultiFlow — the animated counterpart of connectMulti, for complex
     * scenarios with multiple simultaneous flows (supply chains, network transfers,
     * multi-stage workflows). Use sparingly. Same geometry rules as MultiConnector
     * (short branches, long trunk).
     *
     * @param {Object} fromElement - Source icon/block element
     * @param {Array<Object>} toElements - Target icon/block elements
     * @param {Object} options - Same options as connectMulti(): direction, bidirectional, inverted, importance
     * @returns {Object} Created MultiFlow element
     */
    flowMulti(fromElement, toElements, options = {}) {
        const { preset, relationType, lineStyle, startPointer, endPointer, labels, ...rest } = options;
        const m = createMultiConnector(fromElement, toElements, rest);
        m.elementType = 'MultiFlow';
        delete m.lineStyle;
        delete m.relationType;
        Object.values(m.anchorMap).forEach((anchor) => {
            anchor.positionOnMultiFlow = anchor.positionOnMultiConnector;
            delete anchor.positionOnMultiConnector;
        });
        m.startPoint = { pointType: 'Plug', id: m.startPoint.id };
        m.endPointList = m.endPointList.map((ep) => ({ pointType: 'Plug', id: ep.id }));
        this.elements[m.id] = m;
        this.zOrder.push(m.id);
        return m;
    }

    /**
     * Classify a list of planned connections and return the optimal API calls.
     * Prevents the most common mistake: using connect() for fan-in/fan-out.
     *
     * Usage:
     *   const plan = builder.classifyConnections([
     *     { from: user, to: strategyA },
     *     { from: user, to: strategyB },
     *     { from: strategyA, to: definition },
     *     { from: strategyB, to: definition },
     *     { from: definition, to: result }
     *   ]);
     *   // Returns:
     *   // [
     *   //   { type: 'fan-out', method: 'connectMulti', from: user, to: [strategyA, strategyB] },
     *   //   { type: 'fan-in', method: 'connectMultiIn', from: [strategyA, strategyB], to: definition },
     *   //   { type: '1:1', method: 'connect', from: definition, to: result }
     *   // ]
     *
     * @param {Array<{from: Object, to: Object}>} connections - Planned connections
     * @returns {Array<Object>} Classified connection recommendations
     */
    classifyConnections(connections) {
        const fromCounts = {};
        const toCounts = {};

        connections.forEach(({ from, to }) => {
            fromCounts[from.id] = (fromCounts[from.id] || 0) + 1;
            toCounts[to.id] = (toCounts[to.id] || 0) + 1;
        });

        const result = [];
        const processed = new Set();

        // Group fan-outs (same source → multiple targets)
        for (const [sourceId, count] of Object.entries(fromCounts)) {
            if (count > 1) {
                const matching = connections.filter(c => c.from.id === sourceId);
                const source = matching[0].from;
                const targets = matching.map(c => c.to);
                result.push({ type: 'fan-out', method: 'connectMulti', from: source, to: targets });
                matching.forEach(c => processed.add(c));
            }
        }

        // Group fan-ins (multiple sources → same target)
        for (const [targetId, count] of Object.entries(toCounts)) {
            if (count > 1) {
                const remaining = connections.filter(c => c.to.id === targetId && !processed.has(c));
                if (remaining.length > 1) {
                    const sources = remaining.map(c => c.from);
                    const target = remaining[0].to;
                    result.push({ type: 'fan-in', method: 'connectMultiIn', from: sources, to: target });
                    remaining.forEach(c => processed.add(c));
                }
            }
        }

        // Remaining are 1:1
        connections.filter(c => !processed.has(c)).forEach(c => {
            result.push({ type: '1:1', method: 'connect', from: c.from, to: c.to });
        });

        return result;
    }

    /**
     * Execute a classified connection plan. Takes the output of classifyConnections()
     * and calls the appropriate connect methods.
     *
     * @param {Array<Object>} plan - Output from classifyConnections()
     * @param {Object} [options] - Options applied to all connections (lineStyle, etc.)
     * @returns {Array<Object>} Created connector elements
     */
    executeConnectionPlan(plan, options = {}) {
        const results = [];
        for (const step of plan) {
            switch (step.method) {
                case 'connectMulti':
                    results.push(this.connectMulti(step.from, step.to, options));
                    break;
                case 'connectMultiIn':
                    results.push(this.connectMultiIn(step.from, step.to, options));
                    break;
                case 'connect':
                    results.push(this.connect(step.from, step.to, options));
                    break;
            }
        }
        return results;
    }

    /**
     * Build the diagram JSON
     * @returns {Object} Complete diagram object
     */
    build(options = {}) {
        const autoFit = options.autoFit !== undefined ? options.autoFit : this.options.autoFit;
        const fitOptions = { ...this.options.fitOptions, ...(options.fitOptions || {}) };

        balanceMultiConnectorPlugs(this.elements);
        let elementMap = this.elements;
        let size = { width: this.options.width, height: this.options.height };

        if (autoFit) {
            const fitted = fitDiagramContent(this.elements, size, fitOptions);
            elementMap = fitted.elementMap;
            size = fitted.size;
        }

        const presentationMode = {
            frameVisible: false,
            gridVisible: false,
            socketsVisible: false,
            plugsVisible: false,
            anchorsVisible: false
        };
        // descriptionVisible is only stored when the description is hidden;
        // absence of the flag means "visible" (the editor's default)
        if (this.options.descriptionVisible === false) {
            presentationMode.descriptionVisible = false;
        }

        const diagram = {
            id: this.options.id,
            author: this.options.author,
            size,
            editMode: {
                frameVisible: true,
                gridVisible: true,
                socketsVisible: false,
                plugsVisible: false,
                anchorsVisible: false,
                consoleVisible: false
            },
            presentationMode,
            elementMap,
            elementZOrderList: this.zOrder
        };
        if (this.options.name !== undefined && this.options.name !== null && this.options.name !== '') {
            diagram.name = this.options.name;
        }
        if (this.options.desc !== undefined && this.options.desc !== null && this.options.desc !== '') {
            diagram.desc = this.options.desc;
        }
        return diagram;
    }

    /**
     * Build and return as UU5 string
     * @returns {string} UU5 string with diagram component
     */
    toUu5String(options = {}) {
        const diagram = this.build(options);
        const json = JSON.stringify(diagram);
        // Escape for UU5 embedding: first backslashes, then quotes
        const escaped = json
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"');
        return `<uu5string/><UuBml.Draw.Diagram value="<uu5json/>${escaped}"/>`;
    }

    /**
     * Build and return as escaped JSON for embedding
     * @returns {string} Escaped JSON string
     */
    toEscapedJson(options = {}) {
        const json = JSON.stringify(this.build(options));
        // Escape for UU5 embedding: first backslashes, then quotes
        return json
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"');
    }
}

// ============================================================================
// Exports
// ============================================================================

// ============================================================================
// Layout checking — detect callouts/annotations covering connector lines
// ============================================================================

/**
 * Reconstruct the line segments a connector-like element renders, from its JSON.
 * MultiConnector/MultiFlow: branches run from each plug to the anchor axis,
 * the trunk runs along the anchor axis.
 */
function collectLineSegments(elementMap) {
    const segments = [];
    for (const e of Object.values(elementMap)) {
        if (e.elementType === 'Connector' || e.elementType === 'Flow') {
            const pts = [];
            const start = e.plugMap[e.startPoint.id];
            const end = e.plugMap[e.endPoint.id];
            if (!start || !end) continue;
            pts.push(start.position);
            (e.middlePointList || []).forEach((sid) => {
                if (e.socketMap && e.socketMap[sid]) pts.push(e.socketMap[sid].position);
            });
            pts.push(end.position);
            for (let i = 0; i < pts.length - 1; i++) {
                segments.push({ a: pts[i], b: pts[i + 1], owner: e.id, kind: 'line' });
            }
        } else if (e.elementType === 'MultiConnector' || e.elementType === 'MultiFlow') {
            const anchor = Object.values(e.anchorMap || {})[0];
            if (!anchor) continue;
            const plugs = [e.plugMap[e.startPoint.id]]
                .concat((e.endPointList || []).map((p) => e.plugMap[p.id]))
                .filter(Boolean);
            if (e.direction === 'vertical') {
                plugs.forEach((p) => segments.push({
                    a: p.position, b: { x: p.position.x, y: anchor.position.y }, owner: e.id, kind: 'branch'
                }));
                const xs = plugs.map((p) => p.position.x);
                segments.push({
                    a: { x: Math.min(...xs), y: anchor.position.y },
                    b: { x: Math.max(...xs), y: anchor.position.y },
                    owner: e.id,
                    kind: 'trunk'
                });
            } else {
                plugs.forEach((p) => segments.push({
                    a: p.position, b: { x: anchor.position.x, y: p.position.y }, owner: e.id, kind: 'branch'
                }));
                const ys = plugs.map((p) => p.position.y);
                segments.push({
                    a: { x: anchor.position.x, y: Math.min(...ys) },
                    b: { x: anchor.position.x, y: Math.max(...ys) },
                    owner: e.id,
                    kind: 'trunk'
                });
            }
        }
    }
    return segments;
}

/**
 * Reconstruct the pointer segment of each Callout/Annotation that is plugged
 * into a target element: from the pointer's base on the box edge to the plug tip.
 */
function collectPointerSegments(elementMap) {
    const pointers = [];
    for (const e of Object.values(elementMap)) {
        if (e.elementType !== 'Callout' && e.elementType !== 'Annotation') continue;
        const candidates = e.pointerStart
            && (e.pointerStart.positionOnCallout || e.pointerStart.positionOnAnnotation);
        if (Array.isArray(candidates) && candidates.length === 0) continue; // pointer hidden
        const plugId = e.pointerEnd && e.pointerEnd.id;
        const plug = plugId && e.plugMap ? e.plugMap[plugId] : null;
        if (!plug || !plug.position) continue;
        const tip = plug.position;
        let base;
        if (e.position && e.size) {
            // Predict the RENDERED pointer: the renderer re-derives the side and
            // attachment point from the plug position (calcPointerBase), so the
            // stored pointList is not authoritative for hand-built JSON.
            base = calcPointerBase(e, tip, candidates).base;
        } else {
            const startList = e.pointerStart && e.pointerStart.pointList;
            if (!Array.isArray(startList) || startList.length === 0) continue;
            base = {
                x: startList.reduce((s, p) => s + p.x, 0) / startList.length,
                y: startList.reduce((s, p) => s + p.y, 0) / startList.length
            };
        }
        pointers.push({
            owner: e.id,
            ownerType: e.elementType,
            base,
            tip,
            targetElementId: plug.elementId || null,
            length: Math.hypot(tip.x - base.x, tip.y - base.y)
        });
    }
    return pointers;
}

/** Pointers that mark the whole/parent end of a structural relation. */
const STRUCTURAL_MARKERS = new Set(['aggregation', 'composition', 'inheritance']);

/**
 * The whole/parent and part/child ends of every structural relation in a diagram.
 *
 * The direction is read from the MARKER (the diamond or triangle), never from the
 * argument order the caller happened to use, so a relation built with
 * connect(part, whole) is classified exactly like one built the other way round
 * and then decorated by hand. A connector whose relationType is structural but
 * which carries the marker on both ends, or on neither, is SKIPPED — there is
 * nothing to read the direction from, and guessing would produce false reports.
 *
 * A MultiConnector contributes one relation per branch: the marked side is the
 * whole, so a fan is either one whole with several parts, or one part counted
 * once per whole it branches to.
 *
 * @param {Object} elementMap - Diagram elementMap
 * @returns {Array<{connector: string, marker: string, whole: string, part: string}>} Structural relations
 */
function collectStructuralRelations(elementMap) {
    const relations = [];
    const iconAt = (e, point) => {
        const plug = point && e.plugMap ? e.plugMap[point.id] : null;
        return plug && plug.elementId ? plug.elementId : null;
    };
    for (const e of Object.values(elementMap)) {
        if (e.elementType !== 'Connector' && e.elementType !== 'MultiConnector') continue;
        const rt = e.relationType;
        if (typeof rt !== 'string') continue;
        if (!rt.startsWith('aggregation') && !rt.startsWith('composition') && rt !== 'inheritance') continue;
        const startMarker = e.startPoint && STRUCTURAL_MARKERS.has(e.startPoint.pointer)
            ? e.startPoint.pointer : null;
        const otherEnds = e.elementType === 'Connector' ? [e.endPoint] : (e.endPointList || []);
        for (const other of otherEnds) {
            const endMarker = other && STRUCTURAL_MARKERS.has(other.pointer) ? other.pointer : null;
            // Both ends marked, or neither: the direction is not stated.
            if (!startMarker === !endMarker) continue;
            const wholePoint = endMarker ? other : e.startPoint;
            const partPoint = endMarker ? e.startPoint : other;
            const whole = iconAt(e, wholePoint);
            const part = iconAt(e, partPoint);
            if (!whole || !part) continue;
            relations.push({ connector: e.id, marker: endMarker || startMarker, whole, part });
        }
    }
    return relations;
}

/**
 * Segment-segment intersection. Returns the intersection point or null.
 * Collinear overlaps return the midpoint of the shared range.
 */
function segmentIntersection(a1, a2, b1, b2) {
    const d1x = a2.x - a1.x, d1y = a2.y - a1.y;
    const d2x = b2.x - b1.x, d2y = b2.y - b1.y;
    const denom = d1x * d2y - d1y * d2x;
    const ex = b1.x - a1.x, ey = b1.y - a1.y;
    if (denom === 0) {
        if (ex * d1y - ey * d1x !== 0) return null; // parallel, not collinear
        const len2 = d1x * d1x + d1y * d1y;
        if (len2 === 0) return null;
        const t0 = (ex * d1x + ey * d1y) / len2;
        const t1 = t0 + (d2x * d1x + d2y * d1y) / len2;
        const lo = Math.max(0, Math.min(t0, t1));
        const hi = Math.min(1, Math.max(t0, t1));
        if (lo > hi) return null;
        const tm = (lo + hi) / 2;
        return { x: a1.x + tm * d1x, y: a1.y + tm * d1y };
    }
    const t = (ex * d2y - ey * d2x) / denom;
    const u = (ex * d1y - ey * d1x) / denom;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

/** Strict segment-vs-rectangle intersection (touching the border does not count). */
function segmentIntersectsRect(a, b, rect) {
    const { x, y, w, h } = rect;
    const inside = (p) => p.x > x && p.x < x + w && p.y > y && p.y < y + h;
    if (inside(a) || inside(b)) return true;
    // Clip the segment against the rect interior (Liang-Barsky)
    let t0 = 0, t1 = 1;
    const dx = b.x - a.x, dy = b.y - a.y;
    const clip = (p, q) => {
        if (p === 0) return q > 0;
        const r = q / p;
        if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
        else { if (r < t0) return false; if (r < t1) t1 = r; }
        return true;
    };
    if (clip(-dx, a.x - x) && clip(dx, x + w - a.x) && clip(-dy, a.y - y) && clip(dy, y + h - a.y)) {
        return t0 < t1; // strict: a border graze gives t0 === t1
    }
    return false;
}

/** Pointers longer than this (box edge -> plug tip) mean the box sits too far from its target. */
const POINTER_MAX_LENGTH = 320;

/**
 * Rectangle occupied by an icon's caption text, or null when there is none.
 * Official editor bounds: textWidth wide centered under the icon, 16px per
 * caption line (max 3); an 8px margin is added so near-grazes still count.
 * @param {{e: Object, x: number, y: number}} icon - checkLayout icon wrapper
 */
function iconCaptionRect(icon) {
    const lines = iconCaptionLines(icon.e);
    if (!lines) return null;
    const tw = Number.isFinite(icon.e.textWidth) ? icon.e.textWidth : 128;
    return {
        x: icon.x + ICON_SIZE_PX / 2 - tw / 2,
        y: icon.y + ICON_SIZE_PX,
        w: tw,
        h: lines * CAPTION_LINE_PX + 8
    };
}

/**
 * Check a diagram's elementMap for layout problems that reviewers always flag:
 * - a Callout/Annotation box covering a connector line (incl. multiconnector
 *   branches and trunk) — the classic "callout hides the lines" failure
 * - a Callout/Annotation box overlapping an icon
 * - two Callout/Annotation boxes overlapping each other
 * - a pointer crossing a connector line, an icon, or another icon's label text
 * - a pointer longer than POINTER_MAX_LENGTH (box too far from its target)
 * - an icon off the 64px editor grid, or with a non-editor textWidth
 * - two multiconnector trunks overlapping on the same axis
 * - an icon aggregated or composed into more than one whole
 * @returns {Array<{type: string, box: string, other: string, message: string}>}
 */
function checkLayoutIssues(elementMap) {
    const issues = [];
    const segments = collectLineSegments(elementMap);
    const pointers = collectPointerSegments(elementMap);
    const boxes = [];
    const icons = [];
    for (const e of Object.values(elementMap)) {
        if (e.elementType === 'Callout' || e.elementType === 'Annotation') {
            boxes.push({ e, x: e.position.x, y: e.position.y, w: e.size.width, h: e.size.height });
        } else if (e.elementType === 'Icon') {
            icons.push({ e, x: e.position.x, y: e.position.y, w: ICON_SIZE_PX, h: ICON_SIZE_PX });
        }
    }

    // Icons must sit on the 64px editor grid with an editor textWidth
    const EDITOR_TEXT_WIDTHS = [64, 128, 192, 256];
    for (const icon of icons) {
        if (icon.x % ICON_SIZE_PX !== 0 || icon.y % ICON_SIZE_PX !== 0) {
            issues.push({
                type: 'icon-off-grid',
                box: icon.e.id,
                other: `${icon.x},${icon.y}`,
                message: `Icon ${icon.e.id} ("${icon.e.text}") sits at ${icon.x},${icon.y} — ` +
                    `every icon coordinate must be a multiple of 64 (the editor icon grid).`
            });
        }
        if (icon.e.text && !EDITOR_TEXT_WIDTHS.includes(icon.e.textWidth)) {
            issues.push({
                type: 'invalid-text-width',
                box: icon.e.id,
                other: String(icon.e.textWidth),
                message: `Icon ${icon.e.id} ("${icon.e.text}") has textWidth ${icon.e.textWidth} — ` +
                    `the editor offers only 64 / 128 / 192 / 256.`
            });
        }
    }

    // Two multiconnector trunks must not overlap on the same axis
    const trunks = segments.filter((s) => s.kind === 'trunk');
    for (let i = 0; i < trunks.length; i++) {
        for (let j = i + 1; j < trunks.length; j++) {
            const t1 = trunks[i], t2 = trunks[j];
            if (t1.owner === t2.owner) continue;
            const h1 = t1.a.y === t1.b.y, h2 = t2.a.y === t2.b.y;
            if (h1 !== h2) continue;
            const axis1 = h1 ? t1.a.y : t1.a.x;
            const axis2 = h2 ? t2.a.y : t2.a.x;
            if (Math.abs(axis1 - axis2) >= 16) continue;
            const lo1 = h1 ? Math.min(t1.a.x, t1.b.x) : Math.min(t1.a.y, t1.b.y);
            const hi1 = h1 ? Math.max(t1.a.x, t1.b.x) : Math.max(t1.a.y, t1.b.y);
            const lo2 = h2 ? Math.min(t2.a.x, t2.b.x) : Math.min(t2.a.y, t2.b.y);
            const hi2 = h2 ? Math.max(t2.a.x, t2.b.x) : Math.max(t2.a.y, t2.b.y);
            if (Math.min(hi1, hi2) - Math.max(lo1, lo2) > 8) {
                issues.push({
                    type: 'trunk-overlap',
                    box: t1.owner,
                    other: t2.owner,
                    message: `MultiConnector trunks of ${t1.owner} and ${t2.owner} overlap on the same ` +
                        `${h1 ? 'row' : 'column'} — move the groups to different rows/columns (Rule 11).`
                });
            }
        }
    }

    // An object may belong to at most ONE whole via aggregation/composition.
    // Two wholes means at least one of them is really an association.
    const wholesByPart = new Map();
    for (const rel of collectStructuralRelations(elementMap)) {
        if (rel.marker === 'inheritance') continue;
        if (!wholesByPart.has(rel.part)) wholesByPart.set(rel.part, []);
        wholesByPart.get(rel.part).push(rel);
    }
    for (const [partId, rels] of wholesByPart) {
        if (rels.length < 2) continue;
        const icon = elementMap[partId];
        const name = icon && icon.text ? `"${icon.text}"` : partId;
        issues.push({
            type: 'multiple-wholes',
            box: partId,
            other: rels.map((r) => r.whole).join(','),
            message: `Icon ${name} is the part side of ${rels.length} whole-part relations — ` +
                `an object can be aggregated or composed into at most one whole; ` +
                `make the others associations.`
        });
    }

    // Callout/annotation pointers: length, crossing lines, crossing icons, crossing labels
    for (const ptr of pointers) {
        if (ptr.length > POINTER_MAX_LENGTH) {
            issues.push({
                type: 'pointer-too-long',
                box: ptr.owner,
                other: String(Math.round(ptr.length)),
                message: `${ptr.ownerType} ${ptr.owner} pointer is ${Math.round(ptr.length)}px long — ` +
                    `place the box within 1-2 grid cells of its target (pointer <= ${POINTER_MAX_LENGTH}px).`
            });
        }
        for (const seg of segments) {
            const hit = segmentIntersection(ptr.base, ptr.tip, seg.a, seg.b);
            if (hit && Math.hypot(hit.x - ptr.tip.x, hit.y - ptr.tip.y) > 24) {
                issues.push({
                    type: 'pointer-crosses-line',
                    box: ptr.owner,
                    other: seg.owner,
                    message: `${ptr.ownerType} ${ptr.owner} pointer crosses a line of ${seg.owner} ` +
                        `at ${Math.round(hit.x)},${Math.round(hit.y)} — move the box to the other side ` +
                        `or closer to its target.`
                });
            }
        }
        for (const icon of icons) {
            if (icon.e.id === ptr.targetElementId) continue;
            if (segmentIntersectsRect(ptr.base, ptr.tip, icon)) {
                issues.push({
                    type: 'pointer-crosses-icon',
                    box: ptr.owner,
                    other: icon.e.id,
                    message: `${ptr.ownerType} ${ptr.owner} pointer passes through icon ${icon.e.id} ` +
                        `("${icon.e.text}") — move the box so the pointer has a clear path.`
                });
            }
            const ptrLabelRect = iconCaptionRect(icon);
            if (ptrLabelRect) {
                if (segmentIntersectsRect(ptr.base, ptr.tip, ptrLabelRect)) {
                    issues.push({
                        type: 'pointer-crosses-label',
                        box: ptr.owner,
                        other: icon.e.id,
                        message: `${ptr.ownerType} ${ptr.owner} pointer crosses the label text of icon ` +
                            `${icon.e.id} ("${icon.e.text}") — reroute the pointer around the label.`
                    });
                }
            }
        }
    }
    // Several lines leaving one icon must depart from DIFFERENT sockets
    // (arrow ends converging on a target's middle socket are intended and legal).
    const socketUse = {}; // "<iconId>:<socketId>" -> [{kind, owner}]
    for (const e of Object.values(elementMap)) {
        const isLine = e.elementType === 'Connector' || e.elementType === 'Flow'
            || e.elementType === 'MultiConnector' || e.elementType === 'MultiFlow';
        const isPointer = e.elementType === 'Callout' || e.elementType === 'Annotation';
        if (!isLine && !isPointer) continue;
        const startIds = new Set();
        if (isLine && e.startPoint) startIds.add(e.startPoint.id);
        for (const plug of Object.values(e.plugMap || {})) {
            if (!plug.elementId || !plug.socketId) continue;
            const kind = isPointer ? 'pointer' : (startIds.has(plug.id) ? 'line-start' : 'line-end');
            const key = plug.elementId + ':' + plug.socketId;
            (socketUse[key] = socketUse[key] || []).push({ kind, owner: e.id });
        }
    }
    for (const [key, uses] of Object.entries(socketUse)) {
        const starts = uses.filter((u) => u.kind === 'line-start');
        const pointers = uses.filter((u) => u.kind === 'pointer');
        if (starts.length > 1) {
            issues.push({
                type: 'shared-exit-socket',
                box: key,
                other: starts.map((u) => u.owner).join(','),
                message: `Lines ${starts.map((u) => u.owner).join(', ')} all LEAVE icon socket ${key} — ` +
                    `lines departing one icon must use different points (spread sockets or different sides).`
            });
        }
        if (pointers.length && uses.length > pointers.length) {
            issues.push({
                type: 'pointer-on-line-socket',
                box: key,
                other: uses.map((u) => u.owner).join(','),
                message: `Callout/annotation pointer shares icon socket ${key} with a connector ` +
                    `(${uses.map((u) => u.owner).join(', ')}) — attach the pointer to a free neighboring socket.`
            });
        }
    }

    // Owner -> icons its plugs attach to (a line may pass through the label of an
    // icon it is plugged into — bottom plugs legitimately sit in the label zone).
    const ownerAttached = {};
    for (const e of Object.values(elementMap)) {
        const isLine = e.elementType === 'Connector' || e.elementType === 'Flow'
            || e.elementType === 'MultiConnector' || e.elementType === 'MultiFlow';
        if (!isLine) continue;
        ownerAttached[e.id] = new Set(
            Object.values(e.plugMap || {}).map((p) => p.elementId).filter(Boolean)
        );
        // labelPosition is a 1-based segment index into [start, ...breakpoints, end].
        // On routed (breakpointed) connectors, null and 0 CRASH the renderer
        // (pointList[-1]) and a value past the last segment crashes the same way.
        if ((e.elementType === 'Connector' || e.elementType === 'Flow')
            && e.label != null && e.label !== '') {
            const segCount = (Array.isArray(e.middlePointList) ? e.middlePointList.length : 0) + 1;
            if (e.labelPosition == null || e.labelPosition === 0 || e.labelPosition > segCount) {
                issues.push({
                    type: 'connector-label-no-position',
                    box: e.id,
                    other: String(e.label),
                    message: `Connector ${e.id} has label "${e.label}" with labelPosition ` +
                        `${e.labelPosition} — this CRASHES the uuBmlDraw renderer on routed ` +
                        `(breakpointed) connectors. Use a segment index 1..${segCount}.`
                });
            }
        }
    }

    // Line segments (connectors, branches, trunks) must not pass THROUGH icon
    // bodies or other icons' label text. The intersection test is strict, so a
    // segment's own plug touching the icon border does not count.
    for (const seg of segments) {
        for (const icon of icons) {
            if (segmentIntersectsRect(seg.a, seg.b, icon)) {
                issues.push({
                    type: 'line-crosses-icon',
                    box: seg.owner,
                    other: icon.e.id,
                    message: `A ${seg.kind} segment of ${seg.owner} passes through icon ${icon.e.id} ` +
                        `("${icon.e.text}") — reroute so lines run in the gaps, never through icons ` +
                        `(for fan trunks: put the groups on different rows, Rule 15).`
                });
            }
            const segLabelRect = iconCaptionRect(icon);
            if (segLabelRect && !(ownerAttached[seg.owner] || new Set()).has(icon.e.id)) {
                if (segmentIntersectsRect(seg.a, seg.b, segLabelRect)) {
                    issues.push({
                        type: 'line-crosses-label',
                        box: seg.owner,
                        other: icon.e.id,
                        message: `A ${seg.kind} segment of ${seg.owner} crosses the label text of icon ` +
                            `${icon.e.id} ("${icon.e.text}") — reroute the line or move the icon.`
                    });
                }
            }
        }
    }

    for (const box of boxes) {
        for (const seg of segments) {
            if (segmentIntersectsRect(seg.a, seg.b, box)) {
                issues.push({
                    type: 'line-under-box',
                    box: box.e.id,
                    other: seg.owner,
                    message: `${box.e.elementType} ${box.e.id} covers a line of ${seg.owner} ` +
                        `(segment ${seg.a.x},${seg.a.y} -> ${seg.b.x},${seg.b.y}). ` +
                        `Move/shrink the box so connector lines stay visible.`
                });
            }
        }
        for (const icon of icons) {
            if (box.x < icon.x + icon.w && box.x + box.w > icon.x && box.y < icon.y + icon.h && box.y + box.h > icon.y) {
                issues.push({
                    type: 'box-over-icon',
                    box: box.e.id,
                    other: icon.e.id,
                    message: `${box.e.elementType} ${box.e.id} overlaps icon ${icon.e.id} ("${icon.e.text}").`
                });
            }
            // Boxes must not cover icon label text either (needs > 8px overlap
            // on both axes so an edge-kiss doesn't false-positive)
            const lr = iconCaptionRect(icon);
            if (lr) {
                const ox = Math.min(box.x + box.w, lr.x + lr.w) - Math.max(box.x, lr.x);
                const oy = Math.min(box.y + box.h, lr.y + lr.h) - Math.max(box.y, lr.y);
                if (ox > 8 && oy > 8) {
                    issues.push({
                        type: 'box-over-label',
                        box: box.e.id,
                        other: icon.e.id,
                        message: `${box.e.elementType} ${box.e.id} covers the label text of icon ` +
                            `${icon.e.id} ("${icon.e.text}") — move the box clear of the label.`
                    });
                }
            }
        }
        for (const other of boxes) {
            if (other === box || other.e.id < box.e.id) continue;
            if (box.x < other.x + other.w && box.x + box.w > other.x && box.y < other.y + other.h && box.y + box.h > other.y) {
                issues.push({
                    type: 'box-overlap',
                    box: box.e.id,
                    other: other.e.id,
                    message: `${box.e.elementType} ${box.e.id} overlaps ${other.e.elementType} ${other.e.id}.`
                });
            }
        }
    }

    // Schema-level value validation — enums the editor/renderer actually accepts
    // (verified against uu_bml_drawg04-iso 1.16.7). Invalid values render as
    // fallbacks at best and break element editing at worst.
    const LINE_ELEMENT_TYPES = new Set(['Connector', 'Flow', 'MultiConnector', 'MultiFlow', 'Transformation']);
    const RELATION_TYPES = new Set(['general', 'aggregation1', 'aggregationN', 'association1', 'associationN',
        'composition1', 'compositionN', 'inheritance', 'custom', 'bidirectional']);
    const LINE_STYLES = new Set(['solid', 'dashed', 'dotted']);
    const ICON_IMPORTANCE = new Set(['objective', 'highest', 'high', 'normal', 'low', 'problem',
        'divider', 'success', 'info', 'warning', 'error']);
    const CALLOUT_IMPORTANCE = new Set([...ICON_IMPORTANCE].filter((v) => v !== 'info'));
    const badValue = (e, prop, allowed) => issues.push({
        type: 'invalid-property',
        box: e.id,
        other: `${prop}=${e[prop]}`,
        message: `${e.elementType} ${e.id} has ${prop} "${e[prop]}" — the editor accepts only ${allowed}.`
    });
    for (const e of Object.values(elementMap)) {
        if ((LINE_ELEMENT_TYPES.has(e.elementType) || e.elementType === 'Block' || e.elementType === 'Uu5Component')
            && e.importance != null && !['normal', 'low'].includes(e.importance)) {
            badValue(e, 'importance', 'normal | low (line and box elements)');
        }
        if (e.elementType === 'Icon' && e.importance != null && !ICON_IMPORTANCE.has(e.importance)) {
            badValue(e, 'importance', [...ICON_IMPORTANCE].join(' | '));
        }
        if (e.elementType === 'Callout' && e.importance != null && !CALLOUT_IMPORTANCE.has(e.importance)) {
            badValue(e, 'importance', [...CALLOUT_IMPORTANCE].join(' | ') + ' (Callout has no "info")');
        }
        if (e.elementType === 'Annotation' && e.importance != null) {
            badValue(e, 'importance', 'nothing — Annotation has no importance property');
        }
        if ((e.elementType === 'Block' || e.elementType === 'Uu5Component')
            && e.textLocation != null && !['top', 'center', 'bottom'].includes(e.textLocation)) {
            badValue(e, 'textLocation', 'top | center | bottom');
        }
        if (e.elementType === 'Connector' || e.elementType === 'MultiConnector') {
            if (e.relationType != null && !RELATION_TYPES.has(e.relationType)) {
                badValue(e, 'relationType', [...RELATION_TYPES].join(' | ')
                    + (e.relationType === 'normal' ? ' — legacy "normal" was renamed to "general" (BR062 1.4.2)' : ''));
            }
            if (e.elementType === 'MultiConnector' && e.relationType === 'bidirectional') {
                badValue(e, 'relationType', 'Connector-only "bidirectional" — on a MultiConnector use bidirectional: true instead');
            }
            if (e.lineStyle != null && !LINE_STYLES.has(e.lineStyle)) {
                badValue(e, 'lineStyle', 'solid | dashed | dotted');
            }
        }
        if (e.elementType === 'Starburst') {
            if (!['less', 'normal', 'more'].includes(e.spikesNumber)) {
                badValue(e, 'spikesNumber', "'less' | 'normal' | 'more' (strings — NOT a numeric count)");
            }
            if ('spikesShape' in e) {
                badValue(e, 'spikesShape', 'nothing — the property does not exist in the schema');
            }
        }
        if ((e.elementType === 'MultiConnector' || e.elementType === 'MultiFlow')
            && Array.isArray(e.endPointList)
            && (e.endPointList.length < 2 || e.endPointList.length > 16)) {
            issues.push({
                type: 'invalid-branch-count',
                box: e.id,
                other: String(e.endPointList.length),
                message: `${e.elementType} ${e.id} has ${e.endPointList.length} branches — ` +
                    `the editor supports 2 to 16 (use connect() for one target, split large fans).`
            });
        }
    }
    return issues;
}

/**
 * ADVISORY layout metrics — numbers to drive down, not errors to fail on.
 *
 * These deliberately do NOT live in checkLayoutIssues(): a non-empty issue list
 * is a hard failure, and both of these can be legitimate. A crossing is
 * sometimes unavoidable in a dense diagram, so a non-zero count is a prompt to
 * re-place icons and look again, never a reason to reject the diagram. Callers
 * are expected to PRINT what comes back and keep going — not to exit on it.
 *
 * - crossings / crossingPairs: line segments of two DIFFERENT connectors that
 *   properly cross. Two lines merely meeting at a shared endpoint are not a
 *   crossing, and each unordered pair of connectors is reported at most once, so
 *   `crossings === crossingPairs.length`.
 * - markersPointingDown: whole-part and inheritance relations drawn with the
 *   whole/parent BELOW its part/child. The convention is whole/parent on top, so
 *   a downward marker reads as an inverted hierarchy. Relations whose ends are
 *   side by side (less than one icon apart in y) state no hierarchy and are
 *   not reported.
 *
 * @param {Object} elementMap - Diagram elementMap
 * @returns {{crossings: number, crossingPairs: Array<Object>, markersPointingDown: Array<Object>}} Advisory metrics
 */
function layoutAdvice(elementMap) {
    const ENDPOINT_EPSILON = 0.5;
    const segments = collectLineSegments(elementMap);
    const crossingPairs = [];
    const countedPairs = new Set();
    const atEndpoint = (p, s) => Math.hypot(p.x - s.a.x, p.y - s.a.y) <= ENDPOINT_EPSILON
        || Math.hypot(p.x - s.b.x, p.y - s.b.y) <= ENDPOINT_EPSILON;
    for (let i = 0; i < segments.length; i++) {
        for (let j = i + 1; j < segments.length; j++) {
            const s1 = segments[i];
            const s2 = segments[j];
            if (s1.owner === s2.owner) continue;
            const key = s1.owner < s2.owner ? `${s1.owner}|${s2.owner}` : `${s2.owner}|${s1.owner}`;
            if (countedPairs.has(key)) continue;
            const hit = segmentIntersection(s1.a, s1.b, s2.a, s2.b);
            if (!hit) continue;
            // Two lines meeting at a shared point (typically the same icon socket)
            // touch, they do not cross.
            if (atEndpoint(hit, s1) && atEndpoint(hit, s2)) continue;
            countedPairs.add(key);
            crossingPairs.push({ a: s1.owner, b: s2.owner, at: { x: hit.x, y: hit.y } });
        }
    }

    const markersPointingDown = [];
    for (const rel of collectStructuralRelations(elementMap)) {
        const wholeIcon = elementMap[rel.whole];
        const partIcon = elementMap[rel.part];
        if (!wholeIcon || !partIcon || !wholeIcon.position || !partIcon.position) continue;
        const dy = wholeIcon.position.y - partIcon.position.y;
        if (Math.abs(dy) <= ICON_SIZE_PX) continue;   // side by side: states no hierarchy
        if (dy < 0) continue;                          // whole/parent above its part: correct
        const wholeText = wholeIcon.text || '';
        const wholeName = wholeText ? `"${wholeText}"` : rel.whole;
        const partName = partIcon.text ? `"${partIcon.text}"` : rel.part;
        const role = rel.marker === 'inheritance' ? 'parent' : 'whole';
        markersPointingDown.push({
            connector: rel.connector,
            whole: rel.whole,
            wholeText,
            message: `${rel.marker} marker on ${rel.connector} points DOWN: the ${role} ${wholeName} sits ` +
                `below ${partName} — a ${role} belongs above, so this reads as an inverted hierarchy.`
        });
    }

    return { crossings: crossingPairs.length, crossingPairs, markersPointingDown };
}

/**
 * Re-seat multiconnector plugs that share one icon side so they sit
 * SYMMETRICALLY around the side's center, only slightly off-center
 * (±8px for two lines, 16px spacing for three) — a second line parked at the
 * icon edge looks detached. Safe for MultiConnector/MultiFlow plugs only:
 * their branch segments are recomputed from the plug position (no stored
 * breakpoints). Plugs are ordered by their trunk's position so the left-going
 * line gets the left socket and lines don't cross at the icon. Idempotent;
 * called from build() and checkLayout().
 */
function balanceMultiConnectorPlugs(elementMap) {
    const SIDES = ['top', 'right', 'bottom', 'left'];
    for (const icon of Object.values(elementMap)) {
        if (icon.elementType !== 'Icon' || !icon.pluggedSocketsMap) continue;
        for (const side of SIDES) {
            const list = icon[side + 'PointList'] || [];
            const entries = [];   // re-seatable multiconnector plugs on this side
            const fixedIdx = new Set(); // sockets used by anything else
            list.forEach((socketId, idx) => {
                for (const ref of icon.pluggedSocketsMap[socketId] || []) {
                    const owner = elementMap[ref.elementId];
                    if (owner && (owner.elementType === 'MultiConnector' || owner.elementType === 'MultiFlow')
                        && owner.plugMap && owner.plugMap[ref.plugId]) {
                        entries.push({ owner, ref, socketId, idx });
                    } else {
                        fixedIdx.add(idx);
                    }
                }
            });
            if (entries.length < 2) continue;

            // Sort by where each line heads (trunk/anchor position; fallback:
            // mean of the owner's other plugs) so socket order matches line order.
            const horizontal = side === 'top' || side === 'bottom';
            const key = (e) => {
                const anchor = Object.values(e.owner.anchorMap || {})[0];
                if (anchor && anchor.position) return horizontal ? anchor.position.x : anchor.position.y;
                const others = Object.values(e.owner.plugMap).filter((p) => p.id !== e.ref.plugId && p.position);
                if (!others.length) return 0;
                const s = others.reduce((a, p) => a + (horizontal ? p.position.x : p.position.y), 0);
                return s / others.length;
            };
            entries.sort((a, b) => key(a) - key(b));

            // Symmetric target indices around the middle: 2 -> mid±1 (8px),
            // 3 -> mid-2/mid/mid+2, 4 -> mid-3/mid-1/mid+1/mid+3, ...
            const mid = horizontal ? 4 : 3;
            const maxIdx = list.length - 1;
            const targets = entries.map((_, i) => Math.round(mid + (i - (entries.length - 1) / 2) * 2));
            const clamped = targets.map((t) => Math.max(0, Math.min(maxIdx, t)));
            const unique = new Set(clamped);
            if (unique.size !== clamped.length) continue;                 // side too crowded
            const participants = new Set(entries.map((e) => e.idx));
            if (clamped.some((t) => fixedIdx.has(t) || (!participants.has(t) && (icon.pluggedSocketsMap[list[t]] || []).length))) {
                continue;                                                  // would collide with another plug
            }

            entries.forEach((e, i) => {
                const newIdx = clamped[i];
                if (newIdx === e.idx) return;
                const newSocketId = list[newIdx];
                // move the reverse-index entry on the icon
                icon.pluggedSocketsMap[e.socketId] =
                    (icon.pluggedSocketsMap[e.socketId] || []).filter((r) => r !== e.ref);
                if (!icon.pluggedSocketsMap[e.socketId].length) delete icon.pluggedSocketsMap[e.socketId];
                (icon.pluggedSocketsMap[newSocketId] = icon.pluggedSocketsMap[newSocketId] || []).push(e.ref);
                // move the plug itself
                const pos = getSocketPositionAtIndex(icon, side, newIdx);
                e.owner.plugMap[e.ref.plugId].socketId = newSocketId;
                e.owner.plugMap[e.ref.plugId].position = { x: snapToGrid(pos.x), y: snapToGrid(pos.y) };
            });
        }
    }
    return elementMap;
}

DiagramBuilder.prototype.checkLayout = function checkLayout() {
    balanceMultiConnectorPlugs(this.elements);
    return checkLayoutIssues(this.elements);
};

DiagramBuilder.prototype.layoutAdvice = function advice() {
    balanceMultiConnectorPlugs(this.elements);
    return layoutAdvice(this.elements);
};

module.exports = {
    // Grid constants
    TILE_SIDE,
    TILE_AREA,
    ICON_SIZE_TILES,
    ICON_SIZE_PX,
    MIN_GAP,
    MIN_SPACING,
    STANDARD_SPACING,
    // Block grid constants
    BLOCK_PADDING,
    BLOCK_STANDARD_SIZE,
    BLOCK_GAP,
    BLOCK_STEP,
    BLOCK_CORNER_INSET,
    // Socket position offsets
    SOCKET_OFFSET_HORIZONTAL_CENTER,
    SOCKET_OFFSET_LEFT_RIGHT_Y,
    SOCKET_OFFSET_BOTTOM_Y,
    // Collision detection constants
    ICON_COLLISION_PADDING,
    ROUTE_AROUND_SPACING,
    // Connection type constants
    RELATION_TYPES,
    POINTER_TYPES,
    LINE_STYLES,
    CONNECTION_PRESETS,
    // Legacy aliases
    GRID_UNIT,
    TILE_SIZE,
    
    // ID generation
    generateId,
    generateHexId,
    generateHexIds,
    resetIdCounter,
    
    // Position helpers
    snapToGrid,
    snapToTile,
    snapToIconGrid,
    textWidthForText,

    // Layout checking
    checkLayoutIssues,
    layoutAdvice,
    balanceMultiConnectorPlugs,
    iconCaptionLines,
    iconBottomOffset,
    calcPointerBase,
    collectPointerSegments,
    snapToGridPosition,
    snapToGridPositionY,
    circleLayout,
    gridLayout,
    horizontalLayout,
    verticalLayout,
    
    // Block position helpers
    blockPosition,
    blockSize,
    iconPositionInBlock,
    generateBlockSockets,
    generateBlockAnchors,
    getBlockSocketPosition,
    
    // Element factories
    STENCILS,
    createIcon,
    createBlock,
    createUu5Component,
    createAnnotation,
    createFloatingAnnotation,
    createCallout,
    createFloatingCallout,
    createStarburst,
    
    // Collision detection and routing
    getIconBounds,
    pointInBounds,
    lineIntersectsBounds,
    findPathCollision,
    routeAroundObstacle,
    getAvailableSocketIndex,
    getSocketPositionAtIndex,
    
    // Connection helpers
    ICON_SIZE,
    getSocketIndex,
    getSocketPosition,
    determineConnectionPoints,
    createConnector,
    createMultiConnector,
    connectChain,
    connectCycle,
    connectFanOut,
    connectFanOutMulti,
    connectFanInMulti,
    // Auto-fit helpers
    createEmptyBounds,
    calculateContentBounds,
    fitDiagramContent,
    
    // Builder
    DiagramBuilder
};
