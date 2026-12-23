(function (P) {
  'use strict';

  P.removeFormulaById = function (id, recordHistory = true) {
    const idx = P.state.objects.findIndex(o => o.id === id);
    if (idx === -1) return false;
    P.state.objects.splice(idx, 1);
    if (P.isSelected(id)) {
      P.setSelectedIds(P.state.selectedIds.filter(x => x !== id));
    }
    if (P.state.editingFormulaId === id) P.state.editingFormulaId = null;
    const entry = P.formulaNodes.get(id);
    if (entry) {
      entry.box.remove();
      P.formulaNodes.delete(id);
    }
    P.updateSelectionUI();
    if (recordHistory) P.pushHistory();
    P.render();
    return true;
  };

  P.cleanupEmptyFormula = function (id) {
    if (!id) return;
    const obj = P.state.objects.find(o => o.id === id && o.type === 'formula');
    if (!obj) return;
    const entry = P.formulaNodes.get(id);
    const val = entry ? (entry.mf.value || '').trim() : (obj.latex || '').trim();
    if (!val) {
      P.removeFormulaById(id, true);
    }
  };

  P.exitFormulaEditing = function (deselectAll = false) {
    const prevId = P.state.editingFormulaId;
    if (prevId) {
      const entry = P.formulaNodes.get(prevId);
      if (entry && document.activeElement === entry.mf) {
        entry.mf.blur();
      }
      P.state.editingFormulaId = null;
      P.cleanupEmptyFormula(prevId);
    }
    if (deselectAll) {
      P.setSelectedIds([]);
    }
    P.updateSelectionUI();
    P.syncFormulaOverlay();
  };

  function esAtajoCalcular(e) {
    if (e.altKey && (e.key === '=' || e.code === 'Equal' || e.code === 'Digit0' || e.key === '0' || e.key === 'Enter')) {
      return true;
    }
    if (e.ctrlKey && e.key === 'Enter') {
      return true;
    }
    return false;
  }

  function obtenerLatexDeCampo(mf, obj) {
    try {
      if (mf && typeof mf.getValue === 'function') {
        const v = mf.getValue('latex');
        if (v && v.trim()) return v.trim();
      }
    } catch {}
    return ((mf && mf.value) || (obj && obj.latex) || '').trim();
  }

  P.createFormulaNode = function (obj) {
    const box = document.createElement('div');
    box.className = 'formula-box';
    box.dataset.id = obj.id;

    const inner = document.createElement('div');
    inner.className = 'formula-inner-border';
    box.appendChild(inner);

    const mf = document.createElement('math-field');
    mf.value = obj.latex || '';
    mf.setAttribute('math-virtual-keyboard-policy', 'manual');
    mf.addEventListener('input', () => {
      obj.latex = obtenerLatexDeCampo(mf, obj);
    });

    mf.addEventListener('keydown', (e) => {
      if (esAtajoCalcular(e)) {
        e.preventDefault();
        e.stopPropagation();
        P.calcularFormulaPorId(obj.id);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        P.exitFormulaEditing(false);
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !obtenerLatexDeCampo(mf, obj)) {
        e.preventDefault();
        e.stopPropagation();
        P.removeFormulaById(obj.id, true);
      }
    }, true);
    box.appendChild(mf);

    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(pos => {
      const h = document.createElement('div');
      h.className = `formula-handle handle-${pos}`;
      h.addEventListener('pointerdown', (e) => P.startFormulaResize(e, obj, box, pos));
      box.appendChild(h);
    });

    const rotHandle = document.createElement('div');
    rotHandle.className = 'formula-rotate-handle';
    rotHandle.title = 'Arrastra para rotar';
    rotHandle.addEventListener('pointerdown', (e) => P.startFormulaRotate(e, obj, box));
    box.appendChild(rotHandle);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'formula-delete-btn';
    delBtn.title = 'Eliminar fórmula (Supr)';
    delBtn.innerHTML = '&times;';
    delBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      P.removeFormulaById(obj.id, true);
    });
    box.appendChild(delBtn);

    box.addEventListener('pointerenter', () => {
      if (P.state.isDrawing && P.state.tool === 'eraser') {
        P.removeFormulaById(obj.id, true);
      }
    });

    box.addEventListener('dblclick', (e) => {
      if (e.target.classList.contains('formula-delete-btn')) return;
      e.stopPropagation();
      P.setSelectedIds([obj.id]);
      P.state.editingFormulaId = obj.id;
      P.updateSelectionUI();
      P.syncFormulaOverlay();
      setTimeout(() => mf.focus(), 20);
    });

    box.addEventListener('pointerdown', (e) => {
      if (
        e.target.classList.contains('formula-handle') ||
        e.target.classList.contains('formula-rotate-handle') ||
        e.target.classList.contains('formula-delete-btn')
      ) {
        return;
      }
      e.stopPropagation();

      if (P.state.tool === 'eraser') {
        P.removeFormulaById(obj.id, true);
        return;
      }

      if (P.state.editingFormulaId === obj.id && e.target === mf) {
        return;
      }

      if (P.state.editingFormulaId && P.state.editingFormulaId !== obj.id) {
        P.exitFormulaEditing(false);
      }

      const alreadySelected = P.isSelected(obj.id);
      if (e.shiftKey) {
        if (alreadySelected) {
          P.setSelectedIds(P.state.selectedIds.filter(id => id !== obj.id));
        } else {
          P.setSelectedIds([...P.state.selectedIds, obj.id]);
        }
      } else if (!alreadySelected) {
        P.setSelectedIds([obj.id]);
      }

      if (P.state.editingFormulaId !== obj.id) {
        P.state.editingFormulaId = null;
      }
      P.updateSelectionUI();
      P.render();

      if (!P.isSelected(obj.id)) return;

      // Guardar posición inicial de TODOS los objetos seleccionados para moverlos en grupo
      const startX = e.clientX;
      const startY = e.clientY;
      const origins = {};
      const excludeIds = new Set(P.state.selectedIds);
      P.state.selectedIds.forEach(id => {
        const item = P.state.objects.find(o => o.id === id);
        if (item) {
          origins[id] = JSON.parse(JSON.stringify({ ...item, _imgEl: undefined }));
        }
      });
      const origBounds = typeof P.getBoundsFromOrigins === 'function'
        ? P.getBoundsFromOrigins(origins)
        : null;
      let moved = false;

      const onMove = (ev) => {
        const rawDx = (ev.clientX - startX) / P.state.zoom;
        const rawDy = (ev.clientY - startY) / P.state.zoom;
        if (Math.abs(rawDx) > 2 || Math.abs(rawDy) > 2) moved = true;

        let dx = rawDx;
        let dy = rawDy;
        if (moved && origBounds && typeof P.computeSnap === 'function') {
          const snapped = P.computeSnap(origBounds, rawDx, rawDy, excludeIds);
          dx = snapped.dx;
          dy = snapped.dy;
        }

        P.state.selectedIds.forEach(id => {
          const item = P.state.objects.find(o => o.id === id);
          const orig = origins[id];
          if (!item || !orig) return;

          if (item.type === 'pen') {
            item.points = orig.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
          } else if (['line', 'arrow', 'rect', 'ellipse', 'shape'].includes(item.type)) {
            item.x1 = orig.x1 + dx;
            item.y1 = orig.y1 + dy;
            item.x2 = orig.x2 + dx;
            item.y2 = orig.y2 + dy;
          } else {
            item.x = orig.x + dx;
            item.y = orig.y + dy;
          }
        });
        P.render();
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (typeof P.clearActiveGuides === 'function') {
          P.clearActiveGuides();
        }
        if (!moved && !e.shiftKey && P.state.selectedIds.length > 1) {
          P.setSelectedIds([obj.id]);
          P.updateSelectionUI();
        }
        if (moved) P.pushHistory();
        P.render();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    P.dom.overlayLayer.appendChild(box);
    return { box, mf };
  };

  P.startFormulaResize = function (e, obj, box, handle) {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origScale = obj.scale || 1;

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / P.state.zoom;
      const dy = (ev.clientY - startY) / P.state.zoom;
      let delta = 0;
      if (handle.includes('e')) delta += dx;
      if (handle.includes('w')) delta -= dx;
      if (handle.includes('s')) delta += dy;
      if (handle.includes('n')) delta -= dy;
      obj.scale = Math.max(0.4, Math.min(4, origScale + delta / 140));
      box.style.transform = `scale(${obj.scale}) rotate(${obj.rotation || 0}deg)`;
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      P.pushHistory();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  P.startFormulaRotate = function (e, obj, box) {
    e.stopPropagation();
    e.preventDefault();
    const rect = box.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const onMove = (ev) => {
      const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI) + 90;
      obj.rotation = Math.round(angle);
      box.style.transform = `scale(${obj.scale || 1}) rotate(${obj.rotation}deg)`;
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      P.pushHistory();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  P.syncFormulaOverlay = function () {
    P.dom.overlayLayer.style.transform = `translate(${P.state.panX}px, ${P.state.panY}px) scale(${P.state.zoom})`;

    const activeIds = new Set();
    P.state.objects.forEach(obj => {
      if (obj.type !== 'formula') return;
      activeIds.add(obj.id);
      let entry = P.formulaNodes.get(obj.id);
      if (!entry) {
        entry = P.createFormulaNode(obj);
        P.formulaNodes.set(obj.id, entry);
      }
      const { box, mf } = entry;
      box.style.left = obj.x + 'px';
      box.style.top = obj.y + 'px';
      box.style.fontSize = (obj.fontSize || 32) + 'px';
      box.style.color = obj.strokeColor || '#1e293b';
      box.style.opacity = obj.opacity !== undefined ? obj.opacity : 1;
      box.style.transform = `scale(${obj.scale || 1}) rotate(${obj.rotation || 0}deg)`;

      if (mf.value !== obj.latex && document.activeElement !== mf) {
        mf.value = obj.latex || '';
      }

      box.classList.toggle('selected', P.isSelected(obj.id));
      box.classList.toggle('editing', P.state.editingFormulaId === obj.id);
    });

    for (const [id, entry] of P.formulaNodes.entries()) {
      if (!activeIds.has(id)) {
        entry.box.remove();
        P.formulaNodes.delete(id);
      }
    }
  };

  P.createFormulaAt = function (wx, wy) {
    const snappedX = typeof P.snapPointToGuides === 'function' ? P.snapPointToGuides(wx) : wx;
    const obj = {
      id: P.uid(),
      type: 'formula',
      x: snappedX,
      y: wy,
      latex: '',
      fontSize: P.state.fontSize,
      strokeColor: P.state.strokeColor,
      opacity: P.state.opacity,
      scale: 1,
      rotation: 0
    };
    P.state.objects.push(obj);
    P.setSelectedIds([obj.id]);
    P.state.editingFormulaId = obj.id;
    P.updateSelectionUI();
    P.pushHistory();
    P.render();

    const entry = P.formulaNodes.get(obj.id);
    if (entry) {
      setTimeout(() => entry.mf.focus(), 20);
    }
  };

  P.hitTestFormulaScreen = function (clientX, clientY) {
    for (let i = P.state.objects.length - 1; i >= 0; i--) {
      const obj = P.state.objects[i];
      if (obj.type !== 'formula') continue;
      const entry = P.formulaNodes.get(obj.id);
      if (!entry) continue;
      const r = entry.box.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return obj;
      }
    }
    return null;
  };

  P.initMathButtons = function () {
    document.querySelectorAll('.math-quick-btn').forEach(btn => {
      if (btn.classList.contains('math-calc-btn')) return;
      const keepFocus = (e) => e.preventDefault();
      btn.addEventListener('pointerdown', keepFocus);
      btn.addEventListener('mousedown', keepFocus);
      btn.addEventListener('click', () => {
        const latex = btn.dataset.latex;
        let targetId = P.state.editingFormulaId || P.state.selectedId;
        let entry = targetId ? P.formulaNodes.get(targetId) : null;

        if (!entry) {
          const rect = P.dom.boardContainer.getBoundingClientRect();
          const pos = P.screenToWorld(rect.width * 0.35, rect.height * 0.35);
          P.createFormulaAt(pos.x, pos.y);
          targetId = P.state.editingFormulaId;
          entry = P.formulaNodes.get(targetId);
        }

        if (entry && typeof entry.mf.insert === 'function') {
          P.state.editingFormulaId = targetId;
          P.syncFormulaOverlay();
          entry.mf.focus();
          entry.mf.insert(latex, { insertionMode: 'replaceSelection', selectionMode: 'placeholder' });
          const obj = P.state.objects.find(o => o.id === targetId);
          if (obj) obj.latex = obtenerLatexDeCampo(entry.mf, obj);
        }
      });
    });
  };

  P.calcularFormulaPorId = function (id) {
    if (!id) return;
    if (typeof P.evaluarLatex !== 'function') {
      P.showToast('Error: revisa que js/calculadora.js esté guardado');
      return;
    }

    const obj = P.state.objects.find(o => o.id === id && o.type === 'formula');
    const entry = P.formulaNodes.get(id);
    if (!obj || !entry) return;

    const actual = obtenerLatexDeCampo(entry.mf, obj);
    const res = P.evaluarLatex(actual, P.state.calcMode);

    if (!res) {
      P.showToast('No se pudo calcular: ' + actual);
      return;
    }

    obj.latex = res.completo;
    if (typeof entry.mf.setValue === 'function') {
      entry.mf.setValue(res.completo);
    } else {
      entry.mf.value = res.completo;
    }
    P.pushHistory();
  };

  P.initCalcControls = function () {
    const selMain = document.getElementById('calc-mode-select');
    const selFloat = document.getElementById('floating-calc-mode');

    const cambiarModo = (nuevoModo) => {
      P.state.calcMode = nuevoModo;
      if (selMain) selMain.value = nuevoModo;
      if (selFloat) selFloat.value = nuevoModo;

      const targetId = P.state.editingFormulaId || P.state.selectedId;
      if (targetId) {
        const obj = P.state.objects.find(o => o.id === targetId && o.type === 'formula');
        if (obj && (obj.latex || '').includes('=')) {
          P.calcularFormulaPorId(targetId);
        }
      }
    };

    if (selMain) selMain.addEventListener('change', (e) => cambiarModo(e.target.value));
    if (selFloat) selFloat.addEventListener('change', (e) => cambiarModo(e.target.value));

    document.querySelectorAll('.math-calc-btn').forEach(btn => {
      const keepFocus = (e) => e.preventDefault();
      btn.addEventListener('pointerdown', keepFocus);
      btn.addEventListener('mousedown', keepFocus);
      btn.addEventListener('click', () => {
        const targetId = P.state.editingFormulaId || P.state.selectedId;
        if (!targetId) {
          P.showToast('Primero selecciona o escribe una fórmula');
          return;
        }
        P.calcularFormulaPorId(targetId);
      });
    });

    window.addEventListener('keydown', (e) => {
      if (!esAtajoCalcular(e)) return;
      const targetId = P.state.editingFormulaId || P.state.selectedId;
      if (!targetId) return;
      const obj = P.state.objects.find(o => o.id === targetId && o.type === 'formula');
      if (!obj) return;
      e.preventDefault();
      e.stopPropagation();
      P.calcularFormulaPorId(targetId);
    }, true);
  };
})(window.Pizarra);