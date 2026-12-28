// Capa de datos. Con config.json completo usa Firebase; sin él, abre en modo demostración (nada se guarda).

const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function conectar() {
  let cfg = {};
  try { cfg = await (await fetch('./config.json', { cache: 'no-store' })).json(); } catch { /* sin conexión o sin archivo */ }
  if (cfg.apiKey) { try { localStorage.setItem('config', JSON.stringify(cfg)); } catch { /* lleno */ } }
  else try { cfg = JSON.parse(localStorage.getItem('config')) || {}; } catch { cfg = {}; }
  if (cfg.apiKey && !location.search.includes('demo')) return firebase(cfg);
  return demo();
}

async function firebase(cfg) {
  // La entrada solo necesita las cuentas; la base de datos, que pesa más, llega en paralelo sin frenarla.
  const base = import('./vendor/firebase-base.js'); base.catch(() => {});
  const U = await import('./vendor/firebase-cuentas.js');
  const app = U.initializeApp(cfg);
  const auth = U.initializeAuth(app, { persistence: [U.indexedDBLocalPersistence, U.browserLocalPersistence] });
  let abierta;
  const conBase = () => abierta = abierta || base.catch(() => import('./vendor/firebase-base.js')).then(F => ({ F, db: F.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }) })).catch(e => { abierta = null; throw e; });
  // Sin conexión, Firestore guarda en el celular y sincroniza después; no hay que quedarse esperando.
  const sinEsperar = p => Promise.race([p, new Promise(r => setTimeout(r, 5000))]);
  return {
    demo: false,
    sesion: cb => U.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, correo: u.email } : null)),
    entrar: (correo, clave) => U.signInWithEmailAndPassword(auth, correo, clave),
    recuperar: correo => U.sendPasswordResetEmail(auth, correo),
    salir: () => U.signOut(auth),
    // cb recibe (lista, vieneDelServidor)
    escuchar: (col, cb, error, op = {}) => {
      let dejar = null, fin = false;
      conBase().then(({ F, db }) => {
        if (fin) return;
        dejar = F.onSnapshot(op.orden ? F.query(F.collection(db, col), F.orderBy(op.orden, 'desc'), F.limit(op.limite || 500)) : F.collection(db, col),
          { includeMetadataChanges: true }, s => cb(s.docs.map(d => ({ ...d.data(), id: d.id })), !s.metadata.fromCache), error);
      }).catch(error);
      return () => { fin = true; dejar?.(); };
    },
    leer: async (col, id) => { const { F, db } = await conBase(), s = await F.getDoc(F.doc(db, col, id)); return s.exists() ? { ...s.data(), id } : null; },
    guardar: async (col, id, datos) => { id = id || nuevoId(); const { id: _, ...d } = datos, { F, db } = await conBase(); await sinEsperar(F.setDoc(F.doc(db, col, id), d, { merge: true })); return id; },
    borrar: async (col, id) => { const { F, db } = await conBase(); return sinEsperar(F.deleteDoc(F.doc(db, col, id))); },
  };
}

async function demo() {
  const { hoyLocal, sumar } = await import('./comun.js');
  const h = hoyLocal(), ahora = Date.now();
  const T = {
    usuarios: { yo: { nombre: 'Sol' }, tu: { nombre: 'Luna' } },
    eventos: {
      a: { titulo: 'Cena de aniversario', fecha: sumar(h, 12), hora: '19:30', repite: 'anual', desde: +h.slice(0, 4) - 1, tipo: 'aniversario', avisos: [7, 1], nota: 'Reservar mesa en la terraza' },
      b: { titulo: 'Cumpleaños de Luna', fecha: sumar(h, 25), repite: 'anual', tipo: 'cumple', avisos: [15, 1, 0], nota: '' },
      c: { titulo: 'Viaje a la playa', fecha: sumar(h, 74), hasta: sumar(h, 79), hora: '09:20', tipo: 'viaje', avisos: [30, 7, 1], nota: 'Llevar bloqueador' },
      d: { titulo: 'Almuerzo con la familia', fecha: sumar(h, 5), hora: '13:00', tipo: 'compromiso', avisos: ['h2', 1], nota: '' },
    },
    planes: {
      a: { titulo: 'Ver el amanecer en un páramo', cuando: 'Cuando haya un puente', nota: '', creado: ahora },
      b: { titulo: 'Clase de cerámica', cuando: '', nota: 'Que sea un sábado', creado: ahora - 1 },
      c: { titulo: 'Aprender a bailar salsa', cuando: 'Este año', nota: '', hecho: true, creado: ahora - 2 },
    },
    votos: {}, fotos: {}, fotosGrandes: {}, suscripciones: {}, resumen: {}, config: {},
    membresias: { a: { servicio: 'Club de cine', titular: 'Sol', usuario: 'sol@ejemplo.com', renueva: sumar(h, 18), ciclo: 'mensual', costo: '$ 20.000', nota: '' } },
    ubicaciones: { tu: { lat: 6.2006, lng: -75.5744, precision: 20, cuando: ahora - 9 * 6e4 }, yo: { lat: 6.3373, lng: -75.5579, precision: 20, cuando: ahora - 2 * 6e4 } },
  };
  const oyentes = {}, lista = c => Object.entries(T[c] || (T[c] = {})).map(([id, d]) => ({ ...d, id }));
  const avisar = c => (oyentes[c] || []).forEach(f => f());
  return {
    demo: true,
    sesion: cb => cb({ uid: 'yo', correo: 'demo' }), entrar: async () => {}, recuperar: async () => {}, salir: async () => {},
    escuchar: (c, cb, _e, op = {}) => {
      const f = () => { const l = lista(c); if (op.orden) l.sort((x, y) => (y[op.orden] || 0) - (x[op.orden] || 0)); cb(l, true); };
      (oyentes[c] = oyentes[c] || []).push(f); queueMicrotask(f); return () => {};
    },
    leer: async (c, id) => T[c]?.[id] ? { ...T[c][id], id } : null,
    guardar: async (c, id, datos) => { id = id || nuevoId(); const { id: _, ...d } = datos; T[c] = T[c] || {}; T[c][id] = { ...T[c][id], ...d }; avisar(c); return id; },
    borrar: async (c, id) => { delete T[c]?.[id]; avisar(c); },
  };
}
