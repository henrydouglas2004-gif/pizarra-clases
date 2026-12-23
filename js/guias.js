(function (P) {
  'use strict';

  const PREFS_KEY = 'pizarra_guides_prefs_v1';

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (['none', 'left', 'center', 'both'].includes(parsed.guideMode)) {
        P.state.guideMode = parsed.guideMode;
      }
      if (['left', 'center', 'both'].includes(parsed.lastGuideMode)) {
        P.state.lastGuideMode = parsed.lastGuideMode;
      }
      if (typeof parsed.guidesSnap === 'boolean') {
        P.state.guidesSnap = parsed.guidesSnap;
      }
      if (typeof parsed.guideObjectAlign === 'boolean') {
        P.state.guideObjectAlign = parsed.guideObjectAlign;
      }
    } catch {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        guideMode: P.state.guideMode,
        lastGuideMode: P.state.lastGuideMode,
        guidesSnap: P.state.guidesSnap,
        guideObjectAlign: P.state.guideObjectAlign
      }));
    } catch {}
  }

  // Devuelve las posiciones X de referencia en coordenadas del lienzo (world)
  P.getGuidePositions = function () {
    const rect = P.dom.boardContainer.getBoundingClientRect();
    const leftX = typeof P.state.guideLeftX === 'number' ? P.state.guideLeftX : 120;
    const centerX = typeof P.state.guideCenterX === 'number'
      ? P.state.guideCenterX
      : Math.round((rect.width || 1280) / 2);
    return { leftX, centerX };
  };

  // Dibuja las líneas fijas muy tenues en coordenadas de pantalla (nítidas en cualquier zoom)
  P.drawGuides = function (targetCtx, width, height) {
    const mode = P.state.guideMode || 'none';
    if (mode === 'none') return;

    const { leftX, centerX } = P.getGuidePositions();
    const lines = [];

    if (mode === 'left' || mode === 'both') {
      lines.push({ worldX: leftX, label: 'Izquierda' });
    }
    if (mode === 'center' || mode === 'both') {
      lines.push({ worldX: centerX, label: 'Centro' });
    }

    targetCtx.save();
    targetCtx.lineWidth = 1;
    targetCtx.setLineDash([6, 6]);
    targetCtx.font = '500 10px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    targetCtx.textBaseline = 'top';

    lines.forEach(line => {
      const sx = Math.round(line.worldX * P.state.zoom + P.state.panX) + 0.5;
      if (sx < -40 || sx > width + 40) return;

      targetCtx.strokeStyle = 'rgba(0, 120, 215, 0.22)';
      targetCtx.beginPath();
      targetCtx.moveTo(sx, 0);
      targetCtx.lineTo(sx, height);
      targetCtx.stroke();

      targetCtx.fillStyle = 'rgba(0, 120, 215, 0.42)';
      targetCtx.fillText(line.label, sx + 5, 8);
    });

    targetCtx.restore();
  };

  // Resalta las guías activas cuando un objeto se imanta al moverlo
  P.drawActiveGuides = function (targetCtx, width, height) {
    const ag = P.state.activeGuides;
    if (!ag || (ag.v.length === 0 && ag.h.length === 0)) return;

    targetCtx.save();
    targetCtx.lineWidth = 1.2;
    targetCtx.strokeStyle = 'rgba(0, 120, 215, 0.58)';
    targetCtx.setLineDash([4, 3]);

    ag.v.forEach(wx => {
      const sx = Math.round(wx * P.state.zoom + P.state.panX) + 0.5;
      targetCtx.beginPath();
      targetCtx.moveTo(sx, 0);
      targetCtx.lineTo(sx, height);
      targetCtx.stroke();
    });

    ag.h.forEach(wy => {
      const sy = Math.round(wy * P.state.zoom + P.state.panY) + 0.5;
      targetCtx.beginPath();
      targetCtx.moveTo(0, sy);
      targetCtx.lineTo(width, sy);
      targetCtx.stroke();
    });

    targetCtx.restore();
  };

  // Calcula la caja envolvente combinada a partir de un mapa de objetos origen
  P.getBoundsFromOrigins = function (origins) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    Object.values(origins || {}).forEach(orig => {
      const b = P.getObjectBounds(orig);
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w;
      if (b.y + b.h > maxY) maxY = b.y + b.h;
    });
    if (!isFinite(minX)) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  };

  P.clearActiveGuides = function () {
    P.state.activeGuides = { v: [], h: [] };
  };

  // Calcula el ajuste magnético (snap) al arrastrar uno o varios objetos
  P.computeSnap = function (origBounds, rawDx, rawDy, excludeIds) {
    const mode = P.state.guideMode || 'none';
    if (!origBounds || mode === 'none' || !P.state.guidesSnap) {
      P.clearActiveGuides();
      return { dx: rawDx, dy: rawDy };
    }

    const tol = 8 / (P.state.zoom || 1);
    const { leftX, centerX } = P.getGuidePositions();
    const vTargets = [];
    const hTargets = [];

    if (mode === 'left' || mode === 'both') vTargets.push(leftX);
    if (mode === 'center' || mode === 'both') vTargets.push(centerX);

    if (P.state.guideObjectAlign) {
      const skip = excludeIds instanceof Set ? excludeIds : new Set(excludeIds || []);
      P.state.objects.forEach(obj => {
        if (skip.has(obj.id)) return;
        const b = P.getObjectBounds(obj);
        vTargets.push(b.x, b.x + b.w / 2, b.x + b.w);
        hTargets.push(b.y, b.y + b.h / 2);
      });
    }

    let dx = rawDx;
    let dy = rawDy;

    // Ajuste horizontal (borde izquierdo, centro o derecho)
    const pLeft = origBounds.x + rawDx;
    const pCenterX = origBounds.x + origBounds.w / 2 + rawDx;
    const pRight = origBounds.x + origBounds.w + rawDx;
    const xEdges = [pLeft, pCenterX, pRight];

    let bestDiffX = tol;
    let snapDeltaX = 0;

    vTargets.forEach(tx => {
      xEdges.forEach(edge => {
        const diff = Math.abs(tx - edge);
        if (diff < bestDiffX) {
          bestDiffX = diff;
          snapDeltaX = tx - edge;
        }
      });
    });

    if (bestDiffX < tol) {
      dx += snapDeltaX;
    }

    // Ajuste vertical (solo respecto a otros objetos)
    const pTop = origBounds.y + rawDy;
    const pCenterY = origBounds.y + origBounds.h / 2 + rawDy;
    const yEdges = [pTop, pCenterY];

    let bestDiffY = tol;
    let snapDeltaY = 0;

    hTargets.forEach(ty => {
      yEdges.forEach(edge => {
        const diff = Math.abs(ty - edge);
        if (diff < bestDiffY) {
          bestDiffY = diff;
          snapDeltaY = ty - edge;
        }
      });
    });

    if (bestDiffY < tol) {
      dy += snapDeltaY;
    }

    // Registrar qué líneas quedaron alineadas para resaltarlas suavemente
    const finalLeft = origBounds.x + dx;
    const finalCenterX = origBounds.x + origBounds.w / 2 + dx;
    const finalRight = origBounds.x + origBounds.w + dx;
    const finalTop = origBounds.y + dy;
    const finalCenterY = origBounds.y + origBounds.h / 2 + dy;
    const eps = 0.6 / (P.state.zoom || 1);

    const activeV = [];
    vTargets.forEach(tx => {
      if (
        Math.abs(tx - finalLeft) <= eps ||
        Math.abs(tx - finalCenterX) <= eps ||
        Math.abs(tx - finalRight) <= eps
      ) {
        if (!activeV.some(v => Math.abs(v - tx) <= eps)) activeV.push(tx);
      }
    });

    const activeH = [];
    hTargets.forEach(ty => {
      if (Math.abs(ty - finalTop) <= eps || Math.abs(ty - finalCenterY) <= eps) {
        if (!activeH.some(h => Math.abs(h - ty) <= eps)) activeH.push(ty);
      }
    });

    P.state.activeGuides = { v: activeV, h: activeH };
    return { dx, dy };
  };

  // Ajusta el punto de inserción al crear un texto o fórmula cerca de una línea de referencia
  P.snapPointToGuides = function (worldX) {
    const mode = P.state.guideMode || 'none';
    if (mode === 'none' || !P.state.guidesSnap) return worldX;

    const tol = 14 / (P.state.zoom || 1);
    const { leftX, centerX } = P.getGuidePositions();

    if ((mode === 'left' || mode === 'both') && Math.abs(worldX - leftX) <= tol) {
      return leftX;
    }
    if ((mode === 'center' || mode === 'both') && Math.abs(worldX - centerX) <= tol) {
      return centerX;
    }
    return worldX;
  };

  // Mueve cualquier tipo de objeto una cantidad (dx, dy) en coordenadas del lienzo
  P.translateObject = function (obj, dx, dy) {
    if (!obj) return;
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
  };

  // Alinea cada objeto seleccionado directamente a la línea izquierda o central
  P.alignSelectionToGuide = function (side) {
    if (!P.state.selectedIds || P.state.selectedIds.length === 0) {
      P.showToast('Primero selecciona uno o más objetos');
      return;
    }

    // Si las guías estaban apagadas, habilitar la línea correspondiente para verla
    if (P.state.guideMode === 'none') {
      P.setGuideMode(side === 'left' ? 'left' : 'center', false);
    } else if (side === 'left' && P.state.guideMode === 'center') {
      P.setGuideMode('both', false);
    } else if (side === 'center' && P.state.guideMode === 'left') {
      P.setGuideMode('both', false);
    }

    const { leftX, centerX } = P.getGuidePositions();
    let changed = false;

    P.state.selectedIds.forEach(id => {
      const obj = P.state.objects.find(o => o.id === id);
      if (!obj) return;
      const b = P.getObjectBounds(obj);
      const dx = side === 'left'
        ? leftX - b.x
        : centerX - (b.x + b.w / 2);

      if (Math.abs(dx) > 0.1) {
        P.translateObject(obj, dx, 0);
        changed = true;
      }
    });

    if (changed) {
      P.pushHistory();
      P.render();
    }
    P.showToast(
      side === 'left'
        ? 'Selección alineada a la línea izquierda'
        : 'Selección centrada en la línea central'
    );
  };

  P.setGuideMode = function (mode, showFeedback = true) {
    const valid = ['none', 'left', 'center', 'both'];
    const next = valid.includes(mode) ? mode : 'none';
    P.state.guideMode = next;
    if (next !== 'none') {
      P.state.lastGuideMode = next;
    }
    P.clearActiveGuides();
    savePrefs();
    P.updateGuidesUI();
    P.render();

    if (showFeedback) {
      const labels = {
        none: 'Líneas de referencia desactivadas',
        left: 'Guía izquierda activada',
        center: 'Guía central activada',
        both: 'Guías izquierda y central activadas'
      };
      P.showToast(labels[next]);
    }
  };

  P.toggleGuides = function () {
    if (P.state.guideMode === 'none') {
      P.setGuideMode(P.state.lastGuideMode || 'both', true);
    } else {
      P.setGuideMode('none', true);
    }
  };

  P.updateGuidesUI = function () {
    const group = document.getElementById('guides-btn-group');
    const toggleBtn = document.getElementById('btn-guides-toggle');
    const snapCb = document.getElementById('guides-snap-toggle');
    const objCb = document.getElementById('guides-objects-toggle');
    const alignLeftBtn = document.getElementById('btn-align-guide-left');
    const alignCenterBtn = document.getElementById('btn-align-guide-center');

    const isActive = P.state.guideMode !== 'none';

    if (group) {
      group.classList.toggle('border-[#0078d7]/40', isActive);
      group.classList.toggle('border-slate-200', !isActive);
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle('bg-[#e6f2fb]', isActive);
      toggleBtn.classList.toggle('text-[#0078d7]', isActive);
      toggleBtn.classList.toggle('text-slate-700', !isActive);
    }

    document.querySelectorAll('.guide-option').forEach(opt => {
      const selected = opt.dataset.guideMode === P.state.guideMode;
      opt.classList.toggle('bg-[#e6f2fb]', selected);
      opt.classList.toggle('text-[#0078d7]', selected);
      const check = opt.querySelector('.guide-check');
      if (check) check.classList.toggle('hidden', !selected);
    });

    if (snapCb) snapCb.checked = !!P.state.guidesSnap;
    if (objCb) objCb.checked = !!P.state.guideObjectAlign;

    const hasSel = P.state.selectedIds && P.state.selectedIds.length > 0;
    if (alignLeftBtn) alignLeftBtn.disabled = !hasSel;
    if (alignCenterBtn) alignCenterBtn.disabled = !hasSel;
  };

  P.initGuides = function () {
    loadPrefs();

    const toggleBtn = document.getElementById('btn-guides-toggle');
    const menuBtn = document.getElementById('btn-guides-menu');
    const dropdown = document.getElementById('guides-dropdown');
    const snapCb = document.getElementById('guides-snap-toggle');
    const objCb = document.getElementById('guides-objects-toggle');
    const alignLeftBtn = document.getElementById('btn-align-guide-left');
    const alignCenterBtn = document.getElementById('btn-align-guide-center');

    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        P.toggleGuides();
      });
    }

    if (menuBtn && dropdown) {
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (P.dom.gridDropdown) P.dom.gridDropdown.classList.add('hidden');
        if (P.dom.saveMenu) P.dom.saveMenu.classList.add('hidden');
        dropdown.classList.toggle('hidden');
        P.updateGuidesUI();
      });
      dropdown.addEventListener('click', (e) => e.stopPropagation());
    }

    document.querySelectorAll('.guide-option').forEach(opt => {
      opt.addEventListener('click', () => {
        P.setGuideMode(opt.dataset.guideMode, true);
        if (dropdown) dropdown.classList.add('hidden');
      });
    });

    if (snapCb) {
      snapCb.addEventListener('change', (e) => {
        P.state.guidesSnap = e.target.checked;
        savePrefs();
      });
    }

    if (objCb) {
      objCb.addEventListener('change', (e) => {
        P.state.guideObjectAlign = e.target.checked;
        savePrefs();
      });
    }

    if (alignLeftBtn) {
      alignLeftBtn.addEventListener('click', () => {
        P.alignSelectionToGuide('left');
        if (dropdown) dropdown.classList.add('hidden');
      });
    }

    if (alignCenterBtn) {
      alignCenterBtn.addEventListener('click', () => {
        P.alignSelectionToGuide('center');
        if (dropdown) dropdown.classList.add('hidden');
      });
    }

    P.updateGuidesUI();
  };
})(window.Pizarra);