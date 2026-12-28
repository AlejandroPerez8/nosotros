import { conectar } from './datos.js';
import { ICONOS, MONOGRAMA } from './iconos.js';
import * as c from './comun.js';
import { buscarPelis, detalles } from './buscador.js';

// ---------- Utilidades ----------
const el = (t, a = {}, ...hijos) => {
  const n = document.createElement(t);
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'clase') n.className = v;
    else if (k === 'valor') n.value = v;
    else if (k === 'estilo') n.style.cssText = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...hijos.flat(9).filter(x => x != null && x !== false));
  return n;
};
const ico = (nombre, t = 22) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('width', t); s.setAttribute('height', t); s.setAttribute('fill', 'currentColor'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONOS[nombre] || ''; // solo iconos propios
  return s;
};
const svg = (clase, caja, d, op = {}) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({ viewBox: caja, class: clase, 'aria-hidden': 'true', ...op })) s.setAttribute(k, v);
  p.setAttribute('d', d); s.append(p); return s;
};
const mono = () => svg('mono', '229 334 782 542', MONOGRAMA);
const $ = s => document.querySelector(s);
const hoy = () => c.hoyLocal();
const fmt = (f, o) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...o }).format(new Date(f + 'T00:00:00Z'));
const corta = f => fmt(f, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '').replace(',', '');
const larga = f => { const t = fmt(f, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''); return f.slice(0, 4) === hoy().slice(0, 4) ? t : `${t} de ${f.slice(0, 4)}`; };
const mayus = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const falta = o => {
  const n = c.diasEntre(hoy(), o.fecha);
  if (n > 1) return `en ${n} días`;
  if (n === 1) return 'mañana';
  if (n === 0) return 'hoy';
  return o.hasta && o.hasta >= hoy() ? 'en curso' : `hace ${-n} ${n === -1 ? 'día' : 'días'}`;
};
const hace = t => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
  return m < 2 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? 'día' : 'días'}`;
};
let relojAviso;
const decir = t => { const a = $('#aviso'); ($('dialog[open]') || document.body).append(a); a.textContent = t; a.classList.add('ve'); clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('ve'), 3600); };
const intentar = async (f, bien) => {
  try { const r = await f(); if (bien) decir(bien); return r ?? true; } catch (e) {
    console.error(e);
    decir(e?.code === 'permission-denied' ? 'Firebase no dio permiso. Revisa las reglas y los UID.' : 'No se pudo guardar. Revisa la conexión e intenta de nuevo.');
    return null;
  }
};
const imagen = (src, a = {}) => {
  const i = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', ...a });
  i.addEventListener('error', () => i.remove());
  if (/^(https:\/\/|data:image\/|blob:)/.test(src || '')) i.src = src;
  return i;
};

// ---------- Estado ----------
let D;
const S = { yo: null, eventos: [], membresias: [], planes: [], votos: [], fotos: [], ubicaciones: [], usuarios: [], resumen: [], pelis: [], pelisFecha: '', listo: {}, vista: 'inicio', mes: hoy().slice(0, 7), dia: '', filtro: 'todas', busca: '', catalogo: { q: '', lista: [], estado: '' } };
const VISTAS = { inicio: 'Inicio', calendario: 'Calendario', cine: 'Cine', fotos: 'Fotos', planes: 'Planes', membresias: 'Membresías', ajustes: 'Ajustes' };
const nombre = uid => S.usuarios.find(u => u.id === uid)?.nombre || (uid === S.yo?.uid ? 'Tú' : 'Tu pareja');
const pareja = () => S.usuarios.find(u => u.id !== S.yo.uid) || S.ubicaciones.find(u => u.id !== S.yo.uid);
const queremos = () => c.porVer({ votos: S.votos, pelis: S.pelis, hoy: hoy() }), yaVistas = () => c.porVer({ votos: S.votos, pelis: S.pelis, hoy: hoy(), vistas: true });
const votosDe = clave => { const v = S.votos.find(x => x.id === clave); if (!v || v.vista) return []; return Object.keys(v.por || {}).filter(k => v.por[k]); };
const agendaDe = (dias = 400, festivos = true) => c.agenda({ eventos: S.eventos, membresias: S.membresias, desde: hoy(), hasta: c.sumar(hoy(), dias), festivos });

// ---------- Arranque ----------
let dejar = [];
(async () => {
  D = await conectar();
  if ('serviceWorker' in navigator && !D.demo) navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
  const h = location.hash.slice(1);
  if (VISTAS[h]) S.vista = h;
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VISTAS[v] && v !== S.vista) ir(v); });
  D.sesion(u => { dejar.forEach(f => f()); dejar = []; S.yo = u; S.listo = {}; u ? abrir() : pintarEntrada(); });
})().catch(e => { console.error(e); $('#app').replaceChildren(el('p', { clase: 'cargando' }, 'No se pudo abrir la app. Revisa la conexión y vuelve a cargarla.')); });

function abrir() {
  armazon();
  const oir = (col, clave = col, op) => dejar.push(D.escuchar(col, (l, servidor) => {
    S[clave] = l; if (servidor) S.listo[clave] = true;
    if (clave === 'usuarios' && servidor) pedirNombre();
    pedirPintar(); programarResumen();
  }, e => { console.error(col, e); decir(e?.code === 'permission-denied' ? 'Firebase no dio permiso. Revisa las reglas y los UID.' : 'Sin conexión: se muestra lo último guardado.'); }, op));
  ['eventos', 'membresias', 'planes', 'votos', 'ubicaciones', 'usuarios'].forEach(x => oir(x));
  oir('fotos', 'fotos', { orden: 'creado', limite: 500 });
  dejar.push(D.escuchar('resumen', l => {
    S.resumen = l;
    const p = l.find(x => x.id === 'pelis');
    if (p?.json) try { const d = JSON.parse(p.json); if (d.actualizado >= S.pelisFecha) ponerPelis(d); } catch (e) { console.error(e); }
  }, () => {}));
  fetch('./datos/peliculas.json').then(r => r.json()).then(d => { if (d.actualizado > S.pelisFecha) ponerPelis(d); }).catch(() => {});
  if (quiereUbicar()) ubicar(false);
}
function ponerPelis(d) { S.pelis = d.pelis || []; S.pelisFecha = d.actualizado; pedirPintar(); programarResumen(); }

let porPintar;
const pedirPintar = () => { porPintar = porPintar || requestAnimationFrame(() => { porPintar = 0; if (S.yo) pintar(); }); };
addEventListener('visibilitychange', () => { if (!document.hidden && S.yo) { pedirPintar(); if (quiereUbicar()) ubicar(false); } });

// El resumen es lo único que leen los widgets: se rehace cuando algo cambia.
let relojResumen;
function programarResumen() {
  clearTimeout(relojResumen);
  relojResumen = setTimeout(() => {
    if (D.demo || !['eventos', 'membresias', 'votos', 'fotos', 'usuarios'].every(k => S.listo[k]) || !S.pelis.length) return;
    // A las que agregaron antes les falta guardar la ficha: así siguen en la lista cuando salgan de la cartelera.
    for (const v of S.votos) { const p = !v.peli && S.pelis.find(x => x.clave === v.id); if (p) D.guardar('votos', v.id, { peli: ficha(p) }).catch(e => console.warn(e)); }
    const json = JSON.stringify(c.resumenWidget({
      eventos: S.eventos, membresias: S.membresias, pelis: S.pelis, hoy: hoy(),
      votos: S.votos,
      fotos: S.fotos.filter(f => f.enWidget).map(f => f.id).sort(), nombres: Object.fromEntries(S.usuarios.map(u => [u.id, u.nombre])),
    }));
    if (json !== S.resumen.find(x => x.id === 'widget')?.json) D.guardar('resumen', 'widget', { json, cuando: Date.now() }).catch(e => console.warn(e));
  }, 2500);
}

// ---------- Entrada ----------
function pintarEntrada() {
  const error = el('p', { clase: 'error', role: 'alert' });
  const correo = el('input', { type: 'email', name: 'email', autocomplete: 'username', required: true, id: 'correo' });
  const clave = el('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true, id: 'clave' });
  const boton = el('button', { clase: 'btn fuerte' }, 'Entrar');
  $('#app').replaceChildren(el('main', { clase: 'entrada' }, mono(), el('h1', {}, 'Nosotros'), el('p', {}, 'Un lugar para los dos.'),
    el('form', { onsubmit: async e => {
      e.preventDefault(); boton.disabled = true; error.textContent = ''; clave.removeAttribute('aria-invalid');
      try { await D.entrar(correo.value.trim(), clave.value); } catch (x) {
        error.textContent = /network/.test(x.code) ? 'No hay conexión.' : /too-many/.test(x.code) ? 'Demasiados intentos. Espera unos minutos.' : /invalid|wrong|not-found/.test(x.code) ? 'El correo o la contraseña no coinciden.' : `No se pudo entrar (${x.code || x.message}).`;
        if (/invalid|wrong|not-found/.test(x.code)) { clave.setAttribute('aria-invalid', 'true'); clave.focus(); }
      }
      boton.disabled = false;
    } }, el('label', { for: 'correo' }, 'Correo'), correo, el('label', { for: 'clave' }, 'Contraseña'), clave, error, boton,
      el('button', { type: 'button', clase: 'btn liso', onclick: async () => {
        if (!correo.value) { error.textContent = 'Escribe primero tu correo.'; return; }
        try { await D.recuperar(correo.value.trim()); error.textContent = 'Si el correo está registrado, te llegará un enlace para cambiar la contraseña.'; } catch { error.textContent = 'No se pudo enviar el correo.'; }
      } }, 'Olvidé mi contraseña'))));
}
let pidiendo = false;
function pedirNombre() {
  if (pidiendo || S.usuarios.find(u => u.id === S.yo.uid)?.nombre) return;
  pidiendo = true;
  formulario('¿Cómo te llamamos?', [['nombre', 'Tu nombre', { required: true, maxlength: 20 }]], {}, async d => intentar(() => D.guardar('usuarios', S.yo.uid, { nombre: d.nombre })));
}

// ---------- Armazón ----------
function armazon() {
  const tab = v => el('a', { href: '#' + v, 'data-v': v, onclick: e => { e.preventDefault(); ir(v); } }, el('span', { clase: 'i' }), el('span', {}, VISTAS[v]));
  $('#app').replaceChildren(
    D.demo ? el('aside', { clase: 'demo', 'aria-label': 'Aviso' }, 'Demostración: aquí no se guarda nada.') : '',
    el('main', { id: 'vista' }), el('nav', { 'aria-label': 'Secciones' }, ['inicio', 'calendario', 'cine', 'fotos', 'planes'].map(tab)));
  pintar();
}
function ir(v) {
  S.vista = v; history.replaceState(null, '', '#' + v); pintar(); scrollTo(0, 0);
  document.title = v === 'inicio' ? 'Nosotros' : `${VISTAS[v]} | Nosotros`;
  const h = $('#vista h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } // quien usa lector de pantalla o teclado empieza en la sección nueva
}
function pintar() {
  const caja = $('#vista'); if (!caja) return;
  if (S.vista === 'cine' && document.activeElement?.id === 'busca') return pintarResultados(); // sin tocar la caja donde se escribe
  const foco = document.activeElement?.id, sel = document.activeElement?.selectionStart, rieles = [...caja.querySelectorAll('[data-riel]')].map(r => [r.dataset.riel, r.scrollLeft]);
  const y = scrollY;
  caja.className = 'v-' + S.vista;
  caja.replaceChildren(...[{ inicio, calendario, cine, fotos, planes, membresias, ajustes }[S.vista]()].flat().filter(Boolean));
  for (const [r, x] of rieles) { const n = caja.querySelector(`[data-riel="${r}"]`); if (n) n.scrollLeft = x; }
  if (foco && document.activeElement?.id !== foco) { const f = document.getElementById(foco); if (f && caja.contains(f)) { f.focus({ preventScroll: true }); if (sel != null && f.setSelectionRange) try { f.setSelectionRange(sel, sel); } catch { /* fecha */ } } }
  scrollTo(0, y);
  document.querySelectorAll('nav a').forEach(a => { const on = a.dataset.v === S.vista; a.toggleAttribute('aria-current', on); if (on) a.setAttribute('aria-current', 'page'); a.firstChild.replaceChildren(ico(a.dataset.v === 'inicio' ? (on ? 'casaLleno' : 'casa') : a.dataset.v + (on ? 'Lleno' : ''), 24)); });
}
const cabeza = (titulo, ...botones) => el('header', { clase: 'cab' }, el('h1', {}, titulo), el('div', { clase: 'acc' }, botones));
const botonIcono = (i, texto, onclick, clase = '') => el('button', { clase: 'redondo ' + clase, 'aria-label': texto, title: texto, onclick }, ico(i));
const volver = titulo => el('header', { clase: 'cab' }, el('div', { clase: 'vuelve' }, botonIcono('izq', 'Volver al inicio', () => ir('inicio'), 'claro'), el('h1', {}, titulo)));

const ICONO_TIPO = { cumple: 'regalo', aniversario: 'corazonLleno', viaje: 'avion', cine: 'cine', feriado: 'bandera', especial: 'estrella', membresia: 'tarjeta', compromiso: 'calendario' };
const TIPOS = [['compromiso', 'Compromiso'], ['cumple', 'Cumpleaños'], ['aniversario', 'Aniversario'], ['viaje', 'Viaje'], ['cine', 'Cine']];
function fila(o) {
  const ev = S.eventos.find(e => e.id === o.id), propio = !['feriado', 'especial'].includes(o.tipo);
  const det = [o.hasta ? `${corta(o.fecha)} al ${corta(o.hasta)}` : corta(o.fecha), o.hora && c.hora12(o.hora)].filter(Boolean).join(', ');
  return el(propio ? 'button' : 'div', { clase: `fila t-${o.tipo}`, onclick: propio ? () => ev ? dlgEvento(ev) : ir('membresias') : null },
    el('span', { clase: 'marca' }, ico(ICONO_TIPO[o.tipo] || 'calendario', 20)),
    el('span', { clase: 'txt' }, el('strong', {}, c.tituloCon(o)), el('small', {}, mayus(det)), o.nota && el('small', { clase: 'nota' }, o.nota)),
    el('span', { clase: 'falta' }, falta(o)));
}

// ---------- Inicio ----------
function fotoDelMomento() { const f = S.fotos.filter(x => x.enWidget).sort((a, b) => a.id < b.id ? -1 : 1); return f.length ? f[Math.floor(Date.now() / 216e5) % f.length] : null; }
const grandes = new Map();
async function grande(id) { if (!grandes.has(id)) grandes.set(id, D.leer('fotosGrandes', id).then(d => d?.img || '').catch(() => { grandes.delete(id); return ''; })); return grandes.get(id); }

function inicio() {
  const lista = agendaDe(), propios = lista.filter(o => !['feriado', 'especial', 'membresia'].includes(o.tipo)), sig = propios[0], foto = fotoDelMomento();
  const n = sig ? c.diasEntre(hoy(), sig.fecha) : 0;
  const heroe = el('section', { clase: 'heroe' + (foto ? ' confoto' : '') });
  if (foto) { const i = imagen(foto.mini, { clase: 'fondo', loading: 'eager' }); heroe.append(i); grande(foto.id).then(g => { if (g && i.isConnected) i.src = g; }); } 
  heroe.append(el('div', { clase: 'arriba' }, foto ? [mono(), el('h1', { clase: 'oculto' }, 'Nosotros')] : el('h1', {}, 'Nosotros'), el('div', { clase: 'acc' }, botonIcono('llave', 'Membresías', () => ir('membresias'), 'vidrio'), botonIcono('ajustes', 'Ajustes', () => ir('ajustes'), 'vidrio'))));
  if (!foto) heroe.append(mono());
  heroe.append(sig ? el('button', { clase: 'cuenta', onclick: () => { const e = S.eventos.find(x => x.id === sig.id); if (e) dlgEvento(e); } },
    n > 0 ? el('span', { clase: 'num' }, String(n)) : null,
    n > 0 ? el('span', { clase: 'dias' }, n === 1 ? 'día para' : 'días para') : el('span', { clase: 'num hoy' }, n === 0 ? 'Hoy' : 'Ahora'),
    el('span', { clase: 'que' }, c.tituloCon(sig)), el('span', { clase: 'cuando' }, mayus(larga(sig.fecha)) + (sig.hora ? `, ${c.hora12(sig.hora)}` : '')))
    : el('button', { clase: 'cuenta', onclick: () => dlgEvento() }, el('span', { clase: 'que' }, S.listo.eventos ? '¿Qué sigue?' : 'Cargando…'), S.listo.eventos && el('span', { clase: 'cuando' }, 'Agrega el primer evento')));

  const lasQue = queremos();
  const festivo = lista.find(o => o.tipo === 'feriado');
  const vistas = new Set(), resto = lista.filter(o => o !== sig && !['feriado', 'especial'].includes(o.tipo) && !(vistas.has(o.id) || !vistas.add(o.id))).slice(0, 4);
  return [heroe, distancia(),
    el('section', { clase: 'banda' }, el('div', { clase: 'tit' }, el('h2', {}, 'Lo que sigue'), el('button', { clase: 'btn chico', onclick: () => dlgEvento() }, ico('mas', 18), 'Evento')),
      resto.length ? resto.map(fila) : el('p', { clase: 'vacio' }, 'Nada más por ahora.'),
      festivo && el('p', { clase: 'festivo' }, ico('bandera', 18), el('span', {}, 'Próximo festivo: ', el('strong', {}, festivo.titulo), `, ${corta(festivo.fecha)} (${falta(festivo)})`))),
    el('section', { clase: 'banda oscura' }, el('div', { clase: 'tit' }, el('h2', {}, 'Queremos ver'), el('button', { clase: 'btn chico', onclick: () => { S.filtro = lasQue.length ? 'quiero' : 'todas'; ir('cine'); } }, lasQue.length ? 'Ver todas' : [ico('lupa', 18), 'Buscar'])),
      lasQue.length ? el('div', { clase: 'riel', 'data-riel': 'cine' }, lasQue.slice(0, 20).map(p => poster(p, true))) : el('p', { clase: 'nada' }, S.listo.votos ? 'Busquen una película y toquen el corazón: aparecerá aquí y en el widget.' : 'Cargando…')),
    planesAbiertos().length ? el('section', { clase: 'banda' }, el('div', { clase: 'tit' }, el('h2', {}, 'Planes sin fecha'), el('button', { clase: 'btn chico', onclick: () => ir('planes') }, 'Ver lista')),
      el('ul', { clase: 'lista-planes' }, planesAbiertos().slice(0, 3).map(p => el('li', {}, el('strong', {}, p.titulo), p.cuando && el('small', {}, p.cuando))))) : null];
}

// ---------- Distancia ----------
const quiereUbicar = () => { try { return localStorage.getItem('ubicar') === 'si'; } catch { return false; } };
let ubicando = false;
function ubicar(manual) {
  if (D.demo) { decir('En la demostración la distancia es de ejemplo.'); return; }
  if (!navigator.geolocation) { decir('Este navegador no da la ubicación.'); return; }
  if (ubicando) return;
  ubicando = true; pedirPintar();
  navigator.geolocation.getCurrentPosition(async p => {
    ubicando = false; try { localStorage.setItem('ubicar', 'si'); } catch { /* privado */ }
    await intentar(() => D.guardar('ubicaciones', S.yo.uid, { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), precision: Math.round(p.coords.accuracy), cuando: Date.now() }), manual && 'Ubicación actualizada');
    pedirPintar();
  }, e => { ubicando = false; pedirPintar(); if (manual && e.code === 1 && esIphone) dlgUbicacion(); else if (manual) decir(e.code === 1 ? 'El permiso de ubicación está apagado. Actívalo en el candado o en los ajustes del navegador.' : 'No se pudo obtener la ubicación. Intenta de nuevo.'); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
}
// En el iPhone la app web puede quedar sin permiso y sin pregunta; Scriptable tiene el suyo.
function dlgUbicacion() {
  const ya = S.ubicaciones.some(u => u.id === S.yo.uid), abrir = el('a', { clase: 'btn' + (ya ? ' fuerte' : ''), href: ya ? 'scriptable:///run?scriptName=Nosotros' : 'scriptable:///' }, ico('pin', 18), ya ? 'Actualizar en Scriptable' : 'Abrir Scriptable');
  const seguro = el('details', { clase: 'mas-pasos' }, el('summary', {}, 'Dar el permiso a la app web'), el('ol', {},
    el('li', {}, 'Ajustes del iPhone, Tiempo en pantalla, Restricciones, Localización: elige «Permitir cambios».'),
    el('li', {}, 'Ajustes, Privacidad y seguridad, Localización, Sitios web de Safari: elige «Al usar la app».'),
    el('li', {}, 'Cierra la app por completo, ábrela y vuelve a intentar.')));
  if (ya) return dialogo('Actualizar tu ubicación', el('p', {}, 'El iPhone no le da la ubicación a la app web. Actualízala desde Scriptable, que tiene su propio permiso.'), el('div', { clase: 'botones izq' }, abrir), seguro);
  return dialogo('Comparte tu ubicación con Scriptable', el('p', {}, 'El iPhone no le dio la ubicación a la app web. Scriptable, la app del widget, pide su propio permiso.'),
    el('ol', {}, el('li', {}, 'Instala ', el('a', { href: 'https://apps.apple.com/app/scriptable/id1405459188', target: '_blank', rel: 'noopener' }, 'Scriptable'), ' si no la tienes.'), el('li', {}, 'Toca «Copiar código».'), el('li', {}, 'En Scriptable abre «Nosotros», borra todo y pega el código nuevo. Si no existe, toca + y ponle ese nombre.'), el('li', {}, 'Toca el botón de ejecutar, elige «Compartir» y luego «Permitir al usar la app».')),
    el('div', { clase: 'botones izq' }, el('button', { clase: 'btn fuerte', onclick: copiarWidget }, ico('copiar', 18), 'Copiar código'), abrir), seguro);
}
async function dejarDeUbicar() { try { localStorage.removeItem('ubicar'); } catch { /* privado */ } await intentar(() => D.borrar('ubicaciones', S.yo.uid), 'Ya no compartes tu ubicación'); }
function distancia() {
  const a = S.ubicaciones.find(u => u.id === S.yo.uid), b = S.ubicaciones.find(u => u.id !== S.yo.uid), otro = pareja();
  const km = a && b && c.distanciaKm(a, b);
  const punto = (uid, on) => el('span', { clase: 'persona' + (on ? '' : ' off') }, (nombre(uid) || '?')[0].toUpperCase());
  const boton = el('button', { clase: 'btn chico', disabled: ubicando, onclick: () => ubicar(true) }, ico(a ? 'refrescar' : 'pin', 18), ubicando ? 'Buscando…' : a ? 'Actualizar' : 'Compartir la mía');
  return el('section', { clase: 'distancia' },
    el('div', { clase: 'tramo' + (km != null && km < 0.15 ? ' juntos' : '') }, punto(S.yo.uid, a), el('span', { clase: 'linea' }, el('strong', {}, km != null ? c.textoDistancia(km) : 'Sin distancia aún'), svg('trazo', '0 0 300 40', 'M0 30C52 2 112 -2 166 16C216 33 256 36 300 12C258 42 212 42 162 25C110 7 54 8 0 30Z', { preserveAspectRatio: 'none' })), punto(otro?.id, b)),
    el('div', { clase: 'pie' }, el('small', {}, km != null ? `${nombre(b.id)}: ${hace(b.cuando)}. Tú: ${hace(a.cuando)}.` : a ? `Falta que ${otro ? nombre(otro.id) : 'tu pareja'} comparta su ubicación.` : b ? `${nombre(b.id)} ya comparte la suya.` : 'Cada uno decide si comparte su ubicación.'), boton));
}

// ---------- Calendario ----------
function calendario() {
  const [a, m] = S.mes.split('-').map(Number), ini = c.iso(a, m, 1), fin = c.iso(a, m, c.diasDelMes(a, m));
  const lista = c.agenda({ eventos: S.eventos, membresias: S.membresias, desde: ini, hasta: fin }), hueco = (c.diaSemana(ini) + 6) % 7;
  const mover = n => { const t = m - 1 + n; S.mes = c.iso(a + Math.floor(t / 12), (t % 12 + 12) % 12 + 1, 1).slice(0, 7); S.dia = ''; pintar(); };
  const cubre = (o, f) => o.fecha <= f && (o.hasta || o.fecha) >= f;
  const celdas = Array.from({ length: c.diasDelMes(a, m) }, (_, i) => {
    const f = c.iso(a, m, i + 1), del = lista.filter(o => cubre(o, f)), fest = del.some(o => o.tipo === 'feriado'), dom = c.diaSemana(f) === 0;
    return el('button', { clase: 'dia' + (f === hoy() ? ' hoy' : '') + (fest || dom ? ' fest' : '') + (f === S.dia ? ' sel' : ''), 'aria-pressed': String(f === S.dia), 'aria-label': `${fmt(f, { day: 'numeric', month: 'long' })}${del.length ? ': ' + del.map(c.tituloCon).join(', ') : ''}`, onclick: () => { S.dia = S.dia === f ? '' : f; pintar(); } },
      el('span', {}, String(i + 1)), el('i', {}, del.slice(0, 3).map(o => el('b', { clase: 't-' + o.tipo }))));
  });
  const ver = S.dia ? lista.filter(o => cubre(o, S.dia)) : lista;
  return [cabeza('Calendario', botonIcono('mas', 'Agregar evento', () => dlgEvento(null, { fecha: S.dia || (S.mes === hoy().slice(0, 7) ? hoy() : ini) }))),
    el('section', { clase: 'mes' }, el('div', { clase: 'mover' }, botonIcono('izq', 'Mes anterior', () => mover(-1), 'claro'), el('h2', {}, mayus(fmt(ini, { month: 'long', year: 'numeric' }).replace(' de ', ' '))), botonIcono('der', 'Mes siguiente', () => mover(1), 'claro')),
      el('div', { clase: 'cuadro' }, ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => el('span', { clase: 'sem', 'aria-hidden': 'true' }, d)), Array.from({ length: hueco }, () => el('span')), celdas)),
    el('section', { clase: 'banda' }, el('h2', {}, S.dia ? mayus(larga(S.dia)) : 'Este mes'), ver.length ? ver.map(fila) : el('p', { clase: 'vacio' }, S.dia ? 'Nada este día.' : 'Nada este mes.'),
      S.dia && el('button', { clase: 'btn', onclick: () => dlgEvento(null, { fecha: S.dia }) }, ico('mas', 18), 'Agregar este día'))];
}

// ---------- Cine ----------
const CINES = { CP: 'Cineprox', CC: 'Cine Colombia' };
const proxima = p => p.fecha >= hoy();
const ficha = p => ({ titulo: p.titulo, original: p.original || '', anio: p.anio || (p.fecha || '').slice(0, 4), fecha: p.fecha || '', fechas: p.fechas || {}, urls: p.urls || {}, img: p.img || '' });
function poster(p, compacto) {
  const v = votosDe(p.clave), mio = v.includes(S.yo.uid), distintas = p.fechas.CP && p.fechas.CC && p.fechas.CP !== p.fechas.CC, dos = v.length > 1 ? 'Los dos. ' : '';
  return el('article', { clase: 'peli' },
    el('button', { clase: 'afiche', 'aria-label': `Ver ${p.titulo}${proxima(p) ? ` ${falta(p)}` : ''}`, onclick: () => dlgPeli(p) }, el('span', { clase: 'sinfoto' }, p.titulo), ' ', imagen(p.img, { alt: '' }), proxima(p) && el('span', { clase: 'plazo' }, falta(p))),
    el('button', { clase: 'querer' + (mio ? ' si' : ''), 'aria-pressed': String(mio), 'aria-label': dos + (mio ? `Quitar ${p.titulo} de las que queremos ver` : `Queremos ver ${p.titulo}`), onclick: () => votar(p) }, ico(v.length ? 'corazonLleno' : 'corazon', 20), dos && el('span', {}, 'Los dos')),
    el('strong', {}, p.titulo), el('small', {}, proxima(p) ? corta(p.fecha) : p.anio || (p.fecha || '').slice(0, 4)),
    compacto ? null : proxima(p) ? el('small', { clase: 'cines' }, distintas ? `Cineprox ${corta(p.fechas.CP)}, Cine Colombia ${corta(p.fechas.CC)}` : Object.keys(p.fechas).map(k => CINES[k]).join(' y ')) : p.original && el('small', {}, p.original));
}
const votar = p => {
  const quiero = !votosDe(p.clave).includes(S.yo.uid), habia = S.votos.find(x => x.id === p.clave);
  return intentar(() => D.guardar('votos', p.clave, { titulo: p.titulo, peli: ficha(p), vista: false, cuando: habia?.cuando || Date.now(), por: { ...(habia?.vista ? Object.fromEntries(Object.keys(habia.por || {}).map(k => [k, false])) : {}), [S.yo.uid]: quiero } }), quiero ? 'Agregada a las que queremos ver' : 'Quitada de la lista');
};
const marcarVista = (p, si) => intentar(() => D.guardar('votos', p.clave, { vista: si, ...(si ? { vistaEl: hoy() } : {}) }), si ? 'Marcada como vista' : 'De vuelta en la lista');

let relojBusca, corteBusca;
function buscar(t) {
  S.busca = t; clearTimeout(relojBusca); corteBusca?.abort();
  const q = t.trim();
  if (c.normal(q).length < 2) S.catalogo = { q: '', lista: [], estado: '' };
  else {
    S.catalogo = { q, lista: [], estado: 'buscando' };
    relojBusca = setTimeout(() => {
      const corte = corteBusca = new AbortController();
      const poner = x => { if (!corte.signal.aborted) { S.catalogo = { q, ...x }; pintarResultados(); } };
      buscarPelis(q, corte.signal, lista => poner({ lista, estado: 'listo' })).catch(e => { console.warn(e); poner({ lista: [], estado: 'error' }); });
    }, 350);
  }
  pintarResultados();
}
function pintarResultados() { const r = $('#resultados'); if (r) r.replaceChildren(...resultados().flat().filter(Boolean)); }
function cine() {
  return [cabeza('Cine'),
    el('div', { clase: 'filtros' }, el('div', { clase: 'lupa' }, ico('lupa', 20), el('input', { id: 'busca', type: 'search', enterkeyhint: 'search', autocomplete: 'off', placeholder: 'Buscar cualquier película', 'aria-label': 'Buscar cualquier película', valor: S.busca, oninput: e => buscar(e.target.value), onkeydown: e => { if (e.key === 'Enter') e.target.blur(); } }))),
    el('div', { id: 'resultados' }, resultados())];
}
function resultados() {
  const futuras = S.pelis.filter(proxima), q = c.normal(S.busca), cuadros = l => el('section', { clase: 'pelis' }, l.map(p => poster(p)));
  if (q.length >= 2) {
    const deCine = futuras.filter(p => c.normal(p.titulo + ' ' + p.original).includes(q)), k = S.catalogo;
    const repetida = r => S.pelis.some(p => [p.titulo, p.original].some(t => t && [r.titulo, r.original].some(x => x && c.normal(x) === c.normal(t))) && (!r.anio || Math.abs(r.anio - p.fecha.slice(0, 4)) <= 1));
    const resto = k.lista.filter(r => !repetida(r));
    return [
      deCine.length ? [el('h2', { clase: 'sub' }, 'Próximos estrenos'), cuadros(deCine)] : null,
      resto.length ? [el('h2', { clase: 'sub' }, deCine.length ? 'Más películas' : 'Películas'), cuadros(resto)] : null,
      el('p', { clase: 'vacio ancho', role: 'status' }, k.estado === 'buscando' ? 'Buscando…' : k.estado === 'error' ? 'No se pudo buscar. Revisa la conexión e intenta de nuevo.' : !resto.length && !deCine.length ? 'No encontré esa película. Prueba con otro nombre o con el título original.' : ''),
      resto.length ? el('p', { clase: 'fuente' }, 'Catálogo de Cinemeta, con títulos de Wikidata.') : null].flat(2);
  }
  const vistas = yaVistas(), lista = queremos();
  if (S.filtro === 'vistas' && !vistas.length) S.filtro = 'quiero';
  const ver = S.filtro === 'quiero' ? lista : S.filtro === 'vistas' ? vistas : S.filtro === 'todas' ? futuras : futuras.filter(p => p.fechas[S.filtro]);
  const chip = (k, t) => el('button', { clase: 'chip', 'aria-pressed': String(S.filtro === k), onclick: () => { S.filtro = k; pintar(); } }, t);
  return [el('div', { clase: 'chips filtro' }, chip('todas', 'Estrenos'), chip('quiero', lista.length ? `Queremos ver (${lista.length})` : 'Queremos ver'), chip('CP', 'Cineprox'), chip('CC', 'Cine Colombia'), vistas.length ? chip('vistas', 'Ya las vimos') : null),
    ver.length ? cuadros(ver) : el('p', { clase: 'vacio ancho' }, S.filtro === 'quiero' ? 'Busca una película, vieja o nueva, y toca el corazón para guardarla aquí.' : S.pelisFecha ? 'No hay estrenos próximos en la lista.' : 'Cargando la cartelera…'),
    S.pelisFecha && !['quiero', 'vistas'].includes(S.filtro) ? el('p', { clase: 'fuente' }, `Datos de cineprox.com y cinecolombia.com, revisados ${hace(Date.parse(S.pelisFecha))}. Las fechas pueden cambiar.`) : null];
}
function dlgPeli(p) {
  const voto = S.votos.find(x => x.id === p.clave), quieren = votosDe(p.clave), mio = quieren.includes(S.yo.uid), dato = el('p', { clase: 'dato' });
  const cuando = !proxima(p) ? '' : p.fechas.CP && p.fechas.CC && p.fechas.CP !== p.fechas.CC ? `Cineprox: ${larga(p.fechas.CP)}. Cine Colombia: ${larga(p.fechas.CC)}.` : `${mayus(larga(p.fecha))}, ${falta(p)}.`;
  const cerrar = f => async () => { if (await f()) d.close(); };
  const d = dialogo(p.titulo, el('div', { clase: 'ficha' }, imagen(p.img, { alt: `Afiche de ${p.titulo}` }), el('div', {},
    (p.original || !proxima(p)) && el('p', {}, [p.original, !proxima(p) && p.anio].filter(Boolean).join(', ')), cuando && el('p', {}, cuando), dato,
    voto?.vista ? el('button', { clase: 'btn fuerte', onclick: cerrar(() => marcarVista(p, false)) }, 'Volver a la lista')
      : el('button', { clase: 'btn' + (mio ? '' : ' fuerte'), onclick: cerrar(() => votar(p)) }, ico(mio ? 'corazonLleno' : 'corazon', 18), mio ? 'Quitar de la lista' : 'Queremos verla'),
    quieren.length ? el('button', { clase: 'btn', onclick: cerrar(() => marcarVista(p, true)) }, ico('check', 18), 'Ya la vimos') : null,
    el('button', { clase: 'btn', onclick: () => { d.close(); dlgEvento(null, { titulo: `${proxima(p) ? 'Cine' : 'Ver'}: ${p.titulo}`, fecha: proxima(p) ? p.fecha : hoy(), tipo: 'cine', avisos: ['h2', 1] }); } }, ico('calendario', 18), 'Agendar'),
    Object.entries(p.urls).filter(([, u]) => proxima(p) && /^https:\/\/www\.(cineprox|cinecolombia)\.com\//.test(u)).map(([k, u]) => el('a', { clase: 'btn', href: u, target: '_blank', rel: 'noopener' }, `Ver en ${CINES[k]}`, ico('enlace', 18))),
    /^tt\d+$/.test(p.clave) && el('a', { clase: 'btn', href: `https://www.imdb.com/title/${p.clave}/`, target: '_blank', rel: 'noopener' }, 'Ver en IMDb', ico('enlace', 18)))));
  if (/^tt/.test(p.clave)) detalles(p.clave).then(x => { dato.textContent = [x?.duracion && `Dura ${x.duracion}.`, x?.nota && `Nota en IMDb: ${x.nota}.`].filter(Boolean).join(' '); }).catch(() => {});
}

