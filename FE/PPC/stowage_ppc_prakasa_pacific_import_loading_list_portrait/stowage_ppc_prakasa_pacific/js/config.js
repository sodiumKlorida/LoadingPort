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

// Pengelompokan untuk preview/cetak. AFTER HATCH mengikuti BAY 1 agar
// setiap halaman berisi empat panel per Cargo Hold (sama seperti LPC).
const CARGO_HOLD_GROUPS = [
  { id: 2, label: 'CARGO HOLD 2', bays: [13, 11, 9, 7] },
  { id: 1, label: 'CARGO HOLD 1', bays: [5, 3, 1, 'AH'] }
];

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

// Browser storage tidak digunakan sebagai database atau cache sumber data.
// Data posisi selalu dimuat dari Laravel API. Browser storage bukan database.
let records = [];
const $ = (id) => document.getElementById(id);

