// Prueba firestore.rules en el emulador: lo que hace la app debe pasar y lo demás debe rechazarse.
// Si existe DATOS (copia temporal de la base), comprueba además que todo lo ya guardado siga siendo válido. No imprime contenidos.
import fs from 'fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, deleteDoc, collection, query, orderBy, limit, setLogLevel } from 'firebase/firestore';
setLogLevel('silent');
const rules = fs.readFileSync('firestore.rules', 'utf8').replaceAll('UID_1', 'u1').replaceAll('UID_2', 'u2');
const env = await initializeTestEnvironment({ projectId: 'demo-nosotros', firestore: { rules } });
const yo = env.authenticatedContext('u1').firestore(), ella = env.authenticatedContext('u2').firestore(), otro = env.authenticatedContext('x').firestore(), nadie = env.unauthenticatedContext().firestore();
let n = 0, mal = 0;
const caso = async (nombre, p) => { n++; try { await p; } catch (e) { mal++; console.error('FALLA', nombre, String(e.message || e).slice(0, 200)); } };
const si = (nombre, db, ruta, d) => caso('sí: ' + nombre, assertSucceeds(setDoc(doc(db, ruta), d, { merge: true })));
const no = (nombre, db, ruta, d) => caso('no: ' + nombre, assertFails(setDoc(doc(db, ruta), d, { merge: true })));
const ahora = Date.now(), jpg = t => 'data:image/jpeg;base64,' + 'A'.repeat(t);
const E = { titulo: 'Cena', tipo: 'compromiso', fecha: '2027-01-09', hora: '19:30', hasta: '', repite: '', desde: null, avisos: ['h2', 1], nota: '', por: 'u1', creado: ahora };
const P = { titulo: 'El padrino', original: 'The Godfather', anio: '1972', fecha: '', fechas: {}, urls: {}, img: 'https://ejemplo/x.jpg' };
const U = { lat: 6.2, lng: -75.57, precision: 16, cuando: ahora };

await si('evento', yo, 'eventos/a', E);
await si('evento anual con años', ella, 'eventos/b', { ...E, repite: 'anual', desde: 2020, por: 'u2' });
await si('editar el evento del otro', ella, 'eventos/a', { ...E, titulo: 'Cena juntos' });
await si('plan', yo, 'planes/a', { titulo: 'Páramo', cuando: '', nota: '', creado: ahora, por: 'u1' });
await si('marcar plan', ella, 'planes/a', { hecho: true });
await si('ponerle fecha al plan', yo, 'planes/a', { eventoId: 'a' });
await si('membresía', yo, 'membresias/a', { servicio: 'Cine', titular: '', usuario: '', renueva: '2027-01-15', ciclo: 'mensual', costo: '$ 20.000', nota: '' });
await si('voto', yo, 'votos/tt1', { titulo: 'El padrino', peli: P, vista: false, cuando: ahora, por: { u1: true } });
await si('voto de la otra persona', ella, 'votos/tt1', { titulo: 'El padrino', peli: { ...P, fecha: '2027-01-01', fechas: { CP: '2027-01-01' }, urls: { CP: 'https://a' } }, vista: false, cuando: ahora, por: { u2: true } });
await si('vista', yo, 'votos/tt1', { vista: true, vistaEl: '2026-12-28' });
await si('foto grande', yo, 'fotosGrandes/a', { img: jpg(899000) });
await si('foto', yo, 'fotos/a', { mini: jpg(39000), texto: '', por: 'u1', creado: ahora, enWidget: true });
await si('texto de la foto', ella, 'fotos/a', { texto: 'Playa', enWidget: false });
await si('resumen', yo, 'resumen/widget', { json: '{}', cuando: ahora });
await si('nombre', yo, 'usuarios/u1', { nombre: 'Alejo' });
await si('primera ubicación desde Scriptable', ella, 'ubicaciones/u2', { lat: 6.33, lng: -75.55, precision: 65, cuando: ahora });
await si('actualizar ubicación', ella, 'ubicaciones/u2', { ...U, lat: 6 });
await si('ubicación', yo, 'ubicaciones/u1', U);
await si('suscripción', yo, 'suscripciones/u1_a', { json: '{}', uid: 'u1', cuando: ahora });
await si('renovar suscripción', yo, 'suscripciones/u1_a', { json: '{"a":1}', uid: 'u1', cuando: ahora });
for (const col of ['eventos', 'planes', 'membresias', 'votos', 'ubicaciones', 'usuarios', 'resumen']) {
  await caso('leer ' + col, assertSucceeds(getDocs(collection(ella, col))));
  await caso('un extraño no lee ' + col, assertFails(getDocs(collection(otro, col))));
  await caso('sin sesión no lee ' + col, assertFails(getDocs(collection(nadie, col))));
}
await caso('fotos en orden', assertSucceeds(getDocs(query(collection(yo, 'fotos'), orderBy('creado', 'desc'), limit(500)))));
await caso('config', assertSucceeds(getDoc(doc(yo, 'config/push'))));

