(function (P) {
  'use strict';

  P.SHAPE_CATEGORIES = [
    {
      title: 'POLÍGONOS BÁSICOS',
      items: [
        { id: 'rect', name: 'Rectángulo', svg: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
        { id: 'triangle', name: 'Triángulo', svg: '<polygon points="12,4 20,19 4,19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'right_triangle', name: 'Triángulo rectángulo', svg: '<polygon points="5,4 5,19 20,19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'right_trapezoid', name: 'Trapecio rectángulo', svg: '<polygon points="5,4 16,4 20,19 5,19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'trapezoid', name: 'Trapecio', svg: '<polygon points="7,4 17,4 20,19 4,19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'parallelogram', name: 'Paralelogramo', svg: '<polygon points="8,4 20,4 16,19 4,19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'diamond', name: 'Rombo', svg: '<polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' }
      ]
    },
    {
      title: 'POLÍGONOS REGULARES',
      items: [
        { id: 'pentagon', name: 'Pentágono', svg: '<polygon points="12,3 21,10 17.5,20 6.5,20 3,10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'hexagon', name: 'Hexágono', svg: '<polygon points="7,4 17,4 21,12 17,20 7,20 3,12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'octagon', name: 'Octágono', svg: '<polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'star', name: 'Estrella', svg: '<polygon points="12,3 14.8,9 21,9.7 16.3,14 17.6,20.5 12,17.2 6.4,20.5 7.7,14 3,9.7 9.2,9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' }
      ]
    },
    {
      title: 'FORMAS REDONDEADAS',
      items: [
        { id: 'ellipse', name: 'Círculo / Elipse', svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
        { id: 'rounded_rect', name: 'Rectángulo redondeado', svg: '<rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
        { id: 'semicircle', name: 'Semicírculo', svg: '<path d="M3,17 A9,9 0 0,1 21,17 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
        { id: 'quarter_circle', name: 'Cuarto de círculo', svg: '<path d="M5,20 L5,4 A16,16 0 0,1 21,20 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' }
      ]
    },
    {
      title: 'SÓLIDOS 3D',
      items: [
        { id: 'cube', name: 'Cubo', svg: '<path d="M4,8 L16,8 L16,20 L4,20 Z M4,8 L9,4 L21,4 L16,8 M21,4 L21,16 L16,20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' },
        { id: 'cube_wire', name: 'Cubo transparente', svg: '<path d="M4,8 L16,8 L16,20 L4,20 Z M4,8 L9,4 L21,4 L16,8 M21,4 L21,16 L16,20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9,4 L9,16 L4,20 M9,16 L21,16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2,2"/>' },
        { id: 'cylinder', name: 'Cilindro', svg: '<ellipse cx="12" cy="6.5" rx="7.5" ry="2.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5,6.5 L4.5,17.5 A7.5,2.8 0 0,0 19.5,17.5 L19.5,6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5,17.5 A7.5,2.8 0 0,1 19.5,17.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,2"/>' },
        { id: 'parallelepiped', name: 'Prisma oblicuo', svg: '<path d="M7,8 L19,8 L17,20 L5,20 Z M7,8 L11,4 L22,4 L19,8 M22,4 L20,16 L17,20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' },
        { id: 'pyramid_square', name: 'Pirámide cuadrangular', svg: '<path d="M12,3 L4,18 L15,20 L20,15 Z M12,3 L15,20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4,18 L9,14 L20,15 M12,3 L9,14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,2"/>' },
        { id: 'cone', name: 'Cono', svg: '<path d="M12,3 L4.5,17.5 A7.5,2.8 0 0,0 19.5,17.5 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5,17.5 A7.5,2.8 0 0,1 19.5,17.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,2"/>' },
        { id: 'sphere', name: 'Esfera', svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5,12 A8.5,3.2 0 0,0 20.5,12" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3.5,12 A8.5,3.2 0 0,1 20.5,12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,2"/>' },
        { id: 'tetrahedron', name: 'Tetraedro', svg: '<path d="M12,3 L4,18 L16,20 L20,14 Z M12,3 L16,20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4,18 L20,14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,2"/>' },
        { id: 'prism_tri', name: 'Prisma triangular', svg: '<path d="M4,8 L16,11 L16,20 L4,17 Z M4,8 L19,4 L16,11 M19,4 L19,13 L16,20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4,17 L19,13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2,2"/>' },
        { id: 'pyramid_hex', name: 'Pirámide hexagonal', svg: '<path d="M12,3 L4,16 L8,20 L16,20 L20,16 Z M12,3 L8,20 M12,3 L16,20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M4,16 L8,13 L16,13 L20,16 M12,3 L8,13 M12,3 L16,13" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2,2"/>' },
        { id: 'prism_hex', name: 'Prisma hexagonal', svg: '<path d="M8,4 L16,4 L20,7 L16,10 L8,10 L4,7 Z M4,7 L4,17 L8,20 L16,20 L20,17 L20,7 M8,10 L8,20 M16,10 L16,20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M4,17 L8,14 L16,14 L20,17 M8,4 L8,14 M16,4 L16,14" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2,2"/>' },
        { id: 'octahedron', name: 'Octaedro', svg: '<path d="M12,3 L4,12 L12,21 L20,12 Z M4,12 L14,14 L20,12 M12,3 L14,14 L12,21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M4,12 L10,10 L20,12 M12,3 L10,10 L12,21" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2,2"/>' },
        { id: 'frustum_pyramid', name: 'Tronco de pirámide', svg: '<path d="M8,5 L16,5 L19,19 L5,19 Z M8,5 L10,3 L17,3 L16,5 M17,3 L20,16 L19,19" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10,3 L7,16 L5,19 M7,16 L20,16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2,2"/>' },
        { id: 'frustum_cone', name: 'Tronco de cono', svg: '<ellipse cx="12" cy="5.5" rx="4.5" ry="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.5,5.5 L4,18 A8,2.6 0 0,0 20,18 L16.5,5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4,18 A8,2.6 0 0,1 20,18" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2,2"/>' }
      ]
    },
    {
      title: 'CURVAS',
      items: [
        { id: 'curve_sine', name: 'Onda senoidal', svg: '<path d="M3,12 C6,22 9,22 12,12 C15,2 18,2 21,12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' },
        { id: 'curve_bell', name: 'Campana', svg: '<path d="M3,19 C7,19 9,5 12,5 C15,5 17,19 21,19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' },
        { id: 'curve_s', name: 'Curva S', svg: '<path d="M4,20 C7,12 17,12 20,4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' },
        { id: 'curve_parabola', name: 'Parábola', svg: '<path d="M4,5 Q12,26 20,5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' }
      ]
    }
  ];

  function drawPoly(ctx, pts, fill) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    if (fill) ctx.fill();
    ctx.stroke();
  }

  function regularPoly(x, y, w, h, sides, startAngle = -Math.PI / 2) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = startAngle + (i * 2 * Math.PI) / sides;
      pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    return pts;
  }

  function dashedLine(ctx, x1, y1, x2, y2) {
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  P.drawShape = function (obj, ctx) {
    const x = Math.min(obj.x1, obj.x2);
    const y = Math.min(obj.y1, obj.y2);
    const w = Math.max(2, Math.abs(obj.x2 - obj.x1));
    const h = Math.max(2, Math.abs(obj.y2 - obj.y1));
    const hasFill = obj.fillColor && obj.fillColor !== 'transparent';
    const kind = obj.shapeType || obj.type;

    switch (kind) {
      // ===== POLÍGONOS BÁSICOS =====
      case 'rect':
        if (hasFill) ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        break;

      case 'triangle':
        drawPoly(ctx, [[x + w / 2, y], [x + w, y + h], [x, y + h]], hasFill);
        break;

      case 'right_triangle':
        drawPoly(ctx, [[x, y], [x + w, y + h], [x, y + h]], hasFill);
        break;

      case 'right_trapezoid':
        drawPoly(ctx, [[x, y], [x + w * 0.72, y], [x + w, y + h], [x, y + h]], hasFill);
        break;

      case 'trapezoid':
        drawPoly(ctx, [[x + w * 0.2, y], [x + w * 0.8, y], [x + w, y + h], [x, y + h]], hasFill);
        break;

      case 'parallelogram':
        drawPoly(ctx, [[x + w * 0.22, y], [x + w, y], [x + w * 0.78, y + h], [x, y + h]], hasFill);
        break;

      case 'diamond':
        drawPoly(ctx, [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]], hasFill);
        break;

      // ===== POLÍGONOS REGULARES =====
      case 'pentagon':
        drawPoly(ctx, regularPoly(x, y, w, h, 5), hasFill);
        break;

      case 'hexagon':
        drawPoly(ctx, regularPoly(x, y, w, h, 6, 0), hasFill);
        break;

      case 'octagon':
        drawPoly(ctx, regularPoly(x, y, w, h, 8, Math.PI / 8), hasFill);
        break;

      case 'star': {
        const cx = x + w / 2, cy = y + h / 2;
        const rx = w / 2, ry = h / 2;
        const pts = [];
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 1 : 0.42;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          pts.push([cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a)]);
        }
        drawPoly(ctx, pts, hasFill);
        break;
      }

      // ===== FORMAS REDONDEADAS =====
      case 'ellipse':
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        if (hasFill) ctx.fill();
        ctx.stroke();
        break;

      case 'rounded_rect': {
        const r = Math.min(w, h) * 0.22;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        if (hasFill) ctx.fill();
        ctx.stroke();
        break;
      }

      case 'semicircle':
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h, w / 2, h, 0, Math.PI, 0, false);
        ctx.closePath();
        if (hasFill) ctx.fill();
        ctx.stroke();
        break;

      case 'quarter_circle':
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x, y);
        ctx.ellipse(x, y + h, w, h, 0, -Math.PI / 2, 0, false);
        ctx.closePath();
        if (hasFill) ctx.fill();
        ctx.stroke();
        break;

      // ===== SÓLIDOS 3D =====
      case 'cube':
      case 'cube_wire': {
        const dx = w * 0.25, dy = h * 0.22;
        const fw = w - dx, fh = h - dy;
        const fx = x, fy = y + dy;
        if (hasFill) {
          ctx.fillRect(fx, fy, fw, fh);
          drawPoly(ctx, [[fx, fy], [fx + dx, y], [x + w, y], [fx + fw, fy]], true);
          drawPoly(ctx, [[fx + fw, fy], [x + w, y], [x + w, y + fh], [fx + fw, y + h]], true);
        }
        ctx.strokeRect(fx, fy, fw, fh);
        ctx.beginPath();
        ctx.moveTo(fx, fy); ctx.lineTo(fx + dx, y); ctx.lineTo(x + w, y); ctx.lineTo(fx + fw, fy);
        ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + fh); ctx.lineTo(fx + fw, y + h);
        ctx.stroke();
        if (kind === 'cube_wire') {
          dashedLine(ctx, fx + dx, y, fx + dx, y + fh);
          dashedLine(ctx, fx + dx, y + fh, fx, y + h);
          dashedLine(ctx, fx + dx, y + fh, x + w, y + fh);
        }
        break;
      }

      case 'cylinder': {
        const ry = Math.min(h * 0.16, w * 0.25);
        const cx = x + w / 2;
        if (hasFill) {
          ctx.beginPath();
          ctx.ellipse(cx, y + ry, w / 2, ry, 0, Math.PI, 0, false);
          ctx.lineTo(x + w, y + h - ry);
          ctx.ellipse(cx, y + h - ry, w / 2, ry, 0, 0, Math.PI, false);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath();
        ctx.ellipse(cx, y + ry, w / 2, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y + ry); ctx.lineTo(x, y + h - ry);
        ctx.moveTo(x + w, y + ry); ctx.lineTo(x + w, y + h - ry);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, y + h - ry, w / 2, ry, 0, 0, Math.PI, false);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(cx, y + h - ry, w / 2, ry, 0, Math.PI, Math.PI * 2, false);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'parallelepiped': {
        const sx = w * 0.14, dx = w * 0.22, dy = h * 0.2;
        const A = [x + sx, y + dy], B = [x + w - dx, y + dy], C = [x + w - dx - sx, y + h], D = [x, y + h];
        const E = [A[0] + dx, y], F = [B[0] + dx, y], G = [C[0] + dx, y + h - dy];
        drawPoly(ctx, [A, B, C, D], hasFill);
        drawPoly(ctx, [A, E, F, B], hasFill);
        drawPoly(ctx, [B, F, G, C], hasFill);
        break;
      }

      case 'pyramid_square': {
        const top = [x + w * 0.5, y];
        const fl = [x, y + h * 0.85], fr = [x + w * 0.72, y + h], br = [x + w, y + h * 0.75], bl = [x + w * 0.28, y + h * 0.65];
        drawPoly(ctx, [top, fl, fr, br], hasFill);
        ctx.beginPath();
        ctx.moveTo(top[0], top[1]); ctx.lineTo(fr[0], fr[1]);
        ctx.stroke();
        dashedLine(ctx, fl[0], fl[1], bl[0], bl[1]);
        dashedLine(ctx, bl[0], bl[1], br[0], br[1]);
        dashedLine(ctx, top[0], top[1], bl[0], bl[1]);
        break;
      }

      case 'cone': {
        const ry = Math.min(h * 0.16, w * 0.25);
        const cx = x + w / 2, by = y + h - ry;
        if (hasFill) {
          ctx.beginPath();
          ctx.moveTo(cx, y);
          ctx.lineTo(x + w, by);
          ctx.ellipse(cx, by, w / 2, ry, 0, 0, Math.PI, false);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath();
        ctx.moveTo(cx, y); ctx.lineTo(x, by);
        ctx.moveTo(cx, y); ctx.lineTo(x + w, by);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, by, w / 2, ry, 0, 0, Math.PI, false);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(cx, by, w / 2, ry, 0, Math.PI, Math.PI * 2, false);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'sphere': {
        const cx = x + w / 2, cy = y + h / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
        if (hasFill) ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, cy, w / 2, h * 0.18, 0, 0, Math.PI, false);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(cx, cy, w / 2, h * 0.18, 0, Math.PI, Math.PI * 2, false);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case 'tetrahedron': {
        const top = [x + w * 0.5, y];
        const l = [x, y + h * 0.84], f = [x + w * 0.72, y + h], r = [x + w, y + h * 0.7];
        drawPoly(ctx, [top, l, f, r], hasFill);
        ctx.beginPath();
        ctx.moveTo(top[0], top[1]); ctx.lineTo(f[0], f[1]);
        ctx.stroke();
        dashedLine(ctx, l[0], l[1], r[0], r[1]);
        break;
      }

      case 'prism_tri': {
        const A = [x, y + h * 0.28], B = [x + w * 0.72, y + h * 0.45], C = [x + w, y];
        const A2 = [x, y + h * 0.82], B2 = [x + w * 0.72, y + h], C2 = [x + w, y + h * 0.55];
        drawPoly(ctx, [A, B, B2, A2], hasFill);
        drawPoly(ctx, [A, C, B], hasFill);
        drawPoly(ctx, [B, C, C2, B2], hasFill);
        dashedLine(ctx, A2[0], A2[1], C2[0], C2[1]);
        break;
      }

      case 'pyramid_hex': {
        const top = [x + w / 2, y];
        const cy = y + h * 0.82, ry = h * 0.18;
        const pts = [];
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          pts.push([x + w / 2 + (w / 2) * Math.cos(a), cy + ry * Math.sin(a)]);
        }
        drawPoly(ctx, [top, pts[3], pts[2], pts[1], pts[0]], hasFill);
        ctx.beginPath();
        ctx.moveTo(top[0], top[1]); ctx.lineTo(pts[2][0], pts[2][1]);
        ctx.moveTo(top[0], top[1]); ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.stroke();
        dashedLine(ctx, pts[3][0], pts[3][1], pts[4][0], pts[4][1]);
        dashedLine(ctx, pts[4][0], pts[4][1], pts[5][0], pts[5][1]);
        dashedLine(ctx, pts[5][0], pts[5][1], pts[0][0], pts[0][1]);
        dashedLine(ctx, top[0], top[1], pts[4][0], pts[4][1]);
        dashedLine(ctx, top[0], top[1], pts[5][0], pts[5][1]);
        break;
      }

      case 'prism_hex': {
        const ry = h * 0.14;
        const topPts = [], botPts = [];
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = x + w / 2 + (w / 2) * Math.cos(a);
          topPts.push([px, y + ry + ry * Math.sin(a)]);
          botPts.push([px, y + h - ry + ry * Math.sin(a)]);
        }
        drawPoly(ctx, topPts, hasFill);
        drawPoly(ctx, [topPts[3], topPts[2], botPts[2], botPts[3]], hasFill);
        drawPoly(ctx, [topPts[2], topPts[1], botPts[1], botPts[2]], hasFill);
        drawPoly(ctx, [topPts[1], topPts[0], botPts[0], botPts[1]], hasFill);
        dashedLine(ctx, botPts[3][0], botPts[3][1], botPts[4][0], botPts[4][1]);
        dashedLine(ctx, botPts[4][0], botPts[4][1], botPts[5][0], botPts[5][1]);
        dashedLine(ctx, botPts[5][0], botPts[5][1], botPts[0][0], botPts[0][1]);
        dashedLine(ctx, topPts[4][0], topPts[4][1], botPts[4][0], botPts[4][1]);
        dashedLine(ctx, topPts[5][0], topPts[5][1], botPts[5][0], botPts[5][1]);
        break;
      }

      case 'octahedron': {
        const T = [x + w / 2, y], B = [x + w / 2, y + h];
        const L = [x, y + h / 2], R = [x + w, y + h / 2];
        const F = [x + w * 0.58, y + h * 0.58], BK = [x + w * 0.42, y + h * 0.42];
        drawPoly(ctx, [T, L, B, R], hasFill);
        ctx.beginPath();
        ctx.moveTo(L[0], L[1]); ctx.lineTo(F[0], F[1]); ctx.lineTo(R[0], R[1]);
        ctx.moveTo(T[0], T[1]); ctx.lineTo(F[0], F[1]); ctx.lineTo(B[0], B[1]);
        ctx.stroke();
        dashedLine(ctx, L[0], L[1], BK[0], BK[1]);
        dashedLine(ctx, BK[0], BK[1], R[0], R[1]);
        dashedLine(ctx, T[0], T[1], BK[0], BK[1]);
        dashedLine(ctx, BK[0], BK[1], B[0], B[1]);
        break;
      }

      case 'frustum_pyramid': {
        const tFL = [x + w * 0.24, y + h * 0.14], tFR = [x + w * 0.68, y + h * 0.14];
        const tBR = [x + w * 0.78, y], tBL = [x + w * 0.34, y];
        const bFL = [x, y + h], bFR = [x + w * 0.8, y + h];
        const bBR = [x + w, y + h * 0.82], bBL = [x + w * 0.2, y + h * 0.82];
        drawPoly(ctx, [tFL, tFR, bFR, bFL], hasFill);
        drawPoly(ctx, [tFL, tBL, tBR, tFR], hasFill);
        drawPoly(ctx, [tFR, tBR, bBR, bFR], hasFill);
        dashedLine(ctx, tBL[0], tBL[1], bBL[0], bBL[1]);
        dashedLine(ctx, bFL[0], bFL[1], bBL[0], bBL[1]);
        dashedLine(ctx, bBL[0], bBL[1], bBR[0], bBR[1]);
        break;
      }

      case 'frustum_cone': {
        const cx = x + w / 2;
        const rTop = w * 0.26, ryTop = Math.min(h * 0.1, rTop * 0.4);
        const rBot = w / 2, ryBot = Math.min(h * 0.14, rBot * 0.35);
        const yTop = y + ryTop, yBot = y + h - ryBot;
        if (hasFill) {
          ctx.beginPath();
          ctx.ellipse(cx, yTop, rTop, ryTop, 0, Math.PI, 0, false);
          ctx.lineTo(cx + rBot, yBot);
          ctx.ellipse(cx, yBot, rBot, ryBot, 0, 0, Math.PI, false);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath();
        ctx.ellipse(cx, yTop, rTop, ryTop, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - rTop, yTop); ctx.lineTo(cx - rBot, yBot);
        ctx.moveTo(cx + rTop, yTop); ctx.lineTo(cx + rBot, yBot);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, yBot, rBot, ryBot, 0, 0, Math.PI, false);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(cx, yBot, rBot, ryBot, 0, Math.PI, Math.PI * 2, false);
        ctx.stroke();
        ctx.restore();
        break;
      }

      // ===== CURVAS =====
      case 'curve_sine':
        ctx.beginPath();
        ctx.moveTo(x, y + h / 2);
        ctx.bezierCurveTo(x + w * 0.18, y + h * 1.15, x + w * 0.32, y + h * 1.15, x + w * 0.5, y + h / 2);
        ctx.bezierCurveTo(x + w * 0.68, y - h * 0.15, x + w * 0.82, y - h * 0.15, x + w, y + h / 2);
        ctx.stroke();
        break;

      case 'curve_bell':
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.bezierCurveTo(x + w * 0.28, y + h, x + w * 0.34, y, x + w * 0.5, y);
        ctx.bezierCurveTo(x + w * 0.66, y, x + w * 0.72, y + h, x + w, y + h);
        ctx.stroke();
        break;

      case 'curve_s':
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.bezierCurveTo(x + w * 0.15, y + h * 0.45, x + w * 0.85, y + h * 0.55, x + w, y);
        ctx.stroke();
        break;

      case 'curve_parabola':
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + w / 2, y + h * 2, x + w, y);
        ctx.stroke();
        break;
    }
  };

  P.initShapesPalette = function () {
    const popover = document.getElementById('shapes-popover');
    const triggerBtn = document.getElementById('btn-shapes-menu');
    const iconContainer = document.getElementById('active-shape-icon');
    if (!popover || !triggerBtn) return;

    popover.innerHTML = '';

    P.SHAPE_CATEGORIES.forEach(cat => {
      const section = document.createElement('div');
      section.className = 'mb-3 last:mb-0';

      const title = document.createElement('div');
      title.className = 'text-[10px] font-semibold text-slate-500 tracking-wider uppercase mb-1.5 px-1';
      title.textContent = cat.title;
      section.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'grid grid-cols-4 gap-1';

      cat.items.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = item.name;
        btn.dataset.shape = item.id;
        btn.className = 'shape-item-btn w-10 h-10 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent transition';
        btn.innerHTML = `<svg class="w-6 h-6" viewBox="0 0 24 24">${item.svg}</svg>`;

        if (item.id === P.state.shapeType) {
          btn.classList.add('bg-[#e6f2fb]', 'text-[#0078d7]', 'border-[#93c5fd]');
        }

        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          P.state.shapeType = item.id;
          popover.querySelectorAll('.shape-item-btn').forEach(b => {
            b.classList.remove('bg-[#e6f2fb]', 'text-[#0078d7]', 'border-[#93c5fd]');
          });
          btn.classList.add('bg-[#e6f2fb]', 'text-[#0078d7]', 'border-[#93c5fd]');
          if (iconContainer) {
            iconContainer.innerHTML = `<svg class="w-5 h-5" viewBox="0 0 24 24">${item.svg}</svg>`;
          }
          popover.classList.add('hidden');
          P.setTool('shape');
        });

        grid.appendChild(btn);
      });

      section.appendChild(grid);
      popover.appendChild(section);
    });

    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = popover.classList.contains('hidden');
      popover.classList.toggle('hidden', !wasHidden);
      P.setTool('shape');
    });

    popover.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', () => popover.classList.add('hidden'));
  };
})(window.Pizarra);