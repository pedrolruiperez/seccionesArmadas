// ===================================================================
// Calculo de las caracteristicas geometricas de la seccion compuesta
// Coordenadas en mm: x horizontal (0 = eje de simetria), y hacia abajo (0 = borde superior)
// ===================================================================
const DENSIDAD_ACERO = 7850;     // kg/m3
const PEND_IPN = 0.14;           // pendiente de las alas de los IPN
const N_ARCO = 24;               // tramos rectos con que se aproxima cada acuerdo

// Pendiente de las alas de los UPN: 8 % hasta el 300 y 5 % en los mayores
function pendienteUPN(H) { return H <= 300 ? 0.08 : 0.05; }

// Redondea con radio r el vertice V, situado entre los puntos A y B.
// n = tramos rectos; con n = 0 da solo los extremos del arco y, como tercer valor del primero, su curvatura
// (tangente de la cuarta parte del angulo), que es como se definen los arcos en las polilineas de AutoCAD
function acuerdo(A, V, B, r, n) {
   if (!r) return [V];
   const u = [A[0] - V[0], A[1] - V[1]], w = [B[0] - V[0], B[1] - V[1]];
   const lu = Math.hypot(...u), lw = Math.hypot(...w);
   u[0] /= lu; u[1] /= lu; w[0] /= lw; w[1] /= lw;
   const ang = Math.acos(u[0] * w[0] + u[1] * w[1]);
   const d = r / Math.tan(ang / 2);
   const bis = [u[0] + w[0], u[1] + w[1]], lb = Math.hypot(...bis);
   const dc = r / Math.sin(ang / 2);
   const C = [V[0] + bis[0] / lb * dc, V[1] + bis[1] / lb * dc];
   const a1 = Math.atan2(V[1] + u[1] * d - C[1], V[0] + u[0] * d - C[0]);
   let da = Math.atan2(V[1] + w[1] * d - C[1], V[0] + w[0] * d - C[0]) - a1;
   if (da > Math.PI) da -= 2 * Math.PI;
   if (da < -Math.PI) da += 2 * Math.PI;
   const punto = a => [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)];
   if (!n) return [[...punto(a1), Math.tan(da / 4)], punto(a1 + da)];
   const pts = [];
   for (let i = 0; i <= n; i++) pts.push(punto(a1 + da * i / n));
   return pts;
}

// Contorno del ala superior derecha: de la punta (arriba) al alma.
// xa = cara del alma, xp = punta del ala, xm = punto donde se mide tf
function alaDerecha(xa, xp, xm, p, pend, r2, n) {
   const t = x => p.Tf - pend * (x - xm);
   const punta = [xp, t(xp)], raiz = [xa, t(xa)];
   return [[xp, 0],
      ...acuerdo([xp, 0], punta, raiz, r2, n),
      ...acuerdo(punta, raiz, [xa, p.H / 2], p.r1, n)];
}

// Simetrias: se invierte el orden, asi que la curvatura de cada arco pasa a su otro extremo
const invierte = (pts, f) => pts.map(([x, y], i) => [...f(x, y), i ? pts[i - 1][2] : undefined]).reverse();
const espejoY = (pts, H) => invierte(pts, (x, y) => [x, H - y]);
const espejoX = pts => invierte(pts, (x, y) => [-x, y]);

// Contorno real del perfil, con acuerdos y pendientes. Borde superior en y = 0.
// Los perfiles en I van centrados en x = 0; en los UPN, x = 0 es la cara exterior del alma y las alas van hacia +x
function contornoPerfil(serie, p, n = N_ARCO) {
   if (serie === "UPN") {
      const xm = p.H <= 300 ? p.B / 2 : p.Tw + (p.B - p.Tw) / 2;
      const ala = alaDerecha(p.Tw, p.B, xm, p, pendienteUPN(p.H), p.r2, n);
      return [[0, 0], ...ala, ...espejoY(ala, p.H), [0, p.H]];
   }
   const esIPN = serie === "IPN";
   const ala = alaDerecha(p.Tw / 2, p.B / 2, p.B / 4, p, esIPN ? PEND_IPN : 0, esIPN ? p.r2 : 0, n);
   const der = [...ala, ...espejoY(ala, p.H)];
   return [...der, ...espejoX(der)];
}

const rectangulo = (xc, y, b, h) => [[xc - b / 2, y], [xc + b / 2, y], [xc + b / 2, y + h], [xc - b / 2, y + h]];
const desplaza = (pts, dx, dy) => pts.map(([x, y, c]) => [x + dx, y + dy, c]);

// Parte del poligono con coordenada k (0 = x, 1 = y) menor o igual que lim
function recorta(pts, k, lim) {
   const sal = [];
   for (let i = 0; i < pts.length; i++) {
      const P = pts[i], Q = pts[(i + 1) % pts.length];
      const dp = P[k] <= lim, dq = Q[k] <= lim;
      if (dp) sal.push(P);
      if (dp !== dq) {
         const s = (lim - P[k]) / (Q[k] - P[k]);
         sal.push([P[0] + s * (Q[0] - P[0]), P[1] + s * (Q[1] - P[1])]);
      }
   }
   return sal;
}

