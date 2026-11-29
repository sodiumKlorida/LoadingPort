// Satu kontrol toggle di dock dipakai untuk sidebar desktop dan drawer mobile.
// Breakpoint mengikuti CSS PPC: desktop dimulai pada 1280px.
const isDesktopLayout = () => window.innerWidth >= 1280;

function isSidebarCollapsed() {
  if (isDesktopLayout()) return $("appRoot")?.classList.contains("sidebar-collapsed") || false;
  return $("appSidebar")?.classList.contains("-translate-x-full") || false;
}

function updateDockSidebarToggle() {
  const btn = $("sidebarDockToggle");
  if (!btn) return;
  const collapsed = isSidebarCollapsed();
  btn.innerHTML = collapsed
    ? '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 18l6-6-6-6" /></svg>'
    : '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 18l-6-6 6-6" /></svg>';
  btn.title = collapsed ? "Tampilkan panel samping" : "Sembunyikan panel samping";
  btn.setAttribute("aria-label", btn.title);
  btn.setAttribute("aria-expanded", String(!collapsed));
}

function setSidebarCollapsed(collapsed) {
  const app = $("appRoot");
  if (!app) return;
  if (isDesktopLayout()) app.classList.toggle("sidebar-collapsed", collapsed);
  else if (collapsed) closeMobileSidebar();
  else openMobileSidebar();
  updateDockSidebarToggle();
}

$("sidebarDockToggle")?.addEventListener("click", () => setSidebarCollapsed(!isSidebarCollapsed()));
window.addEventListener("resize", () => {
  if (!isDesktopLayout()) $("appRoot")?.classList.remove("sidebar-collapsed");
  updateDockSidebarToggle();
});
updateDockSidebarToggle();

function printStowage() {
    window.print();
}

function updateHeaderMeta() {
    const ship = ($('shipName')?.value || 'PRAKASA PACIFIC').trim();
    const voy = ($('voyage')?.value || '').trim();
    const date = ($('stowageDate')?.value || '').trim();
    const loading = ($('stowageLoadingPort')?.value || '').trim().toUpperCase();
    const destination = ($('stowageDestinationPort')?.value || '').trim().toUpperCase();
    const label = [ship, voy, date, loading && `${loading} → ${destination}`].filter(Boolean).join(' · ');

    if ($('printSubtitle')) $('printSubtitle').textContent = label;
    if ($('mobileShipSub')) $('mobileShipSub').textContent = label;
}

function updateStowageContext() {
    const ship = ($('shipName')?.value || 'PRAKASA PACIFIC').trim();
    const voyage = ($('voyage')?.value || '').trim();
    const date = ($('stowageDate')?.value || '').trim();
    const loading = ($('stowageLoadingPort')?.value || '').trim().toUpperCase();
    const destination = ($('stowageDestinationPort')?.value || '').trim().toUpperCase();
    const parts = [ship, voyage, date, loading && destination ? `${loading} → ${destination}` : ''];
    const el = $('stowageContextText');
    if (el) el.textContent = parts.filter(Boolean).join(' · ') || 'Informasi stowage belum diisi';
}

function save() {
    // api-bridge.js mengganti fungsi global ini dengan penyimpanan Laravel API.
    // Body di bawah hanya dipakai jika bridge belum termuat, agar UI tetap konsisten.
    updateHeaderMeta();
    updateStowageContext();
    updateSummary();
    renderAvailableContainerCards();
}

function setApiStatus(message, isError = false) {
    const el = $('cloudSyncStatus');
    if (!el) return;
    el.textContent = message;
    el.classList.remove('text-slate-500');
    el.classList.toggle('text-rose-700', Boolean(isError));
    el.classList.toggle('text-emerald-700', !isError);
}

$('shipName').value = 'PRAKASA PACIFIC';
$('voyage').value = '';
if ($('stowageDate')) $('stowageDate').value = '';
if ($('stowageLoadingPort')) $('stowageLoadingPort').value = '';
if ($('stowageDestinationPort')) $('stowageDestinationPort').value = '';
updateHeaderMeta();
updateStowageContext();

function bayLabel(b) {
    return b === 'AH' ? 'AFTER HATCH' : `BAY ${String(b).padStart(2, '0')}`;
}

function getCellNo(bay, slot) {
    if (bay === 'AH') {
        const slotNum = Number(slot);
        return slotNum === 4 ? 'AH482' : slotNum === 3 ? 'AH382' : 'AH' + String(slotNum);
    }
    const p = CELL_LAYOUT[slot];
    return p ? String(bay) + String(p.row) + String(p.tier) : '—';
}

function slotsForBay(bay) {
    return BAY_SLOTS[bay] || ALLOWED_SLOTS;
}

