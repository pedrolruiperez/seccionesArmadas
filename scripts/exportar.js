// ===================================================================
// Exportacion de la seccion a DXF (formato R12, el que abren todas las versiones de AutoCAD), a escala 1:1 y en cm (1 unidad = 1 cm).
// Los textos llevan las mismas unidades que la app: datos en mm; caracteristicas en mm y cm
// Origen (0,0) en el centro de gravedad
// ===================================================================
const CAPAS = [                       // nombre, color de AutoCAD, tipo de linea
   ["VA_ALAS", 210, "CONTINUOUS"], ["VA_ALMA", 150, "CONTINUOUS"],
   ["VA_EJES", 7, "CENTER"], ["VA_CDG", 7, "CONTINUOUS"], ["VA_PLASTICA", 1, "DASHED"],
   ["VA_DATOS", 7, "CONTINUOUS"], ["VA_CARACTERISTICAS", 7, "CONTINUOUS"]
];

// Las tildes van tal cual (ANSI 1252); lo que no exista en ese juego, en la notacion \U+XXXX de AutoCAD
const textoDXF = t => t.replace(/[^\x20-\x7e\xa0-\xff]/g, c => "\\U+" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));

function lineasDatos(d) {
   const med = (a, b) => `${fmtMm(a)} x ${fmtMm(b)}`, sal = [];
   const ala = (tit, chapas, invierte) => {
      sal.push([tit]);
      if (!chapas.length) sal.push(["  Sin chapas", ""]);
      const f = chapas.map((c, i) => [chapas.length === 2 ? (i ? "  Chapa exterior" : "  Chapa interior") : "  Chapa", med(c.b, c.t)]);
      sal.push(...(invierte ? f.reverse() : f));
   };
   const a = d.alma;
   ala("Ala superior", d.sup, true);
   sal.push(["Alma"]);
   if (a.tipo === "chapa") sal.push([a.n === 2 ? "  2 chapas" : "  Chapa", med(a.h, a.t)]);
   else sal.push([a.n === 2 ? "  2 perfiles" : "  Perfil", a.p.perfil]);
   if (a.n === 2) {
      if (a.serie === "UPN") sal.push(["  Disposición", a.disp === "cajon" ? "en cajón" : "espalda con espalda"]);
      if (d.vuelo !== null) sal.push(["  Disposición", "en cajón"], ["  Vuelo", fmtMm(d.vuelo)]);
      sal.push(["  Luz libre", fmtMm(a.luz)]);
   }
   ala("Ala inferior", d.inf, false);
   return sal;
}

function lineasCaracteristicas(s) {
   const f = v => v.toFixed(2);
   return [["A", f(s.A), "cm2"], ["Peso", f(s.P), "kg/m"], ["h", fmtMm(s.H), "mm"], ["b", fmtMm(s.B), "mm"],
      ["zs", f(s.zs), "cm"], ["zi", f(s.zi), "cm"],
      ["Iy", f(s.Iy), "cm4"], ["Wel,y,s", f(s.Wys), "cm3"], ["Wel,y,i", f(s.Wyi), "cm3"], ["Wpl,y", f(s.Wpy), "cm3"], ["zpl", f(s.zpl), "cm"], ["iy", f(s.iy), "cm"],
      ["Iz", f(s.Iz), "cm4"], ["Wel,z", f(s.Wz), "cm3"], ["Wpl,z", f(s.Wpz), "cm3"], ["iz", f(s.iz), "cm"]];
}

