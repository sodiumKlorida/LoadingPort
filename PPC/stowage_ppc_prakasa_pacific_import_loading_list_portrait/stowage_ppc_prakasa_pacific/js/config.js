// Database utama memakai API Laravel yang sama dengan LPC (lihat api-bridge.js).
const VALID_SIZE_LABELS = ['20 FT', '21 FT', '40 FT'];

function normalizeSizeLabel(value) {
    const ft = Number(String(value ?? '').match(/\d+/)?.[0] || 20);
    const label = `${ft} FT`;
    return VALID_SIZE_LABELS.includes(label) ? label : '20 FT';
}

function sizeFtFromLabel(value) {
    return Number(normalizeSizeLabel(value).replace(/\D/g, ''));
}

function isSingleCellSize(value) {
    return [20, 21].includes(sizeFtFromLabel(value));
}

let databaseRows = [];
let selectedDatabaseRow = null;
let activeBay = 13;
let isProgrammaticScroll = false;
let programmaticScrollTimer = null;

// Sidebar View & Filter State
let sidebarViewMode = 'main'; // 'main' | 'containers'
let sidebarSizeFilter = 'ALL'; // 'ALL' | '20' | '21' | '40'
let sidebarTonnageSort = 'none'; // 'none' | 'asc' | 'desc'

// Drag & Drop State (baik dari slot bay maupun dari list container sidebar)
let draggedItem = null; // { source: 'slot', record: {...} } | { source: 'pool', container: {...} }
let autoScrollRaf = null;
let autoScrollVelocity = 0;

// Urutan tampilan: BAY 13 -> 11 -> 9 -> 7 -> 5 -> 3 -> 1 -> AFTER HATCH
const BAY_IDS = [13, 11, 9, 7, 5, 3, 1, 'AH'];
const ALLOWED_SLOTS = [2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const BAY_SLOTS = { AH: [4, 3], 13: [5, 6, 7, 8] };

const CELL_LAYOUT = {
    2: { row: 2, tier: 84 },
    3: { row: 1, tier: 84 },
    5: { row: 4, tier: 82 },
    6: { row: 2, tier: 82 },
    7: { row: 1, tier: 82 },
    8: { row: 3, tier: 82 },
    9: { row: 4, tier: 4 },
    10: { row: 2, tier: 4 },
    11: { row: 1, tier: 4 },
    12: { row: 3, tier: 4 },
    13: { row: 4, tier: 2 },
    14: { row: 2, tier: 2 },
    15: { row: 1, tier: 2 },
    16: { row: 3, tier: 2 }
};

// Akses storage dibungkus agar aplikasi tetap bisa dibuka pada browser yang memblokir localStorage.
function safeStorageGet(key, fallback = null) {
    try { return window.localStorage.getItem(key) ?? fallback; }
    catch (err) { console.warn('localStorage tidak dapat dibaca:', err); return fallback; }
}
function safeStorageSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; }
    catch (err) { console.error('localStorage tidak dapat ditulis:', err); return false; }
}
function safeStorageRemove(key) {
    try { window.localStorage.removeItem(key); return true; }
    catch (err) { console.error('localStorage tidak dapat dihapus:', err); return false; }
}
function uniqueStowageRecords(items) {
    const unique = new Map();
    items.forEach((record) => {
        const key = String(record.number || '').replace(/\s+/g, '').toUpperCase();
        if (key) unique.set(key, record);
    });
    return [...unique.values()];
}
let storageWarningShown = false;
// Posisi berasal dari Laravel API, bukan dari penyimpanan lokal browser.
let records = [];
const $ = (id) => document.getElementById(id);

