(function (P) {
  'use strict';

  const DOUBLE_ESC_MS = 400; // Ventana máxima en ms para detectar doble Escape rápido

  let dragOrigBounds = null;
  let nudgeDirty = false;
  let lastEscTime = 0;

  P.resetEscapePress = function () {
    lastEscTime = 0;
  };

  P.registerEscapePress = function () {
    const now = Date.now();
    if (lastEscTime > 0 && (now - lastEscTime) <= DOUBLE_ESC_MS) {
      lastEscTime = 0;
      return true;
    }
    lastEscTime = now;
    return false;
  };

  // Enlazar historial con sincronización en línea (sin tocar js/estado.js)
  ['pushHistory', 'undo', 'redo'].forEach(fnName => {
    if (typeof P[fnName] === 'function') {
      const originalFn = P[fnName];
      P[fnName] = function () {
        const res = originalFn.apply(this, arguments);
        if (typeof P.scheduleOnlineSync === 'function') P.scheduleOnlineSync();
        return res;
      };
    }
  });

  function clearInlineTextProp(obj, prop) {
    if (!obj || obj.type !== 'text' || !obj.html) return;
    if (prop !== 'strokeColor' && prop !== 'fontSize') return;
    const temp = document.createElement('div');
    temp.innerHTML = obj.html;
    temp.querySelectorAll('*').forEach(el => {
      if (prop === 'strokeColor') {
        el.style.color = '';
        if (el.tagName === 'FONT') el.removeAttribute('color');
      } else if (prop === 'fontSize') {
        el.style.fontSize = '';
        if (el.tagName === 'FONT') el.removeAttribute('size');
      }
      if (el.getAttribute('style') === '') el.removeAttribute('style');
    });
    obj.html = temp.innerHTML;
  }

  function commitInlineTableIfOpen() {
    if (typeof P.commitInlineTable === 'function') {
      P.commitInlineTable();
    }
  }

  function syncPdfOverlayIfActive() {
    if (P.isPdfSelecting) {
      window.dispatchEvent(new Event('resize'));
    }
  }

  function cancelPdfSelectionIfActive() {
    if (P.isPdfSelecting && typeof P.cancelPdfAreaSelection === 'function') {
      P.cancelPdfAreaSelection(false);
    }
  }

  function closeAllFloatingMenus() {
    if (P.dom.gridDropdown) P.dom.gridDropdown.classList.add('hidden');
    if (P.dom.guidesDropdown) P.dom.guidesDropdown.classList.add('hidden');
    if (P.dom.saveMenu) P.dom.saveMenu.classList.add('hidden');
    if (typeof P.closeTextPopovers === 'function') P.closeTextPopovers();
    if (typeof P.closeTablePopovers === 'function') P.closeTablePopovers();
    if (typeof P.hideContextMenu === 'function') P.hideContextMenu();
  }

  function isTypingInEditable(e) {
    if (typeof P.isTypingInEditable === 'function') {
      return P.isTypingInEditable(e);
    }
    const isEditableEl = (el) => {
      if (!el || !el.tagName) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'math-field' || el.isContentEditable;
    };
    if (isEditableEl(e.target) || isEditableEl(document.activeElement)) return true;
    if (typeof e.composedPath === 'function') {
      for (const node of e.composedPath()) {
        if (isEditableEl(node)) return true;
      }
    }
    return false;
  }

  function translateSelectedBy(dx, dy) {
    if (!P.state.selectedIds || P.state.selectedIds.length === 0) return false;
    P.state.selectedIds.forEach(id => {
      const obj = P.state.objects.find(o => o.id === id);
      if (!obj) return;
      if (typeof P.translateObject === 'function') {
        P.translateObject(obj, dx, dy);
      } else if (obj.type === 'pen') {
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
    });
    return true;
  }

  function editSelectedObject() {
    if (!P.state.selectedIds || P.state.selectedIds.length !== 1) return false;
    const obj = P.state.objects.find(o => o.id === P.state.selectedIds[0]);
    if (!obj) return false;

    if (obj.type === 'text') {
      const sx = obj.x * P.state.zoom + P.state.panX;
      const sy = obj.y * P.state.zoom + P.state.panY;
      P.openInlineTextEditor(sx, sy, { x: obj.x, y: obj.y }, obj);
      return true;
    }
    if (obj.type === 'table' && typeof P.openTableEditor === 'function') {
      P.openTableEditor(obj, 0, 0);
      return true;
    }
    if (obj.type === 'formula') {
      P.state.editingFormulaId = obj.id;
      P.updateSelectionUI();
      P.syncFormulaOverlay();
      const entry = P.formulaNodes.get(obj.id);
      if (entry && entry.mf) setTimeout(() => entry.mf.focus(), 15);
      return true;
    }
    return false;
  }

  P.toggleTopMenu = function (forceState) {
    P.isTopMenuHidden = typeof forceState === 'boolean' ? forceState : !P.isTopMenuHidden;
    P.dom.topChrome.classList.toggle('hidden', P.isTopMenuHidden);
    P.dom.btnShowMenu.classList.toggle('hidden', !P.isTopMenuHidden);
    closeAllFloatingMenus();
    P.updateContextualToolbar();
    P.resizeCanvas();
    syncPdfOverlayIfActive();
    requestAnimationFrame(() => {
      P.resizeCanvas();
      syncPdfOverlayIfActive();
    });
  };

  P.initPalettes = function () {
    const sp = document.getElementById('stroke-palette');
    const customColor = document.getElementById('stroke-custom-color');

    const syncColorIndicators = (color) => {
      document.querySelectorAll('.rt-fg-bar').forEach(bar => {
        bar.style.backgroundColor = color;
      });
    };

    P.STROKE_COLORS.forEach(color => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch' + (color === P.state.strokeColor ? ' active' : '');
      btn.style.backgroundColor = color;
      btn.title = color;
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        P.state.strokeColor = color;
        customColor.value = color;
        P.dom.floatingFormulaColor.value = color;
        syncColorIndicators(color);
        sp.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        P.applyPropToSelected('strokeColor', color);
      });
      sp.appendChild(btn);
    });

    customColor.addEventListener('input', (e) => {
      P.state.strokeColor = e.target.value;
      P.dom.floatingFormulaColor.value = P.state.strokeColor;
      syncColorIndicators(P.state.strokeColor);
      sp.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
      P.applyPropToSelected('strokeColor', P.state.strokeColor);
    });

    P.dom.floatingFormulaColor.addEventListener('input', (e) => {
      P.state.strokeColor = e.target.value;
      customColor.value = P.state.strokeColor;
      syncColorIndicators(P.state.strokeColor);
      sp.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
      P.applyPropToSelected('strokeColor', P.state.strokeColor);
    });

    const fp = document.getElementById('fill-palette');
    P.FILL_COLORS.forEach(color => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch' + (color === P.state.fillColor ? ' active' : '');
      if (color === 'transparent') {
        btn.style.background = 'linear-gradient(135deg, #fff 44%, #ef4444 44%, #ef4444 56%, #fff 56%)';
        btn.title = 'Sin relleno';
      } else {
        btn.style.backgroundColor = color;
        btn.title = color;
      }
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        P.state.fillColor = color;
        fp.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        P.applyPropToSelected('fillColor', color);
      });
      fp.appendChild(btn);
    });
  };

  P.applyPropToSelected = function (prop, value) {
    if (P.dom.inlineTextBox && P.dom.inlineTextBox.style.display === 'block') {
      if (typeof P.applyTextPropFromExternal === 'function' && P.applyTextPropFromExternal(prop, value)) {
        return;
      }
    }
    if (P.dom.inlineTableBox && P.dom.inlineTableBox.style.display === 'block') {
      if (typeof P.applyTablePropFromExternal === 'function' && P.applyTablePropFromExternal(prop, value)) {
        return;
      }
    }
    if (!P.state.selectedIds || P.state.selectedIds.length === 0) return;

    const selectedObjs = P.state.selectedIds
      .map(id => P.state.objects.find(o => o.id === id))
      .filter(Boolean);
    const allTexts = selectedObjs.length > 0 && selectedObjs.every(o => o.type === 'text');
    const singleTable = selectedObjs.length === 1 && selectedObjs[0].type === 'table';

    if (allTexts && (prop === 'strokeColor' || prop === 'fontSize') && typeof P.applyTextPropFromExternal === 'function') {
      P.applyTextPropFromExternal(prop, value);
      if (typeof P.syncRichTextUI === 'function') P.syncRichTextUI();
      return;
    }

    if (singleTable && (prop === 'strokeColor' || prop === 'fillColor' || prop === 'opacity') && typeof P.applyTablePropFromExternal === 'function') {
      if (P.applyTablePropFromExternal(prop, value)) return;
    }

    let changed = false;
    selectedObjs.forEach(obj => {
      obj[prop] = value;
      clearInlineTextProp(obj, prop);
      changed = true;
    });

    if (changed) {
      P.pushHistory();
      P.render();
      if (typeof P.syncRichTextUI === 'function') P.syncRichTextUI();
      if (typeof P.syncTableToolbarUI === 'function') P.syncTableToolbarUI();
    }
  };

  P.updateContextualToolbar = function () {
    const selectedObjs = P.state.selectedIds
      .map(id => P.state.objects.find(o => o.id === id))
      .filter(Boolean);

    const hasFormula = selectedObjs.some(o => o.type === 'formula');
    const isEditingText = P.dom.inlineTextBox && P.dom.inlineTextBox.style.display === 'block';
    const isEditingTable = P.dom.inlineTableBox && P.dom.inlineTableBox.style.display === 'block';
    const onlyTextsSelected = selectedObjs.length > 0 && selectedObjs.every(o => o.type === 'text');
    const onlyTablesSelected = selectedObjs.length > 0 && selectedObjs.every(o => o.type === 'table');

    const isFormulaContext = !isEditingText && !isEditingTable && (
      P.state.tool === 'formula' ||
      !!P.state.editingFormulaId ||
      (selectedObjs.length === 1 && hasFormula)
    );
    const isTableContext = !isFormulaContext && !isEditingText && (
      isEditingTable ||
      onlyTablesSelected
    );
    const isTextContext = !isFormulaContext && !isTableContext && (
      P.state.tool === 'text' ||
      isEditingText ||
      onlyTextsSelected
    );

    const textToolbar = document.getElementById('text-toolbar');
    const floatingTextBar = document.getElementById('floating-text-bar');
    const tableToolbar = P.dom.tableToolbar || document.getElementById('table-toolbar');
    const floatingTableBar = P.dom.floatingTableBar || document.getElementById('floating-table-bar');

    P.dom.mathToolbar.classList.toggle('hidden', !isFormulaContext);
    if (tableToolbar) tableToolbar.classList.toggle('hidden', !isTableContext);
    if (textToolbar) textToolbar.classList.toggle('hidden', !isTextContext);
    P.dom.generalPropsBar.classList.toggle('hidden', isFormulaContext || isTextContext || isTableContext);
    P.dom.fontSizeGroup.classList.toggle('hidden', !isFormulaContext);
    P.dom.floatingFormulaBar.classList.toggle('hidden', !(P.isTopMenuHidden && isFormulaContext));
    if (floatingTextBar) floatingTextBar.classList.toggle('hidden', !(P.isTopMenuHidden && isTextContext));
    if (floatingTableBar) floatingTableBar.classList.toggle('hidden', !(P.isTopMenuHidden && isTableContext));

    if (isTextContext && typeof P.syncRichTextUI === 'function') {
      P.syncRichTextUI();
    }
    if (isTableContext && typeof P.syncTableToolbarUI === 'function') {
      P.syncTableToolbarUI();
    }
  };

  P.updateSelectionUI = function () {
    const hasSelection = P.state.selectedIds.length > 0;
    ['btn-copy-selected', 'btn-cut-selected', 'btn-duplicate-selected', 'btn-delete-selected'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !hasSelection);
    });
    P.updateContextualToolbar();
    if (typeof P.updateGuidesUI === 'function') {
      P.updateGuidesUI();
    }
    if (typeof P.syncRichTextUI === 'function') {
      P.syncRichTextUI();
    }
    if (typeof P.syncTableToolbarUI === 'function') {
      P.syncTableToolbarUI();
    }
  };

  P.setTool = function (tool) {
    if (P.isReadOnlyMode) return;
    P.resetEscapePress();
    cancelPdfSelectionIfActive();
    closeAllFloatingMenus();
    if (tool === 'image') {
      document.getElementById('image-upload-input').click();
      return;
    }
    P.commitInlineText();
    commitInlineTableIfOpen();
    if (tool !== 'formula') {
      P.exitFormulaEditing(false);
    }
    P.state.tool = tool;
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    });
    if (tool !== 'select' && tool !== 'formula') {
      P.setSelectedIds([]);
      P.updateSelectionUI();
    } else {
      P.updateContextualToolbar();
    }
    P.updateCursor();
    P.render();
  };

  P.updateCursor = function () {
    if (P.isReadOnlyMode) {
      P.dom.canvas.style.cursor = P.state.isPanning ? 'grabbing' : 'grab';
      return;
    }
    if (P.state.isPanning || P.state.spacePressed) {
      P.dom.canvas.style.cursor = P.state.isPanning ? 'grabbing' : 'grab';
      return;
    }
    const map = {
      select: 'default', pen: 'crosshair', eraser: 'cell',
      line: 'crosshair', arrow: 'crosshair', shape: 'crosshair',
      rect: 'crosshair', ellipse: 'crosshair',
      text: 'text', table: 'default', formula: 'crosshair', pan: 'grab'
    };
    P.dom.canvas.style.cursor = map[P.state.tool] || 'default';
  };

  P.deleteSelected = function () {
    if (P.isReadOnlyMode) return;
    if (!P.state.selectedIds || P.state.selectedIds.length === 0) return;
    const toDelete = new Set(P.state.selectedIds);

    toDelete.forEach(id => {
      const entry = P.formulaNodes.get(id);
      if (entry) {
        entry.box.remove();
        P.formulaNodes.delete(id);
      }
      if (P.state.editingFormulaId === id) P.state.editingFormulaId = null;
      if (P.state.editingTableId === id) P.state.editingTableId = null;
    });

    P.state.objects = P.state.objects.filter(o => !toDelete.has(o.id));
    P.setSelectedIds([]);
    P.updateSelectionUI();
    P.pushHistory();
    P.render();
  };

  // Eventos del lienzo (ratón / lápiz)
  P.dom.canvas.addEventListener('pointerdown', (e) => {
    const { sx, sy } = P.getPointerPos(e);

    if (P.isReadOnlyMode) {
      P.state.isPanning = true;
      P.state.panStartScreen = { x: sx, y: sy };
      P.state.panOrigin = { x: P.state.panX, y: P.state.panY };
      P.updateCursor();
      P.dom.canvas.setPointerCapture(e.pointerId);
      return;
    }

    P.resetEscapePress();
    if (typeof P.hideContextMenu === 'function') P.hideContextMenu();
    if (typeof P.closeTablePopovers === 'function') P.closeTablePopovers();
    if (e.button === 2 || P.isPdfSelecting) return;
    const world = P.screenToWorld(sx, sy);

    if (P.dom.inlineTableBox && P.dom.inlineTableBox.style.display === 'block') {
      commitInlineTableIfOpen();
      if (P.state.tool === 'select') {
        const hitAfter = P.hitTest(world.x, world.y);
        if (!hitAfter) {
          P.setSelectedIds([]);
          P.updateSelectionUI();
          P.render();
          return;
        }
      }
    }

    if (P.dom.inlineTextBox && P.dom.inlineTextBox.style.display === 'block') {
      P.commitInlineText();
      if (P.state.tool === 'select') {
        const hitAfter = P.hitTest(world.x, world.y);
        if (!hitAfter) {
          P.setSelectedIds([]);
          P.updateSelectionUI();
          P.render();
          return;
        }
      }
    }

    if (P.state.editingFormulaId) {
      P.exitFormulaEditing(true);
      if (P.state.tool === 'select') {
        P.render();
        return;
      }
    }

    if (e.button === 1 || P.state.tool === 'pan' || P.state.spacePressed) {
      P.state.isPanning = true;
      P.state.panStartScreen = { x: sx, y: sy };
      P.state.panOrigin = { x: P.state.panX, y: P.state.panY };
      P.updateCursor();
      P.dom.canvas.setPointerCapture(e.pointerId);
      return;
    }

    if (P.state.tool === 'formula') {
      P.createFormulaAt(world.x - 20, world.y - 20);
      return;
    }

    if (P.state.tool === 'text') {
      const hitText = P.hitTest(world.x, world.y);
      if (hitText && hitText.type === 'text') {
        P.openInlineTextEditor(sx, sy, { x: hitText.x, y: hitText.y }, hitText);
      } else {
        const snappedX = typeof P.snapPointToGuides === 'function'
          ? P.snapPointToGuides(world.x)
          : world.x;
        const snappedSx = snappedX * P.state.zoom + P.state.panX;
        P.openInlineTextEditor(snappedSx, sy, { x: snappedX, y: world.y }, null);
      }
      return;
    }

    if (P.state.tool === 'select') {
      const hit = P.hitTest(world.x, world.y);
      if (hit) {
        if (e.shiftKey) {
          if (P.isSelected(hit.id)) {
            P.setSelectedIds(P.state.selectedIds.filter(id => id !== hit.id));
          } else {
            P.setSelectedIds([...P.state.selectedIds, hit.id]);
          }
        } else if (!P.isSelected(hit.id)) {
          P.setSelectedIds([hit.id]);
        }

        if (P.isSelected(hit.id)) {
          P.state.isDragging = true;
          P.state.dragStartWorld = { x: world.x, y: world.y };
          P.state.dragOrigins = {};
          P.state.selectedIds.forEach(id => {
            const item = P.state.objects.find(o => o.id === id);
            if (item) {
              P.state.dragOrigins[id] = JSON.parse(JSON.stringify({ ...item, _imgEl: undefined }));
            }
          });
          dragOrigBounds = typeof P.getBoundsFromOrigins === 'function'
            ? P.getBoundsFromOrigins(P.state.dragOrigins)
            : null;
          P.dom.canvas.setPointerCapture(e.pointerId);
        }
        P.updateSelectionUI();
      } else {
        if (!e.shiftKey) {
          P.setSelectedIds([]);
        }
        P.state.isMarqueeSelecting = true;
        P.state.selectionBox = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
        P.updateSelectionUI();
        P.dom.canvas.setPointerCapture(e.pointerId);
      }
      P.render();
      return;
    }

    P.state.isDrawing = true;
    P.dom.canvas.setPointerCapture(e.pointerId);

    if (P.state.tool === 'eraser') {
      const hitFormula = P.hitTestFormulaScreen(e.clientX, e.clientY);
      if (hitFormula) {
        P.removeFormulaById(hitFormula.id, false);
      } else {
        const hit = P.hitTest(world.x, world.y);
        if (hit) P.state.objects = P.state.objects.filter(o => o.id !== hit.id);
      }
      P.render();
      return;
    }

    if (P.state.tool === 'pen') {
      P.state.currentObject = {
        id: P.uid(),
        type: 'pen',
        points: [{ x: world.x, y: world.y }],
        strokeColor: P.state.strokeColor,
        strokeWidth: P.state.strokeWidth,
        opacity: P.state.opacity
      };
    } else if (P.state.tool === 'shape') {
      P.state.currentObject = {
        id: P.uid(),
        type: 'shape',
        shapeType: P.state.shapeType || 'rect',
        x1: world.x, y1: world.y,
        x2: world.x, y2: world.y,
        strokeColor: P.state.strokeColor,
        fillColor: P.state.fillColor,
        strokeWidth: P.state.strokeWidth,
        opacity: P.state.opacity
      };
    } else if (['line', 'arrow', 'rect', 'ellipse'].includes(P.state.tool)) {
      P.state.currentObject = {
        id: P.uid(),
        type: P.state.tool,
        x1: world.x, y1: world.y,
        x2: world.x, y2: world.y,
        strokeColor: P.state.strokeColor,
        fillColor: P.state.fillColor,
        strokeWidth: P.state.strokeWidth,
        opacity: P.state.opacity
      };
    }
    P.render();
  });

  P.dom.canvas.addEventListener('pointermove', (e) => {
    if (P.isPdfSelecting) return;
    const { sx, sy } = P.getPointerPos(e);
    const world = P.screenToWorld(sx, sy);

    if (P.state.isPanning) {
      P.state.panX = P.state.panOrigin.x + (sx - P.state.panStartScreen.x);
      P.state.panY = P.state.panOrigin.y + (sy - P.state.panStartScreen.y);
      P.render();
      return;
    }

    if (P.isReadOnlyMode) return;

    if (P.state.isMarqueeSelecting && P.state.selectionBox) {
      P.state.selectionBox.x2 = world.x;
      P.state.selectionBox.y2 = world.y;
      const inRect = P.getObjectsInRect(
        P.state.selectionBox.x1,
        P.state.selectionBox.y1,
        P.state.selectionBox.x2,
        P.state.selectionBox.y2
      );
      P.setSelectedIds(inRect);
      P.updateSelectionUI();
      P.render();
      return;
    }

    if (P.state.isDragging && P.state.selectedIds.length > 0 && P.state.dragOrigins) {
      const rawDx = world.x - P.state.dragStartWorld.x;
      const rawDy = world.y - P.state.dragStartWorld.y;
      let dx = rawDx;
      let dy = rawDy;

      if (dragOrigBounds && typeof P.computeSnap === 'function') {
        const snapped = P.computeSnap(
          dragOrigBounds,
          rawDx,
          rawDy,
          new Set(P.state.selectedIds)
        );
        dx = snapped.dx;
        dy = snapped.dy;
      }

      P.state.selectedIds.forEach(id => {
        const obj = P.state.objects.find(o => o.id === id);
        const orig = P.state.dragOrigins[id];
        if (!obj || !orig) return;

        if (obj.type === 'pen') {
          obj.points = orig.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
        } else if (['line', 'arrow', 'rect', 'ellipse', 'shape'].includes(obj.type)) {
          obj.x1 = orig.x1 + dx;
          obj.y1 = orig.y1 + dy;
          obj.x2 = orig.x2 + dx;
          obj.y2 = orig.y2 + dy;
        } else {
          obj.x = orig.x + dx;
          obj.y = orig.y + dy;
        }
      });
      P.render();
      return;
    }

    if (!P.state.isDrawing) return;

    if (P.state.tool === 'eraser') {
      const hitFormula = P.hitTestFormulaScreen(e.clientX, e.clientY);
      if (hitFormula) {
        P.removeFormulaById(hitFormula.id, false);
        return;
      }
      const hit = P.hitTest(world.x, world.y);
      if (hit) {
        P.state.objects = P.state.objects.filter(o => o.id !== hit.id);
        P.render();
      }
      return;
    }

    if (!P.state.currentObject) return;
    if (P.state.currentObject.type === 'pen') {
      P.state.currentObject.points.push({ x: world.x, y: world.y });
    } else {
      P.state.currentObject.x2 = world.x;
      P.state.currentObject.y2 = world.y;
    }
    P.render();
  });

  window.addEventListener('pointerup', () => {
    if (P.state.isPanning) {
      P.state.isPanning = false;
      P.updateCursor();
      return;
    }
    if (P.isReadOnlyMode) return;
    if (P.state.isMarqueeSelecting) {
      P.state.isMarqueeSelecting = false;
      P.state.selectionBox = null;
      P.updateSelectionUI();
      P.render();
      return;
    }
    if (P.state.isDragging) {
      P.state.isDragging = false;
      P.state.dragOrigins = {};
      dragOrigBounds = null;
      if (typeof P.clearActiveGuides === 'function') {
        P.clearActiveGuides();
      }
      P.pushHistory();
      P.render();
      return;
    }
    if (P.state.isDrawing) {
      P.state.isDrawing = false;
      if (P.state.tool === 'eraser') {
        P.pushHistory();
        return;
      }
      if (P.state.currentObject) {
        P.state.objects.push(P.state.currentObject);
        P.state.currentObject = null;
        P.pushHistory();
        P.render();
      }
    }
  });

  P.dom.canvas.addEventListener('dblclick', (e) => {
    if (P.isPdfSelecting || P.isReadOnlyMode) return;
    const { sx, sy } = P.getPointerPos(e);
    const world = P.screenToWorld(sx, sy);
    const hit = P.hitTest(world.x, world.y);
    if (hit && hit.type === 'text') {
      P.openInlineTextEditor(sx, sy, { x: hit.x, y: hit.y }, hit);
      return;
    }
    if (hit && hit.type === 'table' && typeof P.openTableEditor === 'function') {
      const cols = Array.isArray(hit.colWidths) ? hit.colWidths : [];
      const rows = Array.isArray(hit.rowHeights) ? hit.rowHeights : [];
      const rx = world.x - hit.x;
      const ry = world.y - hit.y;
      let col = 0;
      let row = 0;
      let accX = 0;
      for (let c = 0; c < cols.length; c++) {
        accX += cols[c];
        col = c;
        if (rx <= accX) break;
      }
      let accY = 0;
      for (let r = 0; r < rows.length; r++) {
        accY += rows[r];
        row = r;
        if (ry <= accY) break;
      }
      P.openTableEditor(hit, row, col);
    }
  });

  P.dom.canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { sx, sy } = P.getPointerPos(e);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    P.applyZoomAt(factor, sx, sy);
  }, { passive: false });

  // Botones de la interfaz
  window.addEventListener('resize', P.resizeCanvas);
  document.getElementById('btn-hide-menu').addEventListener('click', () => P.toggleTopMenu(true));
  P.dom.btnShowMenu.addEventListener('click', () => P.toggleTopMenu(false));

  const titleInput = document.getElementById('board-title');
  if (titleInput) {
    titleInput.addEventListener('input', () => {
      if (typeof P.saveCurrentBoard === 'function') P.saveCurrentBoard(false);
      if (typeof P.scheduleOnlineSync === 'function') P.scheduleOnlineSync();
    });
  }

  document.getElementById('btn-grid-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    P.dom.saveMenu.classList.add('hidden');
    if (P.dom.guidesDropdown) P.dom.guidesDropdown.classList.add('hidden');
    if (typeof P.closeTextPopovers === 'function') P.closeTextPopovers();
    if (typeof P.closeTablePopovers === 'function') P.closeTablePopovers();
    if (typeof P.hideContextMenu === 'function') P.hideContextMenu();
    P.dom.gridDropdown.classList.toggle('hidden');
  });

  document.getElementById('btn-save-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    P.dom.gridDropdown.classList.add('hidden');
    if (P.dom.guidesDropdown) P.dom.guidesDropdown.classList.add('hidden');
    if (typeof P.closeTextPopovers === 'function') P.closeTextPopovers();
    if (typeof P.closeTablePopovers === 'function') P.closeTablePopovers();
    if (typeof P.hideContextMenu === 'function') P.hideContextMenu();
    P.dom.saveMenu.classList.toggle('hidden');
  });

  document.addEventListener('click', closeAllFloatingMenus);

  document.querySelectorAll('.grid-option').forEach(opt => {
    opt.addEventListener('click', () => {
      P.state.gridStyle = opt.dataset.grid;
      document.querySelectorAll('.grid-option').forEach(o => {
        o.classList.remove('bg-[#e6f2fb]', 'text-[#0078d7]');
        o.classList.add('hover:bg-slate-50', 'text-slate-700');
      });
      opt.classList.remove('hover:bg-slate-50', 'text-slate-700');
      opt.classList.add('bg-[#e6f2fb]', 'text-[#0078d7]');
      P.dom.gridDropdown.classList.add('hidden');
      P.render();
      if (typeof P.saveCurrentBoard === 'function') P.saveCurrentBoard(false);
      if (typeof P.scheduleOnlineSync === 'function') P.scheduleOnlineSync();
    });
  });

  // Exportación: PDF por área, PDF completo, PNG y JSON
  const btnExportPdfArea = document.getElementById('btn-export-pdf-area');
  if (btnExportPdfArea) {
    btnExportPdfArea.addEventListener('click', () => {
      P.dom.saveMenu.classList.add('hidden');
      P.commitInlineText();
      commitInlineTableIfOpen();
      if (typeof P.startPdfAreaSelection === 'function') {
        P.startPdfAreaSelection();
      }
    });
  }

  document.getElementById('btn-export-pdf').addEventListener('click', () => {
    P.dom.saveMenu.classList.add('hidden');
    cancelPdfSelectionIfActive();
    P.commitInlineText();
    commitInlineTableIfOpen();
    P.exportPDF();
  });
  document.getElementById('btn-export-png').addEventListener('click', () => {
    P.dom.saveMenu.classList.add('hidden');
    cancelPdfSelectionIfActive();
    P.commitInlineText();
    commitInlineTableIfOpen();
    P.exportPNG();
  });
  document.getElementById('btn-export-json').addEventListener('click', () => {
    P.dom.saveMenu.classList.add('hidden');
    cancelPdfSelectionIfActive();
    P.commitInlineText();
    commitInlineTableIfOpen();
    P.exportJSON();
  });

  document.getElementById('btn-load-json').addEventListener('click', () => {
    cancelPdfSelectionIfActive();
    commitInlineTableIfOpen();
    document.getElementById('load-json-input').click();
  });

  document.getElementById('load-json-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    cancelPdfSelectionIfActive();
    P.commitInlineText();
    commitInlineTableIfOpen();
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed.title) document.getElementById('board-title').value = parsed.title;
        if (parsed.gridStyle) P.state.gridStyle = parsed.gridStyle;
        P.state.objects = P.restoreImages(Array.isArray(parsed.objects) ? parsed.objects : []);
        P.setSelectedIds([]);
        P.state.editingFormulaId = null;
        P.state.editingTableId = null;
        P.pushHistory();
        P.render();
        if (typeof P.saveCurrentBoard === 'function') P.saveCurrentBoard(true);
        P.showToast('Pizarra cargada correctamente');
      } catch {
        P.showToast('Error al leer el archivo JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('image-upload-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 380;
        const ratio = img.width > maxW ? maxW / img.width : 1;
        const w = img.width * ratio;
        const h = img.height * ratio;
        const rect = P.dom.boardContainer.getBoundingClientRect();
        const pos = P.screenToWorld(rect.width / 2 - w / 2, rect.height / 2 - h / 2);
        const obj = {
          id: P.uid(),
          type: 'image',
          x: pos.x, y: pos.y, width: w, height: h,
          src: ev.target.result,
          opacity: P.state.opacity,
          _imgEl: img
        };
        P.state.objects.push(obj);
        P.setTool('select');
        P.setSelectedIds([obj.id]);
        P.updateSelectionUI();
        P.pushHistory();
        P.render();
        P.showToast('Imagen agregada a la pizarra');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  document.getElementById('btn-clear').addEventListener('click', () => {
    cancelPdfSelectionIfActive();
    if (P.state.objects.length === 0 && P.dom.overlayLayer.children.length === 0) return;
    P.commitInlineText();
    commitInlineTableIfOpen();
    closeAllFloatingMenus();
    P.state.objects = [];
    P.setSelectedIds([]);
    P.state.editingFormulaId = null;
    P.state.editingTableId = null;
    if (typeof P.clearActiveGuides === 'function') P.clearActiveGuides();
    P.formulaNodes.clear();
    P.dom.overlayLayer.innerHTML = '';
    P.updateSelectionUI();
    P.pushHistory();
    P.render();
    P.showToast('Pizarra limpiada (Ctrl+Z para deshacer)');
  });

  document.querySelectorAll('.tool-btn').forEach(btn => {
    if (btn.id === 'btn-shapes-menu' || btn.id === 'btn-table-menu') return;
    btn.addEventListener('click', () => P.setTool(btn.dataset.tool));
  });

  const btnTableMenu = document.getElementById('btn-table-menu');
  if (btnTableMenu) {
    btnTableMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelPdfSelectionIfActive();
      if (typeof P.hideContextMenu === 'function') P.hideContextMenu();
      if (typeof P.openTablePickerPopover === 'function') {
        P.openTablePickerPopover(btnTableMenu);
      }
    });
  }

  document.getElementById('btn-undo').addEventListener('click', P.undo);
  document.getElementById('btn-redo').addEventListener('click', P.redo);

  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    const r = P.dom.boardContainer.getBoundingClientRect();
    P.applyZoomAt(1.18, r.width / 2, r.height / 2);
    syncPdfOverlayIfActive();
  });
  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    const r = P.dom.boardContainer.getBoundingClientRect();
    P.applyZoomAt(0.84, r.width / 2, r.height / 2);
    syncPdfOverlayIfActive();
  });
  document.getElementById('btn-zoom-reset').addEventListener('click', () => {
    P.state.zoom = 1;
    P.state.panX = 0;
    P.state.panY = 0;
    document.getElementById('btn-zoom-reset').textContent = '100%';
    P.render();
    syncPdfOverlayIfActive();
  });

  // Botones de portapapeles y eliminación
  const btnCopySel = document.getElementById('btn-copy-selected');
  if (btnCopySel) {
    btnCopySel.addEventListener('click', () => {
      if (typeof P.copySelected === 'function') P.copySelected(true);
    });
  }
  const btnCutSel = document.getElementById('btn-cut-selected');
  if (btnCutSel) {
    btnCutSel.addEventListener('click', () => {
      if (typeof P.cutSelected === 'function') P.cutSelected();
    });
  }
  const btnDupSel = document.getElementById('btn-duplicate-selected');
  if (btnDupSel) {
    btnDupSel.addEventListener('click', () => {
      if (typeof P.duplicateSelected === 'function') P.duplicateSelected();
    });
  }
  const btnPasteClip = document.getElementById('btn-paste-clipboard');
  if (btnPasteClip) {
    btnPasteClip.addEventListener('click', () => {
      if (typeof P.pasteFromSystemOrInternal === 'function') {
        P.pasteFromSystemOrInternal(false);
      }
    });
  }
  document.getElementById('btn-delete-selected').addEventListener('click', P.deleteSelected);

  document.querySelectorAll('.width-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      const w = Number(btn.dataset.width);
      P.state.strokeWidth = w;
      document.getElementById('stroke-width-slider').value = w;
      document.querySelectorAll('.width-preset').forEach(b => {
        b.classList.remove('bg-white', 'shadow-xs', 'text-[#0078d7]');
      });
      btn.classList.add('bg-white', 'shadow-xs', 'text-[#0078d7]');
      P.applyPropToSelected('strokeWidth', w);
    });
  });

  document.getElementById('stroke-width-slider').addEventListener('input', (e) => {
    P.state.strokeWidth = Number(e.target.value);
    P.applyPropToSelected('strokeWidth', P.state.strokeWidth);
  });

  document.getElementById('opacity-slider').addEventListener('input', (e) => {
    P.state.opacity = Number(e.target.value);
    document.getElementById('opacity-label').textContent = Math.round(P.state.opacity * 100) + '%';
    P.applyPropToSelected('opacity', P.state.opacity);
  });

  P.dom.fontSizeSelect.addEventListener('change', (e) => {
    P.state.fontSize = Number(e.target.value);
    P.dom.floatingFontSize.value = String(P.state.fontSize);
    document.querySelectorAll('.rt-font-size').forEach(sel => {
      sel.value = String(P.state.fontSize);
    });
    P.applyPropToSelected('fontSize', P.state.fontSize);
  });

  P.dom.floatingFontSize.addEventListener('change', (e) => {
    P.state.fontSize = Number(e.target.value);
    P.dom.fontSizeSelect.value = String(P.state.fontSize);
    document.querySelectorAll('.rt-font-size').forEach(sel => {
      sel.value = String(P.state.fontSize);
    });
    P.applyPropToSelected('fontSize', P.state.fontSize);
  });

  // Guardar antes de cerrar la pestaña
  window.addEventListener('beforeunload', () => {
    if (P.isReadOnlyMode) return;
    cancelPdfSelectionIfActive();
    P.commitInlineText();
    commitInlineTableIfOpen();
    if (typeof P.saveCurrentBoard === 'function' && P.state.currentBoardId) {
      P.saveCurrentBoard(true);
    }
  });

  // Atajos de teclado estándar de Windows
  window.addEventListener('keydown', (e) => {
    if (P.isReadOnlyMode) return;
    const homeView = document.getElementById('home-view');
    if (homeView && !homeView.classList.contains('hidden')) return;
    if (P.isPdfSelecting) return;

    if (!e.repeat && e.key !== 'Escape') {
      P.resetEscapePress();
    }

    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = (e.key || '').toLowerCase();

    if (mod && key === 's') {
      e.preventDefault();
      if (P.dom.inlineTextBox && P.dom.inlineTextBox.style.display === 'block') {
        P.commitInlineText();
      }
      commitInlineTableIfOpen();
      if (P.state.editingFormulaId) {
        P.exitFormulaEditing(false);
      }
      if (typeof P.saveCurrentBoard === 'function' && P.state.currentBoardId) {
        P.saveCurrentBoard(true);
        P.showToast('Pizarra guardada');
      } else {
        P.exportJSON();
      }
      return;
    }

    if (isTypingInEditable(e)) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (!P.state.spacePressed) {
        P.state.spacePressed = true;
        P.updateCursor();
      }
      return;
    }

    if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const isDoubleEsc = !e.repeat && P.registerEscapePress();
      closeAllFloatingMenus();
      if (isDoubleEsc) {
        e.preventDefault();
        P.setTool('select');
        if (typeof P.showToast === 'function') {
          P.showToast('Herramienta: Seleccionar (V)');
        }
        return;
      }
      if (P.state.editingFormulaId) {
        P.exitFormulaEditing(true);
      } else if (P.state.selectedIds.length > 0) {
        P.setSelectedIds([]);
        P.updateSelectionUI();
      }
      P.render();
      return;
    }

    if (e.key === 'F2' && !mod && !e.altKey) {
      if (editSelectedObject()) {
        e.preventDefault();
      }
      return;
    }

    if ((mod && key === 'c') || (mod && e.key === 'Insert')) {
      e.preventDefault();
      if (typeof P.copySelected === 'function') P.copySelected(true);
      return;
    }

    if ((mod && key === 'x') || (e.shiftKey && !mod && !e.altKey && e.key === 'Delete')) {
      e.preventDefault();
      if (typeof P.cutSelected === 'function') P.cutSelected();
      return;
    }

    if (mod && key === 'v') {
      if (e.shiftKey) {
        e.preventDefault();
        if (typeof P.pasteInternal === 'function') P.pasteInternal(true);
      } else if (typeof P.triggerPasteFallback === 'function') {
        P.triggerPasteFallback(false);
      }
      return;
    }
    if (e.shiftKey && !mod && !e.altKey && e.key === 'Insert') {
      if (typeof P.triggerPasteFallback === 'function') {
        P.triggerPasteFallback(false);
      }
      return;
    }

    if (mod && key === 'd') {
      e.preventDefault();
      if (typeof P.duplicateSelected === 'function') P.duplicateSelected();
      return;
    }

    if (mod && key === 'a') {
      e.preventDefault();
      P.setTool('select');
      P.setSelectedIds(P.state.objects.map(o => o.id));
      P.updateSelectionUI();
      P.render();
      return;
    }

    if (mod && key === 'o') {
      e.preventDefault();
      document.getElementById('load-json-input').click();
      return;
    }

    if (mod && key === 'p') {
      e.preventDefault();
      P.commitInlineText();
      commitInlineTableIfOpen();
      if (e.shiftKey) {
        if (typeof P.startPdfAreaSelection === 'function') {
          P.startPdfAreaSelection();
        }
      } else {
        P.exportPDF();
      }
      return;
    }

    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) P.redo();
      else P.undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      P.redo();
      return;
    }

    if (mod && (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd')) {
      e.preventDefault();
      const r = P.dom.boardContainer.getBoundingClientRect();
      P.applyZoomAt(1.18, r.width / 2, r.height / 2);
      syncPdfOverlayIfActive();
      return;
    }
    if (mod && (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract')) {
      e.preventDefault();
      const r = P.dom.boardContainer.getBoundingClientRect();
      P.applyZoomAt(0.84, r.width / 2, r.height / 2);
      syncPdfOverlayIfActive();
      return;
    }
    if (mod && (e.key === '0' || e.code === 'Numpad0')) {
      e.preventDefault();
      P.state.zoom = 1;
      P.state.panX = 0;
      P.state.panY = 0;
      document.getElementById('btn-zoom-reset').textContent = '100%';
      P.render();
      syncPdfOverlayIfActive();
      return;
    }

    if ((mod && e.key === ']') || (!mod && !e.altKey && e.key === 'PageUp')) {
      if (P.state.selectedIds.length > 0 && typeof P.changeSelectionZOrder === 'function') {
        e.preventDefault();
        P.changeSelectionZOrder('front');
      }
      return;
    }
    if ((mod && e.key === '[') || (!mod && !e.altKey && e.key === 'PageDown')) {
      if (P.state.selectedIds.length > 0 && typeof P.changeSelectionZOrder === 'function') {
        e.preventDefault();
        P.changeSelectionZOrder('back');
      }
      return;
    }

    if (!mod && !e.altKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      if (P.state.selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
        const dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
        if (translateSelectedBy(dx, dy)) {
          nudgeDirty = true;
          P.render();
        }
      }
      return;
    }

    if (!mod && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace')) {
      if (P.state.selectedIds.length > 0) {
        e.preventDefault();
        P.deleteSelected();
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (key === 'h') {
      e.preventDefault();
      P.toggleTopMenu();
      return;
    }
    if (key === 'g') {
      e.preventDefault();
      if (typeof P.toggleGuides === 'function') P.toggleGuides();
      return;
    }

    const keyMap = {
      v: 'select', p: 'pen', e: 'eraser', l: 'line', a: 'arrow',
      r: 'shape', t: 'text', f: 'formula', m: 'pan'
    };
    const mapped = keyMap[key];
    if (mapped) P.setTool(mapped);
  });

  window.addEventListener('keyup', (e) => {
    if (P.isPdfSelecting || P.isReadOnlyMode) return;
    if (e.code === 'Space' && P.state.spacePressed) {
      P.state.spacePressed = false;
      P.updateCursor();
    }
    if (nudgeDirty && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      nudgeDirty = false;
      P.pushHistory();
    }
  });

  // Arranque inicial
  P.initPalettes();
  if (typeof P.initShapesPalette === 'function') P.initShapesPalette();
  P.initMathButtons();
  P.initCalcControls();
  P.initTextEvents();
  if (typeof P.initTableEvents === 'function') P.initTableEvents();
  if (typeof P.initGuides === 'function') P.initGuides();
  if (typeof P.initClipboard === 'function') P.initClipboard();
  P.resizeCanvas();
  P.pushHistory();
  P.updateSelectionUI();
  P.render();

  if (typeof P.initOnlineMode === 'function') P.initOnlineMode();

  if (!P.isReadOnlyMode && typeof P.initHome === 'function') {
    if (typeof P.showHome === 'function') {
      const originalShowHome = P.showHome;
      P.showHome = function () {
        P.resetEscapePress();
        cancelPdfSelectionIfActive();
        P.commitInlineText();
        commitInlineTableIfOpen();
        closeAllFloatingMenus();
        return originalShowHome.apply(this, arguments);
      };
    }
    P.initHome();
  }
})(window.Pizarra);