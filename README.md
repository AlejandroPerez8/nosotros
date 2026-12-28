# Nosotros

App compartida para dos: calendario con cuenta regresiva y recordatorios, planes sin fecha, próximos estrenos, fotos, distancia y membresías. Funciona gratis con GitHub Pages, GitHub Actions y el plan Spark de Firebase.

El código es público, los datos no: solo entran las dos cuentas escritas en las reglas de Firebase. **No subas aquí** el archivo de datos iniciales ni la clave de la cuenta de servicio.

## Puesta en marcha (unos 30 minutos)

### 1. Firebase
1. En https://console.firebase.google.com crea un proyecto. Google Analytics no hace falta.
2. **Authentication → Comenzar → Correo electrónico/contraseña → Habilitar.**
3. **Authentication → Usuarios → Agregar usuario**, dos veces, una por persona. Copia el **UID** de cada uno.
4. **Authentication → Configuración → Acciones del usuario**: quita la marca que permite crear cuentas (registro).
5. **Firestore Database → Crear base de datos**, modo de producción, ubicación `southamerica-east1`.
6. **Firestore → Reglas**: pega el contenido de `firestore.rules`, cambia `UID_1` y `UID_2` por los dos UID y publica.
7. **Configuración del proyecto → General → Tus apps → Web (`</>`)**: registra la app y copia `apiKey`, `projectId` y `appId` en `config.json`. Esos tres valores pueden ser públicos; lo que protege los datos son las reglas.
8. **Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**. Este archivo sí es secreto: solo se usa en el paso 2.3.

### 2. GitHub
1. Crea un repositorio **público** llamado `nosotros` y sube esta carpeta:
   ```
   git init -b main
   git add .
   git commit -m "Primera versión"
   git remote add origin https://github.com/TU_USUARIO/nosotros.git
   git push -u origin main
   ```
   Si usas la página web de GitHub, revisa que también suba la carpeta `.github`.
2. **Settings → Pages**: Deploy from a branch, `main`, `/ (root)`. En un par de minutos la app queda en `https://TU_USUARIO.github.io/nosotros/`.
3. **Settings → Secrets and variables → Actions → New repository secret**: nombre `FIREBASE_SERVICE_ACCOUNT`, valor: todo el contenido del archivo del paso 1.8. Después borra el archivo de tu computador.
4. **Actions**: ejecuta una vez **Películas** y luego **Avisos** (botón *Run workflow*). Desde ahí corren solos: estrenos cada día y recordatorios cada hora.

### 3. En cada celular
1. Abre la dirección de la app, entra con tu correo y escribe tu nombre.
2. Instálala. En iPhone: Safari → Compartir → *Agregar a inicio*. En Android: menú de Chrome → *Instalar app*.
3. Abierta desde el ícono, ve a **Ajustes** (el engranaje): activa los recordatorios y comparte la ubicación.
4. En uno solo de los celulares: **Ajustes → Cargar archivo** con `datos-iniciales.json`.
5. Sigue ahí mismo los pasos del widget para iPhone o para Android.

## Lo que conviene saber
- **Recordatorios:** salen a partir de las 8 a. m. GitHub puede retrasarlos unos minutos, a veces más. En iPhone solo llegan si la app está en la pantalla de inicio (iOS 16.4 o posterior).
- **Distancia:** se actualiza al abrir la app y, más o menos cada media hora, desde los widgets que tengan permiso de ubicación. Solo se guarda la última posición. Cada uno la apaga en Ajustes.
- **Widgets:** el celular decide cada cuánto refrescarlos; no es al segundo.
- **Fotos:** se guardan comprimidas (hasta unos 700 KB). El plan gratuito tiene 1 GB, más de mil fotos. Guarden los originales en otra parte.
- **Cine:** los estrenos se leen de cineprox.com y cinecolombia.com. Si una página cambia su diseño, se conserva la última lista y el flujo *Películas* muestra una advertencia.
- **Contraseñas:** no se guardan aquí.
- Sin `config.json` completo, o agregando `?demo` a la dirección, la app abre con datos de ejemplo.

Iconos: Phosphor (MIT). Letras: Bodoni Moda y Figtree (OFL). `vendor/` contiene el SDK de Firebase (Apache 2.0) con solo lo que se usa.
