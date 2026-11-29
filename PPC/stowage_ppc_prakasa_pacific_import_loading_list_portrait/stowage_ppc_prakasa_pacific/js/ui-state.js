// Sidebar desktop dapat disembunyikan; pada layar kecil berfungsi sebagai drawer.
function setSidebarCollapsed(collapsed) {
 const app=$('appRoot'); if(!app) return;
 if(window.innerWidth>=1280){
  app.classList.toggle('sidebar-collapsed',collapsed);
  $('showSidebarBtn')?.classList.toggle('hidden',!collapsed);
  $('hideSidebarBtn')?.classList.toggle('hidden',collapsed);
 }
 else if(collapsed) closeMobileSidebar(); else openMobileSidebar();
}
$('hideSidebarBtn')?.addEventListener('click',()=>setSidebarCollapsed(true));
$('showSidebarBtn')?.addEventListener('click',()=>setSidebarCollapsed(false));
window.addEventListener('resize',()=>{
 const app=$('appRoot');
 if(window.innerWidth<1280){
  app?.classList.remove('sidebar-collapsed');
  $('showSidebarBtn')?.classList.add('hidden');
  $('hideSidebarBtn')?.classList.add('hidden');
 } else {
  const collapsed=app?.classList.contains('sidebar-collapsed') || false;
  $('showSidebarBtn')?.classList.toggle('hidden',!collapsed);
  $('hideSidebarBtn')?.classList.toggle('hidden',collapsed);
 }
});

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

