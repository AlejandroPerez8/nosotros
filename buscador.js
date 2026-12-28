// Busca cualquier película: Cinemeta (catálogo abierto, sin clave) da la lista y los afiches; Wikidata, los títulos en español.
import { normal } from './comun.js';

const CINEMETA = 'https://v3-cinemeta.strem.io', WIKI = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const guardadas = new Map();
const pedir = async (url, corte, ms = 9000) => {
  const c = new AbortController(), r = setTimeout(() => c.abort(), ms), corta = () => c.abort();
  corte?.addEventListener('abort', corta);
  try { const x = await fetch(url, { signal: c.signal, referrerPolicy: 'no-referrer' }); if (!x.ok) throw new Error('Error ' + x.status); return await x.json(); } finally { clearTimeout(r); corte?.removeEventListener('abort', corta); }
};

export function leerCatalogo(j) {
  const vistas = new Set();
  return (j?.metas || []).filter(m => m.type === 'movie' && /^tt\d+$/.test(m.id) && m.name && !vistas.has(m.id) && vistas.add(m.id)).slice(0, 24)
    .map(m => ({ clave: m.id, titulo: String(m.name), original: '', anio: (String(m.releaseInfo || '').match(/\d{4}/) || [''])[0], fecha: '', fechas: {}, urls: {}, img: `https://images.metahub.space/poster/small/${m.id}/img` }));
}

/** Cambia el título al español cuando nombre y año coinciden. Si lo buscado es uno de sus nombres, usa ese. */
export function ponerTitulos(lista, entidades, q) {
  const busca = normal(q), deTodas = Object.values(entidades || {}).map(e => {
    const l = e.labels || {}, a = e.aliases || {}, d = e.descriptions || {};
    const es = [l['es-419'], ...(a['es-419'] || []), l.es, ...(a.es || [])].filter(Boolean).map(x => x.value);
    return { nombres: [l.mul, l.en, ...(a.mul || []), ...(a.en || [])].filter(Boolean).map(x => normal(x.value)), anio: ((d.en || d.es)?.value.match(/\b(?:18|19|20)\d\d\b/) || [''])[0], es, propio: (l['es-419'] || l.es)?.value };
  });
  return lista.map(p => {
    const e = deTodas.find(x => x.anio === p.anio && x.nombres.includes(normal(p.titulo)));
    if (!e) return p;
    const nuevo = e.es.find(t => normal(t) === busca) || e.es.find(t => normal(t).includes(busca)) || e.propio;
    return nuevo && normal(nuevo) !== normal(p.titulo) ? { ...p, titulo: nuevo[0].toUpperCase() + nuevo.slice(1), original: p.titulo } : p;
  });
}

async function enEspanol(lista, q, corte) {
  const ids = lista.slice(0, 15).map(p => 'P345=' + p.clave).join('|');
  const s = await pedir(WIKI + 'action=query&list=search&srlimit=20&srprop=&srsearch=' + encodeURIComponent('haswbstatement:' + ids), corte, 5000);
  const q2 = (s.query?.search || []).map(x => x.title).filter(x => /^Q\d+$/.test(x));
  if (!q2.length) return lista;
  const e = await pedir(WIKI + 'action=wbgetentities&props=labels|aliases|descriptions&languages=es-419|es|mul|en&ids=' + q2.join('|'), corte, 5000);
  return ponerTitulos(lista, e.entities, q);
}

/** Llama a `listo` con la lista y, si llegan después, otra vez con los títulos en español. */
export async function buscarPelis(q, corte, listo) {
  const k = normal(q);
  if (guardadas.has(k)) return listo(guardadas.get(k));
  const lista = leerCatalogo(await pedir(`${CINEMETA}/catalog/movie/top/search=${encodeURIComponent(q)}.json`, corte));
  let fin = false;
  const mejor = lista.length ? enEspanol(lista, q, corte).catch(() => lista) : Promise.resolve(lista);
  await Promise.race([mejor.then(() => { fin = true; }), new Promise(r => setTimeout(r, 900))]);
  if (corte?.aborted) return;
  if (!fin) listo(lista);
  const l = await mejor;
  if (corte?.aborted) return;
  guardadas.set(k, l); listo(l);
}

export async function detalles(clave) {
  if (!/^tt\d+$/.test(clave)) return null;
  const m = (await pedir(`${CINEMETA}/meta/movie/${clave}.json`)).meta || {};
  const min = parseInt(m.runtime, 10), nota = parseFloat(m.imdbRating);
  return { duracion: min > 0 ? (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? min % 60 + ' min' : ''}`.trim() : `${min} min`) : '', nota: nota > 0 ? nota.toFixed(1).replace('.', ',') : '' };
}