// Area y momentos estaticos de un poligono: [A, integral de x, integral de y]
function areaMomentos(pts) {
   let A = 0, Sx = 0, Sy = 0;
   for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      const c = x1 * y2 - x2 * y1;
      A += c / 2; Sx += (x1 + x2) * c / 6; Sy += (y1 + y2) * c / 6;
   }
   return A < 0 ? [-A, -Sx, -Sy] : [A, Sx, Sy];
}

// Integral de |coordenada k - lim| dA
function momentoAbs(piezas, k, lim) {
   let W = 0;
   for (const pz of piezas) {
      const T = areaMomentos(pz.pts), R = areaMomentos(recorta(pz.pts, k, lim));
      W += (T[k + 1] - lim * T[0]) - 2 * (R[k + 1] - lim * R[0]);
   }
   return W;
}

function chapa(zona, nombre, xc, y, b, h) {
   return { zona, nombre, pts: rectangulo(xc, y, b, h), xc, yc: y + h / 2, A: b * h, Iy: b * h ** 3 / 12, Iz: h * b ** 3 / 12, y0: y, y1: y + h, ancho: Math.abs(xc) + b / 2 };
}

// d = { sup: [interior, exterior], inf: [interior, exterior], alma }   (cada chapa: { b, t })
// alma = { tipo: "chapa", n, h, t, luz }  o  { tipo: "perfil", n, serie, p, luz, disp: "cajon" | "espalda" }
function calculaSeccion(d) {
   const piezas = [], a = d.alma, hAlma = a.tipo === "chapa" ? a.h : a.p.H;
   let y = 0;

   // Ala superior, de fuera hacia dentro
   for (const c of [...d.sup].reverse()) { piezas.push(chapa("ala", "sup", 0, y, c.b, c.t)); y += c.t; }

   // Alma
   const y0 = y;
   const lados = a.n === 1 ? [0] : [-1, 1];
   for (const s of lados) {
      if (a.tipo === "chapa") {
         piezas.push(chapa("alma", "alma", s * (a.luz + a.t) / 2, y0, a.t, a.h));
      } else {
         const p = a.p;
         let pts = contornoPerfil(a.serie, p), arcos = contornoPerfil(a.serie, p, 0), xc = 0;
         if (a.serie === "UPN") {
            const cajon = a.disp === "cajon";
            const dorso = a.luz / 2 + (cajon ? p.B : 0);            // distancia del eje a la cara exterior del alma
            xc = s * (cajon ? dorso - p.xcdg * 10 : dorso + p.xcdg * 10);
            if ((s > 0) === cajon) { pts = espejoX(pts); arcos = espejoX(arcos); }   // alas hacia la izquierda
            pts = desplaza(pts, s * dorso, y0); arcos = desplaza(arcos, s * dorso, y0);
         } else {
            xc = s * (a.luz + p.B) / 2;
            pts = desplaza(pts, xc, y0); arcos = desplaza(arcos, xc, y0);
         }
         piezas.push({ zona: "alma", nombre: "alma", pts, arcos, xc, yc: y0 + p.H / 2, A: p.A * 100, Iy: p.Iy * 1e4, Iz: p.Iz * 1e4, y0, y1: y0 + p.H, ancho: a.n === 1 ? p.B / 2 : a.luz / 2 + p.B });
      }
   }
   y += hAlma;

   // Ala inferior, de dentro hacia fuera
   for (const c of d.inf) { piezas.push(chapa("ala", "inf", 0, y, c.b, c.t)); y += c.t; }

   const H = y, B = 2 * Math.max(...piezas.map(p => p.ancho));

   // Caracteristicas elasticas (Steiner)
   let A = 0, S = 0;
   for (const p of piezas) { A += p.A; S += p.A * p.yc; }
   const zs = S / A, zi = H - zs;
   let Iy = 0, Iz = 0;
   for (const p of piezas) { Iy += p.Iy + p.A * (p.yc - zs) ** 2; Iz += p.Iz + p.A * p.xc ** 2; }

   // Fibra neutra plastica: deja la mitad del area a cada lado (biseccion sobre el contorno real)
   const areaHasta = v => piezas.reduce((t, p) => t + areaMomentos(recorta(p.pts, 1, v))[0], 0);
   const mitad = areaHasta(H) / 2;
   let v1 = 0, v2 = H;
   for (let i = 0; i < 60; i++) { const v = (v1 + v2) / 2; if (areaHasta(v) < mitad) v1 = v; else v2 = v; }
   const zpl = (v1 + v2) / 2;

   // Dos almas separadas sin ninguna chapa que toque a las dos
   const une = c => c.length > 0 && c[0].b > a.luz;
   const sinUnir = a.n === 2 && a.luz > 0 && !une(d.sup) && !une(d.inf);

   return {
      piezas, sinUnir, yAlma: y0, hAlma, H, B,                     // mm
      zs: zs / 10, zi: zi / 10, zpl: zpl / 10,                     // cm
      A: A / 100, P: A * 1e-6 * DENSIDAD_ACERO,                    // cm2, kg/m
      Iy: Iy / 1e4, Wys: Iy / zs / 1e3, Wyi: Iy / zi / 1e3, Wpy: momentoAbs(piezas, 1, zpl) / 1e3, iy: Math.sqrt(Iy / A) / 10,
      Iz: Iz / 1e4, Wz: Iz / (B / 2) / 1e3, Wpz: momentoAbs(piezas, 0, 0) / 1e3, iz: Math.sqrt(Iz / A) / 10
   };
}
