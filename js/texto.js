(function (P) {
  'use strict';

  const PAD_X = 8;
  const PAD_Y = 6;
  const DEFAULT_FONT = 'Inter, sans-serif';
  const DEFAULT_LINE_HEIGHT = 1.3;
  const INDENT_STEP = 26;
  const LIST_STEP = 22;
  const EDGE_WARNING_MARGIN = 28;

  const TEXT_SWATCHES = [
    '#1e293b', '#000000', '#475569', '#dc2626', '#ea580c', '#ca8a04',
    '#16a34a', '#0284c7', '#0078d7', '#4f46e5', '#7c3aed', '#db2777'
  ];

  const HIGHLIGHT_SWATCHES = [
    'transparent', '#fef08a', '#fde68a', '#fed7aa', '#fecaca', '#fbcfe8',
    '#e9d5ff', '#bfdbfe', '#bae6fd', '#bbf7d0', '#d9f99d', '#e2e8f0'
  ];

  const BOX_BG_SWATCHES = [
    'transparent', '#ffffff', '#f8fafc', '#fef9c3', '#ffedd5', '#fee2e2',
    '#dbeafe', '#e0f2fe', '#dcfce7', '#f1f5f9', '#e2e8f0', '#fef3c7'
  ];

  const LEGACY_FONT_SIZE = { 1: 12, 2: 16, 3: 20, 4: 24, 5: 32, 6: 42, 7: 56 };

  const ALLOWED_TAGS = new Set([
    'DIV', 'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL',
    'SPAN', 'FONT', 'SUB', 'SUP', 'UL', 'OL', 'LI', 'BLOCKQUOTE',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6'
  ]);

  let editState = {
    isOpen: false,
    existingObj: null,
    x: 0,
    y: 0,
    width: null,
    fontFamily: DEFAULT_FONT,
    fontSize: 24,
    strokeColor: '#1e293b',
    bgColor: 'transparent',
    borderColor: 'transparent',
    borderWidth: 0,
    lineHeight: DEFAULT_LINE_HEIGHT,
    align: 'left',
    rotation: 0,
    opacity: 1,
    lastHighlight: '#fef08a',
    savedRange: null
  };

  let uiInitialized = false;

  // ==================== UTILIDADES Y SANITIZACIÓN ====================

  function normalizeColor(col) {
    if (!col) return null;
    const c = String(col).trim().toLowerCase();
    if (c === 'transparent' || c === 'none' || c === 'rgba(0, 0, 0, 0)' || c === 'rgba(0,0,0,0)') {
      return null;
    }
    return col.trim();
  }

  function sanitizeHtml(html) {
    if (!html) return '';
    const temp = document.createElement('div');
    temp.innerHTML = html;

    const cleanNode = (node) => {
      const children = Array.from(node.childNodes);
      children.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) return;
        if (child.nodeType !== Node.ELEMENT_NODE) {
          child.remove();
          return;
        }
        const tag = child.tagName.toUpperCase();
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
          child.remove();
          return;
        }
        cleanNode(child);
        if (!ALLOWED_TAGS.has(tag)) {
          while (child.firstChild) {
            node.insertBefore(child.firstChild, child);
          }
          child.remove();
          return;
        }
        Array.from(child.attributes).forEach(attr => {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on')) {
            child.removeAttribute(attr.name);
            return;
          }
          if (['href', 'src'].includes(name)) {
            child.removeAttribute(attr.name);
          }
        });
      });
    };

    cleanNode(temp);
    return temp.innerHTML;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function plainTextToHtml(text) {
    if (!text) return '';
    return String(text)
      .split('\n')
      .map(line => (line.length > 0 ? escapeHtml(line) : '<br>'))
      .join('<br>');
  }

  function stripInlineCssProp(html, cssProp) {
    if (!html) return '';
    const temp = document.createElement('div');
    temp.innerHTML = html;
    temp.querySelectorAll('*').forEach(el => {
      if (cssProp === 'fontSize') {
        el.style.fontSize = '';
        if (el.tagName === 'FONT') el.removeAttribute('size');
      } else if (cssProp === 'fontFamily') {
        el.style.fontFamily = '';
        if (el.tagName === 'FONT') el.removeAttribute('face');
      } else if (cssProp === 'color') {
        el.style.color = '';
        if (el.tagName === 'FONT') el.removeAttribute('color');
      } else if (cssProp === 'textAlign') {
        el.style.textAlign = '';
        el.removeAttribute('align');
      } else if (cssProp === 'lineHeight') {
        el.style.lineHeight = '';
      }
      if (el.getAttribute('style') === '') {
        el.removeAttribute('style');
      }
    });
    return temp.innerHTML;
  }

  function toRoman(num) {
    const map = [
      [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
      [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
      [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
    ];
    let n = Math.max(1, num);
    let out = '';
    for (const [val, sym] of map) {
      while (n >= val) {
        out += sym;
        n -= val;
      }
    }
    return out;
  }

  function toAlpha(index) {
    let n = index;
    let out = '';
    do {
      out = String.fromCharCode(97 + (n % 26)) + out;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return out;
  }

  function parseFontSizePx(val, fallback) {
    if (!val) return fallback;
    const s = String(val).trim().toLowerCase();
    const num = parseFloat(s);
    if (!isFinite(num) || num <= 0) return fallback;
    if (s.endsWith('pt')) return num * (96 / 72);
    if (s.endsWith('em') || s.endsWith('rem')) return num * fallback;
    return num;
  }

  function normalizeAlign(val, fallback) {
    if (!val) return fallback;
    const a = String(val).trim().toLowerCase();
    if (a === 'start') return 'left';
    if (a === 'end') return 'right';
    if (['left', 'center', 'right', 'justify'].includes(a)) return a;
    return fallback;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // ==================== PARSER HTML -> BLOQUES ====================

  function parseHtmlToBlocks(obj) {
    const baseStyle = {
      bold: false,
      italic: false,
      underline: false,
      strike: false,
      sub: false,
      sup: false,
      color: obj.strokeColor || '#1e293b',
      bgColor: null,
      fontFamily: obj.fontFamily || DEFAULT_FONT,
      fontSize: obj.fontSize || 24
    };

    const baseAlign = normalizeAlign(obj.align, 'left');
    const html = obj.html && obj.html.trim()
      ? sanitizeHtml(obj.html)
      : plainTextToHtml(obj.text || '');

    const root = document.createElement('div');
    root.innerHTML = html;

    const blocks = [];

    function deriveStyle(el, parentStyle) {
      const s = { ...parentStyle };
      const tag = el.tagName.toUpperCase();

      if (tag === 'B' || tag === 'STRONG' || /^H[1-6]$/.test(tag)) s.bold = true;
      if (tag === 'I' || tag === 'EM') s.italic = true;
      if (tag === 'U') s.underline = true;
      if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') s.strike = true;
      if (tag === 'SUB') { s.sub = true; s.sup = false; }
      if (tag === 'SUP') { s.sup = true; s.sub = false; }

      if (tag === 'FONT') {
        const fc = el.getAttribute('color');
        const ff = el.getAttribute('face');
        const fz = el.getAttribute('size');
        if (fc) s.color = fc;
        if (ff) s.fontFamily = ff;
        if (fz && LEGACY_FONT_SIZE[fz]) s.fontSize = LEGACY_FONT_SIZE[fz];
      }

      if (el.style) {
        const fw = (el.style.fontWeight || '').toLowerCase();
        if (fw === 'bold' || fw === 'bolder' || parseInt(fw, 10) >= 600) s.bold = true;
        else if (fw === 'normal' || (parseInt(fw, 10) > 0 && parseInt(fw, 10) < 600)) s.bold = false;

        const fs = (el.style.fontStyle || '').toLowerCase();
        if (fs === 'italic' || fs === 'oblique') s.italic = true;
        else if (fs === 'normal') s.italic = false;

        const td = (el.style.textDecoration || el.style.textDecorationLine || '').toLowerCase();
        if (td) {
          if (td === 'none') { s.underline = false; s.strike = false; }
          if (td.includes('underline')) s.underline = true;
          if (td.includes('line-through')) s.strike = true;
        }

        const va = (el.style.verticalAlign || '').toLowerCase();
        if (va === 'sub') { s.sub = true; s.sup = false; }
        else if (va === 'super') { s.sup = true; s.sub = false; }

        if (el.style.color) s.color = el.style.color;
        if (el.style.backgroundColor) {
          const norm = normalizeColor(el.style.backgroundColor);
          s.bgColor = norm;
        }
        if (el.style.fontFamily) s.fontFamily = el.style.fontFamily;
        if (el.style.fontSize) s.fontSize = parseFontSizePx(el.style.fontSize, s.fontSize);
      }
      return s;
    }

    function deriveBlockMeta(el, parentMeta) {
      const meta = { ...parentMeta };
      const tag = el.tagName.toUpperCase();

      const alignAttr = el.getAttribute && el.getAttribute('align');
      const alignStyle = el.style && el.style.textAlign;
      if (alignStyle) meta.align = normalizeAlign(alignStyle, meta.align);
      else if (alignAttr) meta.align = normalizeAlign(alignAttr, meta.align);

      if (tag === 'BLOCKQUOTE') {
        const isQuote = el.classList.contains('rt-quote') || el.dataset.quote === '1';
        if (isQuote) meta.isQuote = true;
        else meta.indentLevel += 1;
      }

      if (el.style && el.style.marginLeft) {
        const ml = parseFloat(el.style.marginLeft);
        if (isFinite(ml) && ml >= 16) {
          meta.indentLevel += Math.max(1, Math.round(ml / 26));
        }
      }
      if (el.style && el.style.paddingLeft && tag !== 'UL' && tag !== 'OL' && tag !== 'LI') {
        const pl = parseFloat(el.style.paddingLeft);
        if (isFinite(pl) && pl >= 16) {
          meta.indentLevel += Math.max(1, Math.round(pl / 26));
        }
      }
      return meta;
    }

    function isBlockTag(tag) {
      return ['DIV', 'P', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI'].includes(tag);
    }

    function pushRunsBlock(runs, meta, forceEmpty = false) {
      const hasContent = runs.some(r => r.text.length > 0);
      if (!hasContent && !forceEmpty) return;
      blocks.push({
        runs: hasContent ? runs : [],
        align: meta.align,
        indentLevel: meta.indentLevel,
        listType: meta.listType || null,
        listLevel: meta.listLevel || 0,
        listIndex: meta.listIndex || 0,
        isQuote: !!meta.isQuote
      });
    }

    function walkList(listEl, listType, listLevel, parentStyle, parentMeta) {
      const metaBase = deriveBlockMeta(listEl, parentMeta);
      let idx = 0;
      Array.from(listEl.children).forEach(child => {
        if (child.tagName.toUpperCase() === 'LI') {
          const liStyle = deriveStyle(child, parentStyle);
          const liMeta = {
            ...deriveBlockMeta(child, metaBase),
            listType,
            listLevel,
            listIndex: idx
          };
          idx++;

          let runs = [];
          let emittedFirst = false;

          const flushLi = (force = false) => {
            if (!emittedFirst && (runs.length > 0 || force)) {
              pushRunsBlock(runs, liMeta, true);
              emittedFirst = true;
            } else if (runs.length > 0 || force) {
              pushRunsBlock(runs, { ...liMeta, listType: null }, force);
            }
            runs = [];
          };

          const liNodes = Array.from(child.childNodes);
          const walkLiInline = (node, curStyle, isLastSibling) => {
            if (node.nodeType === Node.TEXT_NODE) {
              const t = node.textContent.replace(/\u00A0/g, ' ').replace(/\r/g, '');
              if (t.length > 0) runs.push({ text: t, style: curStyle });
              return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            const tg = node.tagName.toUpperCase();
            if (tg === 'BR') {
              if (!isLastSibling || runs.length === 0) {
                flushLi(true);
              }
              return;
            }
            if (tg === 'UL' || tg === 'OL') {
              if (!emittedFirst) flushLi(true);
              else flushLi(false);
              walkList(node, tg.toLowerCase(), listLevel + 1, curStyle, metaBase);
              return;
            }
            if (isBlockTag(tg)) {
              if (runs.length > 0) flushLi(false);
              walkBlock(node, curStyle, { ...liMeta, listType: emittedFirst ? null : liMeta.listType });
              emittedFirst = true;
              return;
            }
            const nextStyle = deriveStyle(node, curStyle);
            const subNodes = Array.from(node.childNodes);
            subNodes.forEach((sn, si) => walkLiInline(sn, nextStyle, si === subNodes.length - 1));
          };

          liNodes.forEach((n, ni) => walkLiInline(n, liStyle, ni === liNodes.length - 1));
          if (!emittedFirst) flushLi(true);
          else if (runs.length > 0) flushLi(false);
        } else if (child.tagName.toUpperCase() === 'UL' || child.tagName.toUpperCase() === 'OL') {
          walkList(child, child.tagName.toLowerCase(), listLevel + 1, parentStyle, metaBase);
        }
      });
    }

    function walkBlock(el, parentStyle, parentMeta) {
      const tag = el.tagName.toUpperCase();
      if (tag === 'UL' || tag === 'OL') {
        walkList(el, tag.toLowerCase(), parentMeta.listLevel || 0, parentStyle, parentMeta);
        return;
      }

      const style = deriveStyle(el, parentStyle);
      const meta = deriveBlockMeta(el, parentMeta);
      let runs = [];
      let emittedAny = false;

      const flush = (force = false) => {
        if (runs.length > 0 || force) {
          pushRunsBlock(runs, emittedAny ? { ...meta, listType: null } : meta, force);
          emittedAny = true;
        }
        runs = [];
      };

      const children = Array.from(el.childNodes);
      const walkInline = (node, curStyle, isRootLast) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const t = node.textContent.replace(/\u00A0/g, ' ').replace(/\r/g, '');
          if (t.length > 0) {
            const parts = t.split('\n');
            parts.forEach((part, pi) => {
              if (part.length > 0) runs.push({ text: part, style: curStyle });
              if (pi < parts.length - 1) flush(true);
            });
          }
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const tg = node.tagName.toUpperCase();
        if (tg === 'BR') {
          if (!isRootLast || runs.length === 0) {
            flush(true);
          }
          return;
        }
        if (isBlockTag(tg)) {
          flush(false);
          walkBlock(node, curStyle, meta);
          emittedAny = true;
          return;
        }
        const nextStyle = deriveStyle(node, curStyle);
        const sub = Array.from(node.childNodes);
        sub.forEach((sn, si) => walkInline(sn, nextStyle, false && si === sub.length - 1));
      };

      children.forEach((ch, ci) => walkInline(ch, style, ci === children.length - 1));
      if (!emittedAny) flush(true);
      else if (runs.length > 0) flush(false);
    }

    walkBlock(root, baseStyle, {
      align: baseAlign,
      indentLevel: 0,
      listType: null,
      listLevel: 0,
      listIndex: 0,
      isQuote: false
    });

    if (blocks.length === 0) {
      blocks.push({
        runs: [],
        align: baseAlign,
        indentLevel: 0,
        listType: null,
        listLevel: 0,
        listIndex: 0,
        isQuote: false
      });
    }
    return blocks;
  }

  // ==================== MOTOR DE LAYOUT Y DIBUJO EN CANVAS ====================

  function buildCanvasFont(style) {
    const size = style.sub || style.sup ? Math.max(8, style.fontSize * 0.65) : style.fontSize;
    const italic = style.italic ? 'italic ' : '';
    const weight = style.bold ? '700 ' : '400 ';
    return { font: `${italic}${weight}${size}px ${style.fontFamily || DEFAULT_FONT}`, drawSize: size };
  }

  P.computeTextLayout = function (obj, ctx) {
    const measureCtx = ctx || P.ctx;
    const blocks = parseHtmlToBlocks(obj);
    const baseSize = obj.fontSize || 24;
    const lhFactor = obj.lineHeight || DEFAULT_LINE_HEIGHT;
    const explicitW = typeof obj.width === 'number' && obj.width > 30 ? obj.width : null;
    const maxInnerW = explicitW ? Math.max(40, explicitW - PAD_X * 2) : Infinity;

    measureCtx.save();

    const layoutBlocks = [];
    let widestLineTotal = 40;
    let totalHeight = PAD_Y;

    blocks.forEach(block => {
      const listOffset = block.listType ? (block.listLevel + 1) * LIST_STEP : 0;
      const quoteOffset = block.isQuote ? 14 : 0;
      const leftIndent = block.indentLevel * INDENT_STEP + listOffset + quoteOffset;
      const availW = isFinite(maxInnerW) ? Math.max(30, maxInnerW - leftIndent) : Infinity;

      const tokens = [];
      block.runs.forEach(run => {
        const parts = run.text.match(/(\s+|[^\s]+)/g) || [];
        const { font, drawSize } = buildCanvasFont(run.style);
        measureCtx.font = font;
        parts.forEach(p => {
          const isSpace = /^\s+$/.test(p);
          const w = measureCtx.measureText(p).width;
          tokens.push({
            text: p,
            isSpace,
            width: w,
            style: run.style,
            font,
            drawSize
          });
        });
      });

      const lines = [];
      let curLine = [];
      let curW = 0;

      const pushCurLine = () => {
        let lineWidth = curW;
        let lastNonSpaceIdx = curLine.length - 1;
        while (lastNonSpaceIdx >= 0 && curLine[lastNonSpaceIdx].isSpace) {
          lineWidth -= curLine[lastNonSpaceIdx].width;
          lastNonSpaceIdx--;
        }
        const trimmedCount = lastNonSpaceIdx + 1;
        let maxFont = baseSize;
        curLine.forEach(tk => {
          if (tk.style.fontSize > maxFont) maxFont = tk.style.fontSize;
        });
        const lineH = maxFont * lhFactor;
        lines.push({
          tokens: curLine,
          trimmedCount,
          width: curW,
          trimmedWidth: Math.max(0, lineWidth),
          maxFont,
          lineH
        });
        if (leftIndent + lineWidth > widestLineTotal) {
          widestLineTotal = leftIndent + lineWidth;
        }
        curLine = [];
        curW = 0;
      };

      const breakLongWord = (tk) => {
        measureCtx.font = tk.font;
        let chunk = '';
        let chunkW = 0;
        for (const ch of tk.text) {
          const cw = measureCtx.measureText(ch).width;
          if (curW + chunkW + cw > availW && (chunk.length > 0 || curLine.length > 0)) {
            if (chunk.length > 0) {
              curLine.push({ ...tk, text: chunk, width: chunkW, isSpace: false });
              curW += chunkW;
              chunk = '';
              chunkW = 0;
            }
            pushCurLine();
          }
          chunk += ch;
          chunkW += cw;
        }
        if (chunk.length > 0) {
          curLine.push({ ...tk, text: chunk, width: chunkW, isSpace: false });
          curW += chunkW;
        }
      };

      tokens.forEach(tk => {
        if (!isFinite(availW)) {
          curLine.push(tk);
          curW += tk.width;
          return;
        }
        if (tk.isSpace) {
          if (curLine.length === 0) return;
          if (curW + tk.width <= availW) {
            curLine.push(tk);
            curW += tk.width;
          } else {
            pushCurLine();
          }
          return;
        }
        if (curW + tk.width <= availW) {
          curLine.push(tk);
          curW += tk.width;
        } else if (curLine.length > 0) {
          pushCurLine();
          if (tk.width > availW) breakLongWord(tk);
          else {
            curLine.push(tk);
            curW += tk.width;
          }
        } else {
          breakLongWord(tk);
        }
      });

      pushCurLine();

      const blockStartY = totalHeight;
      let blockH = 0;
      lines.forEach(l => { blockH += l.lineH; });
      totalHeight += blockH;

      const markerColor = (block.runs[0] && block.runs[0].style.color) || obj.strokeColor || '#1e293b';
      const markerFontSize = (block.runs[0] && block.runs[0].style.fontSize) || baseSize;

      layoutBlocks.push({
        block,
        lines,
        leftIndent,
        blockStartY,
        blockH,
        markerColor,
        markerFontSize
      });
    });

    measureCtx.restore();

    const innerW = explicitW ? maxInnerW : Math.max(40, widestLineTotal);
    const boxW = explicitW ? explicitW : innerW + PAD_X * 2;
    const boxH = Math.max(baseSize * lhFactor + PAD_Y * 2, totalHeight + PAD_Y);

    return {
      blocks: layoutBlocks,
      innerW,
      boxW,
      boxH
    };
  };

  P.drawTextObject = function (obj, targetCtx) {
    const layout = P.computeTextLayout(obj, targetCtx);
    const rad = ((obj.rotation || 0) * Math.PI) / 180;

    targetCtx.save();
    targetCtx.translate(obj.x, obj.y);
    if (rad) targetCtx.rotate(rad);

    const bg = normalizeColor(obj.bgColor);
    const border = normalizeColor(obj.borderColor);
    const bw = obj.borderWidth || 0;

    if (bg) {
      roundRectPath(targetCtx, 0, 0, layout.boxW, layout.boxH, 6);
      targetCtx.fillStyle = bg;
      targetCtx.fill();
    }
    if (border && bw > 0) {
      roundRectPath(targetCtx, 0, 0, layout.boxW, layout.boxH, 6);
      targetCtx.strokeStyle = border;
      targetCtx.lineWidth = bw;
      targetCtx.stroke();
    }

    targetCtx.textBaseline = 'alphabetic';

    layout.blocks.forEach(lb => {
      const { block, lines, leftIndent, blockStartY, blockH, markerColor, markerFontSize } = lb;
      const availW = Math.max(10, layout.innerW - leftIndent);
      const baseTextX = PAD_X + leftIndent;

      if (block.isQuote) {
        const qx = PAD_X + block.indentLevel * INDENT_STEP + 2;
        targetCtx.fillStyle = '#93c5fd';
        targetCtx.fillRect(qx, blockStartY + 2, 3, Math.max(8, blockH - 4));
      }

      if (block.listType && lines.length > 0) {
        const firstLine = lines[0];
        const baselineY = blockStartY + firstLine.maxFont * 0.92;
        const markerRightX = baseTextX - 7;
        targetCtx.fillStyle = markerColor;
        targetCtx.strokeStyle = markerColor;

        if (block.listType === 'ul') {
          const r = Math.max(2, markerFontSize * 0.13);
          const cy = baselineY - markerFontSize * 0.3;
          const cx = markerRightX - r;
          if (block.listLevel === 0) {
            targetCtx.beginPath();
            targetCtx.arc(cx, cy, r, 0, Math.PI * 2);
            targetCtx.fill();
          } else if (block.listLevel === 1) {
            targetCtx.lineWidth = Math.max(1, markerFontSize / 16);
            targetCtx.beginPath();
            targetCtx.arc(cx, cy, r, 0, Math.PI * 2);
            targetCtx.stroke();
          } else {
            targetCtx.fillRect(cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8);
          }
        } else if (block.listType === 'ol') {
          let label = '';
          if (block.listLevel === 0) label = (block.listIndex + 1) + '.';
          else if (block.listLevel === 1) label = toAlpha(block.listIndex) + '.';
          else label = toRoman(block.listIndex + 1) + '.';

          targetCtx.font = `500 ${Math.round(markerFontSize * 0.92)}px ${obj.fontFamily || DEFAULT_FONT}`;
          const lw = targetCtx.measureText(label).width;
          targetCtx.fillText(label, markerRightX - lw, baselineY);
        }
      }

      let yCursor = blockStartY;
      lines.forEach((line, li) => {
        const isLastLine = li === lines.length - 1;
        const baselineY = yCursor + line.maxFont * 0.92;
        let xCursor = baseTextX;
        let extraGap = 0;

        if (block.align === 'center') {
          xCursor = baseTextX + Math.max(0, (availW - line.trimmedWidth) / 2);
        } else if (block.align === 'right') {
          xCursor = baseTextX + Math.max(0, availW - line.trimmedWidth);
        } else if (block.align === 'justify' && !isLastLine && line.trimmedCount > 1) {
          let spaceCount = 0;
          for (let i = 0; i < line.trimmedCount; i++) {
            if (line.tokens[i].isSpace) spaceCount++;
          }
          if (spaceCount > 0 && availW > line.trimmedWidth) {
            extraGap = (availW - line.trimmedWidth) / spaceCount;
          }
        }

        for (let i = 0; i < line.trimmedCount; i++) {
          const tk = line.tokens[i];
          const st = tk.style;
          const drawW = tk.width + (tk.isSpace ? extraGap : 0);
          const vOffset = st.sup ? -st.fontSize * 0.30 : (st.sub ? st.fontSize * 0.24 : 0);
          const yText = baselineY + vOffset;

          if (st.bgColor) {
            targetCtx.fillStyle = st.bgColor;
            const hlH = tk.drawSize * 1.18;
            targetCtx.fillRect(xCursor, yText - tk.drawSize * 0.92, drawW + 0.5, hlH);
          }

          if (!tk.isSpace) {
            targetCtx.font = tk.font;
            targetCtx.fillStyle = st.color || obj.strokeColor || '#1e293b';
            targetCtx.fillText(tk.text, xCursor, yText);
          }

          if (st.underline || st.strike) {
            const decoThickness = Math.max(1, tk.drawSize / 15);
            targetCtx.fillStyle = st.color || obj.strokeColor || '#1e293b';
            if (st.underline) {
              targetCtx.fillRect(xCursor, yText + tk.drawSize * 0.12, drawW + 0.3, decoThickness);
            }
            if (st.strike) {
              targetCtx.fillRect(xCursor, yText - tk.drawSize * 0.28, drawW + 0.3, decoThickness);
            }
          }

          xCursor += drawW;
        }

        yCursor += line.lineH;
      });
    });

    targetCtx.restore();
  };

  P.getTextObjectBounds = function (obj) {
    const layout = P.computeTextLayout(obj, P.ctx);
    return {
      x: obj.x,
      y: obj.y,
      w: layout.boxW,
      h: layout.boxH
    };
  };

  // ==================== SELECCIÓN Y COMANDOS EN VIVO ====================

  function isSelectionInsideEditor() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    const editor = P.dom.inlineTextEditor;
    if (!editor) return false;
    const range = sel.getRangeAt(0);
    return editor.contains(range.commonAncestorContainer);
  }

  function saveEditorSelection() {
    if (editState.isOpen && isSelectionInsideEditor()) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        editState.savedRange = sel.getRangeAt(0).cloneRange();
      }
    }
  }

  function restoreEditorSelection() {
    const editor = P.dom.inlineTextEditor;
    if (!editor) return false;
    editor.focus();
    if (editState.savedRange) {
      try {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(editState.savedRange);
        return true;
      } catch {}
    }
    return false;
  }

  function hasNonCollapsedSelection() {
    const sel = window.getSelection();
    return !!(sel && sel.rangeCount > 0 && !sel.isCollapsed && isSelectionInsideEditor());
  }

  function applySelectionFontSize(px) {
    const editor = P.dom.inlineTextEditor;
    if (!editor) return;
    restoreEditorSelection();
    if (hasNonCollapsedSelection()) {
      document.execCommand('styleWithCSS', false, false);
      document.execCommand('fontSize', false, '7');
      editor.querySelectorAll('font[size="7"]').forEach(fontEl => {
        const span = document.createElement('span');
        span.style.fontSize = px + 'px';
        while (fontEl.firstChild) span.appendChild(fontEl.firstChild);
        fontEl.replaceWith(span);
      });
    } else {
      editState.fontSize = px;
      editor.style.fontSize = px + 'px';
      editor.innerHTML = stripInlineCssProp(editor.innerHTML, 'fontSize');
    }
    saveEditorSelection();
    P.autoResizeInlineText();
    P.syncRichTextUI();
  }

  function applySelectionFontFamily(family) {
    const editor = P.dom.inlineTextEditor;
    if (!editor) return;
    restoreEditorSelection();
    if (hasNonCollapsedSelection()) {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('fontName', false, family);
    } else {
      editState.fontFamily = family;
      editor.style.fontFamily = family;
      editor.innerHTML = stripInlineCssProp(editor.innerHTML, 'fontFamily');
    }
    saveEditorSelection();
    P.autoResizeInlineText();
    P.syncRichTextUI();
  }

  function applySelectionLineHeight(lh) {
    const val = parseFloat(lh) || DEFAULT_LINE_HEIGHT;
    if (editState.isOpen) {
      editState.lineHeight = val;
      P.dom.inlineTextEditor.style.lineHeight = String(val);
      P.autoResizeInlineText();
      P.syncRichTextUI();
    } else {
      applyPropToSelectedTexts('lineHeight', val);
    }
  }

  function applySelectionColor(color) {
    const editor = P.dom.inlineTextEditor;
    P.state.strokeColor = color;
    const customInput = document.getElementById('stroke-custom-color');
    if (customInput) customInput.value = color;

    if (editState.isOpen && editor) {
      restoreEditorSelection();
      if (hasNonCollapsedSelection()) {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('foreColor', false, color);
      } else {
        editState.strokeColor = color;
        editor.style.color = color;
        editor.innerHTML = stripInlineCssProp(editor.innerHTML, 'color');
      }
      saveEditorSelection();
      P.syncRichTextUI();
    } else {
      applyPropToSelectedTexts('strokeColor', color, 'color');
    }
    document.querySelectorAll('.rt-fg-bar').forEach(bar => {
      bar.style.backgroundColor = color;
    });
  }

  function applyHighlightColor(color) {
    editState.lastHighlight = color;
    document.querySelectorAll('.rt-hl-bar').forEach(bar => {
      bar.style.background = color === 'transparent'
        ? 'linear-gradient(135deg, #fff 40%, #ef4444 40%, #ef4444 60%, #fff 60%)'
        : color;
    });
    if (!editState.isOpen) return;
    restoreEditorSelection();
    document.execCommand('styleWithCSS', false, true);
    if (!document.execCommand('hiliteColor', false, color)) {
      document.execCommand('backColor', false, color);
    }
    saveEditorSelection();
    P.syncRichTextUI();
  }

  function applyBoxStyle(prop, value) {
    if (editState.isOpen) {
      if (prop === 'bgColor') editState.bgColor = value;
      if (prop === 'borderColor') {
        editState.borderColor = value;
        if (value !== 'transparent' && editState.borderWidth === 0) editState.borderWidth = 1.5;
        if (value === 'transparent') editState.borderWidth = 0;
      }
      if (prop === 'borderWidth') {
        editState.borderWidth = Number(value);
        if (editState.borderWidth > 0 && editState.borderColor === 'transparent') {
          editState.borderColor = '#94a3b8';
        }
      }
      syncEditorBoxVisuals();
      P.autoResizeInlineText();
    } else {
      const selectedTexts = P.getSelectedTextObjects();
      if (selectedTexts.length === 0) return;
      selectedTexts.forEach(obj => {
        obj[prop] = value;
        if (prop === 'borderColor') {
          if (value !== 'transparent' && !(obj.borderWidth > 0)) obj.borderWidth = 1.5;
          if (value === 'transparent') obj.borderWidth = 0;
        }
        if (prop === 'borderWidth' && Number(value) > 0 && (!obj.borderColor || obj.borderColor === 'transparent')) {
          obj.borderColor = '#94a3b8';
        }
      });
      P.pushHistory();
      P.render();
    }
  }

  function transformSelectedCase(mode) {
    if (!editState.isOpen) return;
    restoreEditorSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      P.showToast('Selecciona el texto para cambiar mayúsculas/minúsculas');
      return;
    }
    const range = sel.getRangeAt(0);
    const fragment = range.extractContents();

    const transformNode = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        if (mode === 'upper') node.textContent = node.textContent.toUpperCase();
        else if (mode === 'lower') node.textContent = node.textContent.toLowerCase();
        else if (mode === 'capitalize') {
          node.textContent = node.textContent
            .toLowerCase()
            .replace(/(^|\s)([a-záéíóúñü])/gi, (m, sp, ch) => sp + ch.toUpperCase());
        }
        return;
      }
      node.childNodes.forEach(transformNode);
    };
    fragment.childNodes.forEach(transformNode);
    range.insertNode(fragment);
    saveEditorSelection();
    P.autoResizeInlineText();
  }

  function toggleQuoteBlock() {
    if (!editState.isOpen) return;
    restoreEditorSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node = sel.anchorNode;
    const editor = P.dom.inlineTextEditor;
    while (node && node !== editor) {
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BLOCKQUOTE' && node.dataset.quote === '1') {
        while (node.firstChild) node.parentNode.insertBefore(node.firstChild, node);
        node.remove();
        saveEditorSelection();
        P.autoResizeInlineText();
        return;
      }
      node = node.parentNode;
    }
    document.execCommand('formatBlock', false, 'blockquote');
    editor.querySelectorAll('blockquote').forEach(bq => {
      if (!bq.style.marginLeft && bq.getAttribute('style') === null) {
        bq.dataset.quote = '1';
        bq.classList.add('rt-quote');
      }
    });
    saveEditorSelection();
    P.autoResizeInlineText();
  }

  function applyAlign(align) {
    const cmdMap = {
      left: 'justifyLeft',
      center: 'justifyCenter',
      right: 'justifyRight',
      justify: 'justifyFull'
    };
    if (editState.isOpen) {
      restoreEditorSelection();
      document.execCommand('styleWithCSS', false, true);
      document.execCommand(cmdMap[align] || 'justifyLeft', false, null);
      editState.align = align;
      P.dom.inlineTextEditor.style.textAlign = align;
      saveEditorSelection();
      P.autoResizeInlineText();
      P.syncRichTextUI();
    } else {
      applyPropToSelectedTexts('align', align, 'textAlign');
      P.syncRichTextUI();
    }
  }

  function runRichCommand(cmd) {
    if (cmd === 'highlightMenu') {
      togglePopover('rt-highlight-popover', document.activeElement);
      return;
    }
    if (cmd === 'fontColorMenu') {
      togglePopover('rt-color-popover', document.activeElement);
      return;
    }
    if (cmd === 'boxStyleMenu') {
      togglePopover('rt-box-popover', document.activeElement);
      return;
    }
    if (cmd === 'alignLeft') { applyAlign('left'); return; }
    if (cmd === 'alignCenter') { applyAlign('center'); return; }
    if (cmd === 'alignRight') { applyAlign('right'); return; }
    if (cmd === 'alignJustify') { applyAlign('justify'); return; }
    if (cmd === 'uppercase') { transformSelectedCase('upper'); return; }
    if (cmd === 'lowercase') { transformSelectedCase('lower'); return; }
    if (cmd === 'capitalize') { transformSelectedCase('capitalize'); return; }
    if (cmd === 'quote') { toggleQuoteBlock(); return; }

    if (!editState.isOpen) {
      if (['bold', 'italic', 'underline', 'strikethrough'].includes(cmd)) {
        const selectedTexts = P.getSelectedTextObjects();
        if (selectedTexts.length === 0) return;
        selectedTexts.forEach(obj => {
          const base = obj.html && obj.html.trim() ? obj.html : plainTextToHtml(obj.text || '');
          const tagMap = { bold: 'b', italic: 'i', underline: 'u', strikethrough: 's' };
          const tg = tagMap[cmd];
          const temp = document.createElement('div');
          temp.innerHTML = base;
          const hasTag = temp.querySelector(tg) !== null;
          if (hasTag) {
            temp.querySelectorAll(tg).forEach(el => {
              while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
              el.remove();
            });
            obj.html = temp.innerHTML;
          } else {
            obj.html = `<${tg}>${base}</${tg}>`;
          }
        });
        P.pushHistory();
        P.render();
        return;
      }
      if (cmd === 'unorderedList' || cmd === 'orderedList') {
        const selectedTexts = P.getSelectedTextObjects();
        if (selectedTexts.length === 1) {
          const obj = selectedTexts[0];
          const sx = obj.x * P.state.zoom + P.state.panX;
          const sy = obj.y * P.state.zoom + P.state.panY;
          P.openInlineTextEditor(sx, sy, { x: obj.x, y: obj.y }, obj);
          setTimeout(() => runRichCommand(cmd), 20);
        }
        return;
      }
      return;
    }

    restoreEditorSelection();
    document.execCommand('styleWithCSS', false, false);
    const execMap = {
      bold: 'bold',
      italic: 'italic',
      underline: 'underline',
      strikethrough: 'strikeThrough',
      superscript: 'superscript',
      subscript: 'subscript',
      unorderedList: 'insertUnorderedList',
      orderedList: 'insertOrderedList',
      indent: 'indent',
      outdent: 'outdent',
      clearFormat: 'removeFormat'
    };
    const nativeCmd = execMap[cmd];
    if (nativeCmd) {
      document.execCommand(nativeCmd, false, null);
      if (cmd === 'clearFormat') {
        const editor = P.dom.inlineTextEditor;
        editor.innerHTML = stripInlineCssProp(editor.innerHTML, 'fontSize');
        editor.innerHTML = stripInlineCssProp(editor.innerHTML, 'fontFamily');
        editor.innerHTML = stripInlineCssProp(editor.innerHTML, 'color');
      }
    }
    saveEditorSelection();
    P.autoResizeInlineText();
    P.syncRichTextUI();
  }

  function applyPropToSelectedTexts(prop, value, stripCssProp) {
    const selectedTexts = P.getSelectedTextObjects();
    if (selectedTexts.length === 0) return;
    selectedTexts.forEach(obj => {
      obj[prop] = value;
      if (stripCssProp && obj.html) {
        obj.html = stripInlineCssProp(obj.html, stripCssProp);
      }
    });
    P.pushHistory();
    P.render();
  }

  P.getSelectedTextObjects = function () {
    return (P.state.selectedIds || [])
      .map(id => P.state.objects.find(o => o.id === id && o.type === 'text'))
      .filter(Boolean);
  };

  P.applyTextPropFromExternal = function (prop, value) {
    if (prop === 'strokeColor') {
      applySelectionColor(value);
      return true;
    }
    if (prop === 'fontSize') {
      applySelectionFontSize(Number(value));
      return true;
    }
    if (prop === 'opacity' && editState.isOpen) {
      editState.opacity = Number(value);
      P.dom.inlineTextBox.style.opacity = String(editState.opacity);
      return true;
    }
    return false;
  };

  // ==================== POPOVERS ====================

  P.closeTextPopovers = function () {
    ['rt-color-popover', 'rt-highlight-popover', 'rt-box-popover'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  };

  function togglePopover(popoverId, anchorBtn) {
    const pop = document.getElementById(popoverId);
    if (!pop) return;
    const isHidden = pop.classList.contains('hidden');
    P.closeTextPopovers();
    if (!isHidden) return;

    pop.classList.remove('hidden');
    if (anchorBtn && typeof anchorBtn.getBoundingClientRect === 'function') {
      const rect = anchorBtn.getBoundingClientRect();
      const popW = pop.offsetWidth || 200;
      let left = Math.min(window.innerWidth - popW - 10, Math.max(10, rect.left));
      let top = rect.bottom + 6;
      if (top + pop.offsetHeight > window.innerHeight - 10) {
        top = Math.max(10, rect.top - pop.offsetHeight - 6);
      }
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    }
  }

  function buildPopovers() {
    if (document.getElementById('rt-color-popover')) return;

    const createPop = (id, title, swatches, customLabel, onPick) => {
      const pop = document.createElement('div');
      pop.id = id;
      pop.className = 'rt-popover hidden';
      pop.innerHTML = `<div class="rt-popover-title">${title}</div><div class="rt-swatch-grid"></div>`;
      const grid = pop.querySelector('.rt-swatch-grid');

      swatches.forEach(c => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'rt-swatch' + (c === 'transparent' ? ' rt-swatch-clear' : '');
        sw.title = c === 'transparent' ? 'Ninguno / Transparente' : c;
        if (c !== 'transparent') sw.style.backgroundColor = c;
        sw.addEventListener('pointerdown', (e) => e.preventDefault());
        sw.addEventListener('click', (e) => {
          e.stopPropagation();
          onPick(c);
          pop.classList.add('hidden');
        });
        grid.appendChild(sw);
      });

      const customRow = document.createElement('div');
      customRow.className = 'mt-2 pt-2 border-t border-slate-200 flex items-center justify-between gap-2';
      customRow.innerHTML = `<span class="text-[11px] text-slate-600 font-medium">${customLabel}</span><input type="color" value="#0078d7" class="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0 bg-transparent" />`;
      const colorInp = customRow.querySelector('input');
      colorInp.addEventListener('input', (e) => onPick(e.target.value));
      colorInp.addEventListener('change', (e) => onPick(e.target.value));
      pop.appendChild(customRow);

      pop.addEventListener('click', (e) => e.stopPropagation());
      document.body.appendChild(pop);
      return pop;
    };

    createPop('rt-color-popover', 'Color de texto', TEXT_SWATCHES, 'Personalizado', (c) => applySelectionColor(c));
    createPop('rt-highlight-popover', 'Color de resaltado', HIGHLIGHT_SWATCHES, 'Otro color', (c) => applyHighlightColor(c));

    const boxPop = document.createElement('div');
    boxPop.id = 'rt-box-popover';
    boxPop.className = 'rt-popover hidden';
    boxPop.innerHTML = `
      <div class="rt-popover-title">Fondo de caja</div>
      <div class="rt-swatch-grid" id="rt-box-bg-grid"></div>
      <div class="rt-popover-title mt-2.5">Borde de caja</div>
      <div class="rt-swatch-grid" id="rt-box-border-grid"></div>
      <div class="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
        <span class="text-[11px] text-slate-600 font-medium">Grosor borde</span>
        <select id="rt-box-border-width" class="rt-select">
          <option value="0">Sin borde</option>
          <option value="1">1 px</option>
          <option value="1.5">1.5 px</option>
          <option value="2">2 px</option>
          <option value="3">3 px</option>
        </select>
      </div>
    `;
    const bgGrid = boxPop.querySelector('#rt-box-bg-grid');
    BOX_BG_SWATCHES.forEach(c => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'rt-swatch' + (c === 'transparent' ? ' rt-swatch-clear' : '');
      sw.title = c === 'transparent' ? 'Sin fondo' : c;
      if (c !== 'transparent') sw.style.backgroundColor = c;
      sw.addEventListener('pointerdown', (e) => e.preventDefault());
      sw.addEventListener('click', (e) => {
        e.stopPropagation();
        applyBoxStyle('bgColor', c);
      });
      bgGrid.appendChild(sw);
    });
    const borderGrid = boxPop.querySelector('#rt-box-border-grid');
    ['transparent', '#cbd5e1', '#94a3b8', '#475569', '#1e293b', '#0078d7', '#dc2626', '#16a34a', '#ea580c', '#ca8a04', '#7c3aed', '#0284c7'].forEach(c => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'rt-swatch' + (c === 'transparent' ? ' rt-swatch-clear' : '');
      sw.title = c === 'transparent' ? 'Sin borde' : c;
      if (c !== 'transparent') sw.style.backgroundColor = c;
      sw.addEventListener('pointerdown', (e) => e.preventDefault());
      sw.addEventListener('click', (e) => {
        e.stopPropagation();
        applyBoxStyle('borderColor', c);
        const bwSel = boxPop.querySelector('#rt-box-border-width');
        if (bwSel) bwSel.value = String(editState.isOpen ? editState.borderWidth : (P.getSelectedTextObjects()[0]?.borderWidth || 0));
      });
      borderGrid.appendChild(sw);
    });
    boxPop.querySelector('#rt-box-border-width').addEventListener('change', (e) => {
      applyBoxStyle('borderWidth', Number(e.target.value));
    });
    boxPop.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(boxPop);
  }

  // ==================== SINCRONIZACIÓN DE BARRA DE TEXTO ====================

  P.syncRichTextUI = function () {
    const selectedTexts = P.getSelectedTextObjects();
    const activeObj = editState.isOpen ? editState : (selectedTexts.length === 1 ? selectedTexts[0] : null);

    const fontFamilyVal = activeObj ? (activeObj.fontFamily || DEFAULT_FONT) : DEFAULT_FONT;
    const fontSizeVal = activeObj ? String(activeObj.fontSize || P.state.fontSize || 24) : String(P.state.fontSize || 24);
    const lhVal = activeObj ? String(activeObj.lineHeight || DEFAULT_LINE_HEIGHT) : String(DEFAULT_LINE_HEIGHT);
    const colorVal = activeObj ? (activeObj.strokeColor || P.state.strokeColor) : P.state.strokeColor;

    document.querySelectorAll('.rt-font-family').forEach(sel => {
      sel.value = fontFamilyVal;
    });
    document.querySelectorAll('.rt-font-size').forEach(sel => {
      sel.value = fontSizeVal;
    });
    document.querySelectorAll('.rt-line-height').forEach(sel => {
      sel.value = lhVal;
    });
    document.querySelectorAll('.rt-fg-bar').forEach(bar => {
      bar.style.backgroundColor = colorVal;
    });

    const bwSel = document.getElementById('rt-box-border-width');
    if (bwSel && activeObj) {
      bwSel.value = String(activeObj.borderWidth || 0);
    }

    const q = (name) => {
      try { return editState.isOpen && document.queryCommandState(name); }
      catch { return false; }
    };

    const states = {
      bold: q('bold'),
      italic: q('italic'),
      underline: q('underline'),
      strikethrough: q('strikeThrough'),
      superscript: q('superscript'),
      subscript: q('subscript'),
      unorderedList: q('insertUnorderedList'),
      orderedList: q('insertOrderedList'),
      alignLeft: editState.isOpen ? q('justifyLeft') : (activeObj?.align === 'left' || !activeObj?.align),
      alignCenter: editState.isOpen ? q('justifyCenter') : activeObj?.align === 'center',
      alignRight: editState.isOpen ? q('justifyRight') : activeObj?.align === 'right',
      alignJustify: editState.isOpen ? q('justifyFull') : activeObj?.align === 'justify'
    };

    if (editState.isOpen && !states.alignLeft && !states.alignCenter && !states.alignRight && !states.alignJustify) {
      const a = editState.align || 'left';
      if (a === 'center') states.alignCenter = true;
      else if (a === 'right') states.alignRight = true;
      else if (a === 'justify') states.alignJustify = true;
      else states.alignLeft = true;
    }

    document.querySelectorAll('.rt-btn[data-rt-cmd]').forEach(btn => {
      const cmd = btn.dataset.rtCmd;
      if (Object.prototype.hasOwnProperty.call(states, cmd)) {
        btn.classList.toggle('active', !!states[cmd]);
      }
    });
  };

  // ==================== MODO AUTO / FIJO Y ETIQUETA DE ANCHO ====================

  function ensureWidthBadge() {
    const box = P.dom.inlineTextBox;
    if (!box) return null;
    let badge = box.querySelector('.text-width-badge');
    if (!badge) {
      badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'text-width-badge';
      badge.title = 'Alternar entre ancho automático y ancho fijo';
      badge.addEventListener('pointerdown', (e) => {
        saveEditorSelection();
        e.stopPropagation();
        e.preventDefault();
      });
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        toggleWidthMode();
      });
      box.appendChild(badge);
    }
    return badge;
  }

  function toggleWidthMode() {
    if (!editState.isOpen) return;
    const editor = P.dom.inlineTextEditor;
    const isFixed = typeof editState.width === 'number' && editState.width > 30;

    if (isFixed) {
      editState.width = null;
      P.autoResizeInlineText();
      if (typeof P.showToast === 'function') {
        P.showToast('Ancho automático activado (Enter para nueva línea)');
      }
    } else {
      const containerRect = P.dom.boardContainer ? P.dom.boardContainer.getBoundingClientRect() : null;
      const zoom = P.state.zoom || 1;
      const currentW = editor ? Math.max(90, Math.ceil(editor.offsetWidth)) : 280;
      if (containerRect && containerRect.width > 0) {
        const boxLeftScreen = editState.x * zoom + P.state.panX;
        const availUnscaled = Math.floor((containerRect.width - boxLeftScreen - EDGE_WARNING_MARGIN) / zoom);
        if (availUnscaled >= 120) {
          editState.width = Math.max(90, Math.min(currentW, availUnscaled));
        } else {
          editState.width = currentW;
        }
      } else {
        editState.width = currentW;
      }
      P.autoResizeInlineText();
      if (typeof P.showToast === 'function') {
        P.showToast(`Ancho fijo: ${Math.round(editState.width)} px (clic en etiqueta para Auto)`);
      }
    }
    restoreEditorSelection();
  }

  function updateWidthBadgeAndEdgeWarning() {
    const box = P.dom.inlineTextBox;
    const editor = P.dom.inlineTextEditor;
    if (!box || !editor || !editState.isOpen) return;

    const badge = ensureWidthBadge();
    const isFixed = typeof editState.width === 'number' && editState.width > 30;

    if (isFixed) {
      box.classList.remove('near-edge');
      if (badge) {
        badge.textContent = `Ancho fijo: ${Math.round(editState.width)} px · clic = Auto`;
        badge.title = 'Haz clic para volver al ancho automático (crece hasta que pulses Enter)';
      }
      return;
    }

    let isNearEdge = false;
    const containerRect = P.dom.boardContainer ? P.dom.boardContainer.getBoundingClientRect() : null;
    if (containerRect && containerRect.width > 0) {
      const boxRect = box.getBoundingClientRect();
      isNearEdge = boxRect.right >= containerRect.right - EDGE_WARNING_MARGIN;
    }

    box.classList.toggle('near-edge', isNearEdge);
    if (badge) {
      if (isNearEdge) {
        badge.textContent = 'Límite pantalla · Enter o clic = ajustar';
        badge.title = 'Presiona Enter para bajar de línea o haz clic aquí para fijar el ancho';
      } else {
        badge.textContent = 'Auto · Enter = nueva línea';
        badge.title = 'El recuadro crece horizontalmente. Arrastra los bordes o haz clic aquí para fijar ancho';
      }
    }
  }

  // ==================== POSICIONAMIENTO Y EDICIÓN EN LIENZO ====================

  function syncEditorBoxVisuals() {
    const box = P.dom.inlineTextBox;
    const editor = P.dom.inlineTextEditor;
    if (!box || !editor) return;

    editor.style.fontFamily = editState.fontFamily;
    editor.style.fontSize = editState.fontSize + 'px';
    editor.style.lineHeight = String(editState.lineHeight);
    editor.style.color = editState.strokeColor;
    editor.style.textAlign = editState.align;

    const bg = normalizeColor(editState.bgColor);
    const border = normalizeColor(editState.borderColor);
    editor.style.backgroundColor = bg || 'transparent';
    editor.style.border = border && editState.borderWidth > 0
      ? `${editState.borderWidth}px solid ${border}`
      : 'none';

    box.style.opacity = String(editState.opacity !== undefined ? editState.opacity : 1);
  }

  P.syncInlineTextPosition = function () {
    if (!editState.isOpen) return;
    const box = P.dom.inlineTextBox;
    if (!box) return;
    const sx = editState.x * P.state.zoom + P.state.panX;
    const sy = editState.y * P.state.zoom + P.state.panY;
    box.style.left = sx + 'px';
    box.style.top = sy + 'px';
    box.style.transform = `scale(${P.state.zoom}) rotate(${editState.rotation || 0}deg)`;
    updateWidthBadgeAndEdgeWarning();
  };

  P.autoResizeInlineText = function () {
    if (!editState.isOpen) return;
    const editor = P.dom.inlineTextEditor;
    const box = P.dom.inlineTextBox;
    if (!editor || !box) return;

    const isFixed = typeof editState.width === 'number' && editState.width > 30;
    if (isFixed) {
      const w = Math.round(editState.width);
      box.classList.remove('mode-auto');
      box.classList.add('mode-fixed');
      box.style.width = w + 'px';
      box.style.maxWidth = w + 'px';
      editor.style.width = w + 'px';
      editor.style.maxWidth = w + 'px';
    } else {
      box.classList.remove('mode-fixed');
      box.classList.add('mode-auto');
      box.style.width = '';
      box.style.maxWidth = '';
      editor.style.width = '';
      editor.style.maxWidth = '';
    }
    P.syncInlineTextPosition();
  };

  P.openInlineTextEditor = function (sx, sy, worldPos, existingObj) {
    if (editState.isOpen) {
      P.commitInlineText();
    }
    P.closeTextPopovers();

    const box = P.dom.inlineTextBox;
    const editor = P.dom.inlineTextEditor;
    if (!box || !editor) return;

    ensureWidthBadge();

    editState.isOpen = true;
    editState.existingObj = existingObj || null;
    editState.x = existingObj ? existingObj.x : worldPos.x;
    editState.y = existingObj ? existingObj.y : worldPos.y;
    editState.width = existingObj && typeof existingObj.width === 'number' && existingObj.width > 30
      ? existingObj.width
      : null;
    editState.fontFamily = existingObj ? (existingObj.fontFamily || DEFAULT_FONT) : (P.state.fontFamily || DEFAULT_FONT);
    editState.fontSize = existingObj ? (existingObj.fontSize || 24) : (P.state.fontSize || 32);
    editState.strokeColor = existingObj ? (existingObj.strokeColor || '#1e293b') : (P.state.strokeColor || '#1e293b');
    editState.bgColor = existingObj ? (existingObj.bgColor || 'transparent') : 'transparent';
    editState.borderColor = existingObj ? (existingObj.borderColor || 'transparent') : 'transparent';
    editState.borderWidth = existingObj ? (existingObj.borderWidth || 0) : 0;
    editState.lineHeight = existingObj ? (existingObj.lineHeight || DEFAULT_LINE_HEIGHT) : DEFAULT_LINE_HEIGHT;
    editState.align = existingObj ? (existingObj.align || 'left') : 'left';
    editState.rotation = existingObj ? (existingObj.rotation || 0) : 0;
    editState.opacity = existingObj && existingObj.opacity !== undefined ? existingObj.opacity : (P.state.opacity || 1);
    editState.savedRange = null;

    P.state.editingTextId = existingObj ? existingObj.id : null;
    P.state.editingTextPos = { x: editState.x, y: editState.y };

    if (existingObj) {
      const initialHtml = existingObj.html && existingObj.html.trim()
        ? sanitizeHtml(existingObj.html)
        : plainTextToHtml(existingObj.text || '');
      editor.innerHTML = initialHtml;
    } else {
      editor.innerHTML = '';
    }

    syncEditorBoxVisuals();
    box.style.display = 'block';
    P.autoResizeInlineText();

    if (typeof P.updateContextualToolbar === 'function') P.updateContextualToolbar();
    P.render();
    P.syncRichTextUI();

    setTimeout(() => {
      editor.focus();
      if (existingObj) {
        try {
          const range = document.createRange();
          range.selectNodeContents(editor);
          range.collapse(false);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        } catch {}
      }
      saveEditorSelection();
      updateWidthBadgeAndEdgeWarning();
      P.syncRichTextUI();
    }, 15);
  };

  P.commitInlineText = function () {
    const box = P.dom.inlineTextBox;
    const editor = P.dom.inlineTextEditor;
    if (!editState.isOpen || !box || !editor) return;

    P.closeTextPopovers();

    const rawHtml = sanitizeHtml(editor.innerHTML || '');
    const plainText = (editor.innerText || editor.textContent || '').replace(/\u00A0/g, ' ').replace(/\r/g, '');
    const hasList = /<li[\s>]/i.test(rawHtml);
    const isEmpty = plainText.trim().length === 0 && !hasList;

    const existing = editState.existingObj;
    const finalX = editState.x;
    const finalY = editState.y;
    const finalW = typeof editState.width === 'number' && editState.width > 30
      ? Math.round(editState.width)
      : null;

    editState.isOpen = false;
    editState.existingObj = null;
    editState.savedRange = null;
    P.state.editingTextId = null;
    P.state.editingTextPos = null;
    box.style.display = 'none';
    box.classList.remove('mode-auto', 'mode-fixed', 'near-edge');
    box.style.width = '';
    box.style.maxWidth = '';
    editor.style.width = '';
    editor.style.maxWidth = '';
    editor.innerHTML = '';

    if (isEmpty) {
      if (existing) {
        P.state.objects = P.state.objects.filter(o => o.id !== existing.id);
        P.setSelectedIds(P.state.selectedIds.filter(id => id !== existing.id));
        P.pushHistory();
      }
      P.updateSelectionUI();
      P.render();
      return;
    }

    const updatedData = {
      type: 'text',
      x: finalX,
      y: finalY,
      width: finalW,
      text: plainText,
      html: rawHtml,
      fontFamily: editState.fontFamily,
      fontSize: editState.fontSize,
      strokeColor: editState.strokeColor,
      bgColor: editState.bgColor,
      borderColor: editState.borderColor,
      borderWidth: editState.borderWidth,
      lineHeight: editState.lineHeight,
      align: editState.align,
      rotation: editState.rotation,
      opacity: editState.opacity
    };

    if (existing) {
      Object.assign(existing, updatedData);
      P.setSelectedIds([existing.id]);
    } else {
      const obj = { id: P.uid(), ...updatedData };
      P.state.objects.push(obj);
      P.setSelectedIds([obj.id]);
    }

    P.updateSelectionUI();
    P.pushHistory();
    P.render();
    P.syncRichTextUI();
  };

  function deleteCurrentlyEditedText() {
    const existing = editState.existingObj;
    const box = P.dom.inlineTextBox;
    const editor = P.dom.inlineTextEditor;
    editState.isOpen = false;
    editState.existingObj = null;
    editState.savedRange = null;
    P.state.editingTextId = null;
    P.state.editingTextPos = null;
    if (box) {
      box.style.display = 'none';
      box.classList.remove('mode-auto', 'mode-fixed', 'near-edge');
      box.style.width = '';
      box.style.maxWidth = '';
    }
    if (editor) {
      editor.style.width = '';
      editor.style.maxWidth = '';
      editor.innerHTML = '';
    }
    P.closeTextPopovers();

    if (existing) {
      P.state.objects = P.state.objects.filter(o => o.id !== existing.id);
      P.setSelectedIds(P.state.selectedIds.filter(id => id !== existing.id));
      P.pushHistory();
    }
    P.updateSelectionUI();
    P.render();
  }

  // ==================== ARRASTRE, REDIMENSIÓN Y ROTACIÓN DE CAJA ====================

  function bindBoxHandles() {
    const box = P.dom.inlineTextBox;
    if (!box) return;

    ensureWidthBadge();

    const dragBar = box.querySelector('.text-drag-bar');
    if (dragBar) {
      dragBar.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = editState.x;
        const origY = editState.y;

        const onMove = (ev) => {
          const dx = (ev.clientX - startX) / P.state.zoom;
          const dy = (ev.clientY - startY) / P.state.zoom;
          editState.x = origX + dx;
          editState.y = origY + dy;
          if (typeof P.snapPointToGuides === 'function') {
            editState.x = P.snapPointToGuides(editState.x);
          }
          P.syncInlineTextPosition();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          restoreEditorSelection();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    const delBtn = box.querySelector('.text-delete-btn');
    if (delBtn) {
      delBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        deleteCurrentlyEditedText();
      });
    }

    const rotHandle = box.querySelector('.formula-rotate-handle');
    if (rotHandle) {
      rotHandle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const r = box.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;

        const onMove = (ev) => {
          const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI) + 90;
          editState.rotation = Math.round(angle);
          P.syncInlineTextPosition();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          restoreEditorSelection();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    box.querySelectorAll('.formula-handle').forEach(handle => {
      const classes = handle.className;
      const isWest = classes.includes('handle-w') || classes.includes('handle-nw') || classes.includes('handle-sw');
      const isEast = classes.includes('handle-e') || classes.includes('handle-ne') || classes.includes('handle-se');
      const isNorth = classes.includes('handle-n') && !isWest && !isEast;
      const isSouth = classes.includes('handle-s') && !isWest && !isEast;
      if (!isWest && !isEast && !isNorth && !isSouth) return;

      if (isEast || isWest) {
        handle.title = 'Arrastra para fijar el ancho (doble clic: volver a Auto)';
        handle.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          e.preventDefault();
          if (!editState.isOpen) return;
          editState.width = null;
          P.autoResizeInlineText();
          if (typeof P.showToast === 'function') {
            P.showToast('Ancho automático activado');
          }
          restoreEditorSelection();
        });
      }

      handle.addEventListener('pointerdown', (e) => {
        saveEditorSelection();
        e.stopPropagation();
        e.preventDefault();

        const startX = e.clientX;
        const startY = e.clientY;
        const origW = typeof editState.width === 'number' && editState.width > 30
          ? editState.width
          : Math.max(90, Math.round(P.dom.inlineTextEditor.offsetWidth));
        const origX = editState.x;
        const origFS = editState.fontSize;

        const onMove = (ev) => {
          const dx = (ev.clientX - startX) / P.state.zoom;
          const dy = (ev.clientY - startY) / P.state.zoom;
          if (isEast) {
            editState.width = Math.max(90, Math.round(origW + dx));
            P.autoResizeInlineText();
          } else if (isWest) {
            const nextW = Math.max(90, Math.round(origW - dx));
            editState.x = origX + (origW - nextW);
            editState.width = nextW;
            P.autoResizeInlineText();
          } else if (isSouth || isNorth) {
            const delta = isSouth ? dy : -dy;
            const nextFS = Math.max(12, Math.min(96, Math.round(origFS + delta / 5)));
            editState.fontSize = nextFS;
            P.dom.inlineTextEditor.style.fontSize = nextFS + 'px';
            P.autoResizeInlineText();
            P.syncRichTextUI();
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          restoreEditorSelection();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  }

  // ==================== INICIALIZACIÓN DE EVENTOS ====================

  P.initTextEvents = function () {
    if (uiInitialized) return;
    uiInitialized = true;

    buildPopovers();
    bindBoxHandles();

    const editor = P.dom.inlineTextEditor;
    if (editor) {
      editor.setAttribute('data-placeholder', 'Escribe aquí...');
      editor.addEventListener('input', () => {
        saveEditorSelection();
        P.autoResizeInlineText();
        P.syncRichTextUI();
      });
      editor.addEventListener('keyup', () => {
        saveEditorSelection();
        updateWidthBadgeAndEdgeWarning();
        P.syncRichTextUI();
      });
      editor.addEventListener('mouseup', () => {
        saveEditorSelection();
        P.syncRichTextUI();
      });
      editor.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text/plain');
        document.execCommand('insertText', false, text);
        saveEditorSelection();
        P.autoResizeInlineText();
      });
      editor.addEventListener('keydown', (e) => {
        e.stopPropagation();

        if (e.key === 'Escape') {
          e.preventDefault();
          const isDoubleEsc = !e.repeat && typeof P.registerEscapePress === 'function' && P.registerEscapePress();
          P.commitInlineText();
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
          P.commitInlineText();
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          runRichCommand(e.shiftKey ? 'outdent' : 'indent');
          return;
        }
        if (e.ctrlKey || e.metaKey) {
          const k = e.key.toLowerCase();
          if (k === 'b') { e.preventDefault(); runRichCommand('bold'); return; }
          if (k === 'i') { e.preventDefault(); runRichCommand('italic'); return; }
          if (k === 'u') { e.preventDefault(); runRichCommand('underline'); return; }
          if (e.shiftKey && k === 'x') { e.preventDefault(); runRichCommand('strikethrough'); return; }
          if (e.shiftKey && k === 'l') { e.preventDefault(); runRichCommand('unorderedList'); return; }
          if (e.shiftKey && (k === '7' || e.code === 'Digit7')) { e.preventDefault(); runRichCommand('orderedList'); return; }
        }
      });
    }

    document.addEventListener('selectionchange', () => {
      if (editState.isOpen && isSelectionInsideEditor()) {
        saveEditorSelection();
        P.syncRichTextUI();
      }
    });

    document.querySelectorAll('.rt-btn[data-rt-cmd]').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cmd = btn.dataset.rtCmd;
        if (cmd === 'highlightMenu') {
          togglePopover('rt-highlight-popover', btn);
        } else if (cmd === 'fontColorMenu') {
          togglePopover('rt-color-popover', btn);
        } else if (cmd === 'boxStyleMenu') {
          togglePopover('rt-box-popover', btn);
        } else {
          runRichCommand(cmd);
        }
      });
    });

    document.querySelectorAll('.rt-font-family').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const val = e.target.value;
        P.state.fontFamily = val;
        if (editState.isOpen) applySelectionFontFamily(val);
        else applyPropToSelectedTexts('fontFamily', val, 'fontFamily');
        P.syncRichTextUI();
      });
    });

    document.querySelectorAll('.rt-font-size').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const px = Number(e.target.value) || 24;
        P.state.fontSize = px;
        if (P.dom.fontSizeSelect) P.dom.fontSizeSelect.value = String(px);
        if (P.dom.floatingFontSize) P.dom.floatingFontSize.value = String(px);
        if (editState.isOpen) applySelectionFontSize(px);
        else applyPropToSelectedTexts('fontSize', px, 'fontSize');
        P.syncRichTextUI();
      });
    });

    document.querySelectorAll('.rt-line-height').forEach(sel => {
      sel.addEventListener('change', (e) => {
        applySelectionLineHeight(e.target.value);
      });
    });

    document.addEventListener('click', () => {
      P.closeTextPopovers();
    });
  };
})(window.Pizarra);