(function (P) {
  'use strict';

  const CLIP_PREFIX = '__PIZARRA_CLIP__:';
  const STORAGE_KEY = 'pizarra_clipboard_v1';
  const CASCADE_STEP = 24;

  let contextMenuEl = null;
  let lastPasteEventAt = 0;

  // ==================== UTILIDADES ====================

  function isTypingTarget(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'math-field' || el.isContentEditable;
  }

  P.isTypingInEditable = function (e) {
    if (e && isTypingTarget(e.target)) return true;
    if (isTypingTarget(document.activeElement)) return true;
    if (e && typeof e.composedPath === 'function') {
      for (const node of e.composedPath()) {
        if (isTypingTarget(node)) return true;
      }
    }
    return false;
  };

  function isBoardBlocked() {
    const homeView = document.getElementById('home-view');
    if (homeView && !homeView.classList.contains('hidden')) return true;
    if (P.isPdfSelecting) return true;
    return false;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function plainTextToHtml(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(line => escapeHtml(line))
      .join('<br>');
  }

  function translateItem(obj, dx, dy) {
    if (!obj) return;
    if (typeof P.translateObject === 'function') {
      P.translateObject(obj, dx, dy);
      return;
    }
    if (obj.type === 'pen') {
      obj.points = (obj.points || []).map(p => ({ x: p.x + dx, y: p.y + dy }));
    } else if (['line', 'arrow', 'rect', 'ellipse', 'shape'].includes(obj.type)) {
      obj.x1 += dx;
      obj.y1 += dy;
      obj.x2 += dx;
      obj.y2 += dy;
    } else {
      obj.x += dx;
      obj.y += dy;
    }
  }

  function getGroupBounds(objs) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    objs.forEach(obj => {
      let b;
      if (obj.type === 'formula') {
        const scale = obj.scale || 1;
        b = { x: obj.x, y: obj.y, w: 120 * scale, h: 48 * scale };
      } else {
        b = P.getObjectBounds(obj);
      }
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w;
      if (b.y + b.h > maxY) maxY = b.y + b.h;
    });

    if (!isFinite(minX)) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function getViewportWorldRect() {
    const r = P.dom.boardContainer.getBoundingClientRect();
    const tl = P.screenToWorld(0, 0);
    const br = P.screenToWorld(r.width || 1280, r.height || 720);
    return { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };
  }

  function rectsIntersect(a, b) {
    return !(
      a.x + a.w < b.x ||
      a.x > b.x + b.w ||
      a.y + a.h < b.y ||
      a.y > b.y + b.h
    );
  }

  function saveClipboardToStorage(payload) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Si el portapapeles contiene imágenes pesadas, se conserva en memoria
    }
  }

  function loadClipboardFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && Array.isArray(parsed.items) ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeSystemMarker(token) {
    const marker = CLIP_PREFIX + token;
    let copied = false;
    const ta = document.createElement('textarea');
    ta.value = marker;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);

    try {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, marker.length);
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    } finally {
      ta.remove();
    }

    if (!copied && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(marker).catch(() => {});
    }
    return copied;
  }

  function resolveClipboardItems(preferredToken) {
    if (preferredToken) {
      if (P.state.clipboardToken === preferredToken && P.state.clipboard && P.state.clipboard.length > 0) {
        return {
          items: P.state.clipboard,
          fromCut: !!P.state.clipboardFromCut,
          sameMemory: true
        };
      }
      const stored = loadClipboardFromStorage();
      if (stored && stored.token === preferredToken && stored.items.length > 0) {
        return {
          items: stored.items,
          fromCut: !!stored.fromCut,
          sameMemory: false
        };
      }
    }

    if (P.state.clipboard && P.state.clipboard.length > 0) {
      return {
        items: P.state.clipboard,
        fromCut: !!P.state.clipboardFromCut,
        sameMemory: true
      };
    }

    const stored = loadClipboardFromStorage();
    if (stored && stored.items.length > 0) {
      return {
        items: stored.items,
        fromCut: !!stored.fromCut,
        sameMemory: false
      };
    }

    return null;
  }

  // ==================== COPIAR, CORTAR, PEGAR, DUPLICAR ====================

  P.getSelectedObjects = function () {
    const selectedSet = new Set(P.state.selectedIds || []);
    return P.state.objects.filter(o => selectedSet.has(o.id));
  };

  P.copySelected = function (showFeedback = true) {
    const selectedObjs = P.getSelectedObjects();
    if (selectedObjs.length === 0) {
      if (showFeedback) P.showToast('Selecciona uno o más elementos para copiar');
      return false;
    }

    const cloned = P.cloneObjects(selectedObjs);
    const token = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

    P.state.clipboard = cloned;
    P.state.clipboardToken = token;
    P.state.clipboardFromCut = false;
    P.state.clipboardPasteCount = 0;

    saveClipboardToStorage({
      token,
      items: cloned,
      fromCut: false,
      createdAt: Date.now()
    });

    writeSystemMarker(token);

    if (showFeedback) {
      P.showToast(
        cloned.length === 1
          ? '1 elemento copiado (Ctrl+V para pegar)'
          : `${cloned.length} elementos copiados (Ctrl+V para pegar)`
      );
    }
    return true;
  };

  P.cutSelected = function () {
    const selectedObjs = P.getSelectedObjects();
    if (selectedObjs.length === 0) {
      P.showToast('Selecciona uno o más elementos para cortar');
      return false;
    }

    const ok = P.copySelected(false);
    if (!ok) return false;

    P.state.clipboardFromCut = true;
    const stored = loadClipboardFromStorage();
    if (stored && stored.token === P.state.clipboardToken) {
      stored.fromCut = true;
      saveClipboardToStorage(stored);
    }

    const count = selectedObjs.length;
    P.deleteSelected();
    P.showToast(
      count === 1
        ? '1 elemento cortado (Ctrl+V para pegar)'
        : `${count} elementos cortados (Ctrl+V para pegar)`
    );
    return true;
  };

  P.pasteInternal = function (exactPosition = false, preferredToken = null) {
    const resolved = resolveClipboardItems(preferredToken);
    if (!resolved || resolved.items.length === 0) {
      P.showToast('No hay elementos copiados para pegar');
      return false;
    }

    const countBefore = resolved.sameMemory ? (P.state.clipboardPasteCount || 0) : 0;
    const newItems = P.cloneObjects(resolved.items);

    let dx = 0;
    let dy = 0;

    if (!exactPosition) {
      if (resolved.fromCut) {
        dx = countBefore * CASCADE_STEP;
        dy = countBefore * CASCADE_STEP;
      } else {
        dx = (countBefore + 1) * CASCADE_STEP;
        dy = (countBefore + 1) * CASCADE_STEP;
      }
    }

    // Si el grupo quedaría fuera de la vista actual, lo centramos en pantalla
    const origBounds = getGroupBounds(newItems);
    if (origBounds && !exactPosition) {
      const shifted = {
        x: origBounds.x + dx,
        y: origBounds.y + dy,
        w: origBounds.w,
        h: origBounds.h
      };
      const vp = getViewportWorldRect();
      if (!rectsIntersect(shifted, vp)) {
        const targetCx = vp.x + vp.w / 2;
        const targetCy = vp.y + vp.h / 2;
        dx = targetCx - (origBounds.x + origBounds.w / 2);
        dy = targetCy - (origBounds.y + origBounds.h / 2);
      }
    }

    newItems.forEach(item => {
      item.id = P.uid();
      translateItem(item, dx, dy);
    });

    P.restoreImages(newItems);
    P.state.objects.push(...newItems);

    if (resolved.sameMemory) {
      P.state.clipboardPasteCount = countBefore + 1;
    }

    P.setTool('select');
    P.setSelectedIds(newItems.map(o => o.id));
    P.updateSelectionUI();
    P.pushHistory();
    P.render();

    P.showToast(
      newItems.length === 1
        ? '1 elemento pegado'
        : `${newItems.length} elementos pegados`
    );
    return true;
  };

  P.pasteImageBlob = function (blob) {
    if (!blob) return false;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 520;
        const ratio = img.width > maxW ? maxW / img.width : 1;
        const w = img.width * ratio;
        const h = img.height * ratio;
        const rect = P.dom.boardContainer.getBoundingClientRect();
        const pos = P.screenToWorld(
          (rect.width || 1280) / 2 - w / 2,
          (rect.height || 720) / 2 - h / 2
        );
        const obj = {
          id: P.uid(),
          type: 'image',
          x: pos.x,
          y: pos.y,
          width: w,
          height: h,
          src: ev.target.result,
          opacity: P.state.opacity !== undefined ? P.state.opacity : 1,
          _imgEl: img
        };
        P.state.objects.push(obj);
        P.setTool('select');
        P.setSelectedIds([obj.id]);
        P.updateSelectionUI();
        P.pushHistory();
        P.render();
        P.showToast('Imagen pegada desde el portapapeles');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(blob);
    return true;
  };

  P.pasteExternalText = function (text) {
    const clean = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (!clean.trim()) return false;

    const rect = P.dom.boardContainer.getBoundingClientRect();
    const center = P.screenToWorld((rect.width || 1280) / 2, (rect.height || 720) / 2);
    const fs = P.state.fontSize || 24;
    const obj = {
      id: P.uid(),
      type: 'text',
      x: Math.round(center.x - 100),
      y: Math.round(center.y - fs / 2),
      width: null,
      text: clean,
      html: plainTextToHtml(clean),
      fontFamily: P.state.fontFamily || 'Inter, sans-serif',
      fontSize: fs,
      strokeColor: P.state.strokeColor || '#1e293b',
      bgColor: 'transparent',
      borderColor: 'transparent',
      borderWidth: 0,
      lineHeight: 1.3,
      align: 'left',
      rotation: 0,
      opacity: P.state.opacity !== undefined ? P.state.opacity : 1
    };

    const bounds = P.getObjectBounds(obj);
    obj.x = Math.round(center.x - bounds.w / 2);
    obj.y = Math.round(center.y - bounds.h / 2);

    P.state.objects.push(obj);
    P.setTool('select');
    P.setSelectedIds([obj.id]);
    P.updateSelectionUI();
    P.pushHistory();
    P.render();
    P.showToast('Texto pegado desde el portapapeles');
    return true;
  };

  P.pasteFromSystemOrInternal = async function (exactPosition = false) {
    if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find(t => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            P.pasteImageBlob(blob);
            return true;
          }
        }
      } catch {
        // Sin permiso de lectura asíncrona (ej. file://): seguimos con texto/interno
      }
    }

    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.startsWith(CLIP_PREFIX)) {
          return P.pasteInternal(exactPosition, text.slice(CLIP_PREFIX.length).trim());
        }
        if (text && text.trim()) {
          return P.pasteExternalText(text);
        }
      } catch {
        // Continuar al respaldo interno
      }
    }

    return P.pasteInternal(exactPosition);
  };

  P.triggerPasteFallback = function (exactPosition = false) {
    const startTs = lastPasteEventAt;
    setTimeout(() => {
      if (lastPasteEventAt === startTs) {
        P.pasteInternal(exactPosition);
      }
    }, 60);
  };

  P.duplicateSelected = function () {
    const selectedObjs = P.getSelectedObjects();
    if (selectedObjs.length === 0) {
      P.showToast('Selecciona uno o más elementos para duplicar');
      return false;
    }

    const clones = P.cloneObjects(selectedObjs);
    clones.forEach(item => {
      item.id = P.uid();
      translateItem(item, CASCADE_STEP, CASCADE_STEP);
    });

    P.restoreImages(clones);
    P.state.objects.push(...clones);
    P.setTool('select');
    P.setSelectedIds(clones.map(o => o.id));
    P.updateSelectionUI();
    P.pushHistory();
    P.render();
    P.showToast(
      clones.length === 1
        ? '1 elemento duplicado'
        : `${clones.length} elementos duplicados`
    );
    return true;
  };

  // ==================== ORDEN DE CAPAS (Z-ORDER) ====================

  P.changeSelectionZOrder = function (action) {
    const selSet = new Set(P.state.selectedIds || []);
    if (selSet.size === 0) return false;

    const objs = P.state.objects;
    let changed = false;

    if (action === 'front') {
      const rest = objs.filter(o => !selSet.has(o.id));
      const sel = objs.filter(o => selSet.has(o.id));
      const next = [...rest, ...sel];
      changed = next.some((o, i) => o !== objs[i]);
      if (changed) P.state.objects = next;
    } else if (action === 'back') {
      const sel = objs.filter(o => selSet.has(o.id));
      const rest = objs.filter(o => !selSet.has(o.id));
      const next = [...sel, ...rest];
      changed = next.some((o, i) => o !== objs[i]);
      if (changed) P.state.objects = next;
    } else if (action === 'forward') {
      for (let i = objs.length - 2; i >= 0; i--) {
        if (selSet.has(objs[i].id) && !selSet.has(objs[i + 1].id)) {
          const tmp = objs[i];
          objs[i] = objs[i + 1];
          objs[i + 1] = tmp;
          changed = true;
        }
      }
    } else if (action === 'backward') {
      for (let i = 1; i < objs.length; i++) {
        if (selSet.has(objs[i].id) && !selSet.has(objs[i - 1].id)) {
          const tmp = objs[i];
          objs[i] = objs[i - 1];
          objs[i - 1] = tmp;
          changed = true;
        }
      }
    }

    if (changed) {
      P.pushHistory();
      P.render();
    }
    return changed;
  };

  // ==================== MENÚ CONTEXTUAL (CLIC DERECHO WINDOWS) ====================

  P.hideContextMenu = function () {
    if (contextMenuEl) {
      contextMenuEl.classList.add('hidden');
    }
  };

  function buildContextMenu() {
    if (contextMenuEl) return contextMenuEl;

    const menu = document.createElement('div');
    menu.id = 'board-context-menu';
    menu.className = 'hidden fixed z-[70] w-56 bg-white border border-slate-200 rounded-xl shadow-2xl py-1.5 text-xs text-slate-700 select-none';
    menu.addEventListener('click', (e) => e.stopPropagation());
    menu.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(menu);
    contextMenuEl = menu;
    return menu;
  }

  function addMenuItem(menu, label, shortcut, disabled, danger, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !!disabled;
    btn.className = [
      'w-full px-3.5 py-1.5 flex items-center justify-between gap-3 text-left transition',
      danger
        ? 'text-red-600 hover:bg-red-50'
        : 'text-slate-700 hover:bg-[#e6f2fb] hover:text-[#0078d7]',
      'disabled:opacity-40 disabled:pointer-events-none'
    ].join(' ');
    btn.innerHTML = `<span class="font-medium">${label}</span><span class="text-[10px] text-slate-400 font-normal">${shortcut || ''}</span>`;
    btn.addEventListener('click', () => {
      P.hideContextMenu();
      onClick();
    });
    menu.appendChild(btn);
  }

  function addMenuDivider(menu) {
    const hr = document.createElement('div');
    hr.className = 'h-px bg-slate-200 my-1';
    menu.appendChild(hr);
  }

  function openContextMenuAt(clientX, clientY) {
    if (P.dom.gridDropdown) P.dom.gridDropdown.classList.add('hidden');
    if (P.dom.guidesDropdown) P.dom.guidesDropdown.classList.add('hidden');
    if (P.dom.saveMenu) P.dom.saveMenu.classList.add('hidden');
    if (typeof P.closeTextPopovers === 'function') P.closeTextPopovers();

    const menu = buildContextMenu();
    menu.innerHTML = '';

    const hasSel = (P.state.selectedIds || []).length > 0;
    const hasClip = (P.state.clipboard && P.state.clipboard.length > 0) || !!loadClipboardFromStorage();
    const hasAnyObj = P.state.objects.length > 0;

    addMenuItem(menu, 'Cortar', 'Ctrl+X', !hasSel, false, () => P.cutSelected());
    addMenuItem(menu, 'Copiar', 'Ctrl+C', !hasSel, false, () => P.copySelected(true));
    addMenuItem(menu, 'Pegar', 'Ctrl+V', !hasClip && !(navigator.clipboard && navigator.clipboard.readText), false, () => P.pasteFromSystemOrInternal(false));
    addMenuItem(menu, 'Duplicar', 'Ctrl+D', !hasSel, false, () => P.duplicateSelected());

    addMenuDivider(menu);

    addMenuItem(menu, 'Traer al frente', 'Ctrl+]', !hasSel, false, () => P.changeSelectionZOrder('front'));
    addMenuItem(menu, 'Enviar al fondo', 'Ctrl+[', !hasSel, false, () => P.changeSelectionZOrder('back'));

    addMenuDivider(menu);

    addMenuItem(menu, 'Seleccionar todo', 'Ctrl+A', !hasAnyObj, false, () => {
      P.setTool('select');
      P.setSelectedIds(P.state.objects.map(o => o.id));
      P.updateSelectionUI();
      P.render();
    });

    addMenuItem(menu, 'Eliminar', 'Supr', !hasSel, true, () => P.deleteSelected());

    menu.classList.remove('hidden');
    const mw = menu.offsetWidth || 224;
    const mh = menu.offsetHeight || 240;
    const left = Math.min(window.innerWidth - mw - 8, Math.max(8, clientX));
    const top = Math.min(window.innerHeight - mh - 8, Math.max(8, clientY));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }

  // ==================== INICIALIZACIÓN ====================

  P.initClipboard = function () {
    // Restaurar portapapeles previo si existe
    const stored = loadClipboardFromStorage();
    if (stored && stored.items && stored.items.length > 0) {
      P.state.clipboard = stored.items;
      P.state.clipboardToken = stored.token;
      P.state.clipboardFromCut = !!stored.fromCut;
      P.state.clipboardPasteCount = 0;
    }

    // Evento nativo paste (permite pegar capturas de pantalla, imágenes, texto y objetos internos)
    document.addEventListener('paste', (e) => {
      if (isBoardBlocked()) return;
      if (P.isTypingInEditable(e)) return;

      lastPasteEventAt = Date.now();
      const cd = e.clipboardData || window.clipboardData;

      if (cd && cd.items) {
        for (let i = 0; i < cd.items.length; i++) {
          const item = cd.items[i];
          if (item.type && item.type.startsWith('image/')) {
            e.preventDefault();
            const blob = item.getAsFile();
            P.pasteImageBlob(blob);
            return;
          }
        }
      }

      if (cd && typeof cd.getData === 'function') {
        const text = cd.getData('text/plain') || '';
        if (text.startsWith(CLIP_PREFIX)) {
          e.preventDefault();
          P.pasteInternal(false, text.slice(CLIP_PREFIX.length).trim());
          return;
        }
        if (text.trim().length > 0) {
          e.preventDefault();
          P.pasteExternalText(text);
          return;
        }
      }

      if (resolveClipboardItems(null)) {
        e.preventDefault();
        P.pasteInternal(false);
      }
    });

    // Clic derecho estilo Windows sobre el lienzo
    if (P.dom.boardContainer) {
      P.dom.boardContainer.addEventListener('contextmenu', (e) => {
        if (isBoardBlocked()) return;
        if (P.isTypingInEditable(e)) return;

        e.preventDefault();
        if (P.dom.inlineTextBox && P.dom.inlineTextBox.style.display === 'block') {
          P.commitInlineText();
        }

        const hitFormula = typeof P.hitTestFormulaScreen === 'function'
          ? P.hitTestFormulaScreen(e.clientX, e.clientY)
          : null;
        const { sx, sy } = P.getPointerPos(e);
        const world = P.screenToWorld(sx, sy);
        const hit = hitFormula || P.hitTest(world.x, world.y);

        if (hit) {
          if (!P.isSelected(hit.id)) {
            P.setTool('select');
            P.setSelectedIds([hit.id]);
            P.updateSelectionUI();
            P.render();
          }
        }

        openContextMenuAt(e.clientX, e.clientY);
      });
    }

    document.addEventListener('click', () => P.hideContextMenu());
    window.addEventListener('blur', () => P.hideContextMenu());
    window.addEventListener('wheel', () => P.hideContextMenu(), { passive: true });
  };
})(window.Pizarra);