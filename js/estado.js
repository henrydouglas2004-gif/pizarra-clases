window.Pizarra = window.Pizarra || {};

(function (P) {
  'use strict';

  P.state = {
    currentBoardId: null, // ID de la pizarra abierta actualmente
    tool: 'select', // Inicia siempre en modo Seleccionar (V)
    shapeType: 'rect', // Forma activa en la paleta de formas
    strokeColor: '#1e293b',
    fillColor: 'transparent',
    strokeWidth: 3,
    opacity: 1,
    fontSize: 32,
    fontFamily: 'Inter, sans-serif',
    gridStyle: 'grid',
    calcMode: 'fraction', // 'fraction' o 'decimal'

    // Estado de las líneas de referencia
    guideMode: 'none', // 'none' | 'left' | 'center' | 'both'
    lastGuideMode: 'both', // Último modo activo para recordar al alternar con G
    guidesSnap: true, // Imán a las líneas de referencia
    guideObjectAlign: true, // Guías dinámicas entre objetos
    guideLeftX: null, // null usa el valor por defecto (120 px)
    guideCenterX: null, // null usa el centro de la pantalla
    activeGuides: { v: [], h: [] }, // Líneas resaltadas al arrastrar

    // Estado del portapapeles interno (Copiar, Cortar, Pegar)
    clipboard: [],
    clipboardToken: null,
    clipboardFromCut: false,
    clipboardPasteCount: 0,

    zoom: 1,
    panX: 0,
    panY: 0,

    objects: [],
    selectedId: null,
    selectedIds: [], // Lista para selección múltiple
    editingFormulaId: null,
    editingTextId: null,
    editingTableId: null,

    history: [],
    historyIndex: -1,

    isDrawing: false,
    isDragging: false,
    isMarqueeSelecting: false,
    selectionBox: null, // { x1, y1, x2, y2 } en coordenadas del lienzo
    isPanning: false,
    spacePressed: false,
    dragStartWorld: { x: 0, y: 0 },
    dragOrigins: {}, // Posiciones iniciales de todos los objetos arrastrados
    panStartScreen: { x: 0, y: 0 },
    panOrigin: { x: 0, y: 0 },
    currentObject: null,
    editingTextPos: null
  };

  P.STROKE_COLORS = ['#1e293b', '#0078d7', '#dc2626', '#16a34a', '#ea580c', '#ca8a04', '#64748b'];
  P.FILL_COLORS = ['transparent', '#dbeafe', '#fee2e2', '#dcfce7', '#ffedd5', '#f3e8ff', '#fef9c3'];

  P.dom = {
    topChrome: document.getElementById('top-chrome'),
    btnShowMenu: document.getElementById('btn-show-menu'),
    floatingFormulaBar: document.getElementById('floating-formula-bar'),
    floatingFormulaColor: document.getElementById('floating-formula-color'),
    floatingFontSize: document.getElementById('floating-font-size'),
    floatingTableBar: document.getElementById('floating-table-bar'),
    mathToolbar: document.getElementById('math-toolbar'),
    tableToolbar: document.getElementById('table-toolbar'),
    generalPropsBar: document.getElementById('general-props-bar'),
    fontSizeGroup: document.getElementById('font-size-group'),
    fontSizeSelect: document.getElementById('font-size-select'),
    boardContainer: document.getElementById('board-container'),
    canvas: document.getElementById('board-canvas'),
    overlayLayer: document.getElementById('overlay-layer'),
    inlineTextBox: document.getElementById('inline-text-box'),
    inlineTextEditor: document.getElementById('inline-text-editor'),
    inlineTableBox: document.getElementById('inline-table-box'),
    textMeasureMirror: document.getElementById('text-measure-mirror'),
    toastEl: document.getElementById('toast'),
    toastText: document.getElementById('toast-text'),
    gridDropdown: document.getElementById('grid-dropdown'),
    guidesDropdown: document.getElementById('guides-dropdown'),
    saveMenu: document.getElementById('save-menu')
  };

  P.ctx = P.dom.canvas.getContext('2d');
  P.formulaNodes = new Map();
  P.dpr = window.devicePixelRatio || 1;
  P.isTopMenuHidden = false;
  let toastTimer = null;

  P.setSelectedIds = function (ids) {
    const unique = Array.from(new Set(ids || []));
    P.state.selectedIds = unique;
    P.state.selectedId = unique.length > 0 ? unique[unique.length - 1] : null;
  };

  P.isSelected = function (id) {
    return P.state.selectedIds.includes(id);
  };

  P.uid = function () {
    return 'obj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  };

  P.showToast = function (msg) {
    P.dom.toastText.textContent = msg;
    P.dom.toastEl.classList.remove('hide');
    P.dom.toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      P.dom.toastEl.classList.remove('show');
      P.dom.toastEl.classList.add('hide');
    }, 2300);
  };

  P.screenToWorld = function (sx, sy) {
    return {
      x: (sx - P.state.panX) / P.state.zoom,
      y: (sy - P.state.panY) / P.state.zoom
    };
  };

  P.getPointerPos = function (e) {
    const rect = P.dom.boardContainer.getBoundingClientRect();
    return {
      sx: e.clientX - rect.left,
      sy: e.clientY - rect.top
    };
  };

  P.cloneObjects = function (objs) {
    return JSON.parse(JSON.stringify(objs.map(o => {
      const copy = { ...o };
      delete copy._imgEl;
      return copy;
    })));
  };

  P.restoreImages = function (objs) {
    objs.forEach(o => {
      if (o.type === 'image' && o.src && !o._imgEl) {
        const img = new Image();
        img.onload = () => P.render();
        img.src = o.src;
        o._imgEl = img;
      }
    });
    return objs;
  };

  P.pushHistory = function () {
    P.state.history = P.state.history.slice(0, P.state.historyIndex + 1);
    P.state.history.push(P.cloneObjects(P.state.objects));
    if (P.state.history.length > 60) P.state.history.shift();
    P.state.historyIndex = P.state.history.length - 1;
    P.updateUndoRedoUI();
    if (typeof P.saveCurrentBoard === 'function' && P.state.currentBoardId) {
      P.saveCurrentBoard(false);
    }
  };

  P.updateUndoRedoUI = function () {
    document.getElementById('btn-undo').disabled = P.state.historyIndex <= 0;
    document.getElementById('btn-redo').disabled = P.state.historyIndex >= P.state.history.length - 1;
  };

  P.undo = function () {
    if (P.state.historyIndex <= 0) return;
    P.commitInlineText();
    if (typeof P.commitInlineTable === 'function') P.commitInlineTable();
    P.state.historyIndex--;
    P.state.objects = P.restoreImages(P.cloneObjects(P.state.history[P.state.historyIndex]));
    P.setSelectedIds([]);
    P.state.editingFormulaId = null;
    P.state.editingTableId = null;
    P.updateUndoRedoUI();
    P.updateSelectionUI();
    P.render();
    if (typeof P.saveCurrentBoard === 'function' && P.state.currentBoardId) {
      P.saveCurrentBoard(false);
    }
  };

  P.redo = function () {
    if (P.state.historyIndex >= P.state.history.length - 1) return;
    P.commitInlineText();
    if (typeof P.commitInlineTable === 'function') P.commitInlineTable();
    if (P.state.historyIndex >= P.state.history.length - 1) return;
    P.state.historyIndex++;
    P.state.objects = P.restoreImages(P.cloneObjects(P.state.history[P.state.historyIndex]));
    P.setSelectedIds([]);
    P.state.editingFormulaId = null;
    P.state.editingTableId = null;
    P.updateUndoRedoUI();
    P.updateSelectionUI();
    P.render();
    if (typeof P.saveCurrentBoard === 'function' && P.state.currentBoardId) {
      P.saveCurrentBoard(false);
    }
  };
})(window.Pizarra);