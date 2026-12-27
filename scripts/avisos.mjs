// Cada hora: envía los recordatorios que toquen y deja al día el resumen de los widgets.
// El registro de GitHub es público, así que aquí solo se imprimen cantidades.
import { pathToFileURL } from 'node:url';
import * as webpush from 'web-push';
import { avisosPendientes, resumenWidget } from '../comun.js';
import { enColombia, firestore } from './base.mjs';

const lista = async q => (await q.get()).docs.map(d => ({ ...d.data(), id: d.id }));

export async function correr(db, push, { hoy, minutos }, sitio) {
  // Claves para las notificaciones: se crean solas la primera vez.
  let claves = (await db.doc('privado/vapid').get()).data();
  if (!claves) { claves = push.generateVAPIDKeys(); await db.doc('privado/vapid').set(claves); }
  await db.doc('config/push').set({ publica: claves.publicKey });
  push.setVapidDetails(sitio, claves.publicKey, claves.privateKey);

  const [eventos, membresias, votos, usuarios, subs, fotos] = await Promise.all([
    lista(db.collection('eventos')), lista(db.collection('membresias')), lista(db.collection('votos')), lista(db.collection('usuarios')), lista(db.collection('suscripciones')),
    lista(db.collection('fotos').where('enWidget', '==', true).select('enWidget')),
  ]);

  const pendientes = avisosPendientes({ eventos, membresias, hoy, minutos });
  let enviados = 0, fallidos = 0;
  if (subs.length) for (const a of pendientes) {
    const marca = db.collection('avisosEnviados').doc(a.id.replace(/\//g, '_'));
    if ((await marca.get()).exists) continue;
    const r = await Promise.all(subs.map(async s => {
      try { await push.sendNotification(JSON.parse(s.json), JSON.stringify({ id: a.id, titulo: a.titulo, cuerpo: a.cuerpo, ir: './#calendario' }), { TTL: 6 * 3600, urgency: 'high' }); return true; } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await db.doc('suscripciones/' + s.id).delete(); // celular que ya no existe
        else console.error('Envío fallido, código', e.statusCode || 'de red');
        return false;
      }
    }));
    // Si no le llegó a nadie, se intenta de nuevo en la próxima hora.
    if (r.some(Boolean)) { enviados++; await marca.set({ cuando: Date.now(), fecha: a.fecha }); } else fallidos++;
  }

  const pelis = JSON.parse((await db.doc('resumen/pelis').get()).data()?.json || '{}').pelis || [];
  const json = JSON.stringify(resumenWidget({
    eventos, membresias, pelis, hoy, fotos: fotos.map(f => f.id).sort(), nombres: Object.fromEntries(usuarios.map(u => [u.id, u.nombre])),
    votos: Object.fromEntries(votos.map(v => [v.id, Object.fromEntries(Object.entries(v.por || {}).filter(x => x[1]))])),
  }));
  if ((await db.doc('resumen/widget').get()).data()?.json !== json) await db.doc('resumen/widget').set({ json, cuando: Date.now() });
  return { eventos: eventos.length, celulares: subs.length, pendientes: pendientes.length, enviados, fallidos };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = firestore();
  if (!db) { console.log('::notice::Falta el secreto FIREBASE_SERVICE_ACCOUNT; no hay nada que enviar todavía.'); process.exit(0); }
  const [dueno, repo] = (process.env.GITHUB_REPOSITORY || 'ejemplo/nosotros').split('/');
  console.log(await correr(db, webpush, enColombia(), `https://${dueno.toLowerCase()}.github.io/${repo}/`));
  process.exit(0);
}