// ---------- Fotos ----------
function fotos() {
  const entrada = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: e => subir([...e.target.files]) });
  return [cabeza('Fotos', botonIcono('mas', 'Agregar fotos', () => entrada.click())), entrada,
    S.fotos.length ? el('section', { clase: 'galeria' }, S.fotos.map(f => el('button', { 'aria-label': f.texto || 'Abrir foto', onclick: () => dlgFoto(f) }, imagen(f.mini, { alt: f.texto || '' }), f.enWidget && el('span', { clase: 'enw', title: 'Sale en el widget' }, ico('celular', 16)))))
      : el('section', { clase: 'invita' }, mono(), el('h2', {}, 'La primera foto de ustedes'), el('p', {}, 'Las que agreguen aquí las ven los dos y rotan en el widget.'), el('button', { clase: 'btn fuerte', onclick: () => entrada.click() }, ico('subir', 18), 'Elegir fotos'))];
}
async function reducir(archivo, lado, max, q = 0.82) {
  const b = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(archivo); }));
  for (let l = lado; ; l *= 0.85) {
    const k = Math.min(1, l / Math.max(b.width, b.height)), cv = el('canvas'); cv.width = Math.round(b.width * k); cv.height = Math.round(b.height * k);
    cv.getContext('2d').drawImage(b, 0, 0, cv.width, cv.height);
    for (let z = q; z > 0.45; z -= 0.12) { const d = cv.toDataURL('image/jpeg', z); if (d.length < max) return d; }
  }
}
async function subir(archivos) {
  let bien = 0;
  for (const [i, a] of archivos.entries()) {
    decir(`Subiendo ${i + 1} de ${archivos.length}…`);
    try {
      const img = await reducir(a, 1600, 900000), mini = await reducir(a, 360, 40000);
      const id = await D.guardar('fotosGrandes', null, { img });
      await D.guardar('fotos', id, { mini, texto: '', por: S.yo.uid, creado: Date.now() + i, enWidget: true }); bien++;
    } catch (e) { console.error(e); }
  }
  decir(bien === archivos.length ? (bien === 1 ? 'Foto agregada' : `${bien} fotos agregadas`) : `Se agregaron ${bien} de ${archivos.length}. Las demás no se pudieron leer o subir.`);
}
function dlgFoto(f) {
  const img = imagen(f.mini, { alt: f.texto || '', loading: 'eager' });
  grande(f.id).then(g => { if (g) img.src = g; });
  const texto = el('input', { id: 'pie-foto', maxlength: 120, placeholder: 'Escribe algo de esta foto', 'aria-label': 'Texto de la foto', valor: f.texto || '' });
  const enw = el('input', { type: 'checkbox', id: 'en-widget' }); enw.checked = !!f.enWidget;
  const d = dialogo('Foto', el('div', { clase: 'foto' }, img, texto, el('label', { clase: 'marcar', for: 'en-widget' }, enw, 'Mostrar en el widget y en Inicio'), el('small', {}, `La agregó ${nombre(f.por)} el ${new Date(f.creado).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}`),
    el('div', { clase: 'botones' }, borrador(async () => { await D.borrar('fotos', f.id); await D.borrar('fotosGrandes', f.id); }, () => d.close()), el('button', { clase: 'btn fuerte', onclick: async () => { if (await intentar(() => D.guardar('fotos', f.id, { texto: texto.value.trim(), enWidget: enw.checked }), 'Guardado')) d.close(); } }, 'Guardar'))));
  d.classList.add('ancho');
}

