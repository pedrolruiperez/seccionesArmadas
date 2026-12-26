// ===================================================================
// Entrada de datos y resultados
// ===================================================================
const $ = id => document.getElementById(id);
const radio = n => document.querySelector(`input[name="${n}"]:checked`).value;
const SERIES = ["IPN", "IPE", "HEA", "HEB", "HEM"];
let ultima = null;                // ultima seccion valida, para redibujar al cambiar el tamano de la ventana

// Lee un numero; si no es valido o no llega al minimo de la casilla (atributo min), marca la casilla en rojo y lo anota en errores
function lee(id, nombre, errores) {
   const v = parseFloat($(id).value), min = +$(id).min, mal = !(v >= min);
   $(id).classList.toggle("no-valido", mal);
   if (mal) errores.push(nombre + (min > 1 ? `, mínimo ${min} mm` : ""));
   return v;
}

function rellenaSeries() {
   const sel = $("serie"), previa = sel.value || "IPE";
   const lista = radio("almaN") === "2" ? [...SERIES, "UPN"] : SERIES;
   if (sel.options.length !== lista.length) {
      sel.innerHTML = lista.map(s => `<option>${s}</option>`).join("");
      sel.value = lista.includes(previa) ? previa : "IPE";
   }
   if ($("perfil").dataset.serie !== sel.value) rellenaPerfiles();
}

function rellenaPerfiles() {
   const sel = $("perfil"), num = (sel.value || "300").replace(/\D/g, "");
   const lista = perfiles[$("serie").value];
   sel.dataset.serie = $("serie").value;
   sel.innerHTML = lista.map(p => `<option>${p.perfil}</option>`).join("");
   const igual = lista.find(p => p.perfil.replace(/\D/g, "") === num);   // conserva el tamano al cambiar de serie
   if (igual) sel.value = igual.perfil;
}

// Activa y rotula las casillas de un ala segun el numero de chapas
function preparaAla(z, bloqueada) {
   const n = +radio(z + "N");
   $(z + "IntRot").textContent = n === 2 ? "Chapa interior" : "Chapa";
   for (const [k, min] of [["Int", 1], ["Ext", 2]]) {
      $(z + k).classList.toggle("inactiva", n < min);
      for (const m of ["B", "T"]) {
         const c = $(z + k + m);
         c.disabled = bloqueada || n < min;
         if (n < min) c.classList.remove("no-valido");
      }
   }
   return n;
}

function leeAla(z, nombre, n, errores) {
   const chapas = [];
   if (n >= 1) chapas.push({ b: lee(z + "IntB", `ancho de la chapa${n === 2 ? " interior" : ""} (${nombre})`, errores), t: lee(z + "IntT", `espesor de la chapa${n === 2 ? " interior" : ""} (${nombre})`, errores) });
   if (n === 2) chapas.push({ b: lee(z + "ExtB", `ancho de la chapa exterior (${nombre})`, errores), t: lee(z + "ExtT", `espesor de la chapa exterior (${nombre})`, errores) });
   return chapas;
}

function actualiza() {
   const errores = [];
   rellenaSeries();

   // Ala inferior igual que la superior
   const igual = $("infIgual").checked;
   if (igual) {
      document.querySelector(`input[name="infN"][value="${radio("supN")}"]`).checked = true;
      for (const k of ["IntB", "IntT", "ExtB", "ExtT"]) $("inf" + k).value = $("sup" + k).value;
   }
   document.querySelectorAll('input[name="infN"]').forEach(r => r.disabled = igual);
   const nSup = preparaAla("sup", false), nInf = preparaAla("inf", igual);

   // Alma
   const tipo = radio("almaTipo"), n = +radio("almaN"), esChapa = tipo === "chapa";
   const upn = !esChapa && $("serie").value === "UPN";
   document.querySelectorAll(".solo-chapa").forEach(c => c.hidden = !esChapa);
   document.querySelectorAll(".solo-perfil").forEach(c => c.hidden = esChapa);
   document.querySelectorAll(".solo-dos").forEach(c => c.classList.toggle("oculta", n !== 2));
   document.querySelectorAll(".con-disp").forEach(c => c.classList.toggle("oculta", !(upn || (esChapa && n === 2))));
   $("disp").hidden = esChapa;
   $("dispCh").hidden = !esChapa;
   const cajon = esChapa && n === 2 && $("dispCh").value === "cajon";      // verticales en los extremos de las horizontales
   $("luz").hidden = cajon;
   $("vuelo").hidden = !cajon;
   $("luzRot").textContent = cajon ? "Vuelo (mm)" : "Luz libre (mm)";

   const sup = leeAla("sup", "ala superior", nSup, errores);
   const alma = { tipo, n, luz: n === 2 && !cajon ? lee("luz", "luz libre", errores) : 0 };
   const vuelo = cajon ? lee("vuelo", "vuelo", errores) : 0;
   if (esChapa) {
      alma.h = lee("almaH", "altura del alma", errores);
      alma.t = lee("almaT", "espesor del alma", errores);
   } else {
      alma.serie = $("serie").value;
      alma.p = perfiles[alma.serie].find(p => p.perfil === $("perfil").value);
      alma.disp = $("disp").value;
   }
   const inf = leeAla("inf", "ala inferior", nInf, errores);

   propiedadesPieza(alma);

   // En cajon la luz libre sale del ancho del ala mas estrecha (chapa interior, la que toca el alma)
   let imposible = "";
   if (cajon && !errores.length) {
      const apoyos = [sup, inf].filter(c => c.length).map(c => c[0].b);
      if (!apoyos.length) imposible = "En cajón hace falta al menos una chapa horizontal, arriba o abajo.";
      else {
         alma.luz = Math.min(...apoyos) - 2 * alma.t - 2 * vuelo;
         if (alma.luz < 0) imposible = `Las dos verticales no caben: el ala necesita al menos ${fmtMm(2 * alma.t + 2 * vuelo)} mm de ancho.`;
      }
   }

   const aviso = $("aviso");
   aviso.className = "aviso";
   aviso.textContent = "";
   if (errores.length || imposible) {
      const lista = [...new Set(errores)];
      aviso.textContent = imposible || `Falta o no es válido: ${lista[0]}` + (lista.length > 1 ? ` y ${lista.length - 1} dato${lista.length > 2 ? "s" : ""} más (en rojo).` : ".");
      aviso.classList.add("error");
      $("exportar").disabled = true;
      $("lienzo").classList.add("sin-actualizar");
      document.querySelectorAll("[data-r]").forEach(c => c.textContent = "—");
      return;
   }

   const s = calculaSeccion({ sup, alma, inf });
   ultima = { s, luz: alma.luz, dos: n === 2, d: { sup, alma, inf, vuelo: cajon ? vuelo : null } };
   $("exportar").disabled = false;
   $("lienzo").classList.remove("sin-actualizar");
   dibuja();
   document.querySelectorAll("[data-r]").forEach(c => {
      const k = c.dataset.r;
      c.textContent = k === "H" || k === "B" ? fmtMm(s[k]) : s[k].toFixed(2);
   });
   ajustaTabla();
   if (s.sinUnir) {
      aviso.textContent = `Ninguna chapa une las ${alma.tipo === "chapa" ? "dos almas" : "dos vigas"}: son piezas sueltas y los valores conjuntos (sobre todo los del eje z) pueden no ser reales.`;
      aviso.classList.add("atencion");
   }
}

