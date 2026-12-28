// Copia temporal de la base para comprobar que las reglas nuevas aceptan lo que ya está guardado. No imprime contenidos y se borra al terminar.
import fs from 'fs';
import { firestore } from '../scripts/base.mjs';
const db = firestore(); if (!db) process.exit(0);
const base = {};
for (const col of ['usuarios', 'eventos', 'planes', 'membresias', 'votos', 'fotos', 'fotosGrandes', 'ubicaciones']) base[col] = Object.fromEntries((await db.collection(col).get()).docs.map(d => [d.id, d.data()]));
const w = await db.doc('resumen/widget').get(); if (w.exists) base.resumen = { widget: w.data() };
let t = JSON.stringify(base);
const uids = [...new Set([...Object.keys(base.usuarios), ...Object.keys(base.ubicaciones)])];
uids.forEach((u, i) => { t = t.replaceAll(u, 'u' + (i + 1)); });
fs.writeFileSync(process.env.DATOS, t, { mode: 0o600 });
console.log('cuentas:', uids.length);