// ---------- Planes ----------
const planesAbiertos = () => S.planes.filter(p => !p.hecho && !p.eventoId).sort((a, b) => (b.creado || 0) - (a.creado || 0));
function planes() {
  const con = S.planes.filter(p => !p.hecho && p.eventoId), hechos = S.planes.filter(p => p.hecho);
  const item = p => { const ev = p.eventoId && S.eventos.find(e => e.id === p.eventoId); return el('li', { clase: 'plan' + (p.hecho ? ' hecho' : '') },
    el('button', { clase: 'tick', role: 'checkbox', 'aria-checked': String(!!p.hecho), 'aria-label': `Hecho: ${p.titulo}`, onclick: () => intentar(() => D.guardar('planes', p.id, { hecho: !p.hecho })) }, p.hecho ? ico('check', 18) : null),
    el('button', { clase: 'cuerpo', onclick: () => dlgPlan(p) }, el('strong', {}, p.titulo), (ev || p.cuando) && el('small', {}, ev ? mayus(corta(ev.fecha)) : p.cuando), p.nota && el('small', { clase: 'nota' }, p.nota)),
    !p.hecho && !ev ? el('button', { clase: 'btn chico', onclick: () => dlgEvento(null, { titulo: p.titulo, nota: p.nota || '', fecha: '' }, p.id) }, ico('calendario', 18), 'Poner fecha') : null); };
  const grupo = (t, l) => l.length ? el('section', { clase: 'banda' }, el('h2', {}, t), el('ul', { clase: 'planes' }, l.map(item))) : null;
  return [cabeza('Planes', botonIcono('mas', 'Agregar plan', () => dlgPlan())),
    grupo('Todavía sin fecha', planesAbiertos()) || el('section', { clase: 'invita' }, el('h2', {}, '¿Qué quieren hacer juntos?'), el('p', {}, 'Anoten ideas aunque no tengan fecha. Cuando la tengan, pasan al calendario.'), el('button', { clase: 'btn fuerte', onclick: () => dlgPlan() }, ico('mas', 18), 'Agregar plan')),
    grupo('Ya tienen fecha', con), grupo('Ya lo hicimos', hechos)];
}
const dlgPlan = p => formulario(p ? 'Editar plan' : 'Nuevo plan', [['titulo', 'Plan', { required: true, maxlength: 80 }], ['cuando', 'Más o menos cuándo (opcional)', { maxlength: 60, placeholder: 'Ej.: segundo semestre de 2027' }], ['nota', 'Nota (opcional)', { area: true, maxlength: 500 }]], p || {},
  d => intentar(() => D.guardar('planes', p?.id, { ...d, creado: p?.creado || Date.now(), por: p?.por || S.yo.uid }), 'Guardado'), p && (() => D.borrar('planes', p.id)));

