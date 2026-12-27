import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export function firestore() {
  const t = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!t) { console.error('Falta el secreto FIREBASE_SERVICE_ACCOUNT en GitHub (Settings > Secrets and variables > Actions).'); process.exit(1); }
  let cuenta;
  try { cuenta = JSON.parse(t); } catch { console.error('FIREBASE_SERVICE_ACCOUNT no es un JSON válido. Pega el archivo completo.'); process.exit(1); }
  initializeApp({ credential: cert(cuenta) });
  return getFirestore();
}
// Colombia no cambia de hora: siempre UTC-5.
export function enColombia(d = new Date()) {
  const c = new Date(d.getTime() - 5 * 36e5);
  return { hoy: c.toISOString().slice(0, 10), minutos: c.getUTCHours() * 60 + c.getUTCMinutes() };
}
