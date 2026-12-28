// Comprueba que las reglas publicadas en Firebase sean las mismas de este repositorio (sin mostrar los UID).
import fs from 'fs';
import { firestore } from '../scripts/base.mjs';
import { getSecurityRules } from 'firebase-admin/security-rules';
if (!firestore()) process.exit(0);
const limpio = t => t.split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('//')).join('\n');
const vivas = (await getSecurityRules().getFirestoreRuleset()).source.map(s => s.content).join('\n');
const uids = [...new Set(vivas.match(/'[A-Za-z0-9]{28}'/g) || [])];
let t = vivas; uids.forEach((u, i) => { t = t.replaceAll(u, `'UID_${i + 1}'`); });
const iguales = limpio(t) === limpio(fs.readFileSync('firestore.rules', 'utf8'));
console.log(`cuentas: ${uids.length}, reglas publicadas ${iguales ? 'iguales' : 'DISTINTAS'} a las probadas`);
process.exit(iguales && uids.length === 2 ? 0 : 1);