// ---------- Membresías ----------
function membresias() {
  const l = [...S.membresias].sort((a, b) => a.servicio.localeCompare(b.servicio));
  return [volver('Membresías'),
    el('section', { clase: 'banda' }, el('div', { clase: 'tit' }, el('h2', {}, l.length ? `${l.length} ${l.length === 1 ? 'activa' : 'activas'}` : 'Ninguna todavía'), el('button', { clase: 'btn chico', onclick: () => dlgMembresia() }, ico('mas', 18), 'Agregar')),
      l.map(m => {
        const o = c.esFecha(m.renueva) && c.ocurrencias(c.renovacion(m), hoy(), c.sumar(hoy(), 400))[0];
        return el('article', { clase: 'memb' }, el('button', { clase: 'cuerpo', onclick: () => dlgMembresia(m) }, el('strong', {}, m.servicio), el('small', {}, [m.titular && `A nombre de ${m.titular}`, m.costo].filter(Boolean).join(', ')), o && el('small', { clase: 'renueva' }, `Se renueva ${corta(o.fecha)} (${falta(o)})`), m.nota && el('small', { clase: 'nota' }, m.nota)),
          m.usuario && el('button', { clase: 'btn chico', onclick: () => copiar(m.usuario, 'Usuario copiado') }, ico('copiar', 18), m.usuario));
      })),
    el('section', { clase: 'banda suave' }, el('h2', {}, 'Las contraseñas, en Bitwarden'), el('p', {}, 'Aquí no se guardan. En Bitwarden pueden crear un espacio compartido gratis para dos personas, guardar ahí las claves y autocompletarlas en ambos celulares.'), el('a', { clase: 'btn', href: 'https://vault.bitwarden.com', target: '_blank', rel: 'noopener' }, 'Abrir Bitwarden', ico('enlace', 18)))];
}
const dlgMembresia = m => formulario(m ? 'Editar membresía' : 'Nueva membresía', [['servicio', 'Servicio', { required: true, maxlength: 40, placeholder: 'Ej.: Cine Fans' }], ['titular', 'A nombre de', { maxlength: 40 }], ['usuario', 'Usuario o correo (sin la contraseña)', { maxlength: 80, autocapitalize: 'none', autocomplete: 'off' }], ['renueva', 'Próxima renovación (opcional)', { type: 'date' }], ['ciclo', 'Se cobra', { opciones: [['', 'Una sola vez'], ['mensual', 'Cada mes'], ['anual', 'Cada año']] }], ['costo', 'Costo (opcional)', { maxlength: 30 }], ['nota', 'Nota (opcional)', { area: true, maxlength: 300, placeholder: 'Beneficios, número de socio…' }]], m || { ciclo: 'mensual' },
  d => intentar(() => D.guardar('membresias', m?.id, d), 'Guardado'), m && (() => D.borrar('membresias', m.id)));