function generaDXF(s, d) {
   const sal = [], g = (...pares) => { for (let i = 0; i < pares.length; i += 2) sal.push(String(pares[i]), String(pares[i + 1])); };
   const n = v => { const t = v.toFixed(8).replace(/0+$/, "0"); return t === "-0.0" ? "0.0" : t; };
   const H = s.H / 10, B = s.B / 10;                                   // el dibujo va en cm
   const X = x => x / 10, Y = y => s.zs - y / 10;                      // y hacia arriba desde el centro de gravedad
   const arr = Y(0), aba = Y(s.H), izq = -B / 2, der = B / 2, mayor = Math.max(H, B);
   const m = mayor * 0.08, yp = Y(s.zpl * 10);
   const h = Math.max(H / 28, 0.4), paso = 1.7 * h;                    // altura e interlineado de los textos
   const x1 = der + m + 3 * h, x2 = x1 + 30 * h;
   const datos = lineasDatos(d), carac = lineasCaracteristicas(s);
   const xMin = izq - m - 2 * h, xMax = x2 + 18 * h, yMax = arr + m + 2 * h;
   const yMin = Math.min(aba - m, arr - h - paso * Math.max(datos.length, carac.length)) - h;

   // --- Cabecera y tablas ---
   g(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$DWGCODEPAGE", 3, "ansi_1252",
      9, "$EXTMIN", 10, n(xMin), 20, n(yMin), 30, "0.0", 9, "$EXTMAX", 10, n(xMax), 20, n(yMax), 30, "0.0",
      9, "$LTSCALE", 40, n(mayor / 600), 0, "ENDSEC");
   g(0, "SECTION", 2, "TABLES");
   g(0, "TABLE", 2, "VPORT", 70, 1, 0, "VPORT", 2, "*ACTIVE", 70, 0, 10, "0.0", 20, "0.0", 11, "1.0", 21, "1.0",
      12, n((xMin + xMax) / 2), 22, n((yMin + yMax) / 2), 13, "0.0", 23, "0.0", 14, "1.0", 24, "1.0", 15, "1.0", 25, "1.0",
      16, "0.0", 26, "0.0", 36, "1.0", 17, "0.0", 27, "0.0", 37, "0.0", 40, n(Math.max(yMax - yMin, (xMax - xMin) / 1.8) * 1.1), 41, "1.8", 42, "50.0",
      43, "0.0", 44, "0.0", 50, "0.0", 51, "0.0", 71, 0, 72, 100, 73, 1, 74, 3, 75, 0, 76, 0, 77, 0, 78, 0, 0, "ENDTAB");
   const tipos = [["CONTINUOUS", "Solid line", []], ["CENTER", "Center ____ _ ____ _", [32, -6, 6, -6]], ["DASHED", "Dashed __ __ __", [12, -6]]];
   g(0, "TABLE", 2, "LTYPE", 70, tipos.length);
   for (const [nombre, desc, t] of tipos) g(0, "LTYPE", 2, nombre, 70, 0, 3, desc, 72, 65, 73, t.length, 40, n(t.reduce((a, b) => a + Math.abs(b), 0)), ...t.flatMap(v => [49, n(v)]));
   g(0, "ENDTAB", 0, "TABLE", 2, "LAYER", 70, CAPAS.length + 1);
   for (const [capa, color, tipo] of [["0", 7, "CONTINUOUS"], ...CAPAS]) g(0, "LAYER", 2, capa, 70, 0, 62, color, 6, tipo);
   g(0, "ENDTAB", 0, "TABLE", 2, "STYLE", 70, 1, 0, "STYLE", 2, "STANDARD", 70, 0, 40, "0.0", 41, "1.0", 50, "0.0", 71, 0, 42, n(h), 3, "arial.ttf", 4, "", 0, "ENDTAB", 0, "ENDSEC");
   g(0, "SECTION", 2, "BLOCKS", 0, "ENDSEC");

   // --- Entidades ---
   g(0, "SECTION", 2, "ENTITIES");
   const linea = (capa, xa, ya, xb, yb) => g(0, "LINE", 8, capa, 10, n(xa), 20, n(ya), 30, "0.0", 11, n(xb), 21, n(yb), 31, "0.0");
   const texto = (capa, x, y, alto, t, derecha) => g(0, "TEXT", 8, capa, 10, n(x), 20, n(y), 30, "0.0", 40, n(alto), 1, textoDXF(t), 7, "STANDARD",
      ...(derecha ? [72, 2, 11, n(x), 21, n(y), 31, "0.0"] : []));

   for (const p of s.piezas) {
      const capa = p.zona === "alma" ? "VA_ALMA" : "VA_ALAS";
      g(0, "POLYLINE", 8, capa, 66, 1, 10, "0.0", 20, "0.0", 30, "0.0", 70, 1);
      // al invertir el eje y, los arcos cambian de sentido
      for (const [x, y, c] of p.arcos || p.pts) g(0, "VERTEX", 8, capa, 10, n(X(x)), 20, n(Y(y)), 30, "0.0", ...(c ? [42, n(-c)] : []));
      g(0, "SEQEND", 8, capa);
   }
   linea("VA_EJES", izq - m, 0, der + m, 0);
   linea("VA_EJES", 0, aba - m, 0, arr + m);
   linea("VA_PLASTICA", izq - m, yp, der + m, yp);
   g(0, "CIRCLE", 8, "VA_CDG", 10, "0.0", 20, "0.0", 30, "0.0", 40, n(mayor / 100));

   // Textos a la derecha de la seccion
   texto("VA_EJES", izq - m - 1.6 * h, -h / 2, h, "y"); texto("VA_EJES", -h / 3, arr + m + h / 2, h, "z");
   let y = arr - h;
   texto("VA_DATOS", x1, y, h * 1.2, "DATOS (mm)");
   for (const [t, v] of datos) { y -= paso; texto("VA_DATOS", x1 + (t.startsWith(" ") ? h : 0), y, h, t.trim()); if (v) texto("VA_DATOS", x1 + 11.5 * h, y, h, v); }
   y = arr - h;
   texto("VA_CARACTERISTICAS", x2, y, h * 1.2, "CARACTERÍSTICAS");
   for (const [t, v, u] of carac) {
      y -= paso;
      texto("VA_CARACTERISTICAS", x2, y, h, t); texto("VA_CARACTERISTICAS", x2 + 13 * h, y, h, v, true); texto("VA_CARACTERISTICAS", x2 + 13.8 * h, y, h, u);
   }
   g(0, "ENDSEC", 0, "EOF");
   return sal.join("\r\n") + "\r\n";
}

function nombreDXF(s, d) {
   const a = d.alma, pieza = a.tipo === "chapa" ? `${fmtMm(a.h)}x${fmtMm(a.t)}` : a.p.perfil.replace(/\s/g, "");
   return `viga_armada_${a.n === 2 ? "2x" : ""}${pieza}_h${fmtMm(s.H)}`.replace(/\./g, "-") + ".dxf";
}

function descargaDXF(s, d) {
   const enlace = document.createElement("a");
   enlace.href = URL.createObjectURL(new Blob([Uint8Array.from(generaDXF(s, d), c => c.charCodeAt(0))], { type: "application/dxf" }));
   enlace.download = nombreDXF(s, d);
   document.body.appendChild(enlace); enlace.click(); enlace.remove();
   setTimeout(() => URL.revokeObjectURL(enlace.href), 10000);
}
