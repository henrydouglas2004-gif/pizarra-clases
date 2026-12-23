(function (P) {
  'use strict';

  const MM_PER_PX = 25.4 / 96; // Conversión estándar CSS px -> mm
  const MAX_CANVAS_DIM = 3600;
  const MAX_CANVAS_PIXELS = 12000000;

  P.isPdfSelecting = false;

  let overlayEl = null;
  let maskSvgEl = null;
  let toolbarEl = null;
  let boxesLayerEl = null;
  let selectedAreas = []; // [{ id, x, y, w, h }] en coordenadas del mundo
  let draftArea = null; // Área mientras se arrastra
  let dragCtx = null; // { mode: 'create'|'move'|'resize'|'pan', ... }
  let includeGridPref = true;
  let pageFormatPref = 'exact'; // 'exact' | 'a4' | 'letter'
  let isExporting = false;

  // ==================== UTILIDADES ====================

  function getSafeFilename(ext) {
    const input = document.getElementById('board-title');
    const raw = (input ? input.value : 'Pizarra').trim();
    const clean = raw
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'Pizarra';
    return `${clean}.${ext}`;
  }

  function ensureKatexExportStyle() {
    if (document.getElementById('pizarra-katex-export-style')) return;
    const style = document.createElement('style');
    style.id = 'pizarra-katex-export-style';
    style.textContent = `
      .pizarra-katex-export .katex-display { margin: 0 !important; text-align: left !important; }
      .pizarra-katex-export .katex { line-height: 1.15; }
    `;
    document.head.appendChild(style);
  }

  function sanitizeLatexForKatex(latex) {
    return String(latex || '')
      .replace(/\\placeholder\{[^}]*\}/g, '\\square')
      .replace(/\\exponentialE/g, 'e')
      .replace(/\\imaginaryI/g, 'i')
      .replace(/\\differentialD/g, 'd')
      .replace(/\\doubleStruckR/g, '\\mathbb{R}')
      .replace(/\\doubleStruckN/g, '\\mathbb{N}')
      .replace(/\\doubleStruckZ/g, '\\mathbb{Z}')
      .replace(/\\doubleStruckQ/g, '\\mathbb{Q}')
      .replace(/\\doubleStruckC/g, '\\mathbb{C}')
      .trim();
  }

  function waitForImages() {
    const pending = P.state.objects
      .filter(o => o.type === 'image' && o._imgEl && !o._imgEl.complete)
      .map(o => new Promise(resolve => {
        o._imgEl.addEventListener('load', resolve, { once: true });
        o._imgEl.addEventListener('error', resolve, { once: true });
      }));
    return Promise.all(pending);
  }

  function rectsOverlap(a, b, pad = 0) {
    return !(
      a.x + a.w + pad < b.x ||
      a.x - pad > b.x + b.w ||
      a.y + a.h + pad < b.y ||
      a.y - pad > b.y + b.h
    );
  }

  function getAllContentBounds() {
    const objects = P.state.objects || [];
    if (objects.length === 0) {
      const r = P.dom.boardContainer.getBoundingClientRect();
      const tl = P.screenToWorld(0, 0);
      return {
        x: tl.x,
        y: tl.y,
        w: Math.max(200, (r.width || 1280) / (P.state.zoom || 1)),
        h: Math.max(150, (r.height || 720) / (P.state.zoom || 1))
      };
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    objects.forEach(obj => {
      const b = P.getObjectBounds(obj);
      const pad = obj.type === 'formula' || obj.rotation ? 24 : 8;
      if (b.x - pad < minX) minX = b.x - pad;
      if (b.y - pad < minY) minY = b.y - pad;
      if (b.x + b.w + pad > maxX) maxX = b.x + b.w + pad;
      if (b.y + b.h + pad > maxY) maxY = b.y + b.h + pad;
    });

    if (!isFinite(minX)) {
      return { x: 0, y: 0, w: 800, h: 600 };
    }
    const margin = 36;
    return {
      x: minX - margin,
      y: minY - margin,
      w: Math.max(100, maxX - minX + margin * 2),
      h: Math.max(100, maxY - minY + margin * 2)
    };
  }

  function computeRenderScale(areaW, areaH) {
    let scale = Math.min(2.6, Math.max(1.5, 1800 / Math.max(areaW, areaH, 1)));
    if (areaW * scale > MAX_CANVAS_DIM) scale = MAX_CANVAS_DIM / areaW;
    if (areaH * scale > MAX_CANVAS_DIM) scale = MAX_CANVAS_DIM / areaH;
    const pixels = areaW * scale * areaH * scale;
    if (pixels > MAX_CANVAS_PIXELS) {
      scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
    }
    return Math.max(0.5, scale);
  }

  // ==================== RENDERIZADO DE UN ÁREA A CANVAS ====================

  async function renderFormulaOntoCanvas(ectx, obj, area, scale) {
    const entry = P.formulaNodes.get(obj.id);
    const rawLatex = ((obj.latex || (entry && entry.mf && entry.mf.value) || '')).trim();
    if (!rawLatex) return;

    const cleanLatex = sanitizeLatexForKatex(rawLatex);
    const fScale = (obj.scale || 1) * scale;
    const fx = (obj.x - area.x) * scale;
    const fy = (obj.y - area.y) * scale;
    const fontSize = obj.fontSize || 32;
    const color = obj.strokeColor || '#1e293b';

    let padTop = 6;
    let padRight = 10;
    let padBottom = 6;
    let padLeft = 10;
    if (entry && entry.box) {
      const cs = window.getComputedStyle(entry.box);
      padTop = parseFloat(cs.paddingTop) || padTop;
      padRight = parseFloat(cs.paddingRight) || padRight;
      padBottom = parseFloat(cs.paddingBottom) || padBottom;
      padLeft = parseFloat(cs.paddingLeft) || padLeft;
    }

    // Camino principal: KaTeX + html2canvas (máxima nitidez)
    if (window.katex && window.html2canvas) {
      ensureKatexExportStyle();
      const temp = document.createElement('div');
      temp.className = 'pizarra-katex-export';
      temp.style.position = 'fixed';
      temp.style.left = '-10000px';
      temp.style.top = '0';
      temp.style.display = 'inline-block';
      temp.style.background = 'transparent';
      temp.style.whiteSpace = 'nowrap';
      temp.style.pointerEvents = 'none';
      temp.style.zIndex = '-1';
      temp.style.fontSize = fontSize + 'px';
      temp.style.color = color;
      temp.style.padding = `${padTop}px ${padRight}px ${padBottom}px ${padLeft}px`;
      temp.style.margin = '0';

      document.body.appendChild(temp);
      try {
        window.katex.render(cleanLatex, temp, {
          throwOnError: false,
          displayMode: true,
          strict: 'ignore'
        });
        const capScale = Math.min(3, Math.max(2, scale));
        const fCanvas = await window.html2canvas(temp, {
          backgroundColor: null,
          scale: capScale,
          logging: false,
          useCORS: true
        });
        const drawW = (fCanvas.width / capScale) * fScale;
        const drawH = (fCanvas.height / capScale) * fScale;

        ectx.save();
        ectx.globalAlpha = obj.opacity !== undefined ? obj.opacity : 1;
        ectx.translate(fx, fy);
        if (obj.rotation) {
          ectx.rotate((obj.rotation * Math.PI) / 180);
        }
        ectx.drawImage(fCanvas, 0, 0, drawW, drawH);
        ectx.restore();
        return;
      } catch {
        // Si fallara la captura KaTeX, continuamos al respaldo de texto
      } finally {
        temp.remove();
      }
    }

    // Respaldo simple en texto si KaTeX o html2canvas no respondieron
    ectx.save();
    ectx.globalAlpha = obj.opacity !== undefined ? obj.opacity : 1;
    ectx.translate(fx, fy);
    if (obj.rotation) {
      ectx.rotate((obj.rotation * Math.PI) / 180);
    }
    ectx.fillStyle = color;
    ectx.font = `500 ${fontSize * fScale}px Georgia, serif`;
    ectx.textBaseline = 'top';
    ectx.fillText(rawLatex, padLeft * fScale, padTop * fScale);
    ectx.restore();
  }

  P.renderAreaToCanvas = async function (area, includeGrid = true) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch {}
    }
    await waitForImages();

    const safeArea = {
      x: area.x,
      y: area.y,
      w: Math.max(10, area.w),
      h: Math.max(10, area.h)
    };
    const scale = computeRenderScale(safeArea.w, safeArea.h);

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = Math.max(1, Math.round(safeArea.w * scale));
    exportCanvas.height = Math.max(1, Math.round(safeArea.h * scale));
    const ectx = exportCanvas.getContext('2d');

    // Fondo blanco limpio
    ectx.fillStyle = '#ffffff';
    ectx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    // Cuadrícula / puntos / rayado opcional (sin guías de referencia)
    if (includeGrid && P.state.gridStyle !== 'none') {
      P.drawGrid(
        ectx,
        exportCanvas.width,
        exportCanvas.height,
        -safeArea.x * scale,
        -safeArea.y * scale,
        scale,
        P.state.gridStyle
      );
    }

    // Dibujar objetos del lienzo (trazos, figuras, texto enriquecido, tablas, imágenes)
    ectx.save();
    ectx.scale(scale, scale);
    ectx.translate(-safeArea.x, -safeArea.y);
    P.state.objects.forEach(obj => {
      if (obj.type === 'formula') return;
      P.drawObject(obj, ectx);
    });
    ectx.restore();

    // Dibujar fórmulas que se superponen con el área seleccionada
    const formulasInArea = P.state.objects.filter(obj => {
      if (obj.type !== 'formula') return false;
      const b = P.getObjectBounds(obj);
      const pad = obj.rotation ? Math.max(b.w, b.h) * 0.6 : 16;
      return rectsOverlap(b, safeArea, pad);
    });

    for (const fObj of formulasInArea) {
      await renderFormulaOntoCanvas(ectx, fObj, safeArea, scale);
    }

    return exportCanvas;
  };

  // ==================== CREACIÓN DE PDF, PNG Y JSON ====================

  function getPageMetrics(area, pageFormat) {
    if (pageFormat === 'a4' || pageFormat === 'letter') {
      const shortSide = pageFormat === 'a4' ? 210 : 215.9;
      const longSide = pageFormat === 'a4' ? 297 : 279.4;
      const isLandscape = area.w > area.h;
      const pageW = isLandscape ? longSide : shortSide;
      const pageH = isLandscape ? shortSide : longSide;
      const margin = 10;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      const ratio = Math.min(maxW / area.w, maxH / area.h);
      const imgW = area.w * ratio;
      const imgH = area.h * ratio;
      return {
        pageW,
        pageH,
        orientation: isLandscape ? 'landscape' : 'portrait',
        imgX: (pageW - imgW) / 2,
        imgY: (pageH - imgH) / 2,
        imgW,
        imgH
      };
    }

    // Formato exacto: el tamaño de la página coincide con el área seleccionada
    let pageW = area.w * MM_PER_PX;
    let pageH = area.h * MM_PER_PX;
    // Mantener dimensiones cómodas para imprimir/visualizar si el área es muy pequeña o enorme
    const maxDim = 420;
    const minDim = 60;
    const maxCurrent = Math.max(pageW, pageH);
    if (maxCurrent > maxDim) {
      const k = maxDim / maxCurrent;
      pageW *= k;
      pageH *= k;
    } else if (maxCurrent < minDim) {
      const k = minDim / Math.max(maxCurrent, 1);
      pageW *= k;
      pageH *= k;
    }
    return {
      pageW,
      pageH,
      orientation: pageW >= pageH ? 'landscape' : 'portrait',
      imgX: 0,
      imgY: 0,
      imgW: pageW,
      imgH: pageH
    };
  }

  P.exportAreasToPDF = async function (areas, options = {}) {
    if (isExporting) return false;
    if (!areas || areas.length === 0) {
      P.showToast('Selecciona al menos un área para generar el PDF');
      return false;
    }

    const JsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!JsPDF) {
      P.showToast('Error: la librería jsPDF no terminó de cargar');
      return false;
    }

    const includeGrid = options.includeGrid !== undefined ? options.includeGrid : includeGridPref;
    const pageFormat = options.pageFormat || pageFormatPref;

    isExporting = true;
    P.commitInlineText();
    P.exitFormulaEditing(false);

    try {
      let pdf = null;
      for (let i = 0; i < areas.length; i++) {
        P.showToast(
          areas.length > 1
            ? `Generando página ${i + 1} de ${areas.length}...`
            : 'Generando PDF...'
        );
        const area = areas[i];
        const canvas = await P.renderAreaToCanvas(area, includeGrid);
        const imgData = canvas.toDataURL('image/png');
        const m = getPageMetrics(area, pageFormat);

        if (!pdf) {
          pdf = new JsPDF({
            orientation: m.orientation,
            unit: 'mm',
            format: [m.pageW, m.pageH],
            compress: true
          });
        } else {
          pdf.addPage([m.pageW, m.pageH], m.orientation);
        }

        pdf.addImage(imgData, 'PNG', m.imgX, m.imgY, m.imgW, m.imgH, undefined, 'FAST');
      }

      pdf.save(getSafeFilename('pdf'));
      P.showToast(
        areas.length > 1
          ? `PDF creado con ${areas.length} páginas`
          : 'PDF creado correctamente'
      );
      return true;
    } catch (err) {
      console.error('Error exportando PDF:', err);
      P.showToast('Ocurrió un error al generar el PDF');
      return false;
    } finally {
      isExporting = false;
    }
  };

  P.exportPDF = async function () {
    const area = getAllContentBounds();
    await P.exportAreasToPDF([area], {
      includeGrid: true,
      pageFormat: 'a4'
    });
  };

  P.exportPNG = async function () {
    if (isExporting) return;
    isExporting = true;
    P.commitInlineText();
    P.exitFormulaEditing(false);
    P.showToast('Generando imagen PNG...');

    try {
      const area = getAllContentBounds();
      const canvas = await P.renderAreaToCanvas(area, true);
      const link = document.createElement('a');
      link.download = getSafeFilename('png');
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      link.remove();
      P.showToast('Imagen PNG descargada');
    } catch (err) {
      console.error('Error exportando PNG:', err);
      P.showToast('Error al generar la imagen PNG');
    } finally {
      isExporting = false;
    }
  };

  P.exportJSON = function () {
    P.commitInlineText();
    P.exitFormulaEditing(false);
    const titleInput = document.getElementById('board-title');
    const data = {
      title: (titleInput ? titleInput.value : 'Pizarra sin título').trim() || 'Pizarra sin título',
      gridStyle: P.state.gridStyle,
      objects: P.cloneObjects(P.state.objects),
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getSafeFilename('json');
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    P.showToast('Proyecto (.json) guardado');
  };

  // ==================== SELECCIÓN INTERACTIVA DE ÁREA PARA PDF ====================

  function worldToScreenRect(area) {
    return {
      x: area.x * P.state.zoom + P.state.panX,
      y: area.y * P.state.zoom + P.state.panY,
      w: area.w * P.state.zoom,
      h: area.h * P.state.zoom
    };
  }

  function positionToolbar() {
    if (!toolbarEl) return;
    const topChrome = P.dom.topChrome;
    if (!P.isTopMenuHidden && topChrome) {
      const rect = topChrome.getBoundingClientRect();
      toolbarEl.style.top = Math.max(12, Math.round(rect.bottom + 10)) + 'px';
    } else {
      toolbarEl.style.top = '12px';
    }
  }

  function updateToolbarState() {
    if (!toolbarEl) return;
    const infoEl = toolbarEl.querySelector('#pdf-sel-info');
    const btnGen = toolbarEl.querySelector('#pdf-sel-generate');
    const btnUndo = toolbarEl.querySelector('#pdf-sel-undo');
    const btnClear = toolbarEl.querySelector('#pdf-sel-clear');

    const count = selectedAreas.length;
    if (count === 0) {
      infoEl.textContent = 'Arrastra sobre la pizarra para marcar el área';
      btnGen.textContent = 'Generar PDF';
      btnGen.disabled = true;
      btnUndo.disabled = true;
      btnClear.disabled = true;
    } else {
      infoEl.textContent = count === 1
        ? '1 área seleccionada (arrastra otra para añadir página)'
        : `${count} áreas seleccionadas (${count} páginas)`;
      btnGen.textContent = count === 1 ? 'Generar PDF' : `Generar PDF (${count} págs.)`;
      btnGen.disabled = false;
      btnUndo.disabled = false;
      btnClear.disabled = false;
    }
  }

  function renderOverlay() {
    if (!overlayEl || !maskSvgEl || !boxesLayerEl) return;

    const allAreas = draftArea ? [...selectedAreas, draftArea] : selectedAreas;
    const rect = P.dom.boardContainer.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));

    // Máscara oscura con ventanas transparentes (sin invertir solapamientos)
    let cutoutRects = '';
    allAreas.forEach(a => {
      const s = worldToScreenRect(a);
      cutoutRects += `<rect x="${s.x}" y="${s.y}" width="${Math.max(0, s.w)}" height="${Math.max(0, s.h)}" fill="black" rx="2" />`;
    });

    maskSvgEl.setAttribute('viewBox', `0 0 ${cw} ${ch}`);
    maskSvgEl.innerHTML = `
      <defs>
        <mask id="pdf-area-cutout-mask">
          <rect x="0" y="0" width="${cw}" height="${ch}" fill="white" />
          ${cutoutRects}
        </mask>
      </defs>
      <rect x="0" y="0" width="${cw}" height="${ch}" fill="${allAreas.length > 0 ? 'rgba(15, 23, 42, 0.30)' : 'rgba(15, 23, 42, 0.10)'}" mask="url(#pdf-area-cutout-mask)" />
    `;

    // Cajas interactivas sobre cada área
    boxesLayerEl.innerHTML = '';

    allAreas.forEach((area, idx) => {
      const isDraft = draftArea && area === draftArea;
      const s = worldToScreenRect(area);
      const box = document.createElement('div');
      box.style.position = 'absolute';
      box.style.left = s.x + 'px';
      box.style.top = s.y + 'px';
      box.style.width = Math.max(0, s.w) + 'px';
      box.style.height = Math.max(0, s.h) + 'px';
      box.style.border = isDraft ? '2px dashed #0078d7' : '2px solid #0078d7';
      box.style.boxSizing = 'border-box';
      box.style.borderRadius = '3px';
      box.style.boxShadow = isDraft ? 'none' : '0 4px 16px rgba(0, 120, 215, 0.18)';
      box.style.pointerEvents = isDraft ? 'none' : 'auto';
      box.style.cursor = isDraft ? 'crosshair' : 'move';

      // Etiqueta superior (Pág. X · ancho×alto) + botón eliminar
      const badge = document.createElement('div');
      badge.style.position = 'absolute';
      badge.style.left = '0px';
      badge.style.top = s.y < 30 ? '4px' : '-28px';
      badge.style.display = 'inline-flex';
      badge.style.alignItems = 'center';
      badge.style.gap = '6px';
      badge.style.padding = '3px 8px';
      badge.style.borderRadius = '9999px';
      badge.style.background = '#0078d7';
      badge.style.color = '#ffffff';
      badge.style.fontSize = '11px';
      badge.style.fontWeight = '600';
      badge.style.whiteSpace = 'nowrap';
      badge.style.boxShadow = '0 2px 6px rgba(15, 23, 42, 0.2)';
      badge.style.userSelect = 'none';

      const dimText = `${Math.round(area.w)} × ${Math.round(area.h)} px`;
      const labelSpan = document.createElement('span');
      labelSpan.textContent = `Pág. ${idx + 1} · ${dimText}`;
      badge.appendChild(labelSpan);

      if (!isDraft) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.title = 'Quitar esta área';
        delBtn.textContent = '×';
        delBtn.style.border = 'none';
        delBtn.style.background = 'rgba(255,255,255,0.22)';
        delBtn.style.color = '#ffffff';
        delBtn.style.width = '16px';
        delBtn.style.height = '16px';
        delBtn.style.borderRadius = '9999px';
        delBtn.style.fontSize = '12px';
        delBtn.style.lineHeight = '1';
        delBtn.style.cursor = 'pointer';
        delBtn.style.display = 'inline-flex';
        delBtn.style.alignItems = 'center';
        delBtn.style.justifyContent = 'center';
        delBtn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
        });
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedAreas = selectedAreas.filter(x => x.id !== area.id);
          renderOverlay();
          updateToolbarState();
        });
        badge.appendChild(delBtn);

        // Arrastrar caja para moverla
        box.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || P.state.spacePressed) return;
          e.stopPropagation();
          const { sx, sy } = P.getPointerPos(e);
          const world = P.screenToWorld(sx, sy);
          dragCtx = {
            mode: 'move',
            areaId: area.id,
            startWorldX: world.x,
            startWorldY: world.y,
            orig: { ...area }
          };
          overlayEl.setPointerCapture(e.pointerId);
        });

        // 4 manijas de esquina para redimensionar
        const handles = [
          { id: 'nw', top: '-5px', left: '-5px', cursor: 'nwse-resize' },
          { id: 'ne', top: '-5px', right: '-5px', cursor: 'nesw-resize' },
          { id: 'sw', bottom: '-5px', left: '-5px', cursor: 'nesw-resize' },
          { id: 'se', bottom: '-5px', right: '-5px', cursor: 'nwse-resize' }
        ];
        handles.forEach(h => {
          const el = document.createElement('div');
          el.style.position = 'absolute';
          el.style.width = '10px';
          el.style.height = '10px';
          el.style.background = '#ffffff';
          el.style.border = '2px solid #0078d7';
          el.style.borderRadius = '2px';
          el.style.cursor = h.cursor;
          el.style.boxSizing = 'border-box';
          if (h.top) el.style.top = h.top;
          if (h.bottom) el.style.bottom = h.bottom;
          if (h.left) el.style.left = h.left;
          if (h.right) el.style.right = h.right;
          el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const { sx, sy } = P.getPointerPos(e);
            const world = P.screenToWorld(sx, sy);
            dragCtx = {
              mode: 'resize',
              handle: h.id,
              areaId: area.id,
              startWorldX: world.x,
              startWorldY: world.y,
              orig: { ...area }
            };
            overlayEl.setPointerCapture(e.pointerId);
          });
          box.appendChild(el);
        });
      }

      box.appendChild(badge);
      boxesLayerEl.appendChild(box);
    });
  }

  function onOverlayPointerDown(e) {
    if (!P.isPdfSelecting) return;
    const { sx, sy } = P.getPointerPos(e);

    if (e.button === 1 || P.state.spacePressed) {
      e.preventDefault();
      dragCtx = {
        mode: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        originPanX: P.state.panX,
        originPanY: P.state.panY
      };
      overlayEl.style.cursor = 'grabbing';
      overlayEl.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;
    e.preventDefault();
    const world = P.screenToWorld(sx, sy);
    dragCtx = {
      mode: 'create',
      startWorldX: world.x,
      startWorldY: world.y
    };
    draftArea = { id: 'draft', x: world.x, y: world.y, w: 0, h: 0 };
    overlayEl.setPointerCapture(e.pointerId);
    renderOverlay();
  }

  function onOverlayPointerMove(e) {
    if (!P.isPdfSelecting || !dragCtx) return;
    const { sx, sy } = P.getPointerPos(e);

    if (dragCtx.mode === 'pan') {
      P.state.panX = dragCtx.originPanX + (sx - dragCtx.startScreenX);
      P.state.panY = dragCtx.originPanY + (sy - dragCtx.startScreenY);
      P.render();
      renderOverlay();
      return;
    }

    const world = P.screenToWorld(sx, sy);

    if (dragCtx.mode === 'create' && draftArea) {
      draftArea.x = Math.min(dragCtx.startWorldX, world.x);
      draftArea.y = Math.min(dragCtx.startWorldY, world.y);
      draftArea.w = Math.abs(world.x - dragCtx.startWorldX);
      draftArea.h = Math.abs(world.y - dragCtx.startWorldY);
      renderOverlay();
      return;
    }

    if (dragCtx.mode === 'move') {
      const area = selectedAreas.find(a => a.id === dragCtx.areaId);
      if (!area) return;
      area.x = dragCtx.orig.x + (world.x - dragCtx.startWorldX);
      area.y = dragCtx.orig.y + (world.y - dragCtx.startWorldY);
      renderOverlay();
      return;
    }

    if (dragCtx.mode === 'resize') {
      const area = selectedAreas.find(a => a.id === dragCtx.areaId);
      if (!area) return;
      const orig = dragCtx.orig;
      const dx = world.x - dragCtx.startWorldX;
      const dy = world.y - dragCtx.startWorldY;
      const minW = 24 / (P.state.zoom || 1);
      const minH = 24 / (P.state.zoom || 1);

      let left = orig.x;
      let top = orig.y;
      let right = orig.x + orig.w;
      let bottom = orig.y + orig.h;

      if (dragCtx.handle.includes('w')) left = Math.min(right - minW, orig.x + dx);
      if (dragCtx.handle.includes('e')) right = Math.max(left + minW, orig.x + orig.w + dx);
      if (dragCtx.handle.includes('n')) top = Math.min(bottom - minH, orig.y + dy);
      if (dragCtx.handle.includes('s')) bottom = Math.max(top + minH, orig.y + orig.h + dy);

      area.x = left;
      area.y = top;
      area.w = right - left;
      area.h = bottom - top;
      renderOverlay();
    }
  }

  function onOverlayPointerUp() {
    if (!P.isPdfSelecting || !dragCtx) return;

    if (dragCtx.mode === 'create' && draftArea) {
      const screenW = draftArea.w * (P.state.zoom || 1);
      const screenH = draftArea.h * (P.state.zoom || 1);
      if (screenW >= 18 && screenH >= 18) {
        selectedAreas.push({
          id: P.uid(),
          x: draftArea.x,
          y: draftArea.y,
          w: draftArea.w,
          h: draftArea.h
        });
      }
      draftArea = null;
    }

    dragCtx = null;
    if (overlayEl) {
      overlayEl.style.cursor = P.state.spacePressed ? 'grab' : 'crosshair';
    }
    renderOverlay();
    updateToolbarState();
  }

  function onOverlayWheel(e) {
    if (!P.isPdfSelecting) return;
    e.preventDefault();
    const { sx, sy } = P.getPointerPos(e);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    P.applyZoomAt(factor, sx, sy);
    renderOverlay();
  }

  function onSelectionKeyDown(e) {
    if (!P.isPdfSelecting) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      const isDoubleEsc = !e.repeat && typeof P.registerEscapePress === 'function' && P.registerEscapePress();
      P.cancelPdfAreaSelection(false);
      if (isDoubleEsc) {
        P.setTool('select');
        if (typeof P.showToast === 'function') {
          P.showToast('Herramienta: Seleccionar (V)');
        }
      }
      return;
    }

    if (!e.repeat && typeof P.resetEscapePress === 'function') {
      P.resetEscapePress();
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (!P.state.spacePressed) {
        P.state.spacePressed = true;
        if (overlayEl) overlayEl.style.cursor = 'grab';
      }
      return;
    }

    if (e.key === 'Enter' && selectedAreas.length > 0 && !isExporting) {
      e.preventDefault();
      e.stopPropagation();
      confirmAndExportSelectedAreas();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && selectedAreas.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      selectedAreas.pop();
      renderOverlay();
      updateToolbarState();
    }
  }

  function onSelectionKeyUp(e) {
    if (!P.isPdfSelecting) return;
    if (e.code === 'Space') {
      P.state.spacePressed = false;
      if (overlayEl && !dragCtx) overlayEl.style.cursor = 'crosshair';
    }
  }

  function onWindowResize() {
    if (!P.isPdfSelecting) return;
    positionToolbar();
    renderOverlay();
  }

  async function confirmAndExportSelectedAreas() {
    if (selectedAreas.length === 0) {
      P.showToast('Arrastra en la pizarra para seleccionar al menos un área');
      return;
    }
    const areasCopy = selectedAreas.map(a => ({ ...a }));
    const opts = {
      includeGrid: includeGridPref,
      pageFormat: pageFormatPref
    };

    // Ocultar momentáneamente el overlay y exportar limpio
    P.cancelPdfAreaSelection(false);
    await P.exportAreasToPDF(areasCopy, opts);
  }

  P.startPdfAreaSelection = function () {
    if (P.isPdfSelecting) return;

    P.commitInlineText();
    P.exitFormulaEditing(true);
    if (typeof P.closeTextPopovers === 'function') P.closeTextPopovers();
    if (P.dom.saveMenu) P.dom.saveMenu.classList.add('hidden');
    if (P.dom.gridDropdown) P.dom.gridDropdown.classList.add('hidden');
    if (P.dom.guidesDropdown) P.dom.guidesDropdown.classList.add('hidden');

    P.setSelectedIds([]);
    P.updateSelectionUI();
    P.render();

    P.isPdfSelecting = true;
    selectedAreas = [];
    draftArea = null;
    dragCtx = null;

    // Capa de recorte sobre el lienzo (sin tapar menús ni barra de herramientas)
    overlayEl = document.createElement('div');
    overlayEl.id = 'pdf-area-overlay';
    overlayEl.style.position = 'absolute';
    overlayEl.style.inset = '0';
    overlayEl.style.zIndex = '28';
    overlayEl.style.cursor = 'crosshair';
    overlayEl.style.userSelect = 'none';
    overlayEl.style.touchAction = 'none';

    maskSvgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    maskSvgEl.style.position = 'absolute';
    maskSvgEl.style.inset = '0';
    maskSvgEl.style.width = '100%';
    maskSvgEl.style.height = '100%';
    maskSvgEl.style.pointerEvents = 'none';
    overlayEl.appendChild(maskSvgEl);

    boxesLayerEl = document.createElement('div');
    boxesLayerEl.style.position = 'absolute';
    boxesLayerEl.style.inset = '0';
    boxesLayerEl.style.pointerEvents = 'none';
    overlayEl.appendChild(boxesLayerEl);

    overlayEl.addEventListener('pointerdown', onOverlayPointerDown);
    overlayEl.addEventListener('pointermove', onOverlayPointerMove);
    overlayEl.addEventListener('pointerup', onOverlayPointerUp);
    overlayEl.addEventListener('pointercancel', onOverlayPointerUp);
    overlayEl.addEventListener('wheel', onOverlayWheel, { passive: false });

    P.dom.boardContainer.appendChild(overlayEl);

    // Barra flotante superior para confirmar, ajustar página o cancelar
    toolbarEl = document.createElement('div');
    toolbarEl.id = 'pdf-area-toolbar';
    toolbarEl.style.position = 'fixed';
    toolbarEl.style.left = '50%';
    toolbarEl.style.transform = 'translateX(-50%)';
    toolbarEl.style.zIndex = '45';
    toolbarEl.className = 'max-w-[calc(100vw-24px)] bg-white border border-slate-200 rounded-xl shadow-xl px-3 py-2 flex flex-wrap items-center gap-2 text-xs text-slate-700';

    toolbarEl.innerHTML = `
      <span class="inline-flex items-center gap-1.5 font-semibold text-[#0078d7] shrink-0">
        <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 2v4M18 22v-4M2 6h4M22 18h-4M6 6h12v12H6z"></path>
        </svg>
        PDF por área
      </span>

      <span class="h-4 w-px bg-slate-200 shrink-0"></span>

      <span id="pdf-sel-info" class="text-slate-600 font-medium shrink-0">Arrastra sobre la pizarra para marcar el área</span>

      <span class="h-4 w-px bg-slate-200 shrink-0 hidden sm:inline-block"></span>

      <select id="pdf-sel-format" title="Tamaño de hoja PDF" class="px-2 py-1 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-700 outline-none focus:border-[#0078d7] shrink-0">
        <option value="exact">Tamaño exacto</option>
        <option value="a4">A4 (auto)</option>
        <option value="letter">Carta (auto)</option>
      </select>

      <label class="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer shrink-0 select-none">
        <input id="pdf-sel-grid" type="checkbox" class="w-3.5 h-3.5 accent-[#0078d7] cursor-pointer" />
        Fondo
      </label>

      <button id="pdf-sel-undo" type="button" disabled title="Quitar última área (Ctrl+Z)" class="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none transition shrink-0">
        Deshacer
      </button>

      <button id="pdf-sel-clear" type="button" disabled title="Quitar todas las áreas" class="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none transition shrink-0">
        Limpiar
      </button>

      <button id="pdf-sel-cancel" type="button" title="Cancelar (Esc)" class="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium transition shrink-0">
        Cancelar
      </button>

      <button id="pdf-sel-generate" type="button" disabled title="Crear PDF (Enter)" class="px-3 py-1 rounded-lg bg-[#0078d7] hover:bg-[#0066b8] text-white font-semibold shadow-xs disabled:opacity-40 disabled:pointer-events-none transition shrink-0">
        Generar PDF
      </button>
    `;

    toolbarEl.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(toolbarEl);

    const fmtSel = toolbarEl.querySelector('#pdf-sel-format');
    const gridCb = toolbarEl.querySelector('#pdf-sel-grid');
    fmtSel.value = pageFormatPref;
    gridCb.checked = includeGridPref;

    fmtSel.addEventListener('change', (e) => {
      pageFormatPref = e.target.value;
    });
    gridCb.addEventListener('change', (e) => {
      includeGridPref = e.target.checked;
    });

    toolbarEl.querySelector('#pdf-sel-undo').addEventListener('click', () => {
      if (selectedAreas.length === 0) return;
      selectedAreas.pop();
      renderOverlay();
      updateToolbarState();
    });

    toolbarEl.querySelector('#pdf-sel-clear').addEventListener('click', () => {
      selectedAreas = [];
      renderOverlay();
      updateToolbarState();
    });

    toolbarEl.querySelector('#pdf-sel-cancel').addEventListener('click', () => {
      P.cancelPdfAreaSelection(true);
    });

    toolbarEl.querySelector('#pdf-sel-generate').addEventListener('click', confirmAndExportSelectedAreas);

    window.addEventListener('keydown', onSelectionKeyDown, true);
    window.addEventListener('keyup', onSelectionKeyUp, true);
    window.addEventListener('resize', onWindowResize);

    positionToolbar();
    renderOverlay();
    updateToolbarState();
    P.showToast('Arrastra con el mouse para seleccionar el área del PDF');
  };

  P.cancelPdfAreaSelection = function (showFeedback = false) {
    if (!P.isPdfSelecting && !overlayEl && !toolbarEl) return;
    P.isPdfSelecting = false;
    draftArea = null;
    dragCtx = null;
    selectedAreas = [];
    P.state.spacePressed = false;

    window.removeEventListener('keydown', onSelectionKeyDown, true);
    window.removeEventListener('keyup', onSelectionKeyUp, true);
    window.removeEventListener('resize', onWindowResize);

    if (overlayEl) {
      overlayEl.remove();
      overlayEl = null;
    }
    maskSvgEl = null;
    boxesLayerEl = null;

    if (toolbarEl) {
      toolbarEl.remove();
      toolbarEl = null;
    }

    if (showFeedback) {
      P.showToast('Selección de área cancelada');
    }
  };
})(window.Pizarra);