(function (P) {
  'use strict';

  const STORAGE_KEY = 'pizarra_boards_v1';
  const MAX_BOARDS = 10;

  let currentSection = 'mine'; // 'mine' | 'trash'
  let searchQuery = '';
  let sortBy = 'lastOpened'; // 'lastOpened' | 'title' | 'createdAt'
  let selectedBoardIds = new Set();

  function loadAllBoards() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveAllBoards(boards) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
    } catch {
      // Si el almacenamiento está lleno, reducimos miniaturas antiguas
      const trimmed = boards.map((b, idx) => (idx > 4 ? { ...b, thumbnail: '' } : b));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      } catch {}
    }
  }

  function generateThumbnail() {
    try {
      const srcCanvas = P.dom.canvas;
      if (!srcCanvas || srcCanvas.width === 0 || srcCanvas.height === 0) return '';
      const thumbW = 360;
      const thumbH = 220;
      const tCanvas = document.createElement('canvas');
      tCanvas.width = thumbW;
      tCanvas.height = thumbH;
      const tctx = tCanvas.getContext('2d');
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, thumbW, thumbH);
      tctx.drawImage(srcCanvas, 0, 0, srcCanvas.width, srcCanvas.height, 0, 0, thumbW, thumbH);
      return tCanvas.toDataURL('image/jpeg', 0.72);
    } catch {
      return '';
    }
  }

  P.saveCurrentBoard = function (withThumbnail = false) {
    if (!P.state.currentBoardId) return;
    const boards = loadAllBoards();
    const titleInput = document.getElementById('board-title');
    const title = (titleInput ? titleInput.value : '').trim() || 'Pizarra sin título';
    const now = Date.now();
    const existingIdx = boards.findIndex(b => b.id === P.state.currentBoardId);

    const payload = {
      id: P.state.currentBoardId,
      title,
      gridStyle: P.state.gridStyle,
      objects: P.cloneObjects(P.state.objects),
      updatedAt: now,
      lastOpened: now,
      createdAt: existingIdx !== -1 ? boards[existingIdx].createdAt : now,
      trashed: false,
      thumbnail: withThumbnail
        ? generateThumbnail()
        : (existingIdx !== -1 ? boards[existingIdx].thumbnail : '')
    };

    if (existingIdx !== -1) {
      boards[existingIdx] = payload;
    } else {
      boards.unshift(payload);
    }

    // Mantener máximo 10 pizarras activas (las más recientes)
    const active = boards.filter(b => !b.trashed).sort((a, b) => b.lastOpened - a.lastOpened).slice(0, MAX_BOARDS);
    const trashed = boards.filter(b => b.trashed).slice(0, MAX_BOARDS);
    saveAllBoards([...active, ...trashed]);
  };

  P.createNewBoard = function () {
    P.commitInlineText();
    P.exitFormulaEditing(true);

    const newId = 'board_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    P.state.currentBoardId = newId;
    P.state.objects = [];
    P.setSelectedIds([]);
    P.state.editingFormulaId = null;
    P.state.zoom = 1;
    P.state.panX = 0;
    P.state.panY = 0;
    P.state.gridStyle = 'grid';

    P.formulaNodes.clear();
    P.dom.overlayLayer.innerHTML = '';

    const titleInput = document.getElementById('board-title');
    if (titleInput) titleInput.value = 'Pizarra sin título';

    document.getElementById('btn-zoom-reset').textContent = '100%';
    P.state.history = [];
    P.state.historyIndex = -1;
    P.pushHistory();

    P.hideHome();
    P.resizeCanvas();
    if (typeof P.setTool === 'function') P.setTool('select');
    else P.state.tool = 'select';
    P.updateSelectionUI();
    P.render();
    P.saveCurrentBoard(true);
  };

  P.openBoard = function (boardId) {
    const boards = loadAllBoards();
    const board = boards.find(b => b.id === boardId);
    if (!board) return;

    if (board.trashed) {
      P.showToast('Restaura la pizarra desde la papelera para abrirla');
      return;
    }

    P.commitInlineText();
    P.exitFormulaEditing(true);

    P.state.currentBoardId = board.id;
    P.state.gridStyle = board.gridStyle || 'grid';
    P.state.objects = P.restoreImages(P.cloneObjects(board.objects || []));
    P.setSelectedIds([]);
    P.state.editingFormulaId = null;
    P.state.zoom = 1;
    P.state.panX = 0;
    P.state.panY = 0;

    P.formulaNodes.clear();
    P.dom.overlayLayer.innerHTML = '';

    const titleInput = document.getElementById('board-title');
    if (titleInput) titleInput.value = board.title || 'Pizarra sin título';

    document.getElementById('btn-zoom-reset').textContent = '100%';
    P.state.history = [];
    P.state.historyIndex = -1;
    P.pushHistory();

    board.lastOpened = Date.now();
    saveAllBoards(boards);

    P.hideHome();
    P.resizeCanvas();
    if (typeof P.setTool === 'function') P.setTool('select');
    else P.state.tool = 'select';
    P.updateSelectionUI();
    P.render();
  };

  P.showHome = function () {
    P.commitInlineText();
    P.exitFormulaEditing(true);
    if (P.state.currentBoardId) {
      P.render();
      P.saveCurrentBoard(true);
    }
    selectedBoardIds.clear();
    const homeView = document.getElementById('home-view');
    if (homeView) homeView.classList.remove('hidden');
    renderHomeList();
  };

  P.hideHome = function () {
    const homeView = document.getElementById('home-view');
    if (homeView) homeView.classList.add('hidden');
  };

  function getGroupLabel(timestamp) {
    const now = new Date();
    const date = new Date(timestamp || Date.now());

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diffDays = Math.floor((startOfToday - new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / 86400000);

    if (diffDays <= 0) return 'Hoy';
    if (diffDays <= 7) return 'Esta semana';
    if (diffDays <= 35) return 'El mes pasado';
    return 'Anteriores';
  }

  function updateSidebarCounts(boards) {
    const activeCount = boards.filter(b => !b.trashed).length;
    const trashCount = boards.filter(b => b.trashed).length;

    const countEl = document.getElementById('home-boards-count');
    if (countEl) countEl.textContent = `${activeCount} / ${MAX_BOARDS}`;

    const trashCountEl = document.getElementById('home-trash-count');
    if (trashCountEl) trashCountEl.textContent = trashCount > 0 ? String(trashCount) : '';

    document.querySelectorAll('.home-nav-btn').forEach(btn => {
      const isCurrent = btn.dataset.section === currentSection;
      btn.classList.toggle('bg-[#e2e8f0]', isCurrent);
      btn.classList.toggle('text-slate-900', isCurrent);
      btn.classList.toggle('font-semibold', isCurrent);
      btn.classList.toggle('text-slate-600', !isCurrent);
    });
  }

  function updateToolbarSelectionState(visibleBoards) {
    const selectAllCb = document.getElementById('home-select-all');
    const deleteBtn = document.getElementById('home-btn-delete');
    const restoreBtn = document.getElementById('home-btn-restore');

    const count = selectedBoardIds.size;
    if (selectAllCb) {
      selectAllCb.checked = visibleBoards.length > 0 && count === visibleBoards.length;
    }
    if (deleteBtn) {
      deleteBtn.disabled = count === 0;
      deleteBtn.title = currentSection === 'trash' ? 'Eliminar definitivamente' : 'Mover a la papelera';
    }
    if (restoreBtn) {
      restoreBtn.classList.toggle('hidden', currentSection !== 'trash' || count === 0);
    }
  }

  function renderHomeList() {
    const container = document.getElementById('home-boards-container');
    if (!container) return;

    const allBoards = loadAllBoards();
    updateSidebarCounts(allBoards);

    let list = allBoards.filter(b => (currentSection === 'trash' ? b.trashed : !b.trashed));

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(b => (b.title || 'Pizarra sin título').toLowerCase().includes(q));
    }

    if (sortBy === 'title') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sortBy === 'createdAt') {
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    } else {
      list.sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0));
    }

    list = list.slice(0, MAX_BOARDS);
    updateToolbarSelectionState(list);

    container.innerHTML = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'flex flex-col items-center justify-center py-20 text-slate-400';
      empty.innerHTML = `
        <svg class="w-14 h-14 mb-3 opacity-50" fill="none" stroke="currentColor" stroke-width="1.4" viewBox="0 0 24 24">
          <rect x="3" y="4" width="18" height="14" rx="2"></rect>
          <path d="M8 20h8M12 18v2"></path>
        </svg>
        <p class="text-sm font-medium text-slate-500">
          ${currentSection === 'trash' ? 'La papelera está vacía' : 'Aún no tienes pizarras guardadas'}
        </p>
        ${currentSection === 'mine' ? '<p class="text-xs text-slate-400 mt-1">Haz clic en "Nueva pizarra" para comenzar</p>' : ''}
      `;
      container.appendChild(empty);
      return;
    }

    const groupsOrder = ['Hoy', 'Esta semana', 'El mes pasado', 'Anteriores'];
    const groups = {};
    list.forEach(b => {
      const label = getGroupLabel(b.lastOpened);
      if (!groups[label]) groups[label] = [];
      groups[label].push(b);
    });

    groupsOrder.forEach(groupName => {
      const items = groups[groupName];
      if (!items || items.length === 0) return;

      const section = document.createElement('section');
      section.className = 'mb-8';

      const heading = document.createElement('h2');
      heading.className = 'text-xl font-bold text-slate-800 mb-3.5 tracking-tight';
      heading.textContent = groupName;
      section.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5';

      items.forEach(board => {
        const isChecked = selectedBoardIds.has(board.id);
        const card = document.createElement('div');
        card.className = 'group relative flex flex-col cursor-pointer';

        const previewBg = board.thumbnail
          ? `<img src="${board.thumbnail}" alt="${board.title}" class="w-full h-full object-cover" />`
          : `<div class="w-full h-full bg-white" style="background-image: linear-gradient(#e5e7eb 1px, transparent 1px), linear-gradient(90deg, #e5e7eb 1px, transparent 1px); background-size: 16px 16px;"></div>`;

        card.innerHTML = `
          <div class="relative aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border ${isChecked ? 'border-[#0078d7] ring-2 ring-[#0078d7]/25' : 'border-slate-200 group-hover:border-[#0078d7]/60'} shadow-sm group-hover:shadow-md transition">
            ${previewBg}
            <label class="board-select-label absolute top-2 left-2 z-10 w-6 h-6 rounded-md bg-white/90 border border-slate-300 flex items-center justify-center shadow-xs ${isChecked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition cursor-pointer" title="Seleccionar">
              <input type="checkbox" class="board-checkbox w-3.5 h-3.5 accent-[#0078d7] cursor-pointer" ${isChecked ? 'checked' : ''} />
            </label>
          </div>
          <div class="mt-2 px-0.5 flex items-center justify-between gap-2">
            <span class="text-sm italic text-slate-600 group-hover:text-slate-900 truncate">${board.title || 'Pizarra sin título'}</span>
          </div>
        `;

        const checkbox = card.querySelector('.board-checkbox');
        const label = card.querySelector('.board-select-label');
        label.addEventListener('click', (e) => e.stopPropagation());
        checkbox.addEventListener('change', (e) => {
          if (e.target.checked) selectedBoardIds.add(board.id);
          else selectedBoardIds.delete(board.id);
          renderHomeList();
        });

        card.addEventListener('click', () => {
          P.openBoard(board.id);
        });

        grid.appendChild(card);
      });

      section.appendChild(grid);
      container.appendChild(section);
    });
  }

  P.initHome = function () {
    const btnNew = document.getElementById('home-btn-new');
    const searchInput = document.getElementById('home-search-input');
    const sortSelect = document.getElementById('home-sort-select');
    const selectAllCb = document.getElementById('home-select-all');
    const deleteBtn = document.getElementById('home-btn-delete');
    const restoreBtn = document.getElementById('home-btn-restore');
    const btnBackHome = document.getElementById('btn-back-home');

    if (btnNew) btnNew.addEventListener('click', P.createNewBoard);
    if (btnBackHome) btnBackHome.addEventListener('click', P.showHome);

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderHomeList();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        sortBy = e.target.value;
        renderHomeList();
      });
    }

    document.querySelectorAll('.home-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        currentSection = btn.dataset.section;
        selectedBoardIds.clear();
        renderHomeList();
      });
    });

    if (selectAllCb) {
      selectAllCb.addEventListener('change', (e) => {
        const allBoards = loadAllBoards();
        const visible = allBoards.filter(b => (currentSection === 'trash' ? b.trashed : !b.trashed)).slice(0, MAX_BOARDS);
        selectedBoardIds.clear();
        if (e.target.checked) {
          visible.forEach(b => selectedBoardIds.add(b.id));
        }
        renderHomeList();
      });
    }

    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        if (selectedBoardIds.size === 0) return;
        let boards = loadAllBoards();
        if (currentSection === 'trash') {
          boards = boards.filter(b => !selectedBoardIds.has(b.id));
          P.showToast('Pizarras eliminadas definitivamente');
        } else {
          boards.forEach(b => {
            if (selectedBoardIds.has(b.id)) b.trashed = true;
          });
          P.showToast('Movido a la papelera');
        }
        saveAllBoards(boards);
        selectedBoardIds.clear();
        renderHomeList();
      });
    }

    if (restoreBtn) {
      restoreBtn.addEventListener('click', () => {
        if (selectedBoardIds.size === 0) return;
        const boards = loadAllBoards();
        boards.forEach(b => {
          if (selectedBoardIds.has(b.id)) {
            b.trashed = false;
            b.lastOpened = Date.now();
          }
        });
        saveAllBoards(boards);
        selectedBoardIds.clear();
        P.showToast('Pizarras restauradas');
        renderHomeList();
      });
    }

    // Mostrar pantalla de inicio al abrir la aplicación
    P.showHome();
  };
})(window.Pizarra);