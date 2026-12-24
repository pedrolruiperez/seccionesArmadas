// ===================================================================
// Dibujo a escala de la seccion
// ===================================================================
const COLOR_ALMA = "#021d6d";
const COLOR_ALA = "#720a61";
const COLOR_PLAST = "#bc0b0b";
const COLOR_COTA = "#222";
const LETRA = "px system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

function linea(ctx, x1, y1, x2, y2, color, grosor = 1, trazos = []) {
   ctx.beginPath();
   ctx.strokeStyle = color; ctx.lineWidth = grosor; ctx.setLineDash(trazos);
   ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
   ctx.setLineDash([]);
}

// Rotulo con subindice opcional, centrado en (x, y) sobre fondo blanco
function rotulo(ctx, x, y, txt, sub, valor, color = COLOR_COTA) {
   const f1 = 12 + LETRA, f2 = 9 + LETRA;
   ctx.textBaseline = "middle"; ctx.textAlign = "left";
   ctx.font = f1; const a = ctx.measureText(txt).width, c = ctx.measureText(valor).width;
   ctx.font = f2; const b = sub ? ctx.measureText(sub).width : 0;
   let x0 = x - (a + b + c) / 2;
   ctx.fillStyle = "#fff"; ctx.fillRect(x0 - 3, y - 8, a + b + c + 6, 16);
   ctx.fillStyle = color;
   ctx.font = f1; ctx.fillText(txt, x0, y); x0 += a;
   if (sub) { ctx.font = f2; ctx.fillText(sub, x0, y + 4); x0 += b; }
   ctx.font = f1; ctx.fillText(valor, x0, y);
}

// Extremo de cota: linea de referencia fina y trazo a 45 grados
function tick(ctx, x, y, vertical, color) {
   if (vertical) linea(ctx, x - 6, y, x + 6, y, color, 0.6); else linea(ctx, x, y - 6, x, y + 6, color, 0.6);
   linea(ctx, x - 4.5, y + 4.5, x + 4.5, y - 4.5, color, 1.8);
}

function cotaV(ctx, x, y1, y2, txt, sub, valor, color) {
   linea(ctx, x, y1, x, y2, color || COLOR_COTA);
   for (const y of [y1, y2]) tick(ctx, x, y, true, color || COLOR_COTA);
   rotulo(ctx, x, (y1 + y2) / 2, txt, sub, valor, color);
}

function cotaH(ctx, x1, x2, y, valor, yTxt) {
   linea(ctx, x1, y, x2, y, COLOR_COTA);
   for (const x of [x1, x2]) tick(ctx, x, y, false, COLOR_COTA);
   rotulo(ctx, (x1 + x2) / 2, yTxt === undefined ? y : yTxt, "", "", valor);
}

function dibujaSeccion(canvas, s, luz, dosAlmas) {
   const W = canvas.clientWidth, Hc = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
   if (!W || !Hc) return;
   canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hc * dpr);
   const ctx = canvas.getContext("2d");
   ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
   ctx.clearRect(0, 0, W, Hc);
   if (!s) return;

   const mI = 95, mD = 185, mS = 26, mF = 34;                        // margenes para cotas (px)
   const e = Math.min((W - mI - mD) / s.B, (Hc - mS - mF) / s.H);    // escala px/mm
   const ox = mI + (W - mI - mD) / 2, oy = mS + (Hc - mS - mF - s.H * e) / 2;
   const X = x => ox + x * e, Y = y => oy + y * e;
   const izq = X(-s.B / 2), der = X(s.B / 2), arr = Y(0), aba = Y(s.H);

   // Piezas
   for (const p of s.piezas) {
      const col = p.zona === "alma" ? COLOR_ALMA : COLOR_ALA;
      ctx.beginPath();
      p.pts.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)));
      ctx.closePath();
      ctx.fillStyle = col + "60"; ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.lineJoin = "round"; ctx.stroke();
   }

   // Ejes, centro de gravedad y fibra neutra plastica
   const yg = Y(s.zs * 10), yp = Y(s.zpl * 10);
   linea(ctx, izq - 22, yp, der + 135, yp, COLOR_PLAST, 1.3, [2, 3]);
   linea(ctx, izq - 22, yg, der + 40, yg, "#000", 1, [8, 4]);
   linea(ctx, ox, arr - 14, ox, aba + 8, "#000", 1, [8, 4]);
   ctx.fillStyle = "#000"; ctx.font = "italic 13" + LETRA; ctx.textAlign = "center"; ctx.textBaseline = "middle";
   ctx.fillText("y", izq - 30, yg); ctx.fillText("z", ox, arr - 19);
   ctx.beginPath(); ctx.arc(ox, yg, 4.5, 0, 2 * Math.PI); ctx.fill();

   // Cotas
   const g = "#bbb";
   linea(ctx, izq - 60, arr, X(0), arr, g, 0.7, [3, 3]); linea(ctx, izq - 60, aba, X(0), aba, g, 0.7, [3, 3]);
   linea(ctx, X(0), arr, der + 135, arr, g, 0.7, [3, 3]); linea(ctx, X(0), aba, der + 50, aba, g, 0.7, [3, 3]);
   cotaV(ctx, izq - 56, arr, aba, "", "", fmtMm(s.H));
   cotaV(ctx, der + 40, arr, yg, "z", "s", " = " + s.zs.toFixed(2));
   cotaV(ctx, der + 40, yg, aba, "z", "i", " = " + s.zi.toFixed(2));
   cotaV(ctx, der + 126, arr, yp, "z", "pl", " = " + s.zpl.toFixed(2), COLOR_PLAST);
   cotaH(ctx, izq, der, aba + 20, fmtMm(s.B));

   if (dosAlmas && luz > 0) {
      const f = (s.zs * 10 - s.yAlma) / s.hAlma > 0.5 ? 0.22 : 0.78; // lejos del centro de gravedad
      const yl = Y(s.yAlma + s.hAlma * f), x1 = X(-luz / 2), x2 = X(luz / 2);
      const yb = f < 0.5 ? Y(s.yAlma) : Y(s.yAlma + s.hAlma);
      linea(ctx, x1, yb, x1, yl, "#888", 0.8, [3, 3]); linea(ctx, x2, yb, x2, yl, "#888", 0.8, [3, 3]);
      cotaH(ctx, x1, x2, yl, fmtMm(luz), x2 - x1 < 46 ? yl + 13 : yl);
   }
}

function fmtMm(v) { return String(Math.round(v * 100) / 100); }