// Propiedades de una sola pieza del alma (chapa o perfil)
function propiedadesPieza(a) {
   const p = a.tipo === "perfil" ? a.p : { H: a.h, B: a.t, Tw: null, Tf: null, A: a.h * a.t / 100, Iy: a.t * a.h ** 3 / 12e4, Iz: a.h * a.t ** 3 / 12e4 };
   const v = { H: p.H, B: p.B, Tw: p.Tw, Tf: p.Tf, A: p.A, Iy: p.Iy, Iz: p.Iz };
   for (const k in v) $("p" + k).textContent = v[k] === null || !(v[k] > 0) ? "—" : ["A", "Iy", "Iz"].includes(k) ? v[k].toFixed(2) : fmtMm(v[k]);
}

// Reduce la letra de la tabla de resultados lo justo para que quepa en el ancho del dibujo
function ajustaTabla() {
   const t = document.querySelector(".resultados"), ancho = t.parentElement.clientWidth;
   for (let f = 15; f >= 10; f -= 0.5) {
      t.style.fontSize = f + "px";
      if (t.offsetWidth <= ancho) break;
   }
}

function dibuja() { if (ultima) dibujaSeccion($("lienzo"), ultima.s, ultima.luz, ultima.dos); }

// ===================================================================
// Guarda los datos en el navegador y los recupera al entrar
// ===================================================================
const CLAVE_ESTADO = "configFormState_SA";

function guardarEstadoFormulario() {
   const datos = {};
   document.querySelectorAll("#datos input, #datos select").forEach(c => {
      if (c.type === "radio") { if (c.checked) datos[c.name] = c.value; }
      else datos[c.id] = c.type === "checkbox" ? c.checked : c.value;
   });
   try { localStorage.setItem(CLAVE_ESTADO, JSON.stringify(datos)); } catch (e) { /* almacenamiento no disponible */ }
}

function cargarEstadoFormulario() {
   let datos = null;
   try { datos = JSON.parse(localStorage.getItem(CLAVE_ESTADO)); } catch (e) { /* sin datos o ilegibles */ }
   if (!datos || typeof datos !== "object") return;
   const eligeOpcion = id => { if ([...$(id).options].some(o => o.value === datos[id])) $(id).value = datos[id]; };

   document.querySelectorAll('#datos input[type="radio"]').forEach(c => { if (datos[c.name] === c.value) c.checked = true; });
   document.querySelectorAll('#datos input[type="number"]').forEach(c => { if (typeof datos[c.id] === "string") c.value = datos[c.id]; });
   $("infIgual").checked = datos.infIgual === true;
   // La lista de series depende del numero de perfiles, y la de perfiles, de la serie
   rellenaSeries();
   eligeOpcion("serie");
   rellenaSeries();
   for (const id of ["perfil", "disp", "dispCh"]) eligeOpcion(id);
}

function alCambiar() { actualiza(); guardarEstadoFormulario(); }
$("datos").addEventListener("input", alCambiar);
$("datos").addEventListener("change", alCambiar);
$("exportar").addEventListener("click", () => descargaDXF(ultima.s, ultima.d));
$("datos").addEventListener("submit", ev => ev.preventDefault());
new ResizeObserver(() => { ajustaTabla(); dibuja(); }).observe($("lienzo"));
cargarEstadoFormulario();
actualiza();
