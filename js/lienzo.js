(function (P) {
  'use strict';

  P.resizeCanvas = function () {
    const rect = P.dom.boardContainer.getBoundingClientRect();
    P.dpr = window.devicePixelRatio || 1;
    P.dom.canvas.width = Math.max(1, Math.floor(rect.width * P.dpr));
    P.dom.canvas.height = Math.max(1, Math.floor(rect.height * P.dpr));
    P.dom.canvas.style.width = rect.width + 'px';
    P.dom.canvas.style.height = rect.height + 'px';
    P.render();
  };

  P.drawGrid = function (targetCtx, width, height, panX, panY, zoom, gridStyle) {
    if (gridStyle === 'none') return;
    const step = 28 * zoom;
    if (step < 6) return;

    const offsetX = ((panX % step) + step) % step;
    const offsetY = ((panY % step) + step) % step;

    targetCtx.save();
    if (gridStyle === 'grid') {
      targetCtx.strokeStyle = '#e5e7eb';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      for (let x = offsetX; x < width; x += step) {
        targetCtx.moveTo(x, 0);
        targetCtx.lineTo(x, height);
      }
      for (let y = offsetY; y < height; y += step) {
        targetCtx.moveTo(0, y);
        targetCtx.lineTo(width, y);
      }
      targetCtx.stroke();
    } else if (gridStyle === 'dots') {
      targetCtx.fillStyle = '#cbd5e1';
      const r = Math.max(1, 1.3 * Math.min(zoom, 1.5));
      for (let x = offsetX; x < width; x += step) {
        for (let y = offsetY; y < height; y += step) {
          targetCtx.beginPath();
          targetCtx.arc(x, y, r, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }
    } else if (gridStyle === 'lines') {
      targetCtx.strokeStyle = '#dbeafe';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      for (let y = offsetY; y < height; y += step) {
        targetCtx.moveTo(0, y);
        targetCtx.lineTo(width, y);
      }
      targetCtx.stroke();
    }
    targetCtx.restore();
  };

  P.drawObject = function (obj, targetCtx) {
    targetCtx.save();
    targetCtx.globalAlpha = obj.opacity !== undefined ? obj.opacity : 1;
    targetCtx.strokeStyle = obj.strokeColor || '#1e293b';
    targetCtx.fillStyle = obj.fillColor || 'transparent';
    targetCtx.lineWidth = obj.strokeWidth || 2;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';

    if (obj.type === 'pen') {
      const pts = obj.points;
      if (pts && pts.length > 0) {
        targetCtx.beginPath();
        targetCtx.moveTo(pts[0].x, pts[0].y);
        if (pts.length === 1) {
          targetCtx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
        } else {
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) / 2;
            const my = (pts[i].y + pts[i + 1].y) / 2;
            targetCtx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
          }
          const last = pts[pts.length - 1];
          targetCtx.lineTo(last.x, last.y);
        }
        targetCtx.stroke();
      }
    } else if (obj.type === 'line') {
      targetCtx.beginPath();
      targetCtx.moveTo(obj.x1, obj.y1);
      targetCtx.lineTo(obj.x2, obj.y2);
      targetCtx.stroke();
    } else if (obj.type === 'arrow') {
      targetCtx.beginPath();
      targetCtx.moveTo(obj.x1, obj.y1);
      targetCtx.lineTo(obj.x2, obj.y2);
      targetCtx.stroke();

      const angle = Math.atan2(obj.y2 - obj.y1, obj.x2 - obj.x1);
      const headLen = Math.max(12, (obj.strokeWidth || 2) * 4);
      targetCtx.beginPath();
      targetCtx.moveTo(obj.x2, obj.y2);
      targetCtx.lineTo(obj.x2 - headLen * Math.cos(angle - Math.PI / 6), obj.y2 - headLen * Math.sin(angle - Math.PI / 6));
      targetCtx.moveTo(obj.x2, obj.y2);
      targetCtx.lineTo(obj.x2 - headLen * Math.cos(angle + Math.PI / 6), obj.y2 - headLen * Math.sin(angle + Math.PI / 6));
      targetCtx.stroke();
    } else if (obj.type === 'shape' || obj.type === 'rect' || obj.type === 'ellipse') {
      if (typeof P.drawShape === 'function') {
        P.drawShape(obj, targetCtx);
      }
    } else if (obj.type === 'text') {
      if (typeof P.drawTextObject === 'function') {
        P.drawTextObject(obj, targetCtx);
      } else {
        const fs = obj.fontSize || 24;
        targetCtx.font = `500 ${fs}px Inter, sans-serif`;
        targetCtx.fillStyle = obj.strokeColor || '#1e293b';
        targetCtx.textBaseline = 'top';
        const lines = (obj.text || '').split('\n');
        lines.forEach((line, idx) => {
          targetCtx.fillText(line, obj.x, obj.y + idx * fs * 1.28);
        });
      }
    } else if (obj.type === 'table') {
      if (typeof P.drawTableObject === 'function') {
        P.drawTableObject(obj, targetCtx);
      }
    } else if (obj.type === 'image' && obj._imgEl && obj._imgEl.complete) {
      targetCtx.drawImage(obj._imgEl, obj.x, obj.y, obj.width, obj.height);
    }

    targetCtx.restore();
  };

  P.getObjectBounds = function (obj) {
    if (obj.type === 'pen') {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      (obj.points || []).forEach(p => {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      });
      if (!isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
      return { x: minX - 4, y: minY - 4, w: Math.max(10, maxX - minX + 8), h: Math.max(10, maxY - minY + 8) };
    }
    if (['line', 'arrow', 'rect', 'ellipse', 'shape'].includes(obj.type)) {
      const minX = Math.min(obj.x1, obj.x2);
      const minY = Math.min(obj.y1, obj.y2);
      return {
        x: minX - 4,
        y: minY - 4,
        w: Math.max(12, Math.abs(obj.x2 - obj.x1) + 8),
        h: Math.max(12, Math.abs(obj.y2 - obj.y1) + 8)
      };
    }
    if (obj.type === 'text') {
      if (typeof P.getTextObjectBounds === 'function') {
        return P.getTextObjectBounds(obj);
      }
      const fs = obj.fontSize || 24;
      P.ctx.save();
      P.ctx.font = `500 ${fs}px Inter, sans-serif`;
      const lines = (obj.text || '').split('\n');
      let maxW = 20;
      lines.forEach(l => {
        const m = P.ctx.measureText(l).width;
        if (m > maxW) maxW = m;
      });
      P.ctx.restore();
      return { x: obj.x - 4, y: obj.y - 4, w: maxW + 8, h: lines.length * fs * 1.28 + 8 };
    }
    if (obj.type === 'table') {
      if (typeof P.getTableObjectBounds === 'function') {
        return P.getTableObjectBounds(obj);
      }
      const cols = Array.isArray(obj.colWidths) ? obj.colWidths : [];
      const rows = Array.isArray(obj.rowHeights) ? obj.rowHeights : [];
      const w = cols.reduce((s, v) => s + v, 0) || 300;
      const h = rows.reduce((s, v) => s + v, 0) || 120;
      return { x: obj.x, y: obj.y, w, h };
    }
    if (obj.type === 'image') {
      return { x: obj.x, y: obj.y, w: obj.width, h: obj.height };
    }
    if (obj.type === 'formula') {
      const entry = P.formulaNodes.get(obj.id);
      const scale = obj.scale || 1;
      if (entry) {
        const w = Math.max(60, entry.box.offsetWidth) * scale;
        const h = Math.max(44, entry.box.offsetHeight) * scale;
        return { x: obj.x, y: obj.y, w, h };
      }
      return { x: obj.x, y: obj.y, w: 120 * scale, h: 50 * scale };
    }
    return { x: 0, y: 0, w: 0, h: 0 };
  };

  P.getObjectsInRect = function (x1, y1, x2, y2) {
    const rx1 = Math.min(x1, x2);
    const ry1 = Math.min(y1, y2);
    const rx2 = Math.max(x1, x2);
    const ry2 = Math.max(y1, y2);

    const found = [];
    P.state.objects.forEach(obj => {
      const b = P.getObjectBounds(obj);
      const bx2 = b.x + b.w;
      const by2 = b.y + b.h;
      const overlaps = !(bx2 < rx1 || b.x > rx2 || by2 < ry1 || b.y > ry2);
      if (overlaps) found.push(obj.id);
    });
    return found;
  };

  P.render = function () {
    const w = P.dom.canvas.width / P.dpr;
    const h = P.dom.canvas.height / P.dpr;
    const ctx = P.ctx;

    ctx.save();
    ctx.setTransform(P.dpr, 0, 0, P.dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    P.drawGrid(ctx, w, h, P.state.panX, P.state.panY, P.state.zoom, P.state.gridStyle);

    // Líneas de referencia fijas muy tenues (detrás de los objetos, no se exportan)
    if (typeof P.drawGuides === 'function') {
      P.drawGuides(ctx, w, h);
    }

    ctx.translate(P.state.panX, P.state.panY);
    ctx.scale(P.state.zoom, P.state.zoom);

    P.state.objects.forEach(obj => {
      if (obj.type === 'formula') return;
      if (obj.type === 'text' && obj.id === P.state.editingTextId) return;
      if (obj.type === 'table' && obj.id === P.state.editingTableId) return;
      P.drawObject(obj, ctx);
    });
    if (P.state.currentObject) {
      P.drawObject(P.state.currentObject, ctx);
    }

    if (P.state.selectedIds && P.state.selectedIds.length > 0) {
      P.state.selectedIds.forEach(id => {
        const sel = P.state.objects.find(o => o.id === id);
        if (!sel || sel.type === 'formula') return;
        if (sel.type === 'text' && sel.id === P.state.editingTextId) return;
        if (sel.type === 'table' && sel.id === P.state.editingTableId) return;
        const b = P.getObjectBounds(sel);
        ctx.save();
        if (sel.type === 'text' && sel.rotation) {
          ctx.translate(b.x, b.y);
          ctx.rotate((sel.rotation * Math.PI) / 180);
          ctx.translate(-b.x, -b.y);
        }
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2 / P.state.zoom;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        if (P.state.selectedIds.length === 1) {
          const hs = 6 / P.state.zoom;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0078d7';
          ctx.lineWidth = 1.5 / P.state.zoom;
          [
            [b.x, b.y],
            [b.x + b.w, b.y],
            [b.x, b.y + b.h],
            [b.x + b.w, b.y + b.h]
          ].forEach(([cx, cy]) => {
            ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
            ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
          });
        }
        ctx.restore();
      });
    }

    if (P.state.isMarqueeSelecting && P.state.selectionBox) {
      const sb = P.state.selectionBox;
      const sx = Math.min(sb.x1, sb.x2);
      const sy = Math.min(sb.y1, sb.y2);
      const sw = Math.abs(sb.x2 - sb.x1);
      const sh = Math.abs(sb.y2 - sb.y1);

      ctx.save();
      ctx.fillStyle = 'rgba(99, 132, 255, 0.08)';
      ctx.strokeStyle = 'rgba(99, 132, 255, 0.65)';
      ctx.lineWidth = 1.2 / P.state.zoom;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.restore();
    }

    ctx.restore();

    // Resaltado dinámico de las guías alineadas al arrastrar
    ctx.save();
    ctx.setTransform(P.dpr, 0, 0, P.dpr, 0, 0);
    if (typeof P.drawActiveGuides === 'function') {
      P.drawActiveGuides(ctx, w, h);
    }
    ctx.restore();

    P.syncFormulaOverlay();
    if (typeof P.syncInlineTextPosition === 'function') {
      P.syncInlineTextPosition();
    }
    if (typeof P.syncInlineTablePosition === 'function') {
      P.syncInlineTablePosition();
    }
  };

  P.hitTest = function (wx, wy) {
    for (let i = P.state.objects.length - 1; i >= 0; i--) {
      const obj = P.state.objects[i];
      if (obj.type === 'formula') continue;
      if (obj.type === 'table' && obj.id === P.state.editingTableId) continue;
      const b = P.getObjectBounds(obj);
      const pad = 6;
      let tx = wx;
      let ty = wy;
      if (obj.type === 'text' && obj.rotation) {
        const rad = -(obj.rotation * Math.PI) / 180;
        const dx = wx - obj.x;
        const dy = wy - obj.y;
        tx = obj.x + dx * Math.cos(rad) - dy * Math.sin(rad);
        ty = obj.y + dx * Math.sin(rad) + dy * Math.cos(rad);
      }
      if (tx >= b.x - pad && tx <= b.x + b.w + pad && ty >= b.y - pad && ty <= b.y + b.h + pad) {
        return obj;
      }
    }
    return null;
  };

  P.applyZoomAt = function (factor, sx, sy) {
    const nextZoom = Math.min(5, Math.max(0.1, P.state.zoom * factor));
    const worldBefore = P.screenToWorld(sx, sy);
    P.state.zoom = nextZoom;
    P.state.panX = sx - worldBefore.x * P.state.zoom;
    P.state.panY = sy - worldBefore.y * P.state.zoom;
    document.getElementById('btn-zoom-reset').textContent = Math.round(P.state.zoom * 100) + '%';
    P.render();
  };
})(window.Pizarra);