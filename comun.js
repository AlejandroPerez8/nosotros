// Lógica compartida entre la app (navegador) y los scripts automáticos (Node).
// Todo lo de fechas trabaja con textos 'AAAA-MM-DD', sin zonas horarias.

const p2 = n => String(n).padStart(2, '0');
export const iso = (a, m, d) => `${a}-${p2(m)}-${p2(d)}`;
const utc = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d); };
const deUtc = t => { const x = new Date(t); return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
export const sumar = (f, n) => deUtc(utc(f) + n * 864e5);
export const diasEntre = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const diaSemana = f => new Date(utc(f)).getUTCDay(); // 0 = domingo
export const diasDelMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
export const esFecha = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && deUtc(utc(f)) === f;
export const hoyLocal = (d = new Date()) => iso(d.getFullYear(), d.getMonth() + 1, d.getDate());

const siguienteLunes = f => sumar(f, (8 - diaSemana(f)) % 7);
const nDomingo = (a, m, n) => { const f = iso(a, m, 1); return sumar(f, (7 - diaSemana(f)) % 7 + 7 * (n - 1)); };
const nSabado = (a, m, n) => { const f = iso(a, m, 1); return sumar(f, (6 - diaSemana(f) + 7) % 7 + 7 * (n - 1)); };

export function pascua(a) {
  const x = a % 19, b = Math.floor(a / 100), c = a % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * x + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((x + 11 * h + 22 * l) / 451);
  return iso(a, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}

// Festivos de Colombia: Ley 51 de 1983 (Ley Emiliani) y Ley 2578 de 2026 (Virgen de Chiquinquirá).
export function feriados(a) {
  const P = pascua(a), fijo = (m, d, t) => [iso(a, m, d), t], lunes = (m, d, t) => [siguienteLunes(iso(a, m, d)), t];
  const lista = [
    fijo(1, 1, 'Año Nuevo'), lunes(1, 6, 'Reyes Magos'), lunes(3, 19, 'San José'),
    [sumar(P, -3), 'Jueves Santo'], [sumar(P, -2), 'Viernes Santo'],
    fijo(5, 1, 'Día del Trabajo'), [sumar(P, 43), 'Ascensión del Señor'], [sumar(P, 64), 'Corpus Christi'],
    [sumar(P, 71), 'Sagrado Corazón'], lunes(6, 29, 'San Pedro y San Pablo'),
    fijo(7, 20, 'Día de la Independencia'), fijo(8, 7, 'Batalla de Boyacá'), lunes(8, 15, 'Asunción de la Virgen'),
    lunes(10, 12, 'Día de la Diversidad Étnica'), lunes(11, 1, 'Todos los Santos'), lunes(11, 11, 'Independencia de Cartagena'),
    fijo(12, 8, 'Inmaculada Concepción'), fijo(12, 25, 'Navidad'),
  ];
  if (a >= 2027) lista.push(lunes(7, 9, 'Virgen de Chiquinquirá'));
  return lista.map(([fecha, titulo]) => ({ fecha, titulo, tipo: 'feriado' })).sort((x, y) => x.fecha < y.fecha ? -1 : 1);
}

export function especiales(a) {
  return [
    [iso(a, 2, 14), 'San Valentín'], [nDomingo(a, 5, 2), 'Día de la Madre'], [nDomingo(a, 6, 3), 'Día del Padre'],
    [nSabado(a, 9, 3), 'Amor y Amistad'], [iso(a, 10, 31), 'Halloween'], [iso(a, 12, 7), 'Día de las Velitas'],
    [iso(a, 12, 24), 'Nochebuena'], [iso(a, 12, 31), 'Fin de año'],
  ].map(([fecha, titulo]) => ({ fecha, titulo, tipo: 'especial' }));
}

// Todas las veces que cae un evento entre dos fechas (incluidas).
export function ocurrencias(ev, desde, hasta) {
  if (!esFecha(ev.fecha)) return [];
  const largo = esFecha(ev.hasta) && ev.hasta > ev.fecha ? diasEntre(ev.fecha, ev.hasta) : 0;
  const fechas = [], [a0, m0, d0] = ev.fecha.split('-').map(Number);
  const poner = f => { if (sumar(f, largo) >= desde && f <= hasta) fechas.push(f); };
  if (ev.repite === 'anual') {
    for (let a = +desde.slice(0, 4) - 1; a <= +hasta.slice(0, 4); a++) if (a >= Math.min(a0, ev.desde || a0)) poner(iso(a, m0, Math.min(d0, diasDelMes(a, m0))));
  } else if (ev.repite === 'mensual') {
    let a = Math.max(a0, +desde.slice(0, 4) - 1), m = a === a0 ? m0 : 1;
    for (; iso(a, m, 1) <= hasta; m === 12 ? (a++, m = 1) : m++) poner(iso(a, m, Math.min(d0, diasDelMes(a, m))));
  } else poner(ev.fecha);
  return fechas.map(fecha => {
    const anios = ev.repite === 'anual' && ev.desde ? +fecha.slice(0, 4) - ev.desde : 0;
    return { id: ev.id, fecha, hasta: largo ? sumar(fecha, largo) : '', hora: ev.hora || '', titulo: ev.titulo, nota: ev.nota || '', tipo: ev.tipo || 'compromiso', anios: anios > 0 ? anios : 0, avisos: ev.avisos || [] };
  });
}

// Una membresía con fecha de renovación se comporta como un evento más.
export const renovacion = m => ({
  id: 'm-' + m.id, titulo: 'Se renueva ' + m.servicio, fecha: m.renueva, tipo: 'membresia',
  repite: m.ciclo === 'mensual' || m.ciclo === 'anual' ? m.ciclo : '', nota: m.costo ? 'Costo: ' + m.costo : '', avisos: [3, 0],
});

const orden = (x, y) => (x.fecha + (x.hora || '99') + x.titulo) < (y.fecha + (y.hora || '99') + y.titulo) ? -1 : 1;

export function agenda({ eventos = [], membresias = [], desde, hasta, festivos = true }) {
  const lista = [];
  for (const e of eventos) lista.push(...ocurrencias(e, desde, hasta));
  for (const m of membresias) if (esFecha(m.renueva)) lista.push(...ocurrencias(renovacion(m), desde, hasta));
  if (festivos) for (let a = +desde.slice(0, 4); a <= +hasta.slice(0, 4); a++) {
    lista.push(...feriados(a).concat(especiales(a)).filter(f => f.fecha >= desde && f.fecha <= hasta));
  }
  return lista.sort(orden);
}

export const tituloCon = o => o.anios ? `${o.titulo}: ${o.anios} ${o.anios === 1 ? 'año' : 'años'}` : o.titulo;

// ---- Recordatorios ----
export const OPCIONES_AVISO = [['h2', '2 horas antes'], [0, 'El mismo día'], [1, '1 día antes'], [3, '3 días antes'], [7, '1 semana antes'], [15, '15 días antes'], [30, '1 mes antes']];

// hoy: 'AAAA-MM-DD', minutos: minutos desde medianoche (hora de Colombia).
export function avisosPendientes({ eventos = [], membresias = [], hoy, minutos }) {
  const pend = [], fuentes = eventos.concat(membresias.filter(m => esFecha(m.renueva)).map(renovacion));
  for (const ev of fuentes) for (const a of ev.avisos || []) {
    if (a === 'h2') {
      if (!/^\d{2}:\d{2}$/.test(ev.hora || '')) continue;
      const [h, m] = ev.hora.split(':').map(Number);
      for (const dia of [0, 1]) for (const o of ocurrencias(ev, sumar(hoy, dia), sumar(hoy, dia))) {
        const falta = dia * 1440 + h * 60 + m - minutos;
        if (o.fecha === sumar(hoy, dia) && falta > 0 && falta <= 150) pend.push({ id: `${ev.id}_${o.fecha}_h2`, titulo: tituloCon(o), cuerpo: [`Hoy a las ${hora12(ev.hora)}`, o.nota].filter(Boolean).join('. '), fecha: o.fecha });
      }
      continue;
    }
    if (minutos < 8 * 60 || minutos > 21 * 60) continue; // de día, a partir de las 8
    const f = sumar(hoy, a);
    for (const o of ocurrencias(ev, f, f)) if (o.fecha === f) {
      const cuando = a === 0 ? 'Es hoy' : a === 1 ? 'Es mañana' : `Faltan ${a} días`;
      pend.push({ id: `${ev.id}_${f}_${a}`, titulo: tituloCon(o), cuerpo: [cuando + (o.hora ? `, a las ${hora12(o.hora)}` : ''), o.nota].filter(Boolean).join('. '), fecha: f });
    }
  }
  return pend;
}
export const hora12 = h => { const [x, m] = h.split(':').map(Number); return `${x % 12 || 12}:${p2(m)} ${x < 12 ? 'a. m.' : 'p. m.'}`; };

// ---- Distancia ----
export function distanciaKm(a, b) {
  const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
export const textoDistancia = km => km < 0.15 ? 'Juntos' : km < 1 ? `${Math.round(km * 100) * 10} m` : km < 10 ? `${km.toFixed(1).replace('.', ',')} km` : `${String(Math.round(km)).replace(/\B(?=(\d{3})+$)/g, '.')} km`;

// ---- Películas ----
export const normal = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bla pelicula\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const palabra = t => normal(t).split(' ').find(w => w.length > 4 && !['entre', 'sobre', 'desde', 'hasta'].includes(w)) || '';

function misma(a, b) {
  if (Math.abs(diasEntre(a.fecha, b.fecha)) > 35) return false;
  for (const x of [a.titulo, a.original]) for (const y of [b.titulo, b.original]) {
    const n = normal(x), m = normal(y);
    if (!n || !m) continue;
    if (n === m || n.startsWith(m + ' ') || m.startsWith(n + ' ')) return true;
    if (a.fecha === b.fecha && palabra(x) && palabra(x) === palabra(y)) return true;
  }
  return false;
}
const MENORES = new Set('a al con de del el en la las lo los of por que te tu un una y'.split(' '));
const bonito = t => {
  const letras = t.replace(/[^\p{L}]/gu, ''), may = letras.replace(/[^\p{Lu}]/gu, '');
  if (may.length < letras.length * 0.7) return t;
  let inicio = true;
  return t.toLowerCase().replace(/([\p{L}\p{N}]+)([^\p{L}\p{N}]*)/gu, (_, w, fin) => {
    const r = inicio || !MENORES.has(w) ? w[0].toUpperCase() + w.slice(1) : w;
    inicio = /[:¡¿.]/.test(fin);
    return r + fin;
  });
};

// Une las listas de los dos cines en una sola, sin repetidas. Cada item: {cine:'CP'|'CC', titulo, original?, fecha, img, url}
export function fusionarPelis(items, hoy) {
  const lista = [];
  for (const it of [...items].sort((a, b) => a.cine < b.cine ? -1 : 1)) { // primero Cine Colombia: trae mejor escritura
    if (!esFecha(it.fecha) || it.fecha < hoy) continue;
    const ya = lista.find(p => !p.fechas[it.cine] && misma(p, it));
    if (ya) {
      ya.fechas[it.cine] = it.fecha; ya.urls[it.cine] = it.url || '';
      if (it.fecha < ya.fecha) ya.fecha = it.fecha;
      if (it.cine === 'CP' && it.img) ya.img = it.img; // los afiches de Cine Colombia solo se ven en su propia página
    } else lista.push({ clave: normal(it.titulo).replace(/ /g, '-').slice(0, 80), titulo: bonito(it.titulo.trim()), original: it.original && normal(it.original) !== normal(it.titulo) ? it.original : '', fecha: it.fecha, fechas: { [it.cine]: it.fecha }, urls: { [it.cine]: it.url || '' }, img: it.cine === 'CP' ? it.img || '' : '' });
  }
  return lista.sort((a, b) => (a.fecha + a.titulo) < (b.fecha + b.titulo) ? -1 : 1);
}

// ---- Resumen que leen los widgets ----
/** Las películas con corazón que faltan por ver: primero las que están por estrenarse y luego las últimas que agregaron. */
export function porVer({ votos = [], pelis = [], hoy, vistas = false }) {
  return votos.filter(v => vistas ? v.vista : !v.vista && Object.values(v.por || {}).some(Boolean)).map(v => {
    const p = pelis.find(x => x.clave === v.id) || {}, g = v.peli || {}, fecha = p.fecha || g.fecha || '';
    return { clave: v.id, titulo: p.titulo || g.titulo || v.titulo || 'Sin título', original: p.original || g.original || '', anio: g.anio || fecha.slice(0, 4), fecha, fechas: p.fechas || g.fechas || {}, urls: p.urls || g.urls || {}, img: p.img || g.img || '', cuando: v.cuando || 0 };
  }).sort((a, b) => { const x = a.fecha >= hoy ? a.fecha : '9', y = b.fecha >= hoy ? b.fecha : '9'; return x < y ? -1 : x > y ? 1 : b.cuando - a.cuando || (a.titulo < b.titulo ? -1 : 1); });
}

export function resumenWidget({ eventos, membresias, pelis = [], votos = [], fotos = [], nombres = {}, hoy }) {
  const fin = sumar(hoy, 400);
  const lista = agenda({ eventos, membresias, desde: hoy, hasta: fin, festivos: false }).filter(o => o.tipo !== 'membresia').slice(0, 40)
    .map(o => ({ f: o.fecha, u: o.hasta, h: o.hora, t: tituloCon(o) }));
  return {
    eventos: lista,
    feriados: [...feriados(+hoy.slice(0, 4)), ...feriados(+hoy.slice(0, 4) + 1)].filter(f => f.fecha >= hoy).slice(0, 20).map(f => ({ f: f.fecha, t: f.titulo })),
    pelis: porVer({ votos, pelis, hoy }).slice(0, 30).map(p => ({ f: p.fecha >= hoy ? p.fecha : '', t: p.titulo, i: p.img })),
    fotos: fotos.slice(0, 30), nombres,
  };
}
