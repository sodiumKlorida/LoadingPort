// Print renderer PPC: empat Bay per halaman A4 agar zona ON DECK, COVER,
// dan IN HOLE tidak terpotong. Grid 2 kolom untuk portrait maupun landscape.
// AFTER HATCH mengikuti BAY 1 lewat CARGO_HOLD_GROUPS di config.js.
(() => {
  const bayKey = (panel) => panel?.dataset?.bayPanel ?? panel?.id?.replace('panel-', '') ?? '';
  const bayOrder = (key) => {
    const index = (typeof BAY_IDS !== 'undefined' ? BAY_IDS : []).findIndex((bay) => String(bay) === String(key));
    return index >= 0 ? index : (typeof BAY_IDS !== 'undefined' ? BAY_IDS.length : 99);
  };

  // Semua bay memakai grid cetak yang identik: 4 kolom x 4 baris dengan
  // separator COVER. Bay 13 / AFTER HATCH yang jumlah cell-nya lebih sedikit
  // tetap ditempatkan di baris yang sama supaya posisi y-nya konsisten.
  function normalizePrintPanel(clone) {
    const body = clone.querySelector(':scope > div:nth-child(2)');
    if (!body) return;

    const bay = String(bayKey(clone));
    const cards = new Map();
    clone.querySelectorAll('.slot-card').forEach((card) => {
      const slot = String(card.dataset.slot ?? '');
      if (slot) cards.set(slot, card);
    });

    const rows = bay === 'AH'
      ? [null, ['4', '3'], null, null]
      : [['2', '3'], ['5', '6', '7', '8'], ['9', '10', '11', '12'], ['13', '14', '15', '16']];

    const makeRow = (slots) => {
      const row = document.createElement('div');
      row.className = 'print-uniform-row';
      const columns = bay === 'AH' && slots ? ['', ...slots, ''] : slots || ['', '', '', ''];
      columns.forEach((slot) => {
        const card = slot && cards.get(slot);
        if (card) {
          row.appendChild(card);
        } else {
          const empty = document.createElement('div');
          empty.className = 'print-uniform-empty';
          row.appendChild(empty);
        }
      });
      return row;
    };

    const slotsWrap = document.createElement('div');
    slotsWrap.className = 'print-uniform-slots';
    rows.forEach((slots, rowIndex) => {
      if (rowIndex === 2) {
        const cover = document.createElement('div');
        cover.className = 'print-uniform-cover';
        cover.innerHTML = '<span>COVER</span>';
        slotsWrap.appendChild(cover);
      }
      slotsWrap.appendChild(makeRow(slots));
    });

    const vmovWrap = document.createElement('div');
    vmovWrap.className = 'print-uniform-vmov';
    Array.from(body.querySelectorAll('aside')).forEach((aside) => vmovWrap.appendChild(aside));

    const uniform = document.createElement('div');
    uniform.className = 'print-uniform-body';
    uniform.append(slotsWrap, vmovWrap);
    body.replaceChildren(uniform);
    clone.classList.add('print-uniform');
  }

  function buildPrintPages() {
    const landscape = window.printOrientation === 'landscape';
    const source = document.getElementById('bays');
    if (!source) return;

    document.getElementById('printPages')?.remove();
    const panels = Array.from(source.querySelectorAll('.bay-panel'))
      .sort((a, b) => bayOrder(bayKey(a)) - bayOrder(bayKey(b)));
    if (!panels.length) return;

    // Bay termasuk "AH" dipetakan sebagai string, bukan Number().
    const holdByBay = new Map();
    (typeof CARGO_HOLD_GROUPS !== 'undefined' ? CARGO_HOLD_GROUPS : []).forEach((group) => {
      group.bays.forEach((bay) => holdByBay.set(String(bay), group));
    });

    const items = panels.map((panel) => ({
      panel,
      hold: holdByBay.get(String(bayKey(panel))) || null
    }));
    if (!items.length) return;

    // Empat panel per halaman: dua baris panel, sehingga seluruh slot dan
    // ringkasan V.MOV tetap terbaca jelas di kertas A4.
    const perPage = 4;
    const pages = [];
    for (let index = 0; index < items.length; index += perPage) {
      pages.push(items.slice(index, index + perPage));
    }

    const target = document.createElement('main');
    target.id = 'printPages';
    target.className = 'hidden print:block print:w-full print:m-0 print:p-0';

    pages.forEach((pageItems, pageIndex) => {
      const page = document.createElement('section');
      page.className = 'print-page hidden print:flex print:w-full print:box-border print:flex-col print:gap-[1mm] print:px-[1mm] print:py-[1mm]';

      // Header diulang di setiap halaman agar PDF dua halaman tetap jelas.
      const header = document.getElementById('printHeader');
      if (header) {
        const headerClone = header.cloneNode(true);
        headerClone.removeAttribute('id');
        headerClone.className = 'print:flex print:h-[9mm] print:min-h-[9mm] print:max-h-[9mm] print:shrink-0 print:items-center print:justify-between print:gap-[0.5mm] print:border-b-2 print:border-slate-900 print:px-[2mm] print:pb-[0.5mm]';
        page.appendChild(headerClone);
      }

      let activeHold = null;
      let activeGrid = null;

      pageItems.forEach(({ panel: sourcePanel, hold }) => {
        if (hold && hold !== activeHold) {
          activeHold = hold;

          const holdBox = document.createElement('div');
          holdBox.className = 'print:flex print:flex-col print:rounded print:border print:border-slate-800 print:p-[1mm]';

          const holdLabel = document.createElement('div');
          holdLabel.className = 'print:flex print:items-center print:justify-between print:border-b print:border-slate-400 print:px-[1mm] print:pb-[0.5mm] print:text-[6pt] print:font-extrabold print:tracking-widest print:text-slate-900';
          holdLabel.textContent = hold.label || 'CARGO HOLD';
          holdBox.appendChild(holdLabel);

          activeGrid = document.createElement('div');
          activeGrid.className = 'print-bay-grid cols-2 print:grid print:grid-cols-2 print:gap-[1mm] print:content-start';
          holdBox.appendChild(activeGrid);
          page.appendChild(holdBox);
        }

        if (!activeGrid) {
          activeGrid = document.createElement('div');
          activeGrid.className = 'print-bay-grid cols-2 print:grid print:grid-cols-2 print:gap-[1mm] print:content-start';
          page.appendChild(activeGrid);
        }

        const clone = sourcePanel.cloneNode(true);
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));

        clone.classList.remove(
          'min-h-[300px]',
          'md:min-h-[310px]',
          'lg:min-h-[300px]',
          'print:h-[126mm]',
          'print:min-h-[126mm]',
          'print:max-h-[126mm]'
        );
        if (landscape) {
          clone.classList.add('print:h-[82mm]', 'print:min-h-[82mm]', 'print:max-h-[82mm]');
        } else {
          clone.classList.add('print:h-[126mm]', 'print:min-h-[126mm]', 'print:max-h-[126mm]');
        }
        clone.classList.add(
          'print:flex-none',
          'print:w-full',
          'print:min-w-0',
          'print:break-inside-avoid',
          'print:rounded',
          'print:shadow-none'
        );
        normalizePrintPanel(clone);
        activeGrid.appendChild(clone);
      });

      target.appendChild(page);
    });

    document.body.appendChild(target);
  }

  window.addEventListener('beforeprint', buildPrintPages);
  window.addEventListener('afterprint', () => document.getElementById('printPages')?.remove());
  window.buildStowagePrintPreview = buildPrintPages;
})();