const copiar = async (t, bien) => { try { await navigator.clipboard.writeText(t); decir(bien); } catch { decir('No se pudo copiar.'); } };

// ---------- Eventos ----------
function dlgEvento(ev, base = {}, planId) {
  const v = { tipo: 'compromiso', repite: '', avisos: [1], ...base, ...(ev || {}) };
  if (v.desde == null) v.desde = '';
  const d = formulario(ev ? 'Editar evento' : 'Nuevo evento', [
    ['titulo', '¿Qué es?', { required: true, maxlength: 80 }], ['tipo', 'Tipo', { opciones: TIPOS }], ['fecha', 'Fecha', { type: 'date', required: true, medio: true }], ['hora', 'Hora (opcional)', { type: 'time', medio: true }],
    ['hasta', 'Termina (opcional)', { type: 'date', medio: true }], ['repite', 'Se repite', { opciones: [['', 'No'], ['mensual', 'Cada mes'], ['anual', 'Cada año']], medio: true }],
    ['desde', 'Contar años desde (opcional)', { type: 'number', min: 1900, max: 2100, placeholder: 'Ej.: 2025', inputmode: 'numeric', si: x => x.repite === 'anual' }],
    ['avisos', 'Avisarnos a los dos', { varias: c.OPCIONES_AVISO }], ['nota', 'Nota (opcional)', { area: true, maxlength: 500 }]], v,
    async x => {
      if (x.hasta && x.hasta < x.fecha) { decir('La fecha final es anterior a la inicial.'); return null; }
      x.desde = x.repite === 'anual' && +x.desde ? +x.desde : null;
      if (x.avisos.includes('h2') && !x.hora) x.avisos = x.avisos.filter(a => a !== 'h2');
      return intentar(async () => { const id = await D.guardar('eventos', ev?.id, { ...x, por: ev?.por || S.yo.uid, creado: ev?.creado || Date.now() }); if (planId) await D.guardar('planes', planId, { eventoId: id }); return id; }, 'Guardado');
    }, ev && (async () => { await D.borrar('eventos', ev.id); for (const p of S.planes.filter(p => p.eventoId === ev.id)) await D.guardar('planes', p.id, { eventoId: '' }); }));
  const tipo = d.querySelector('[name=tipo]'), rep = d.querySelector('[name=repite]');
  tipo.addEventListener('change', () => { if (!ev && ['cumple', 'aniversario'].includes(tipo.value)) { rep.value = 'anual'; rep.dispatchEvent(new Event('change', { bubbles: true })); } });
}

