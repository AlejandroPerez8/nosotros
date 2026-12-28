// Nosotros: widget para iPhone (se ejecuta en Scriptable).
// La primera vez, ejecútalo dentro de Scriptable para iniciar sesión.
const DIRECCION = '__DIRECCION__';
const K = 'nosotros.';
const NEGRO = new Color('#14130F'), MARFIL = new Color('#FBFAF6');
let tinta = NEGRO, suave = new Color('#69655B'); // tinta sobre marfil; con una foto detrás, al revés
const fm = FileManager.local(), carpeta = fm.joinPath(fm.cacheDirectory(), 'nosotros');
if (!fm.fileExists(carpeta)) fm.createDirectory(carpeta);
const leeK = k => Keychain.contains(K + k) ? Keychain.get(K + k) : '';
const pedir = async (url, op = {}) => {
  const r = new Request(url); r.timeoutInterval = 15; r.method = op.metodo || 'GET'; r.headers = op.cabeceras || {};
  if (op.cuerpo) r.body = op.cuerpo;
  const j = await r.loadJSON(), codigo = r.response.statusCode;
  if (codigo >= 400) { const e = new Error((j.error && (j.error.message || j.error)) || 'Error ' + codigo); e.codigo = codigo; throw e; }
  return j;
};

// ---- Sesión: se guarda un permiso renovable en el llavero del iPhone, nunca la contraseña ----
async function configuracion() {
  try { const c = await pedir(DIRECCION + 'config.json'); if (c.apiKey) { Keychain.set(K + 'cfg', JSON.stringify(c)); return c; } } catch (e) { /* sin conexión */ }
  const g = leeK('cfg'); if (!g) throw new Error('No se pudo leer la configuración de la app.'); return JSON.parse(g);
}
async function entrar(cfg) {
  const a = new Alert(); a.title = 'Nosotros'; a.message = 'Entra con la misma cuenta de la app.';
  a.addTextField('Correo', '').setEmailAddressKeyboard(); a.addSecureTextField('Contraseña', '');
  a.addAction('Entrar'); a.addCancelAction('Cancelar');
  if (await a.presentAlert() === -1) return false;
  try {
    const j = await pedir('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + cfg.apiKey, { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ email: a.textFieldValue(0).trim(), password: a.textFieldValue(1), returnSecureToken: true }) });
    Keychain.set(K + 'renovar', j.refreshToken); Keychain.set(K + 'uid', j.localId); Keychain.set(K + 'pase', JSON.stringify({ t: j.idToken, v: Date.now() + 3e6 }));
    return true;
  } catch (e) {
    const m = new Alert(); m.title = 'No se pudo entrar'; m.message = /INVALID|NOT_FOUND/.test(e.message) ? 'El correo o la contraseña no coinciden.' : e.message; m.addAction('Volver a intentar'); m.addCancelAction('Cancelar');
    return await m.presentAlert() === -1 ? false : entrar(cfg);
  }
}
async function pase(cfg) {
  const g = leeK('pase'); if (g) { const p = JSON.parse(g); if (p.v > Date.now()) return p.t; }
  const j = await pedir('https://securetoken.googleapis.com/v1/token?key=' + cfg.apiKey, { metodo: 'POST', cabeceras: { 'Content-Type': 'application/x-www-form-urlencoded' }, cuerpo: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(leeK('renovar')) });
  Keychain.set(K + 'renovar', j.refresh_token); Keychain.set(K + 'pase', JSON.stringify({ t: j.id_token, v: Date.now() + 3e6 }));
  return j.id_token;
}

// ---- Datos ----
const num = v => v ? Number(v.doubleValue !== undefined ? v.doubleValue : v.integerValue) : 0;
async function datos() {
  const ruta = fm.joinPath(carpeta, 'datos.json');
  try {
    const cfg = await configuracion(), cab = { Authorization: 'Bearer ' + await pase(cfg) }, uid = leeK('uid');
    const base = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/`;
    const [res, ubi] = await Promise.all([pedir(base + 'resumen/widget', { cabeceras: cab }), pedir(base + 'ubicaciones', { cabeceras: cab })]);
    const d = JSON.parse(res.fields.json.stringValue);
    d.lugares = (ubi.documents || []).map(x => ({ uid: x.name.split('/').pop(), lat: num(x.fields.lat), lng: num(x.fields.lng), cuando: num(x.fields.cuando) }));
    const yo = d.lugares.find(x => x.uid === uid);
    if (yo && Date.now() - yo.cuando > 10 * 6e4) await ubicarme(base, cab, uid, yo); // solo si ya la compartes en la app
    d.foto = await foto(base, cab, d.fotos || []); await monograma();
    d.cuando = Date.now(); fm.writeString(ruta, JSON.stringify(d));
    return d;
  } catch (e) {
    console.error(e);
    if (e.codigo === 400 && /TOKEN|USER/.test(e.message)) { Keychain.remove(K + 'renovar'); Keychain.remove(K + 'pase'); }
    if (fm.fileExists(ruta)) return JSON.parse(fm.readString(ruta));
    throw e;
  }
}
async function ubicarme(base, cab, uid, yo) {
  try {
    Location.setAccuracyToHundredMeters();
    const l = await Location.current(), cuando = Date.now();
    await pedir(`${base}ubicaciones/${uid}?currentDocument.exists=true&updateMask.fieldPaths=lat&updateMask.fieldPaths=lng&updateMask.fieldPaths=precision&updateMask.fieldPaths=cuando`, { metodo: 'PATCH', cabeceras: { ...cab, 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ fields: { lat: { doubleValue: l.latitude }, lng: { doubleValue: l.longitude }, precision: { integerValue: String(Math.round(l.horizontalAccuracy || 100)) }, cuando: { integerValue: String(cuando) } } }) });
    yo.lat = l.latitude; yo.lng = l.longitude; yo.cuando = cuando;
  } catch (e) { console.warn('Sin ubicación: ' + e); }
}
async function foto(base, cab, ids) {
  if (!ids.length) return '';
  const id = ids[Math.floor(Date.now() / 216e5) % ids.length], f = fm.joinPath(carpeta, id + '.jpg');
  if (!fm.fileExists(f)) try {
    const j = await pedir(base + 'fotosGrandes/' + id, { cabeceras: cab });
    fm.write(f, Data.fromBase64String(j.fields.img.stringValue.split(',')[1]));
  } catch (e) { console.warn('Sin foto: ' + e); return ''; }
  for (const x of fm.listContents(carpeta)) if (x.endsWith('.jpg') && !ids.includes(x.slice(0, -4))) fm.remove(fm.joinPath(carpeta, x)); // borradas en la app
  return id;
}

const rutaMono = fm.joinPath(carpeta, 'monograma.png');
async function monograma() {
  if (fm.fileExists(rutaMono)) return;
  try { const r = new Request(DIRECCION + 'iconos/monograma.png'); r.timeoutInterval = 10; fm.writeImage(rutaMono, await r.loadImage()); } catch (e) { console.warn('Sin monograma: ' + e); }
}

// ---- Cálculos ----
const p2 = n => String(n).padStart(2, '0'), hoy = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const utc = f => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)), faltan = f => Math.round((utc(f) - utc(hoy())) / 864e5);
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const corta = f => `${DIA[new Date(utc(f)).getUTCDay()]} ${+f.slice(8, 10)} ${MES[+f.slice(5, 7) - 1]}`;
function distancia(d) {
  const uid = leeK('uid'), a = d.lugares.find(x => x.uid === uid), b = d.lugares.find(x => x.uid !== uid);
  if (!a || !b) return null;
  const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2, km = 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
  const t = km < 0.15 ? 'Juntos' : km < 1 ? `${Math.round(km * 100) * 10} m` : km < 10 ? `${km.toFixed(1).replace('.', ',')} km` : `${String(Math.round(km)).replace(/\B(?=(\d{3})+$)/g, '.')} km`;
  const m = Math.round((Date.now() - Math.min(a.cuando, b.cuando)) / 6e4);
  return { t, hace: m < 5 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d` };
}

// ---- Dibujo ----
function fondo(id, w, h) {
  const c = new DrawContext(); c.size = new Size(w, h); c.opaque = true; c.respectScreenScale = true;
  c.setFillColor(MARFIL); c.fillRect(new Rect(0, 0, w, h));
  const f = id && fm.joinPath(carpeta, id + '.jpg');
  if (f && fm.fileExists(f)) {
    tinta = MARFIL; suave = new Color('#DDD8CA');
    const i = Image.fromFile(f), k = Math.max(w / i.size.width, h / i.size.height), W = i.size.width * k, H = i.size.height * k;
    c.drawImageInRect(i, new Rect((w - W) / 2, (h - H) * 0.35, W, H));
    for (let n = 0; n < 40; n++) { c.setFillColor(new Color('#0A0A08', 0.18 + 0.6 * (n / 39) ** 1.4)); c.fillRect(new Rect(0, h * n / 40, w, h / 40 + 0.6)); }
  }
  return c.getImage();
}
function texto(s, t, tam, color, fuerte = true, lineas = 1) {
  const x = s.addText(t); x.font = fuerte ? Font.semiboldSystemFont(tam) : Font.regularSystemFont(tam); x.textColor = color; x.lineLimit = lineas; x.minimumScaleFactor = 0.6; return x;
}
const bodoni = (s, t, tam, lineas = 1) => { const x = texto(s, t, tam, tinta, true, lineas); x.font = new Font('BodoniSvtyTwoITCTT-Bold', tam); return x; };
function marca(s, alto) {
  if (!fm.fileExists(rutaMono)) return;
  const i = s.addImage(Image.fromFile(rutaMono)); i.imageSize = new Size(alto * 1.443, alto); i.tintColor = tinta;
}
function cuenta(s, d, grande) {
  const e = d.eventos.find(x => (x.u || x.f) >= hoy());
  if (!e) { bodoni(s, '¿Qué sigue?', 21, 2); return e; }
  const n = faltan(e.f), fila = s.addStack(); fila.bottomAlignContent(); fila.spacing = 5;
  bodoni(fila, n > 0 ? String(n) : n === 0 ? 'Hoy' : 'Ahora', n > 0 ? grande : grande * 0.72);
  if (n > 0) texto(fila, n === 1 ? 'día' : 'días', 15, suave, false);
  bodoni(s, e.t, 17, 2); texto(s, corta(e.f), 12, suave, false);
  return e;
}
function km(s, d, tam = 15) {
  const x = distancia(d), f = s.addStack(); f.centerAlignContent(); f.spacing = 4;
  const i = f.addImage(SFSymbol.named('location.fill').image); i.imageSize = new Size(12, 12); i.tintColor = tinta;
  texto(f, x ? x.t : 'Sin distancia', tam, tinta); if (x && x.t !== 'Juntos' && x.hace !== 'ahora') texto(f, x.hace, 11, suave, false);
}
async function pelicula(s, d, ancho) {
  const p = (d.pelis || []).find(x => x.f >= hoy()); if (!p) return;
  const f = s.addStack(); f.spacing = 8; f.centerAlignContent();
  if (/^https:/.test(p.i || '')) try { const r = new Request(p.i); r.timeoutInterval = 8; const i = f.addImage(await r.loadImage()); i.imageSize = new Size(ancho, ancho * 1.5); i.cornerRadius = 3; i.applyFillingContentMode(); } catch (e) { /* sin afiche */ }
  const v = f.addStack(); v.layoutVertically(); const n = faltan(p.f);
  texto(v, n === 0 ? 'Hoy en cine' : n === 1 ? 'Mañana en cine' : `En cine en ${n} días`, 11, suave); texto(v, p.t, 14, tinta, true, 3);
}
async function armar(d, familia) {
  const w = new ListWidget(), T = { small: [170, 170], medium: [364, 170], large: [364, 382] }[familia] || [364, 382];
  w.backgroundImage = fondo(d.foto, ...T); w.url = DIRECCION; w.refreshAfterDate = new Date(Date.now() + 30 * 6e4);
  if (familia === 'small') { w.setPadding(12, 13, 12, 12); km(w, d, 13); w.addSpacer(); cuenta(w, d, 44); return w; }
  w.setPadding(14, 16, 14, 14);
  if (familia === 'medium') {
    const f = w.addStack(), a = f.addStack(); a.layoutVertically(); marca(a, 28); a.addSpacer(); cuenta(a, d, 50); f.addSpacer();
    const b = f.addStack(); b.layoutVertically(); b.size = new Size(150, 0); km(b, d); b.addSpacer(); await pelicula(b, d, 50); return w;
  }
  const c = w.addStack(); c.centerAlignContent(); marca(c, 44); c.addSpacer(); km(c, d, 17); w.addSpacer(); const e = cuenta(w, d, 76); w.addSpacer(12);
  for (const x of d.eventos.filter(x => x !== e && x.f >= hoy()).slice(0, 2)) { const f = w.addStack(); texto(f, x.t, 13, tinta, false); f.addSpacer(8); const n = faltan(x.f); texto(f, n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`, 13, tinta); w.addSpacer(3); }
  w.addSpacer(10); await pelicula(w, d, 48); return w;
}
function mensaje(t) { const w = new ListWidget(); w.backgroundColor = MARFIL; w.url = config.runsInWidget ? 'scriptable:///run/' + encodeURIComponent(Script.name()) : DIRECCION; texto(w, t, 14, NEGRO, true, 5); return w; }

let w;
if (DIRECCION.startsWith('__')) w = mensaje('Copia este código desde Ajustes en la app Nosotros.');
else if (!leeK('renovar') && config.runsInWidget) w = mensaje('Toca aquí para iniciar sesión.');
else try {
  if (!leeK('renovar') && !(await entrar(await configuracion()))) w = mensaje('Falta iniciar sesión.');
  else w = await armar(await datos(), config.widgetFamily || 'large');
} catch (e) { console.error(e); w = mensaje(leeK('renovar') ? 'No se pudo cargar. ' + e.message : 'Abre Scriptable y ejecuta «' + Script.name() + '» para volver a entrar.'); }
if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
Script.complete();
