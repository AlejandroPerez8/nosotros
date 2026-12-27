// Una vez al día: lee los próximos estrenos en las páginas públicas de Cineprox y Cine Colombia.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { esFecha, fusionarPelis } from '../comun.js';
import { enColombia, firestore } from './base.mjs';

const MESES = { ENE: '01', FEB: '02', MAR: '03', ABR: '04', MAY: '05', JUN: '06', JUL: '07', AGO: '08', SEP: '09', OCT: '10', NOV: '11', DIC: '12' };
const dd = x => String(x).padStart(2, '0');

export async function cineprox(pagina, url = 'https://www.cineprox.com/') {
  await pagina.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // La lista carga después que la página, a veces solo al bajar.
  for (let i = 0; i < 25; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const n = await pagina.evaluate(() => { scrollBy(0, 900); return [...document.querySelectorAll('span,p')].filter(e => !e.children.length && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(e.textContent.trim())).length; });
    if (n && i > 2) break;
  }
  // Cada estreno: una fecha dd/mm/aaaa junto a su título y su afiche.
  const l = await pagina.evaluate(() => [...document.querySelectorAll('span,p')].filter(e => !e.children.length && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(e.textContent.trim())).map(e => {
    let caja = e; for (let i = 0; i < 7 && caja.parentElement && !caja.querySelector('img'); i++) caja = caja.parentElement;
    const img = caja.querySelector('img'), src = img ? img.src : '', previo = e.previousElementSibling;
    return { id: (src.match(/\/(\d+)\.\w+(\?|$)/) || [])[1] || '', titulo: ((previo && previo.textContent) || (img && img.alt) || '').trim(), f: e.textContent.trim(), img: src };
  }));
  if (!l.length) throw new Error('la página no mostró ningún estreno');
  return l.filter(x => x.titulo && x.f).map(x => {
    const [d, m, a] = x.f.split('/'), slug = x.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return { cine: 'CP', titulo: x.titulo, fecha: `${a}-${dd(m)}-${dd(d)}`, img: x.img.split('?')[0], url: x.id ? `https://www.cineprox.com/detalle-pelicula/${x.id}-${slug}` : 'https://www.cineprox.com/' };
  }).filter(x => esFecha(x.fecha));
}

export async function cinecolombia(pagina, url = 'https://www.cinecolombia.com/films/?vista=estrenos') {
  await pagina.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pagina.waitForSelector('article a[href*="/peliculas/"]', { timeout: 60000 });
  await new Promise(r => setTimeout(r, 2500));
  for (let i = 0; i < 6; i++) { // «Ver más»
    const antes = await pagina.$$eval('article', n => n.length);
    const hay = await pagina.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /^ver m[aá]s/i.test(x.textContent.trim())); if (b) b.click(); return !!b; });
    if (!hay) break;
    await new Promise(r => setTimeout(r, 2000));
    if (await pagina.$$eval('article', n => n.length) === antes) break;
  }
  const l = await pagina.$$eval('article', n => n.map(e => {
    const f = e.querySelector('[data-testid="release-date-banner"]'), a = e.querySelector('a[href*="/peliculas/"]'), h = e.querySelector('h3'), i = e.querySelector('img');
    return f && a && h ? { f: f.textContent, url: a.href, original: h.textContent.trim(), titulo: ((h.nextElementSibling && h.nextElementSibling.tagName === 'P' && h.nextElementSibling.textContent) || h.textContent).trim(), img: i ? i.src : '' } : null;
  }).filter(Boolean));
  return l.map(x => {
    const m = x.f.toUpperCase().match(/(\d{1,2})\s+([A-Z]{3})[A-Z.]*\s+(\d{4})/);
    return { cine: 'CC', titulo: x.titulo, original: x.original, fecha: m && MESES[m[2]] ? `${m[3]}-${MESES[m[2]]}-${dd(m[1])}` : '', img: x.img, url: x.url };
  }).filter(x => esFecha(x.fecha));
}

export function combinar(previo, frescas, hoy) {
  const crudas = [], fuentes = { ...(previo.fuentes || {}) };
  for (const cine of ['CP', 'CC']) {
    if (frescas[cine]?.length) { crudas.push(...frescas[cine]); fuentes[cine] = hoy; } else crudas.push(...(previo.crudas || []).filter(x => x.cine === cine)); // si una página falla, se conserva lo anterior
  }
  return { actualizado: new Date().toISOString(), fuentes, pelis: fusionarPelis(crudas, hoy), crudas: crudas.filter(x => x.fecha >= hoy) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { default: puppeteer } = await import('puppeteer-core');
  const { hoy } = enColombia(), ruta = new URL('../datos/peliculas.json', import.meta.url), frescas = {};
  const nav = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [k, f] of [['CP', cineprox], ['CC', cinecolombia]]) {
    const p = await nav.newPage(), fallos = [];
    p.on('requestfailed', r => fallos.push(`${r.failure()?.errorText} ${new URL(r.url()).host}`));
    p.on('response', r => { if (r.status() >= 400) fallos.push(`${r.status()} ${r.url().split('?')[0].slice(0, 90)}`); });
    try { await p.setViewport({ width: 1600, height: 1000 }); frescas[k] = await f(p); console.log(k, frescas[k].length, 'estrenos'); } catch (e) { 
      console.error(`::warning::${k} no se pudo leer: ${e.message}`);
      console.error('Texto de la página:', (await p.evaluate(() => document.body?.innerText || '').catch(() => '')).replace(/\s+/g, ' ').slice(-900)); // pista para arreglarlo
      console.error('Muestra:', await p.evaluate(() => {
        const e = [...document.querySelectorAll('*')].filter(x => !x.children.length && /^pronto$/i.test(x.textContent.trim()));
        const i = [...document.querySelectorAll('img[src*="pantallas"]')].pop();
        return e.length + ' «Pronto». ' + [e.at(-1)?.parentElement?.outerHTML, i?.parentElement?.parentElement?.outerHTML].join(' ### ').replace(/\s+/g, ' ').slice(0, 1500);
      }).catch(x => x.message));
      console.error('Imágenes:', await p.$$eval('img', n => n.length + ' ' + [...new Set(n.map(i => new URL(i.src, location).host))].join(',')).catch(() => ''));
      console.error('Peticiones fallidas:', [...new Set(fallos)].slice(0, 12).join(' | ') || 'ninguna');
    }
    await p.close();
  }
  await nav.close();
  if (!frescas.CP?.length && !frescas.CC?.length) { console.error('Ninguna de las dos páginas respondió. Se conserva la cartelera anterior.'); process.exit(1); }
  const r = combinar(JSON.parse(fs.readFileSync(ruta, 'utf8')), frescas, hoy);
  fs.writeFileSync(ruta, JSON.stringify(r, null, 1));
  const { crudas, ...publico } = r;
  const db = firestore();
  if (db) await db.doc('resumen/pelis').set({ json: JSON.stringify(publico) });
  else console.log('::notice::Falta el secreto FIREBASE_SERVICE_ACCOUNT; la lista quedó solo en el repositorio.');
  console.log(r.pelis.length, 'películas en total');
  process.exit(0);
}
