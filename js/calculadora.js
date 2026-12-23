(function (P) {
  'use strict';

  // Convierte un número decimal a fracción exacta (ej. 1.8 -> 9/5)
  function decimalAFraccion(valor, tolerancia = 1e-9, maxDen = 10000) {
    if (!isFinite(valor)) return null;
    if (Math.abs(valor - Math.round(valor)) < tolerancia) {
      return { num: Math.round(valor), den: 1 };
    }

    const signo = valor < 0 ? -1 : 1;
    const x = Math.abs(valor);

    let h1 = 1, h2 = 0;
    let k1 = 0, k2 = 1;
    let b = x;

    for (let i = 0; i < 20; i++) {
      const a = Math.floor(b);
      const auxH = a * h1 + h2;
      const auxK = a * k1 + k2;
      h2 = h1; h1 = auxH;
      k2 = k1; k1 = auxK;

      if (k1 > maxDen) return null;
      if (Math.abs(x - h1 / k1) < tolerancia) {
        return { num: signo * h1, den: k1 };
      }
      const frac = b - a;
      if (frac < tolerancia) break;
      b = 1 / frac;
    }

    return null;
  }

  // Extrae un argumento LaTeX: acepta {bloque con llaves} o un solo carácter (ej. \frac95)
  function extraerArgumento(str, inicio) {
    let pos = inicio;
    while (pos < str.length && str[pos] === ' ') pos++;
    if (pos >= str.length) return null;

    if (str[pos] === '{') {
      let nivel = 0;
      for (let i = pos; i < str.length; i++) {
        if (str[i] === '{') nivel++;
        else if (str[i] === '}') {
          nivel--;
          if (nivel === 0) {
            return { contenido: str.slice(pos + 1, i), fin: i + 1 };
          }
        }
      }
      return null;
    }

    return { contenido: str[pos], fin: pos + 1 };
  }

  // Reemplaza \frac{a}{b}, \dfrac{a}{b}, \tfrac{a}{b} o \frac95 por ((a)/(b))
  function convertirFracciones(expr) {
    expr = expr.replace(/\\[dt]frac/g, '\\frac');
    let idx;
    while ((idx = expr.indexOf('\\frac')) !== -1) {
      const num = extraerArgumento(expr, idx + 5);
      if (!num) break;
      const den = extraerArgumento(expr, num.fin);
      if (!den) break;
      const reemplazo = `((${num.contenido})/(${den.contenido}))`;
      expr = expr.slice(0, idx) + reemplazo + expr.slice(den.fin);
    }
    return expr;
  }

  // Reemplaza \sqrt[n]{x} y \sqrt{x}
  function convertirRaices(expr) {
    let idx;
    while ((idx = expr.indexOf('\\sqrt')) !== -1) {
      let pos = idx + 5;
      let indice = null;

      while (pos < expr.length && expr[pos] === ' ') pos++;
      if (expr[pos] === '[') {
        const cierre = expr.indexOf(']', pos);
        if (cierre !== -1) {
          indice = expr.slice(pos + 1, cierre);
          pos = cierre + 1;
        }
      }

      const rad = extraerArgumento(expr, pos);
      if (!rad) break;

      const reemplazo = indice
        ? `Math.pow((${rad.contenido}), 1/(${indice}))`
        : `Math.sqrt(${rad.contenido})`;
      expr = expr.slice(0, idx) + reemplazo + expr.slice(rad.fin);
    }
    return expr;
  }

  // Convierte LaTeX de MathLive a una expresión matemática de JavaScript
  function latexAJS(latex) {
    let s = (latex || '').trim();
    if (!s) return '';

    s = s
      .replace(/\\left/g, '')
      .replace(/\\right/g, '')
      .replace(/\\,/g, '')
      .replace(/\\;/g, '')
      .replace(/\\:/g, '')
      .replace(/\\!/g, '')
      .replace(/\\ /g, '')
      .replace(/\\cdot/g, '*')
      .replace(/\\times/g, '*')
      .replace(/\\div/g, '/')
      .replace(/\\pi/g, '(Math.PI)')
      .replace(/\\sin/g, 'Math.sin')
      .replace(/\\cos/g, 'Math.cos')
      .replace(/\\tan/g, 'Math.tan')
      .replace(/\\ln/g, 'Math.log')
      .replace(/\\log/g, 'Math.log10');

    s = convertirFracciones(s);
    s = convertirRaices(s);

    // Convertir potencias ^{...} y ^2
    let idx;
    while ((idx = s.indexOf('^{')) !== -1) {
      const exp = extraerArgumento(s, idx + 1);
      if (!exp) break;
      s = s.slice(0, idx) + `**(${exp.contenido})` + s.slice(exp.fin);
    }
    s = s.replace(/\^([0-9a-zA-Z.]+)/g, '**($1)');

    // Quitar llaves sueltas y convertir coma decimal a punto
    s = s.replace(/\{/g, '(').replace(/\}/g, ')');
    s = s.replace(/(\d),(\d)/g, '$1.$2');

    // Multiplicación implícita: 2(3) -> 2*(3), )( -> )*(
    s = s.replace(/(\d)\s*\(/g, '$1*(');
    s = s.replace(/\)\s*\(/g, ')*(');
    s = s.replace(/\)\s*(\d)/g, ')*$1');

    return s;
  }

  // Formatea el resultado según el modo elegido (fraction o decimal)
  function formatearResultado(valor, modo) {
    if (typeof valor !== 'number' || !isFinite(valor) || isNaN(valor)) {
      return null;
    }

    if (Math.abs(valor) < 1e-12) valor = 0;

    if (modo === 'fraction') {
      const frac = decimalAFraccion(valor);
      if (frac) {
        if (frac.den === 1) return String(frac.num);
        const signo = frac.num < 0 ? '-' : '';
        return `${signo}\\frac{${Math.abs(frac.num)}}{${frac.den}}`;
      }
    }

    const redondeado = Number(valor.toFixed(6));
    return String(redondeado);
  }

  // Función principal que evalúa una fórmula LaTeX
  P.evaluarLatex = function (latexCompleto, modo = P.state.calcMode) {
    const parteIzquierda = (latexCompleto || '').split('=')[0].trim();
    if (!parteIzquierda) return null;

    const exprJS = latexAJS(parteIzquierda);
    if (!exprJS) return null;

    try {
      const resultado = Function('"use strict"; return (' + exprJS + ');')();
      const textoResultado = formatearResultado(resultado, modo);
      if (textoResultado === null) return null;

      return {
        izquierda: parteIzquierda,
        resultado: textoResultado,
        completo: `${parteIzquierda}=${textoResultado}`
      };
    } catch {
      return null;
    }
  };
})(window.Pizarra);