await no('extraño', otro, 'eventos/z', E); await no('sin sesión', nadie, 'eventos/z', E);
await no('ubicación del otro', yo, 'ubicaciones/u2', U); await no('nombre del otro', yo, 'usuarios/u2', { nombre: 'x' });
await caso('borrar ubicación del otro', assertFails(deleteDoc(doc(yo, 'ubicaciones/u2'))));
await no('latitud imposible', yo, 'ubicaciones/u1', { ...U, lat: 100 }); await no('latitud en texto', yo, 'ubicaciones/u1', { ...U, lat: '6' });
await no('evento sin título', yo, 'eventos/z', { ...E, titulo: '' }); await no('título enorme', yo, 'eventos/a', { titulo: 'x'.repeat(5000) });
await no('nota enorme', yo, 'eventos/a', { nota: 'x'.repeat(9000) }); await no('campo inventado', yo, 'eventos/a', { extra: 1 });
await no('tipo inventado', yo, 'eventos/a', { tipo: 'otro' }); await no('fecha rara', yo, 'eventos/a', { fecha: 'mañana' }); await no('aviso raro', yo, 'eventos/a', { avisos: [999] });
await no('plan con hecho en texto', yo, 'planes/a', { hecho: 'sí' }); await no('contraseña en membresía', yo, 'membresias/a', { clave: 'x' });
await no('voto a nombre de un extraño', yo, 'votos/tt1', { por: { x: true } }); await no('película con campo inventado', yo, 'votos/tt1', { peli: { otro: 1 } });
await no('foto que no es jpeg', yo, 'fotosGrandes/z', { img: 'data:text/html,hola' }); await no('miniatura enorme', yo, 'fotos/a', { mini: jpg(70000) });
await no('otro resumen', yo, 'resumen/pelis', { json: '{}', cuando: ahora }); await no('config', yo, 'config/push', { publica: 'x' });
await no('suscripción ajena', yo, 'suscripciones/u2_a', { json: '{}', uid: 'u2', cuando: ahora }); await no('pasar mi suscripción a otro', yo, 'suscripciones/u1_a', { uid: 'u2' });
await no('apropiarse de una suscripción', ella, 'suscripciones/u1_a', { uid: 'u2', json: '{}', cuando: ahora });
for (const r of ['privado/x', 'avisosEnviados/x', 'suscripciones/u1_a']) await caso('no se lee ' + r, assertFails(getDoc(doc(yo, r))));
await caso('borrar evento', assertSucceeds(deleteDoc(doc(ella, 'eventos/b')))); await caso('dejar de compartir', assertSucceeds(deleteDoc(doc(ella, 'ubicaciones/u2'))));

if (process.env.DATOS && fs.existsSync(process.env.DATOS)) {
  const base = JSON.parse(fs.readFileSync(process.env.DATOS, 'utf8'));
  for (const [col, docs] of Object.entries(base)) {
    let malos = 0;
    for (const [id, d] of Object.entries(docs)) {
      const db = ['usuarios', 'ubicaciones'].includes(col) && id === 'u2' ? ella : yo;
      try { await assertSucceeds(setDoc(doc(db, col, id), d)); } catch { malos++; console.error(`  ${col}: campos ${Object.entries(d).map(([k, v]) => `${k}:${v === null ? 'null' : Array.isArray(v) ? 'lista' : typeof v}${typeof v === 'string' ? v.length : ''}`).join(', ')}`); }
    }
    n++; if (malos) mal++;
    console.log(`guardados en ${col}: ${Object.keys(docs).length}, no válidos: ${malos}`);
  }
}
await env.cleanup();
console.log(`${n - mal} de ${n} pruebas pasaron`);
process.exit(mal ? 1 : 0);