// ---------- Diálogos ----------
function dialogo(titulo, ...cuerpo) {
  const d = el('dialog', { 'aria-label': titulo }, el('div', { clase: 'cab-d' }, el('h2', {}, titulo), botonIcono('x', 'Cerrar', () => d.close(), 'claro')), ...cuerpo);
  d.addEventListener('close', () => { const a = d.querySelector('#aviso'); if (a) document.body.append(a); d.remove(); });
  d.addEventListener('click', e => { if (e.target === d && !d.querySelector('form')) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
function borrador(borrar, luego) {
  let seguro = false;
  const b = el('button', { type: 'button', clase: 'btn liso peligro', onclick: async () => { if (!seguro) { seguro = true; b.lastChild.textContent = 'Toca otra vez para borrar'; setTimeout(() => { seguro = false; b.lastChild.textContent = 'Borrar'; }, 4000); return; } if (await intentar(async () => { await borrar(); return true; }, 'Borrado')) luego(); } }, ico('basura', 18), el('span', {}, 'Borrar'));
  return b;
}
function formulario(titulo, campos, valores, guardar, borrar) {
  const cajas = {};
  const leer = () => Object.fromEntries(campos.map(([k, , o]) => [k, o.varias ? o.varias.map(x => x[0]).filter((_, i) => cajas[k].querySelectorAll('input')[i].checked) : cajas[k].querySelector('input,select,textarea').value.trim()]));
  const f = el('form', { onsubmit: async e => { e.preventDefault(); const b = f.querySelector('.fuerte'); b.disabled = true; const r = await guardar(leer()); b.disabled = false; if (r) d.close(); }, onchange: () => condiciones() });
  for (const [k, texto, o] of campos) {
    const id = 'c-' + k, { opciones, varias, area, medio, si, ...a } = o; let e;
    if (varias) e = el('fieldset', {}, el('legend', {}, texto), el('div', { clase: 'chips' }, varias.map(([v, t]) => { const i = el('input', { type: 'checkbox' }); i.checked = (valores[k] || []).includes(v); return el('label', { clase: 'chip' }, i, t); })));
    else {
      const campo = opciones ? el('select', { id, name: k }, opciones.map(([v, t]) => el('option', { value: v }, t))) : el(area ? 'textarea' : 'input', { id, name: k, autocomplete: 'off', ...(area ? { rows: 3 } : { type: 'text' }), ...a });
      campo.value = valores[k] ?? ''; e = el('div', {}, el('label', { for: id }, texto), campo);
    }
    e.classList.add('campo'); if (medio) e.classList.add('medio'); cajas[k] = e; f.append(e);
  }
  const condiciones = () => { for (const [k, , o] of campos) if (o.si) cajas[k].hidden = !o.si(leer()); };
  const d = dialogo(titulo, f);
  f.append(el('div', { clase: 'botones' }, borrar ? borrador(borrar, () => d.close()) : null, el('button', { clase: 'btn fuerte' }, 'Guardar')));
  condiciones(); return d;
}

// ---------- Ajustes ----------
const esIphone = /iphone|ipad/i.test(navigator.userAgent), instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const aBytes = t => Uint8Array.from(atob((t + '='.repeat((4 - t.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
async function activarAvisos() {
  if (D.demo) return decir('Disponible cuando conectes Firebase.');
  if (!('PushManager' in window)) return decir(esIphone && !instalada ? 'Primero agrega la app a la pantalla de inicio y ábrela desde ahí.' : 'Este navegador no permite notificaciones.');
  if (await Notification.requestPermission() !== 'granted') return decir('El permiso de notificaciones quedó apagado.');
  const conf = await D.leer('config', 'push').catch(() => null);
  if (!conf?.publica) return decir('Falta ejecutar una vez el flujo «Avisos» en GitHub.');
  await intentar(async () => {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(conf.publica) });
    const j = JSON.stringify(sub), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint)))].slice(0, 10).map(x => x.toString(16).padStart(2, '0')).join('');
    await D.guardar('suscripciones', `${S.yo.uid}_${h}`, { json: j, uid: S.yo.uid, cuando: Date.now() }); return true;
  }, 'Listo: los recordatorios llegarán a este celular');
  pintar();
}
async function copiarWidget() {
  const codigo = fetch('./descargas/widget-iphone.js', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => t.replace('__DIRECCION__', new URL('./', location.href).href.split(/[?#]/)[0]));
  try {
    // Safari solo deja copiar durante el toque: se le entrega la promesa, no el texto ya descargado.
    if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': codigo.then(t => new Blob([t], { type: 'text/plain' })) })]);
    else await navigator.clipboard.writeText(await codigo);
    decir('Copiado. Pégalo en Scriptable.');
  } catch (e) { console.warn(e); decir('No se pudo copiar. Toca el botón otra vez.'); }
}
async function importar(archivo) {
  try {
    const d = JSON.parse(await archivo.text()); let n = 0;
    await Promise.all(['eventos', 'planes', 'membresias'].flatMap(col => (d[col] || []).map(x => D.guardar(col, x.id, { creado: Date.now() - n++, por: S.yo.uid, ...x }))));
    decir(`${n} elementos cargados`); return true;
  } catch (e) { console.error(e); decir(e?.code === 'permission-denied' ? 'Firebase no dio permiso. Revisa las reglas y los UID.' : 'Esos datos no se pudieron leer.'); }
}
const pegar = () => formulario('Pegar datos', [['datos', 'Contenido del archivo', { area: true, required: true, rows: 6 }]], {}, d => importar({ text: async () => d.datos }));
function exportar() {
  const limpio = JSON.stringify({ eventos: S.eventos, planes: S.planes, membresias: S.membresias }, null, 2), a = el('a', { href: URL.createObjectURL(new Blob([limpio], { type: 'application/json' })), download: `nosotros-${hoy()}.json` });
  document.body.append(a); a.click(); a.remove();
}
function ajustes() {
  const permiso = 'Notification' in window ? Notification.permission : 'no', entrada = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => e.target.files[0] && importar(e.target.files[0]) });
  const comparte = S.ubicaciones.some(u => u.id === S.yo.uid);
  const bloque = (t, ...x) => el('section', { clase: 'banda' }, el('h2', {}, t), x);
  return [volver('Ajustes'),
    !instalada && bloque('Instalar en este celular', el('p', {}, esIphone ? 'En Safari toca Compartir y luego «Agregar a inicio». Ábrela desde ese ícono para recibir recordatorios.' : 'En el menú de Chrome toca «Agregar a la pantalla principal» o «Instalar app».')),
    bloque('Recordatorios', el('p', {}, permiso === 'granted' ? 'Este celular tiene el permiso de notificaciones. Si no llegan, vuelve a activarlos.' : 'Actívenlos en cada celular. Llegan a partir de las 8 de la mañana.'), el('button', { clase: 'btn' + (permiso === 'granted' ? '' : ' fuerte'), onclick: activarAvisos }, ico('campana', 18), permiso === 'granted' ? 'Activar de nuevo' : 'Activar en este celular')),
    bloque('Ubicación', el('p', {}, 'Solo se guarda tu última ubicación, y solo la ve tu pareja. Se actualiza al abrir la app y, si lo permites, desde el widget.'), comparte ? el('button', { clase: 'btn', onclick: dejarDeUbicar }, 'Dejar de compartir') : el('button', { clase: 'btn', onclick: () => ubicar(true) }, ico('pin', 18), 'Compartir mi ubicación'), esIphone && el('button', { clase: 'btn liso', onclick: dlgUbicacion }, '¿El iPhone no te deja?')),
    bloque('Widget para iPhone', el('ol', {}, el('li', {}, 'Instala Scriptable desde la App Store (es gratis).'), el('li', {}, 'Copia el código con este botón.'), el('li', {}, 'En Scriptable toca +, pega el código, ponle nombre «Nosotros» y ejecútalo una vez para iniciar sesión.'), el('li', {}, 'En la pantalla de inicio agrega un widget de Scriptable, mantenlo presionado, elige «Editar widget» y en Script escoge «Nosotros».')), el('button', { clase: 'btn', onclick: copiarWidget }, ico('copiar', 18), 'Copiar código')),
    bloque('Widget para Android', el('ol', {}, el('li', {}, 'Descarga e instala la app del widget. Android pedirá permiso para instalar desde el navegador.'), el('li', {}, 'Ábrela e inicia sesión con tu misma cuenta. La dirección ya viene escrita.'), el('li', {}, 'Agrega el widget «Nosotros» a la pantalla principal.')), el('div', { clase: 'botones izq' }, el('a', { clase: 'btn', href: './descargas/nosotros-widget.apk', download: true }, ico('descargar', 18), 'Descargar'), el('button', { clase: 'btn', onclick: () => copiar(new URL('./', location.href).href.split(/[?#]/)[0], 'Dirección copiada') }, ico('copiar', 18), 'Copiar dirección'))),
    bloque('Datos', el('p', {}, 'Carga el archivo de datos iniciales una vez, o guarda una copia de eventos, planes y membresías.'), entrada, el('div', { clase: 'botones izq' }, el('button', { clase: 'btn', onclick: () => entrada.click() }, ico('subir', 18), 'Cargar archivo'), el('button', { clase: 'btn', onclick: pegar }, ico('copiar', 18), 'Pegar datos'), el('button', { clase: 'btn', onclick: exportar }, ico('descargar', 18), 'Guardar copia'))),
    bloque('Tu cuenta', el('div', { clase: 'botones izq' }, el('button', { clase: 'btn', onclick: () => formulario('Tu nombre', [['nombre', 'Nombre', { required: true, maxlength: 20 }]], { nombre: S.usuarios.find(u => u.id === S.yo.uid)?.nombre }, d => intentar(() => D.guardar('usuarios', S.yo.uid, d), 'Guardado')) }, 'Cambiar nombre'), el('button', { clase: 'btn', onclick: () => D.salir() }, ico('salir', 18), 'Cerrar sesión')))];
}
