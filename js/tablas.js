(function (P) {
  'use strict';

  const MAX_ROWS = 30;
  const MAX_COLS = 20;
  const MIN_COL_W = 54;
  const MIN_AUTO_COL_W = 74;
  const MAX_AUTO_COL_W = 280;
  const MIN_ROW_H = 30;
  const PICKER_ROWS = 6;
  const PICKER_COLS = 8;

  const DEFAULT_FONT = 'Inter, sans-serif';
  const DEFAULT_FONT_SIZE = 15;
  const DEFAULT_TEXT_COLOR = '#1e293b';
  const DEFAULT_BORDER_COLOR = '#cbd5e1';
  const DEFAULT_HEADER_BG = '#e6f2fb';
  const DEFAULT_STRIPE_BG = '#f8fafc';
  const DEFAULT_PAD_X = 10;
  const DEFAULT_PAD_Y = 7;
  const DEFAULT_LINE_HEIGHT = 1.32;

  const BG_SWATCHES = [
    '', 'transparent', '#ffffff', '#f8fafc', '#e6f2fb', '#dbeafe',
    '#e0f2fe', '#dcfce7', '#fef9c3', '#ffedd5', '#fee2e2', '#e2e8f0'
  ];

  const FG_SWATCHES = [
    '#1e293b', '#000000', '#475569', '#0078d7', '#0284c7', '#16a34a',
    '#ca8a04', '#ea580c', '#dc2626', '#4f46e5', '#64748b', '#ffffff'
  ];

  const BORDER_SWATCHES = [
    '#cbd5e1', '#94a3b8', '#64748b', '#475569', '#1e293b', '#0078d7',
    '#3b82f6', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#e2e8f0'
  ];

  let editState = {
    isOpen: false,
    obj: null,
    initialSnapshot: '',
    activeRow: 0,
    activeCol: 0,
    scope: 'cell', // 'cell' | 'row' | 'col' | 'table'
    tableEl: null,
    colEls: [],
    rowEls: [],
    tdEls: [],
    taEls: [],
    colResizers: [],
    rowResizers: []
  };

  let uiInitialized = false;
  let pickerInitialized = false;

  // ==================== HELPERS DE ESTILO Y CELDAS ====================

  function createEmptyCell() {
    return {
      text: '',
      bold: null, // null = automático (negrita en fila de encabezado)
      italic: false,
      align: 'left',
      vAlign: 'middle',
      bg: '', // '' = automático (encabezado / alterna / blanco)
      color: '' // '' = hereda obj.strokeColor
    };
  }

  function normalizeTable(obj) {
    if (!obj) return null;
    obj.rows = Math.max(1, Math.min(MAX_ROWS, Number(obj.rows) || 1));
    obj.cols = Math.max(1, Math.min(MAX_COLS, Number(obj.cols) || 1));
    obj.fontFamily = obj.fontFamily || DEFAULT_FONT;
    obj.fontSize = Number(obj.fontSize) || DEFAULT_FONT_SIZE;
    obj.strokeColor = obj.strokeColor || DEFAULT_TEXT_COLOR;
    obj.borderStyle = ['all', 'horizontal', 'outer', 'none'].includes(obj.borderStyle) ? obj.borderStyle : 'all';
    obj.borderColor = obj.borderColor || DEFAULT_BORDER_COLOR;
    obj.borderWidth = Math.max(0.5, Number(obj.borderWidth) || 1);
    obj.padX = typeof obj.padX === 'number' ? obj.padX : DEFAULT_PAD_X;
    obj.padY = typeof obj.padY === 'number' ? obj.padY : DEFAULT_PAD_Y;
    obj.lineHeight = Number(obj.lineHeight) || DEFAULT_LINE_HEIGHT;
    obj.headerRow = obj.headerRow !== undefined ? !!obj.headerRow : true;
    obj.striped = obj.striped !== undefined ? !!obj.striped : true;

    if (!Array.isArray(obj.colWidths)) obj.colWidths = [];
    while (obj.colWidths.length < obj.cols) obj.colWidths.push(130);
    if (obj.colWidths.length > obj.cols) obj.colWidths.length = obj.cols;

    if (!Array.isArray(obj.rowHeights)) obj.rowHeights = [];
    while (obj.rowHeights.length < obj.rows) obj.rowHeights.push(36);
    if (obj.rowHeights.length > obj.rows) obj.rowHeights.length = obj.rows;

    if (!Array.isArray(obj.manualColWidths)) obj.manualColWidths = [];
    while (obj.manualColWidths.length < obj.cols) obj.manualColWidths.push(false);
    if (obj.manualColWidths.length > obj.cols) obj.manualColWidths.length = obj.cols;

    if (!Array.isArray(obj.manualRowHeights)) obj.manualRowHeights = [];
    while (obj.manualRowHeights.length < obj.rows) obj.manualRowHeights.push(false);
    if (obj.manualRowHeights.length > obj.rows) obj.manualRowHeights.length = obj.rows;

    if (!Array.isArray(obj.cells)) obj.cells = [];
    while (obj.cells.length < obj.rows) obj.cells.push([]);
    if (obj.cells.length > obj.rows) obj.cells.length = obj.rows;

    for (let r = 0; r < obj.rows; r++) {
      if (!Array.isArray(obj.cells[r])) obj.cells[r] = [];
      while (obj.cells[r].length < obj.cols) obj.cells[r].push(createEmptyCell());
      if (obj.cells[r].length > obj.cols) obj.cells[r].length = obj.cols;
      for (let c = 0; c < obj.cols; c++) {
        if (!obj.cells[r][c] || typeof obj.cells[r][c] !== 'object') {
          obj.cells[r][c] = createEmptyCell();
        }
      }
    }
    return obj;
  }

  function isCellBold(obj, r, cell) {
    if (typeof cell.bold === 'boolean') return cell.bold;
    return !!(obj.headerRow && r === 0);
  }

  function getCellFont(obj, r, cell) {
    const italic = cell.italic ? 'italic ' : '';
    const weight = isCellBold(obj, r, cell) ? '700 ' : '400 ';
    return `${italic}${weight}${obj.fontSize || DEFAULT_FONT_SIZE}px ${obj.fontFamily || DEFAULT_FONT}`;
  }

  function getCellBg(obj, r, cell) {
    if (cell.bg === 'transparent') return null;
    if (cell.bg) return cell.bg;
    if (obj.headerRow && r === 0) return DEFAULT_HEADER_BG;
    if (obj.striped) {
      const isAlt = obj.headerRow ? (r > 0 && r % 2 === 0) : (r % 2 === 1);
      if (isAlt) return DEFAULT_STRIPE_BG;
    }
    return '#ffffff';
  }

  function getCellColor(obj, cell) {
    return cell.color || obj.strokeColor || DEFAULT_TEXT_COLOR;
  }

  function getTotalWidth(obj) {
    return obj.colWidths.reduce((sum, w) => sum + w, 0);
  }

  function getTotalHeight(obj) {
    return obj.rowHeights.reduce((sum, h) => sum + h, 0);
  }

  function makeCleanSnapshot(obj) {
    return JSON.stringify(obj);
  }

  // ==================== AJUSTE DE TEXTO Y AUTOAJUSTE ====================

  function wrapCellText(ctx, text, font, maxTextW) {
    ctx.font = font;
    const raw = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const paragraphs = raw.split('\n');
    const lines = [];
    const safeMaxW = Math.max(18, maxTextW);

    paragraphs.forEach(para => {
      if (para.length === 0) {
        lines.push('');
        return;
      }
      const tokens = para.match(/(\s+|[^\s]+)/g) || [para];
      let cur = '';
      let curW = 0;

      tokens.forEach(tok => {
        const isSpace = /^\s+$/.test(tok);
        const tw = ctx.measureText(tok).width;

        if (curW + tw <= safeMaxW) {
          cur += tok;
          curW += tw;
          return;
        }

        if (isSpace) {
          if (cur.length > 0) {
            lines.push(cur);
            cur = '';
            curW = 0;
          }
          return;
        }

        if (cur.length > 0) {
          lines.push(cur.replace(/\s+$/, ''));
          cur = '';
          curW = 0;
        }

        if (tw <= safeMaxW) {
          cur = tok;
          curW = tw;
        } else {
          // Romper palabra muy larga carácter por carácter
          let piece = '';
          let pieceW = 0;
          for (const ch of tok) {
            const cw = ctx.measureText(ch).width;
            if (pieceW + cw > safeMaxW && piece.length > 0) {
              lines.push(piece);
              piece = ch;
              pieceW = cw;
            } else {
              piece += ch;
              pieceW += cw;
            }
          }
          cur = piece;
          curW = pieceW;
        }
      });

      lines.push(cur);
    });

    return lines.length > 0 ? lines : [''];
  }

  function calcNaturalColWidth(ctx, obj, c) {
    let maxW = 0;
    for (let r = 0; r < obj.rows; r++) {
      const cell = obj.cells[r][c];
      const text = String(cell.text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      if (!text) continue;
      ctx.font = getCellFont(obj, r, cell);
      text.split('\n').forEach(line => {
        const w = ctx.measureText(line).width;
        if (w > maxW) maxW = w;
      });
    }
    const desired = Math.ceil(maxW + obj.padX * 2 + 8);
    return Math.max(MIN_AUTO_COL_W, Math.min(MAX_AUTO_COL_W, desired));
  }

  function calcNeededRowHeight(ctx, obj, r) {
    const lineH = (obj.fontSize || DEFAULT_FONT_SIZE) * (obj.lineHeight || DEFAULT_LINE_HEIGHT);
    let maxLines = 1;
    for (let c = 0; c < obj.cols; c++) {
      const cell = obj.cells[r][c];
      const maxTextW = Math.max(18, obj.colWidths[c] - obj.padX * 2);
      const lines = wrapCellText(ctx, cell.text, getCellFont(obj, r, cell), maxTextW);
      if (lines.length > maxLines) maxLines = lines.length;
    }
    const minByFont = Math.ceil(lineH + obj.padY * 2);
    return Math.max(MIN_ROW_H, minByFont, Math.ceil(maxLines * lineH + obj.padY * 2));
  }

  function recalcTableLayout(obj, opts = {}) {
    normalizeTable(obj);
    const ctx = P.ctx;
    ctx.save();

    if (opts.autoFitCols) {
      for (let c = 0; c < obj.cols; c++) {
        obj.manualColWidths[c] = false;
        obj.colWidths[c] = calcNaturalColWidth(ctx, obj, c);
      }
    } else if (typeof opts.onlyCol === 'number') {
      const c = opts.onlyCol;
      if (c >= 0 && c < obj.cols && !obj.manualColWidths[c]) {
        obj.colWidths[c] = calcNaturalColWidth(ctx, obj, c);
      }
    } else {
      for (let c = 0; c < obj.cols; c++) {
        if (!obj.manualColWidths[c]) {
          obj.colWidths[c] = calcNaturalColWidth(ctx, obj, c);
        }
      }
    }

    if (opts.autoFitRows) {
      for (let r = 0; r < obj.rows; r++) {
        obj.manualRowHeights[r] = false;
        obj.rowHeights[r] = calcNeededRowHeight(ctx, obj, r);
      }
    } else {
      for (let r = 0; r < obj.rows; r++) {
        const needed = calcNeededRowHeight(ctx, obj, r);
        if (!obj.manualRowHeights[r]) {
          obj.rowHeights[r] = needed;
        } else if (needed > obj.rowHeights[r]) {
          obj.rowHeights[r] = needed;
        }
      }
    }

    ctx.restore();
  }

  P.autoFitTable = function (obj, targetCol, targetRow) {
    if (!obj) return;
    normalizeTable(obj);
    const ctx = P.ctx;
    ctx.save();

    if (typeof targetCol === 'number' && targetCol >= 0 && targetCol < obj.cols) {
      obj.manualColWidths[targetCol] = false;
      obj.colWidths[targetCol] = calcNaturalColWidth(ctx, obj, targetCol);
      for (let r = 0; r < obj.rows; r++) {
        const needed = calcNeededRowHeight(ctx, obj, r);
        if (!obj.manualRowHeights[r] || needed > obj.rowHeights[r]) {
          obj.rowHeights[r] = needed;
        }
      }
    } else if (typeof targetRow === 'number' && targetRow >= 0 && targetRow < obj.rows) {
      obj.manualRowHeights[targetRow] = false;
      obj.rowHeights[targetRow] = calcNeededRowHeight(ctx, obj, targetRow);
    } else {
      recalcTableLayout(obj, { autoFitCols: true, autoFitRows: true });
    }

    ctx.restore();
  };

  // ==================== CREACIÓN DE TABLA ====================

  P.createTableObject = function (rows, cols, opts = {}) {
    const rCount = Math.max(1, Math.min(MAX_ROWS, Number(rows) || 3));
    const cCount = Math.max(1, Math.min(MAX_COLS, Number(cols) || 3));
    const headerRow = opts.headerRow !== undefined ? !!opts.headerRow : true;
    const colInitW = cCount >= 6 ? 105 : 132;

    const cells = [];
    for (let r = 0; r < rCount; r++) {
      const row = [];
      for (let c = 0; c < cCount; c++) {
        row.push(createEmptyCell());
      }
      cells.push(row);
    }

    const obj = {
      id: P.uid(),
      type: 'table',
      x: typeof opts.x === 'number' ? opts.x : 120,
      y: typeof opts.y === 'number' ? opts.y : 120,
      rows: rCount,
      cols: cCount,
      colWidths: Array(cCount).fill(colInitW),
      rowHeights: Array(rCount).fill(36),
      manualColWidths: Array(cCount).fill(false),
      manualRowHeights: Array(rCount).fill(false),
      headerRow,
      striped: true,
      borderStyle: 'all',
      borderColor: DEFAULT_BORDER_COLOR,
      borderWidth: 1,
      fontFamily: P.state.fontFamily || DEFAULT_FONT,
      fontSize: DEFAULT_FONT_SIZE,
      strokeColor: P.state.strokeColor || DEFAULT_TEXT_COLOR,
      padX: DEFAULT_PAD_X,
      padY: DEFAULT_PAD_Y,
      lineHeight: DEFAULT_LINE_HEIGHT,
      opacity: P.state.opacity !== undefined ? P.state.opacity : 1,
      cells
    };

    recalcTableLayout(obj, { autoFitCols: false, autoFitRows: true });
    return obj;
  };

  P.insertNewTable = function (rows, cols, headerRow = true) {
    if (editState.isOpen) P.commitInlineTable();
    P.commitInlineText();
    P.exitFormulaEditing(false);
    P.closeTablePopovers();

    const rect = P.dom.boardContainer.getBoundingClientRect();
    const obj = P.createTableObject(rows, cols, { headerRow });

    const totalW = getTotalWidth(obj);
    const totalH = getTotalHeight(obj);
    const center = P.screenToWorld((rect.width || 1280) / 2, (rect.height || 720) / 2);
    let tx = Math.round(center.x - totalW / 2);
    const ty = Math.round(center.y - totalH / 2);

    if (typeof P.snapPointToGuides === 'function') {
      const snappedLeft = P.snapPointToGuides(tx);
      if (snappedLeft !== tx) tx = snappedLeft;
    }

    obj.x = tx;
    obj.y = ty;

    P.state.objects.push(obj);
    P.setTool('select');
    P.setSelectedIds([obj.id]);
    P.updateSelectionUI();
    P.pushHistory();
    P.render();

    P.openTableEditor(obj, 0, 0);
    P.showToast(`Tabla ${obj.rows} × ${obj.cols} insertada (Tab avanza, Esc termina)`);
  };

  // ==================== DIBUJO EN CANVAS Y BOUNDS ====================

  P.getTableObjectBounds = function (obj) {
    normalizeTable(obj);
    return {
      x: obj.x,
      y: obj.y,
      w: getTotalWidth(obj),
      h: getTotalHeight(obj)
    };
  };

  P.drawTableObject = function (obj, targetCtx) {
    normalizeTable(obj);
    const totalW = getTotalWidth(obj);
    const totalH = getTotalHeight(obj);
    const lineH = (obj.fontSize || DEFAULT_FONT_SIZE) * (obj.lineHeight || DEFAULT_LINE_HEIGHT);

    targetCtx.save();
    targetCtx.translate(obj.x, obj.y);

    // 1. Fondos de celda
    let y = 0;
    for (let r = 0; r < obj.rows; r++) {
      const rh = obj.rowHeights[r];
      let x = 0;
      for (let c = 0; c < obj.cols; c++) {
        const cw = obj.colWidths[c];
        const cell = obj.cells[r][c];
        const bg = getCellBg(obj, r, cell);
        if (bg) {
          targetCtx.fillStyle = bg;
          targetCtx.fillRect(x, y, cw, rh);
        }
        x += cw;
      }
      y += rh;
    }

    // 2. Textos de cada celda con recorte seguro y alineación H/V
    targetCtx.textBaseline = 'alphabetic';
    y = 0;
    for (let r = 0; r < obj.rows; r++) {
      const rh = obj.rowHeights[r];
      let x = 0;
      for (let c = 0; c < obj.cols; c++) {
        const cw = obj.colWidths[c];
        const cell = obj.cells[r][c];
        if (cell.text && cell.text.length > 0) {
          const font = getCellFont(obj, r, cell);
          const maxTextW = Math.max(12, cw - obj.padX * 2);
          const lines = wrapCellText(targetCtx, cell.text, font, maxTextW);
          const blockH = lines.length * lineH;
          const vAlign = cell.vAlign || 'middle';
          const hAlign = cell.align || 'left';

          let startY = y + obj.padY;
          if (vAlign === 'middle') {
            startY = y + (rh - blockH) / 2;
          } else if (vAlign === 'bottom') {
            startY = y + rh - obj.padY - blockH;
          }
          startY = Math.max(y + 2, startY);

          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.rect(x + 1, y + 1, Math.max(0, cw - 2), Math.max(0, rh - 2));
          targetCtx.clip();

          targetCtx.font = font;
          targetCtx.fillStyle = getCellColor(obj, cell);

          lines.forEach((line, li) => {
            if (!line) return;
            const baselineY = startY + li * lineH + obj.fontSize * 0.92;
            let drawX = x + obj.padX;
            if (hAlign === 'center') {
              const lw = targetCtx.measureText(line).width;
              drawX = x + (cw - lw) / 2;
            } else if (hAlign === 'right') {
              const lw = targetCtx.measureText(line).width;
              drawX = x + cw - obj.padX - lw;
            }
            targetCtx.fillText(line, drawX, baselineY);
          });

          targetCtx.restore();
        }
        x += cw;
      }
      y += rh;
    }

    // 3. Bordes
    const bStyle = obj.borderStyle || 'all';
    if (bStyle !== 'none') {
      targetCtx.strokeStyle = obj.borderColor || DEFAULT_BORDER_COLOR;
      targetCtx.lineWidth = obj.borderWidth || 1;
      targetCtx.lineCap = 'square';
      targetCtx.beginPath();

      if (bStyle === 'all' || bStyle === 'outer') {
        targetCtx.rect(0, 0, totalW, totalH);
      }
      if (bStyle === 'horizontal') {
        targetCtx.moveTo(0, 0);
        targetCtx.lineTo(totalW, 0);
        targetCtx.moveTo(0, totalH);
        targetCtx.lineTo(totalW, totalH);
      }
      if (bStyle === 'all' || bStyle === 'horizontal') {
        let ry = 0;
        for (let r = 0; r < obj.rows - 1; r++) {
          ry += obj.rowHeights[r];
          targetCtx.moveTo(0, ry);
          targetCtx.lineTo(totalW, ry);
        }
      }
      if (bStyle === 'all') {
        let cx = 0;
        for (let c = 0; c < obj.cols - 1; c++) {
          cx += obj.colWidths[c];
          targetCtx.moveTo(cx, 0);
          targetCtx.lineTo(cx, totalH);
        }
      }
      targetCtx.stroke();

      // Línea ligeramente más firme bajo la fila de encabezado en estilo horizontal
      if (bStyle === 'horizontal' && obj.headerRow && obj.rows > 1) {
        targetCtx.beginPath();
        targetCtx.lineWidth = Math.max(1.5, (obj.borderWidth || 1) * 1.4);
        targetCtx.moveTo(0, obj.rowHeights[0]);
        targetCtx.lineTo(totalW, obj.rowHeights[0]);
        targetCtx.stroke();
      }
    }

    targetCtx.restore();
  };

  // ==================== ALCANCE Y FORMATO ====================

  function getTargetCoords(obj, scope) {
    const coords = [];
    const ar = Math.min(obj.rows - 1, Math.max(0, editState.activeRow));
    const ac = Math.min(obj.cols - 1, Math.max(0, editState.activeCol));

    if (!editState.isOpen || scope === 'table') {
      for (let r = 0; r < obj.rows; r++) {
        for (let c = 0; c < obj.cols; c++) coords.push([r, c]);
      }
    } else if (scope === 'row') {
      for (let c = 0; c < obj.cols; c++) coords.push([ar, c]);
    } else if (scope === 'col') {
      for (let r = 0; r < obj.rows; r++) coords.push([r, ac]);
    } else {
      coords.push([ar, ac]);
    }
    return coords;
  }

  function getActiveTableObject() {
    if (editState.isOpen && editState.obj) return editState.obj;
    const selected = P.getSelectedTableObjects();
    return selected.length === 1 ? selected[0] : null;
  }

  P.getSelectedTableObjects = function () {
    return (P.state.selectedIds || [])
      .map(id => P.state.objects.find(o => o.id === id && o.type === 'table'))
      .filter(Boolean);
  };

  P.applyTablePropFromExternal = function (prop, value) {
    const obj = getActiveTableObject();
    if (!obj) return false;

    if (prop === 'strokeColor') {
      applyColorToTable('color', value);
      return true;
    }
    if (prop === 'fillColor') {
      applyColorToTable('bg', value);
      return true;
    }
    if (prop === 'opacity') {
      obj.opacity = Number(value);
      if (editState.isOpen && P.dom.inlineTableBox) {
        P.dom.inlineTableBox.style.opacity = String(obj.opacity);
      } else {
        P.pushHistory();
        P.render();
      }
      return true;
    }
    return false;
  };

  function applyColorToTable(kind, color) {
    const obj = getActiveTableObject();
    if (!obj) return;
    const coords = getTargetCoords(obj, editState.isOpen ? editState.scope : 'table');

    coords.forEach(([r, c]) => {
      if (kind === 'bg') {
        obj.cells[r][c].bg = color;
      } else {
        obj.cells[r][c].color = color;
      }
    });

    if (kind === 'color' && (!editState.isOpen || editState.scope === 'table')) {
      obj.strokeColor = color;
    }

    if (editState.isOpen) {
      updateCellVisualStyles(obj);
      P.syncTableToolbarUI();
    } else {
      P.pushHistory();
      P.render();
      P.syncTableToolbarUI();
    }
  }

  function applyCellBoolToggle(prop) {
    const obj = getActiveTableObject();
    if (!obj) return;
    const scope = editState.isOpen ? editState.scope : 'table';
    const coords = getTargetCoords(obj, scope);
    if (coords.length === 0) return;

    const [fr, fc] = coords[0];
    const currentlyOn = prop === 'bold'
      ? isCellBold(obj, fr, obj.cells[fr][fc])
      : !!obj.cells[fr][fc].italic;
    const nextVal = !currentlyOn;

    coords.forEach(([r, c]) => {
      obj.cells[r][c][prop] = nextVal;
    });

    recalcTableLayout(obj, { autoFitCols: false, autoFitRows: false });
    if (editState.isOpen) {
      syncLiveDimensions(obj);
      updateCellVisualStyles(obj);
      P.syncTableToolbarUI();
      focusCell(editState.activeRow, editState.activeCol);
    } else {
      P.pushHistory();
      P.render();
      P.syncTableToolbarUI();
    }
  }

  function applyCellProp(prop, val) {
    const obj = getActiveTableObject();
    if (!obj) return;
    const scope = editState.isOpen ? editState.scope : 'table';
    const coords = getTargetCoords(obj, scope);
    coords.forEach(([r, c]) => {
      obj.cells[r][c][prop] = val;
    });
    if (editState.isOpen) {
      updateCellVisualStyles(obj);
      P.syncTableToolbarUI();
      focusCell(editState.activeRow, editState.activeCol);
    } else {
      P.pushHistory();
      P.render();
      P.syncTableToolbarUI();
    }
  }

  function applyBorderOption(prop, val) {
    const obj = getActiveTableObject();
    if (!obj) return;
    obj[prop] = val;
    if (editState.isOpen) {
      updateCellVisualStyles(obj);
      P.syncTableToolbarUI();
    } else {
      P.pushHistory();
      P.render();
      P.syncTableToolbarUI();
    }
  }

  // ==================== OPERACIONES ESTRUCTURALES ====================

  function addRowAt(obj, index) {
    if (obj.rows >= MAX_ROWS) {
      P.showToast(`Máximo ${MAX_ROWS} filas por tabla`);
      return false;
    }
    const insertIdx = Math.max(0, Math.min(obj.rows, index));
    const newRow = [];
    for (let c = 0; c < obj.cols; c++) {
      const refCell = obj.cells[Math.max(0, insertIdx - 1)] && obj.cells[Math.max(0, insertIdx - 1)][c];
      const cell = createEmptyCell();
      if (refCell) {
        cell.align = refCell.align || 'left';
        cell.vAlign = refCell.vAlign || 'middle';
      }
      newRow.push(cell);
    }
    obj.cells.splice(insertIdx, 0, newRow);
    obj.rowHeights.splice(insertIdx, 0, Math.max(MIN_ROW_H, Math.ceil(obj.fontSize * obj.lineHeight + obj.padY * 2)));
    obj.manualRowHeights.splice(insertIdx, 0, false);
    obj.rows = obj.cells.length;
    return true;
  }

  function deleteRowAt(obj, index) {
    if (obj.rows <= 1) {
      P.showToast('La tabla debe tener al menos 1 fila');
      return false;
    }
    const idx = Math.max(0, Math.min(obj.rows - 1, index));
    obj.cells.splice(idx, 1);
    obj.rowHeights.splice(idx, 1);
    obj.manualRowHeights.splice(idx, 1);
    obj.rows = obj.cells.length;
    editState.activeRow = Math.min(obj.rows - 1, editState.activeRow);
    return true;
  }

  function addColAt(obj, index) {
    if (obj.cols >= MAX_COLS) {
      P.showToast(`Máximo ${MAX_COLS} columnas por tabla`);
      return false;
    }
    const insertIdx = Math.max(0, Math.min(obj.cols, index));
    for (let r = 0; r < obj.rows; r++) {
      const refCell = obj.cells[r][Math.max(0, insertIdx - 1)];
      const cell = createEmptyCell();
      if (refCell && !(obj.headerRow && r === 0)) {
        cell.align = refCell.align || 'left';
        cell.vAlign = refCell.vAlign || 'middle';
      }
      obj.cells[r].splice(insertIdx, 0, cell);
    }
    obj.colWidths.splice(insertIdx, 0, 120);
    obj.manualColWidths.splice(insertIdx, 0, false);
    obj.cols = obj.colWidths.length;
    return true;
  }

  function deleteColAt(obj, index) {
    if (obj.cols <= 1) {
      P.showToast('La tabla debe tener al menos 1 columna');
      return false;
    }
    const idx = Math.max(0, Math.min(obj.cols - 1, index));
    for (let r = 0; r < obj.rows; r++) {
      obj.cells[r].splice(idx, 1);
    }
    obj.colWidths.splice(idx, 1);
    obj.manualColWidths.splice(idx, 1);
    obj.cols = obj.colWidths.length;
    editState.activeCol = Math.min(obj.cols - 1, editState.activeCol);
    return true;
  }

  function runTableCommand(cmd) {
    const obj = getActiveTableObject();
    if (!obj) return;

    if (cmd === 'addRowAbove') {
      const idx = editState.isOpen ? editState.activeRow : 0;
      if (addRowAt(obj, idx)) {
        recalcTableLayout(obj);
        if (editState.isOpen) {
          editState.activeRow = idx;
          renderLiveTable(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
      }
      return;
    }
    if (cmd === 'addRowBelow') {
      const idx = editState.isOpen ? editState.activeRow + 1 : obj.rows;
      if (addRowAt(obj, idx)) {
        recalcTableLayout(obj);
        if (editState.isOpen) {
          editState.activeRow = idx;
          renderLiveTable(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
      }
      return;
    }
    if (cmd === 'deleteRow') {
      const idx = editState.isOpen ? editState.activeRow : obj.rows - 1;
      if (deleteRowAt(obj, idx)) {
        recalcTableLayout(obj);
        if (editState.isOpen) {
          renderLiveTable(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
      }
      return;
    }
    if (cmd === 'addColLeft') {
      const idx = editState.isOpen ? editState.activeCol : 0;
      if (addColAt(obj, idx)) {
        recalcTableLayout(obj);
        if (editState.isOpen) {
          editState.activeCol = idx;
          renderLiveTable(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
      }
      return;
    }
    if (cmd === 'addColRight') {
      const idx = editState.isOpen ? editState.activeCol + 1 : obj.cols;
      if (addColAt(obj, idx)) {
        recalcTableLayout(obj);
        if (editState.isOpen) {
          editState.activeCol = idx;
          renderLiveTable(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
      }
      return;
    }
    if (cmd === 'deleteCol') {
      const idx = editState.isOpen ? editState.activeCol : obj.cols - 1;
      if (deleteColAt(obj, idx)) {
        recalcTableLayout(obj);
        if (editState.isOpen) {
          renderLiveTable(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
      }
      return;
    }
    if (cmd === 'autoFit') {
      P.autoFitTable(obj);
      if (editState.isOpen) {
        syncLiveDimensions(obj);
        updateCellVisualStyles(obj);
        focusCell(editState.activeRow, editState.activeCol);
      } else {
        P.pushHistory();
        P.render();
      }
      P.showToast('Columnas y filas autoajustadas al contenido');
      return;
    }
    if (cmd === 'toggleHeader') {
      obj.headerRow = !obj.headerRow;
      recalcTableLayout(obj);
      if (editState.isOpen) {
        syncLiveDimensions(obj);
        updateCellVisualStyles(obj);
      } else {
        P.pushHistory();
        P.render();
      }
      P.syncTableToolbarUI();
      return;
    }
    if (cmd === 'toggleStriped') {
      obj.striped = !obj.striped;
      if (editState.isOpen) {
        updateCellVisualStyles(obj);
      } else {
        P.pushHistory();
        P.render();
      }
      P.syncTableToolbarUI();
      return;
    }
    if (cmd === 'bold') { applyCellBoolToggle('bold'); return; }
    if (cmd === 'italic') { applyCellBoolToggle('italic'); return; }
    if (cmd === 'alignLeft') { applyCellProp('align', 'left'); return; }
    if (cmd === 'alignCenter') { applyCellProp('align', 'center'); return; }
    if (cmd === 'alignRight') { applyCellProp('align', 'right'); return; }
    if (cmd === 'vAlignTop') { applyCellProp('vAlign', 'top'); return; }
    if (cmd === 'vAlignMiddle') { applyCellProp('vAlign', 'middle'); return; }
    if (cmd === 'vAlignBottom') { applyCellProp('vAlign', 'bottom'); return; }
  }

  // ==================== EDITOR EN VIVO EN EL LIENZO ====================

  function getCellBorderCss(obj, r, c) {
    const bStyle = obj.borderStyle || 'all';
    const bw = obj.borderWidth || 1;
    const bc = obj.borderColor || DEFAULT_BORDER_COLOR;
    const solid = `${bw}px solid ${bc}`;
    const faint = '1px dashed rgba(148, 163, 184, 0.42)';

    if (bStyle === 'none') {
      return { top: faint, right: faint, bottom: faint, left: faint };
    }
    if (bStyle === 'outer') {
      return {
        top: r === 0 ? solid : faint,
        bottom: r === obj.rows - 1 ? solid : faint,
        left: c === 0 ? solid : faint,
        right: c === obj.cols - 1 ? solid : faint
      };
    }
    if (bStyle === 'horizontal') {
      const headerBottom = obj.headerRow && r === 0 && obj.rows > 1
        ? `${Math.max(1.5, bw * 1.4)}px solid ${bc}`
        : solid;
      return {
        top: r === 0 ? solid : 'none',
        bottom: r === 0 ? headerBottom : solid,
        left: c === 0 ? 'none' : faint,
        right: 'none'
      };
    }
    // 'all'
    return {
      top: r === 0 ? solid : 'none',
      left: c === 0 ? solid : 'none',
      right: solid,
      bottom: solid
    };
  }

  function updateCellVisualStyles(obj) {
    if (!editState.isOpen || !editState.tdEls.length) return;
    for (let r = 0; r < obj.rows; r++) {
      for (let c = 0; c < obj.cols; c++) {
        const td = editState.tdEls[r] && editState.tdEls[r][c];
        const ta = editState.taEls[r] && editState.taEls[r][c];
        if (!td || !ta) continue;
        const cell = obj.cells[r][c];
        const bg = getCellBg(obj, r, cell);
        const bc = getCellBorderCss(obj, r, c);
        td.style.backgroundColor = bg || 'transparent';
        td.style.borderTop = bc.top;
        td.style.borderRight = bc.right;
        td.style.borderBottom = bc.bottom;
        td.style.borderLeft = bc.left;
        td.classList.toggle('tb-active', r === editState.activeRow && c === editState.activeCol);

        const inner = td.firstElementChild;
        if (inner) {
          inner.style.padding = `${obj.padY}px ${obj.padX}px`;
          const vAlign = cell.vAlign || 'middle';
          inner.style.justifyContent = vAlign === 'top' ? 'flex-start' : (vAlign === 'bottom' ? 'flex-end' : 'center');
        }

        ta.style.fontFamily = obj.fontFamily;
        ta.style.fontSize = obj.fontSize + 'px';
        ta.style.fontWeight = isCellBold(obj, r, cell) ? '700' : '400';
        ta.style.fontStyle = cell.italic ? 'italic' : 'normal';
        ta.style.lineHeight = String(obj.lineHeight);
        ta.style.textAlign = cell.align || 'left';
        ta.style.color = getCellColor(obj, cell);

        ta.style.height = 'auto';
        ta.style.height = Math.max(Math.ceil(obj.fontSize * obj.lineHeight), ta.scrollHeight) + 'px';
      }
    }
  }

  function syncResizers(obj) {
    const totalW = getTotalWidth(obj);
    const totalH = getTotalHeight(obj);

    let cx = 0;
    editState.colResizers.forEach((resEl, c) => {
      if (c < obj.cols) {
        cx += obj.colWidths[c];
        resEl.style.left = cx + 'px';
        resEl.style.height = totalH + 'px';
      }
    });

    let ry = 0;
    editState.rowResizers.forEach((resEl, r) => {
      if (r < obj.rows) {
        ry += obj.rowHeights[r];
        resEl.style.top = ry + 'px';
        resEl.style.width = totalW + 'px';
      }
    });
  }

  function syncLiveDimensions(obj) {
    if (!editState.isOpen || !editState.tableEl) return;
    const totalW = getTotalWidth(obj);
    const totalH = getTotalHeight(obj);

    editState.tableEl.style.width = totalW + 'px';
    editState.colEls.forEach((colEl, c) => {
      if (c < obj.cols) colEl.style.width = obj.colWidths[c] + 'px';
    });

    for (let r = 0; r < obj.rows; r++) {
      const tr = editState.rowEls[r];
      if (tr) tr.style.height = obj.rowHeights[r] + 'px';
      for (let c = 0; c < obj.cols; c++) {
        const td = editState.tdEls[r] && editState.tdEls[r][c];
        const ta = editState.taEls[r] && editState.taEls[r][c];
        if (td) td.style.height = obj.rowHeights[r] + 'px';
        if (ta) {
          ta.style.height = 'auto';
          const sh = ta.scrollHeight;
          const minH = Math.ceil(obj.fontSize * obj.lineHeight);
          ta.style.height = Math.max(minH, sh) + 'px';
        }
      }
    }

    const mount = document.getElementById('inline-table-mount');
    if (mount) {
      mount.style.width = totalW + 'px';
      mount.style.height = totalH + 'px';
    }
    syncResizers(obj);
  }

  function syncRowHeightWithTextarea(obj, r) {
    const neededCanvas = calcNeededRowHeight(P.ctx, obj, r);
    let maxDomInner = 0;
    for (let c = 0; c < obj.cols; c++) {
      const ta = editState.taEls[r] && editState.taEls[r][c];
      if (ta) {
        ta.style.height = 'auto';
        const sh = ta.scrollHeight;
        ta.style.height = Math.max(Math.ceil(obj.fontSize * obj.lineHeight), sh) + 'px';
        if (sh > maxDomInner) maxDomInner = sh;
      }
    }
    const needed = Math.max(MIN_ROW_H, neededCanvas, maxDomInner + obj.padY * 2);
    if (!obj.manualRowHeights[r]) {
      obj.rowHeights[r] = needed;
    } else if (needed > obj.rowHeights[r]) {
      obj.rowHeights[r] = needed;
    }
  }

  function focusCell(r, c) {
    if (!editState.isOpen || !editState.obj) return;
    const obj = editState.obj;
    const rr = Math.max(0, Math.min(obj.rows - 1, r));
    const cc = Math.max(0, Math.min(obj.cols - 1, c));
    editState.activeRow = rr;
    editState.activeCol = cc;

    for (let i = 0; i < editState.tdEls.length; i++) {
      for (let j = 0; j < editState.tdEls[i].length; j++) {
        editState.tdEls[i][j].classList.toggle('tb-active', i === rr && j === cc);
      }
    }

    const ta = editState.taEls[rr] && editState.taEls[rr][cc];
    if (ta) {
      ta.focus();
      const len = ta.value.length;
      try { ta.setSelectionRange(len, len); } catch {}
    }
    P.syncTableToolbarUI();
  }

  function handleCellPaste(e, obj, r, c) {
    const cd = e.clipboardData || window.clipboardData;
    if (!cd) return;
    const text = cd.getData('text/plain') || '';
    // Solo interceptar cuando el texto pegado es tabular (múltiples celdas / filas de Excel)
    if (!text.includes('\t') && !/\r?\n/.test(text.trim())) return;

    e.preventDefault();
    e.stopPropagation();

    const rawRows = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (rawRows.length > 1 && rawRows[rawRows.length - 1] === '') rawRows.pop();
    const matrix = rawRows.map(line => line.split('\t'));

    const needRows = Math.min(MAX_ROWS, r + matrix.length);
    let maxNeedCols = obj.cols;
    matrix.forEach(rowVals => {
      if (c + rowVals.length > maxNeedCols) maxNeedCols = c + rowVals.length;
    });
    const needCols = Math.min(MAX_COLS, maxNeedCols);

    while (obj.rows < needRows) addRowAt(obj, obj.rows);
    while (obj.cols < needCols) addColAt(obj, obj.cols);

    for (let dr = 0; dr < matrix.length && r + dr < obj.rows; dr++) {
      for (let dc = 0; dc < matrix[dr].length && c + dc < obj.cols; dc++) {
        obj.cells[r + dr][c + dc].text = matrix[dr][dc];
      }
    }

    recalcTableLayout(obj, { autoFitCols: true, autoFitRows: true });
    renderLiveTable(obj);
    focusCell(r, c);
    P.showToast(`Pegado en tabla (${matrix.length} × ${matrix[0].length})`);
  }

  function startColResize(e, obj, c, resEl) {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const origW = obj.colWidths[c];
    resEl.classList.add('dragging');

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / (P.state.zoom || 1);
      obj.colWidths[c] = Math.max(MIN_COL_W, Math.round(origW + dx));
      obj.manualColWidths[c] = true;
      for (let r = 0; r < obj.rows; r++) {
        syncRowHeightWithTextarea(obj, r);
      }
      syncLiveDimensions(obj);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      resEl.classList.remove('dragging');
      focusCell(editState.activeRow, editState.activeCol);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function startRowResize(e, obj, r, resEl) {
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const origH = obj.rowHeights[r];
    resEl.classList.add('dragging');

    const onMove = (ev) => {
      const dy = (ev.clientY - startY) / (P.state.zoom || 1);
      const minCanvas = Math.max(MIN_ROW_H, Math.ceil(obj.fontSize * obj.lineHeight + obj.padY * 2));
      obj.rowHeights[r] = Math.max(minCanvas, Math.round(origH + dy));
      obj.manualRowHeights[r] = true;
      syncLiveDimensions(obj);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      resEl.classList.remove('dragging');
      focusCell(editState.activeRow, editState.activeCol);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function renderLiveTable(obj) {
    const mount = document.getElementById('inline-table-mount');
    if (!mount) return;
    mount.innerHTML = '';

    const table = document.createElement('table');
    table.className = 'tb-live-table';

    const colgroup = document.createElement('colgroup');
    editState.colEls = [];
    for (let c = 0; c < obj.cols; c++) {
      const col = document.createElement('col');
      col.style.width = obj.colWidths[c] + 'px';
      colgroup.appendChild(col);
      editState.colEls.push(col);
    }
    table.appendChild(colgroup);

    const tbody = document.createElement('tbody');
    editState.rowEls = [];
    editState.tdEls = [];
    editState.taEls = [];

    for (let r = 0; r < obj.rows; r++) {
      const tr = document.createElement('tr');
      tr.style.height = obj.rowHeights[r] + 'px';
      const tdRow = [];
      const taRow = [];

      for (let c = 0; c < obj.cols; c++) {
        const td = document.createElement('td');
        td.className = 'tb-cell';
        td.dataset.r = String(r);
        td.dataset.c = String(c);

        const inner = document.createElement('div');
        inner.className = 'tb-cell-inner';

        const ta = document.createElement('textarea');
        ta.className = 'tb-cell-input';
        ta.rows = 1;
        ta.spellcheck = false;
        ta.value = obj.cells[r][c].text || '';
        if (obj.headerRow && r === 0) {
          ta.placeholder = `Col ${c + 1}`;
        }

        ta.addEventListener('focus', () => {
          editState.activeRow = r;
          editState.activeCol = c;
          editState.tdEls.forEach((rowArr, ri) => {
            rowArr.forEach((cellTd, ci) => {
              cellTd.classList.toggle('tb-active', ri === r && ci === c);
            });
          });
          P.syncTableToolbarUI();
        });

        ta.addEventListener('input', () => {
          obj.cells[r][c].text = ta.value;
          if (!obj.manualColWidths[c]) {
            P.ctx.save();
            obj.colWidths[c] = calcNaturalColWidth(P.ctx, obj, c);
            P.ctx.restore();
            // Al cambiar ancho de columna, actualizar todas las filas afectadas
            for (let rr = 0; rr < obj.rows; rr++) {
              syncRowHeightWithTextarea(obj, rr);
            }
          } else {
            syncRowHeightWithTextarea(obj, r);
          }
          syncLiveDimensions(obj);
        });

        ta.addEventListener('paste', (e) => handleCellPaste(e, obj, r, c));

        ta.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            const isDoubleEsc = !e.repeat && typeof P.registerEscapePress === 'function' && P.registerEscapePress();
            P.commitInlineTable();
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
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            P.commitInlineTable();
            return;
          }
          if ((e.ctrlKey || e.metaKey) && !e.altKey) {
            const k = e.key.toLowerCase();
            if (k === 'b') { e.preventDefault(); applyCellBoolToggle('bold'); return; }
            if (k === 'i') { e.preventDefault(); applyCellBoolToggle('italic'); return; }
          }
          if (e.key === 'Tab') {
            e.preventDefault();
            if (e.shiftKey) {
              if (c > 0) focusCell(r, c - 1);
              else if (r > 0) focusCell(r - 1, obj.cols - 1);
            } else {
              if (c < obj.cols - 1) focusCell(r, c + 1);
              else if (r < obj.rows - 1) focusCell(r + 1, 0);
              else if (addRowAt(obj, obj.rows)) {
                recalcTableLayout(obj);
                renderLiveTable(obj);
                focusCell(obj.rows - 1, 0);
              }
            }
            return;
          }
          if (e.key === 'ArrowUp' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
            if (r > 0 && ta.selectionStart === 0 && ta.selectionEnd === 0) {
              e.preventDefault();
              focusCell(r - 1, c);
            }
            return;
          }
          if (e.key === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
            const len = ta.value.length;
            if (r < obj.rows - 1 && ta.selectionStart === len && ta.selectionEnd === len) {
              e.preventDefault();
              focusCell(r + 1, c);
            }
          }
        });

        td.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          if (e.target !== ta) {
            setTimeout(() => focusCell(r, c), 0);
          }
        });

        inner.appendChild(ta);
        td.appendChild(inner);
        tr.appendChild(td);
        tdRow.push(td);
        taRow.push(ta);
      }

      tbody.appendChild(tr);
      editState.rowEls.push(tr);
      editState.tdEls.push(tdRow);
      editState.taEls.push(taRow);
    }

    table.appendChild(tbody);
    mount.appendChild(table);
    editState.tableEl = table;

    // Divisores arrastrables de columnas (doble clic = autoajustar esa columna)
    editState.colResizers = [];
    for (let c = 0; c < obj.cols; c++) {
      const res = document.createElement('div');
      res.className = 'tb-col-resizer';
      res.title = 'Arrastra para redimensionar columna (doble clic: autoajustar)';
      res.addEventListener('pointerdown', (e) => startColResize(e, obj, c, res));
      res.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        P.autoFitTable(obj, c, null);
        syncLiveDimensions(obj);
        P.showToast(`Columna ${c + 1} autoajustada`);
      });
      mount.appendChild(res);
      editState.colResizers.push(res);
    }

    // Divisores arrastrables de filas (doble clic = autoajustar esa fila)
    editState.rowResizers = [];
    for (let r = 0; r < obj.rows; r++) {
      const res = document.createElement('div');
      res.className = 'tb-row-resizer';
      res.title = 'Arrastra para redimensionar fila (doble clic: autoajustar)';
      res.addEventListener('pointerdown', (e) => startRowResize(e, obj, r, res));
      res.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        P.autoFitTable(obj, null, r);
        syncLiveDimensions(obj);
        P.showToast(`Fila ${r + 1} autoajustada`);
      });
      mount.appendChild(res);
      editState.rowResizers.push(res);
    }

    updateCellVisualStyles(obj);
    syncLiveDimensions(obj);
  }

  P.syncInlineTablePosition = function () {
    if (!editState.isOpen || !editState.obj || !P.dom.inlineTableBox) return;
    const box = P.dom.inlineTableBox;
    const sx = editState.obj.x * P.state.zoom + P.state.panX;
    const sy = editState.obj.y * P.state.zoom + P.state.panY;
    box.style.left = sx + 'px';
    box.style.top = sy + 'px';
    box.style.transform = `scale(${P.state.zoom})`;
    box.style.opacity = String(editState.obj.opacity !== undefined ? editState.obj.opacity : 1);
  };

  P.openTableEditor = function (obj, focusRow = 0, focusCol = 0) {
    if (!obj || obj.type !== 'table') return;
    if (editState.isOpen && editState.obj && editState.obj.id === obj.id) {
      focusCell(focusRow, focusCol);
      return;
    }
    if (editState.isOpen) P.commitInlineTable();
    P.commitInlineText();
    P.exitFormulaEditing(false);
    P.closeTablePopovers();

    normalizeTable(obj);
    const box = P.dom.inlineTableBox;
    if (!box) return;

    editState.isOpen = true;
    editState.obj = obj;
    editState.initialSnapshot = makeCleanSnapshot(obj);
    editState.activeRow = Math.max(0, Math.min(obj.rows - 1, focusRow));
    editState.activeCol = Math.max(0, Math.min(obj.cols - 1, focusCol));
    P.state.editingTableId = obj.id;
    P.setSelectedIds([obj.id]);

    box.style.display = 'block';
    renderLiveTable(obj);
    P.syncInlineTablePosition();

    if (typeof P.updateSelectionUI === 'function') P.updateSelectionUI();
    P.render();

    setTimeout(() => {
      focusCell(editState.activeRow, editState.activeCol);
    }, 15);
  };

  P.commitInlineTable = function () {
    const box = P.dom.inlineTableBox;
    if (!editState.isOpen || !editState.obj || !box) return;

    P.closeTablePopovers();

    const obj = editState.obj;
    const changed = makeCleanSnapshot(obj) !== editState.initialSnapshot;

    editState.isOpen = false;
    editState.obj = null;
    editState.initialSnapshot = '';
    editState.tableEl = null;
    editState.colEls = [];
    editState.rowEls = [];
    editState.tdEls = [];
    editState.taEls = [];
    editState.colResizers = [];
    editState.rowResizers = [];
    P.state.editingTableId = null;

    box.style.display = 'none';
    const mount = document.getElementById('inline-table-mount');
    if (mount) mount.innerHTML = '';

    if (changed) {
      P.pushHistory();
    }
    if (typeof P.updateSelectionUI === 'function') P.updateSelectionUI();
    P.render();
  };

  function deleteActiveTable() {
    if (!editState.isOpen || !editState.obj) return;
    const id = editState.obj.id;
    P.closeTablePopovers();

    editState.isOpen = false;
    editState.obj = null;
    editState.initialSnapshot = '';
    P.state.editingTableId = null;
    if (P.dom.inlineTableBox) P.dom.inlineTableBox.style.display = 'none';
    const mount = document.getElementById('inline-table-mount');
    if (mount) mount.innerHTML = '';

    P.state.objects = P.state.objects.filter(o => o.id !== id);
    P.setSelectedIds(P.state.selectedIds.filter(x => x !== id));
    P.updateSelectionUI();
    P.pushHistory();
    P.render();
  }

  // ==================== POPOVERS (SELECTOR, BORDES, COLORES) ====================

  P.closeTablePopovers = function () {
    ['table-picker-popover', 'tb-borders-popover', 'tb-bg-popover', 'tb-fg-popover'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  };

  function positionPopoverNear(pop, anchorBtn, preferredSide = 'below') {
    if (!anchorBtn || typeof anchorBtn.getBoundingClientRect !== 'function') {
      pop.style.left = '80px';
      pop.style.top = '120px';
      return;
    }
    const r = anchorBtn.getBoundingClientRect();
    const pw = pop.offsetWidth || 210;
    const ph = pop.offsetHeight || 220;

    let left = preferredSide === 'right' ? r.right + 10 : r.left;
    let top = preferredSide === 'right' ? r.top - 10 : r.bottom + 6;

    left = Math.min(window.innerWidth - pw - 10, Math.max(10, left));
    top = Math.min(window.innerHeight - ph - 10, Math.max(10, top));
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function togglePopover(popId, anchorBtn, preferredSide = 'below') {
    const pop = document.getElementById(popId);
    if (!pop) return;
    const wasHidden = pop.classList.contains('hidden');
    P.closeTablePopovers();
    if (!wasHidden) return;
    pop.classList.remove('hidden');
    positionPopoverNear(pop, anchorBtn, preferredSide);
  }

  P.openTablePickerPopover = function (anchorBtn) {
    initPickerPopover();
    if (P.dom.gridDropdown) P.dom.gridDropdown.classList.add('hidden');
    if (P.dom.guidesDropdown) P.dom.guidesDropdown.classList.add('hidden');
    if (P.dom.saveMenu) P.dom.saveMenu.classList.add('hidden');
    if (typeof P.closeTextPopovers === 'function') P.closeTextPopovers();
    const shapesPop = document.getElementById('shapes-popover');
    if (shapesPop) shapesPop.classList.add('hidden');
    togglePopover('table-picker-popover', anchorBtn, 'right');
  };

  function initPickerPopover() {
    if (pickerInitialized) return;
    pickerInitialized = true;

    const pop = document.createElement('div');
    pop.id = 'table-picker-popover';
    pop.className = 'tb-popover hidden';
    pop.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="tb-picker-title text-[10px] font-semibold uppercase tracking-wider text-slate-500">Insertar tabla</span>
        <span id="tb-picker-label" class="text-xs font-semibold text-[#0078d7]">3 × 3</span>
      </div>
      <div class="tb-picker-grid"></div>
      <div class="pt-2 border-t border-slate-200 flex flex-col gap-2">
        <div class="flex items-center gap-2 text-xs">
          <label class="flex-1 flex items-center justify-between gap-1 text-slate-600">
            <span>Filas</span>
            <input id="tb-custom-rows" type="number" min="1" max="${MAX_ROWS}" value="3" class="w-12 px-1.5 py-0.5 text-center border border-slate-300 rounded outline-none focus:border-[#0078d7]" />
          </label>
          <label class="flex-1 flex items-center justify-between gap-1 text-slate-600">
            <span>Cols</span>
            <input id="tb-custom-cols" type="number" min="1" max="${MAX_COLS}" value="3" class="w-12 px-1.5 py-0.5 text-center border border-slate-300 rounded outline-none focus:border-[#0078d7]" />
          </label>
        </div>
        <label class="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input id="tb-custom-header" type="checkbox" checked class="w-3.5 h-3.5 accent-[#0078d7]" />
          Fila de encabezado
        </label>
        <button id="tb-custom-insert" type="button" class="w-full py-1.5 rounded-lg bg-[#0078d7] hover:bg-[#0066b8] text-white text-xs font-semibold transition">
          Insertar tabla
        </button>
      </div>
    `;

    const grid = pop.querySelector('.tb-picker-grid');
    const label = pop.querySelector('#tb-picker-label');
    const rowsInp = pop.querySelector('#tb-custom-rows');
    const colsInp = pop.querySelector('#tb-custom-cols');
    const hdrCb = pop.querySelector('#tb-custom-header');
    const cells = [];

    const highlight = (hr, hc) => {
      label.textContent = `${hr} × ${hc}`;
      cells.forEach(({ el, r, c }) => {
        el.classList.toggle('active', r <= hr && c <= hc);
      });
    };

    for (let r = 1; r <= PICKER_ROWS; r++) {
      for (let c = 1; c <= PICKER_COLS; c++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tb-picker-cell';
        btn.title = `${r} filas × ${c} columnas`;
        btn.addEventListener('mouseenter', () => {
          highlight(r, c);
          rowsInp.value = String(r);
          colsInp.value = String(c);
        });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          pop.classList.add('hidden');
          P.insertNewTable(r, c, hdrCb.checked);
        });
        grid.appendChild(btn);
        cells.push({ el: btn, r, c });
      }
    }

    pop.querySelector('#tb-custom-insert').addEventListener('click', (e) => {
      e.stopPropagation();
      const r = Math.max(1, Math.min(MAX_ROWS, Number(rowsInp.value) || 3));
      const c = Math.max(1, Math.min(MAX_COLS, Number(colsInp.value) || 3));
      pop.classList.add('hidden');
      P.insertNewTable(r, c, hdrCb.checked);
    });

    pop.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(pop);
    highlight(3, 3);
  }

  function buildStylePopovers() {
    if (document.getElementById('tb-borders-popover')) return;

    // Popover de bordes
    const bordersPop = document.createElement('div');
    bordersPop.id = 'tb-borders-popover';
    bordersPop.className = 'tb-popover hidden';
    bordersPop.innerHTML = `
      <div class="tb-popover-title">Estilo de bordes</div>
      <div class="tb-style-grid">
        <button type="button" class="tb-style-opt" data-border-style="all">Todos</button>
        <button type="button" class="tb-style-opt" data-border-style="horizontal">Horizontales</button>
        <button type="button" class="tb-style-opt" data-border-style="outer">Solo exterior</button>
        <button type="button" class="tb-style-opt" data-border-style="none">Sin bordes</button>
      </div>
      <div class="tb-popover-title mt-2.5">Color de borde</div>
      <div class="tb-swatch-grid" id="tb-border-colors"></div>
      <div class="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
        <span class="text-[11px] text-slate-600 font-medium">Grosor</span>
        <select id="tb-border-width-sel" class="tb-select">
          <option value="0.75">0.75 px</option>
          <option value="1" selected>1 px</option>
          <option value="1.5">1.5 px</option>
          <option value="2">2 px</option>
          <option value="3">3 px</option>
        </select>
      </div>
    `;
    bordersPop.querySelectorAll('.tb-style-opt').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applyBorderOption('borderStyle', btn.dataset.borderStyle);
      });
    });
    const borderGrid = bordersPop.querySelector('#tb-border-colors');
    BORDER_SWATCHES.forEach(col => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'tb-swatch';
      sw.style.backgroundColor = col;
      sw.title = col;
      sw.addEventListener('pointerdown', (e) => e.preventDefault());
      sw.addEventListener('click', (e) => {
        e.stopPropagation();
        applyBorderOption('borderColor', col);
      });
      borderGrid.appendChild(sw);
    });
    bordersPop.querySelector('#tb-border-width-sel').addEventListener('change', (e) => {
      applyBorderOption('borderWidth', Number(e.target.value) || 1);
    });
    bordersPop.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(bordersPop);

    const createColorPop = (id, title, swatches, onPick) => {
      const pop = document.createElement('div');
      pop.id = id;
      pop.className = 'tb-popover hidden';
      pop.innerHTML = `<div class="tb-popover-title">${title}</div><div class="tb-swatch-grid"></div>`;
      const grid = pop.querySelector('.tb-swatch-grid');
      swatches.forEach(col => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'tb-swatch' + (col === 'transparent' ? ' tb-swatch-clear' : '');
        if (col === '') {
          sw.title = 'Automático (según tema)';
          sw.innerHTML = '<span style="font-size:10px;color:#475569;font-weight:700;">A</span>';
          sw.style.display = 'flex';
          sw.style.alignItems = 'center';
          sw.style.justifyContent = 'center';
          sw.style.background = '#f8fafc';
        } else if (col === 'transparent') {
          sw.title = 'Sin relleno';
        } else {
          sw.style.backgroundColor = col;
          sw.title = col;
        }
        sw.addEventListener('pointerdown', (e) => e.preventDefault());
        sw.addEventListener('click', (e) => {
          e.stopPropagation();
          onPick(col);
          pop.classList.add('hidden');
        });
        grid.appendChild(sw);
      });
      const row = document.createElement('div');
      row.className = 'mt-2 pt-2 border-t border-slate-200 flex items-center justify-between gap-2';
      row.innerHTML = '<span class="text-[11px] text-slate-600 font-medium">Personalizado</span><input type="color" value="#0078d7" class="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0 bg-transparent" />';
      const inp = row.querySelector('input');
      inp.addEventListener('input', (e) => onPick(e.target.value));
      inp.addEventListener('change', (e) => onPick(e.target.value));
      pop.appendChild(row);
      pop.addEventListener('click', (e) => e.stopPropagation());
      document.body.appendChild(pop);
    };

    createColorPop('tb-bg-popover', 'Relleno (según alcance)', BG_SWATCHES, (c) => applyColorToTable('bg', c));
    createColorPop('tb-fg-popover', 'Color de texto (según alcance)', FG_SWATCHES, (c) => applyColorToTable('color', c));
  }

  // ==================== SINCRONIZACIÓN DE LA BARRA DE TABLA ====================

  P.syncTableToolbarUI = function () {
    const obj = getActiveTableObject();
    if (!obj) return;
    normalizeTable(obj);

    const ar = Math.min(obj.rows - 1, Math.max(0, editState.activeRow));
    const ac = Math.min(obj.cols - 1, Math.max(0, editState.activeCol));
    const activeCell = obj.cells[ar][ac];

    document.querySelectorAll('.tb-scope-select').forEach(sel => {
      sel.value = editState.isOpen ? editState.scope : 'table';
      sel.disabled = !editState.isOpen;
    });
    document.querySelectorAll('.tb-font-family').forEach(sel => {
      sel.value = obj.fontFamily || DEFAULT_FONT;
    });
    document.querySelectorAll('.tb-font-size').forEach(sel => {
      sel.value = String(obj.fontSize || DEFAULT_FONT_SIZE);
    });

    const curBg = getCellBg(obj, ar, activeCell) || 'transparent';
    const curFg = getCellColor(obj, activeCell);
    document.querySelectorAll('.tb-bg-bar').forEach(bar => {
      bar.style.background = curBg === 'transparent'
        ? 'linear-gradient(135deg, #fff 40%, #ef4444 40%, #ef4444 60%, #fff 60%)'
        : curBg;
    });
    document.querySelectorAll('.tb-fg-bar').forEach(bar => {
      bar.style.backgroundColor = curFg;
    });

    const states = {
      toggleHeader: !!obj.headerRow,
      toggleStriped: !!obj.striped,
      bold: isCellBold(obj, ar, activeCell),
      italic: !!activeCell.italic,
      alignLeft: (activeCell.align || 'left') === 'left',
      alignCenter: activeCell.align === 'center',
      alignRight: activeCell.align === 'right',
      vAlignTop: activeCell.vAlign === 'top',
      vAlignMiddle: (activeCell.vAlign || 'middle') === 'middle',
      vAlignBottom: activeCell.vAlign === 'bottom'
    };

    document.querySelectorAll('.tb-btn[data-tb-cmd]').forEach(btn => {
      const cmd = btn.dataset.tbCmd;
      if (Object.prototype.hasOwnProperty.call(states, cmd)) {
        btn.classList.toggle('active', !!states[cmd]);
      }
      if (cmd === 'deleteRow') btn.disabled = obj.rows <= 1;
      if (cmd === 'deleteCol') btn.disabled = obj.cols <= 1;
      if (cmd === 'addRowAbove' || cmd === 'addRowBelow') btn.disabled = obj.rows >= MAX_ROWS;
      if (cmd === 'addColLeft' || cmd === 'addColRight') btn.disabled = obj.cols >= MAX_COLS;
    });

    document.querySelectorAll('#tb-borders-popover .tb-style-opt').forEach(opt => {
      opt.classList.toggle('active', opt.dataset.borderStyle === obj.borderStyle);
    });
    const bwSel = document.getElementById('tb-border-width-sel');
    if (bwSel) bwSel.value = String(obj.borderWidth || 1);
  };

  // ==================== MANIJAS DE LA CAJA EN VIVO ====================

  function bindTableBoxHandles() {
    const box = P.dom.inlineTableBox;
    if (!box) return;

    const dragBar = box.querySelector('.table-drag-bar');
    if (dragBar) {
      dragBar.addEventListener('pointerdown', (e) => {
        if (!editState.isOpen || !editState.obj) return;
        e.stopPropagation();
        e.preventDefault();
        const obj = editState.obj;
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = obj.x;
        const origY = obj.y;

        const onMove = (ev) => {
          const dx = (ev.clientX - startX) / (P.state.zoom || 1);
          const dy = (ev.clientY - startY) / (P.state.zoom || 1);
          let nextX = origX + dx;
          if (typeof P.snapPointToGuides === 'function') {
            nextX = P.snapPointToGuides(nextX);
          }
          obj.x = nextX;
          obj.y = origY + dy;
          P.syncInlineTablePosition();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          focusCell(editState.activeRow, editState.activeCol);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    const delBtn = box.querySelector('.table-delete-btn');
    if (delBtn) {
      delBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        deleteActiveTable();
      });
    }

    const addRowBtn = box.querySelector('.table-add-row-btn');
    if (addRowBtn) {
      addRowBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      addRowBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!editState.isOpen || !editState.obj) return;
        const obj = editState.obj;
        if (addRowAt(obj, obj.rows)) {
          recalcTableLayout(obj);
          renderLiveTable(obj);
          focusCell(obj.rows - 1, 0);
        }
      });
    }

    const addColBtn = box.querySelector('.table-add-col-btn');
    if (addColBtn) {
      addColBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      addColBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!editState.isOpen || !editState.obj) return;
        const obj = editState.obj;
        if (addColAt(obj, obj.cols)) {
          recalcTableLayout(obj);
          renderLiveTable(obj);
          focusCell(0, obj.cols - 1);
        }
      });
    }

    const cornerHandle = box.querySelector('.table-corner-handle');
    if (cornerHandle) {
      cornerHandle.addEventListener('pointerdown', (e) => {
        if (!editState.isOpen || !editState.obj) return;
        e.stopPropagation();
        e.preventDefault();
        const obj = editState.obj;
        const startX = e.clientX;
        const origWidths = obj.colWidths.slice();
        const origTotalW = origWidths.reduce((s, w) => s + w, 0);

        const onMove = (ev) => {
          const dx = (ev.clientX - startX) / (P.state.zoom || 1);
          const minTotalW = MIN_COL_W * obj.cols;
          const targetTotalW = Math.max(minTotalW, origTotalW + dx);
          const ratio = targetTotalW / Math.max(origTotalW, 1);

          for (let c = 0; c < obj.cols; c++) {
            obj.colWidths[c] = Math.max(MIN_COL_W, Math.round(origWidths[c] * ratio));
            obj.manualColWidths[c] = true;
          }
          for (let r = 0; r < obj.rows; r++) {
            syncRowHeightWithTextarea(obj, r);
          }
          syncLiveDimensions(obj);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          focusCell(editState.activeRow, editState.activeCol);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
  }

  // ==================== INICIALIZACIÓN ====================

  P.initTableEvents = function () {
    if (uiInitialized) return;
    uiInitialized = true;

    initPickerPopover();
    buildStylePopovers();
    bindTableBoxHandles();

    document.querySelectorAll('.tb-btn[data-tb-cmd]').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cmd = btn.dataset.tbCmd;
        if (cmd === 'bordersMenu') {
          togglePopover('tb-borders-popover', btn, 'below');
        } else if (cmd === 'bgColorMenu') {
          togglePopover('tb-bg-popover', btn, 'below');
        } else if (cmd === 'fgColorMenu') {
          togglePopover('tb-fg-popover', btn, 'below');
        } else {
          runTableCommand(cmd);
        }
      });
    });

    document.querySelectorAll('.tb-scope-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        editState.scope = e.target.value;
        P.syncTableToolbarUI();
        if (editState.isOpen) focusCell(editState.activeRow, editState.activeCol);
      });
    });

    document.querySelectorAll('.tb-font-family').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const obj = getActiveTableObject();
        if (!obj) return;
        obj.fontFamily = e.target.value;
        recalcTableLayout(obj);
        if (editState.isOpen) {
          updateCellVisualStyles(obj);
          syncLiveDimensions(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
        P.syncTableToolbarUI();
      });
    });

    document.querySelectorAll('.tb-font-size').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const obj = getActiveTableObject();
        if (!obj) return;
        obj.fontSize = Number(e.target.value) || DEFAULT_FONT_SIZE;
        recalcTableLayout(obj);
        if (editState.isOpen) {
          updateCellVisualStyles(obj);
          syncLiveDimensions(obj);
          focusCell(editState.activeRow, editState.activeCol);
        } else {
          P.pushHistory();
          P.render();
        }
        P.syncTableToolbarUI();
      });
    });
  };
})(window.Pizarra);