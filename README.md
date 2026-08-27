# Impresión3D-Cooperativa · InnovaTec

Sistema de pedidos de impresión 3D con vista pública para alumnos y panel
privado de administración para la cooperativa. Sin build (HTML + Tailwind
CDN + JavaScript modular), integrado con **Firebase** (Auth + Firestore +
Storage).

## Estructura de archivos

```
index.html            Vista pública: formulario de pedido + consulta de estado
admin/index.html       Panel privado (ruta discreta /admin, sin link visible en index.html)
css/styles.css          Estilos, animaciones y micro-interacciones compartidos
js/firebase-config.js   Configuración de tu proyecto Firebase (completar)
js/email-config.js       Configuración de EmailJS para las notificaciones (completar)
js/app.js               Lógica de la vista pública
js/admin.js             Lógica del panel de administración
assets/logo.svg          Isotipo oficial InnovaTec (SVG) — favicon + header público + panel admin
email-template.html      Plantilla de correo para pegar en EmailJS
firestore.rules          Reglas de seguridad de Firestore
storage.rules             Reglas de seguridad de Storage
```

> **Sobre el logo**: `assets/logo.svg` es el isotipo oficial provisto por la
> cooperativa (archivo de Affinity/Serif, sin texto, para fondo claro). Se usa
> tal cual en todos los lugares del sitio: favicon, header de `index.html`,
> login y dashboard de `admin/`. Lo único que se ajustó del archivo original
> es el `viewBox` (recortado al contorno del dibujo para que no aparezca
> diminuto y descentrado); **ningún trazo del logo fue modificado**.
>
> **En el correo NO se puede usar el SVG**: Gmail/Outlook no renderizan SVG en
> mails. Para el encabezado del email hace falta un **PNG** del mismo logo:
> exportá `assets/logo.svg` a PNG (p. ej. 240×240), subilo a un lugar público
> y pegá la URL en `LOGO_URL` dentro de `js/email-config.js`.

## 1. Crear y configurar el proyecto Firebase

1. Entrá a https://console.firebase.google.com y creá un proyecto nuevo
   (o usá uno existente).
2. **Agregar app web**: ícono `</>` en la pantalla principal del proyecto →
   registrá la app → copiá el objeto `firebaseConfig` que te muestra.
3. Pegá esos valores en [`js/firebase-config.js`](js/firebase-config.js),
   reemplazando los `TU_...`.
4. **Authentication** → pestaña "Sign-in method" → habilitá **Email/Password**.
   Después, en la pestaña "Users", agregá manualmente el usuario de la
   cooperativa (el email/contraseña con el que va a entrar a `/admin`).
5. **Firestore Database** → "Crear base de datos" → modo producción →
   elegí la región más cercana.
6. **Storage** → "Comenzar" → modo producción → misma región.
7. Publicá las reglas de seguridad incluidas en este repo:
   - Copiá el contenido de [`firestore.rules`](firestore.rules) dentro de
     Firestore → pestaña "Reglas" → pegar → Publicar.
   - Copiá el contenido de [`storage.rules`](storage.rules) dentro de
     Storage → pestaña "Reglas" → pegar → Publicar.

   (Alternativa con Firebase CLI, si preferís línea de comandos:
   `npm install -g firebase-tools`, `firebase login`, `firebase init`
   seleccionando Firestore + Storage y apuntando a los archivos de este
   repo, y luego `firebase deploy --only firestore:rules,storage:rules`.)

## 2. Notificación automática por email (EmailJS, gratis)

El envío de correo a `cooperativaetecum@gmail.com` se hace con
[EmailJS](https://www.emailjs.com), 100% desde el navegador, **sin backend y
sin necesitar el plan pago (Blaze) de Firebase** — el plan gratis de EmailJS
alcanza para 200 emails/mes.

1. Creá una cuenta gratis en https://www.emailjs.com
2. **Email Services** → agregá un servicio (por ejemplo, conectá una cuenta
   de Gmail). Anotá el **Service ID**.
3. **Email Templates** → creá una plantilla nueva, abrí el editor en modo
   código ("Code Editor") y pegá el contenido de
   [`email-template.html`](email-template.html). En la configuración del
   template:
   - **"To email"** → usá la variable `{{to_email}}` (se envía con el valor
     `cooperativaetecum@gmail.com` desde el formulario).
   - **"Reply To"** → usá `{{reply_to}}` (opcional: así "Responder" escribe
     directo al alumno).

   Anotá el **Template ID**.
4. **Account → General** → copiá tu **Public Key**.
5. Pegá los 3 valores en [`js/email-config.js`](js/email-config.js),
   reemplazando los `TU_...`.
6. **Logo del correo** (opcional pero recomendado): los clientes de email no
   renderizan SVG. Subí una versión **PNG/JPG** del logo a un lugar público
   (por ejemplo `assets/logo.png` en tu deploy de GitHub Pages / Firebase
   Hosting, o un archivo en Firebase Storage) y pegá su URL en `LOGO_URL`
   dentro de [`js/email-config.js`](js/email-config.js). Si la URL no carga,
   el correo igual se ve bien (encabezado con el degradado de marca).

El flujo de envío es **best-effort**: el pedido se guarda en Firestore antes
de intentar el correo, así que si EmailJS falla el pedido **no se pierde**
(queda un aviso en pantalla y en la consola).

Mientras esos valores no se completen, la app funciona igual (guarda el
pedido normalmente) pero **no** intenta enviar el email — queda un aviso en
la consola del navegador.

> Nota: EmailJS no adjunta el archivo 3D en el correo (los planes gratuitos
> limitan el tamaño de adjuntos). El email notifica los datos del pedido con
> un botón para descargar el archivo directamente desde Firebase Storage.

## 3. Correr la app localmente

Como usa Firebase Auth/Firestore, necesitás servirla por HTTP (no abrir el
`index.html` con doble clic):

```bash
npx serve .
```

- Vista pública: `http://localhost:3000`
- Panel de administración: `http://localhost:3000/admin/`

## 4. Seguridad — qué hay que saber

- El formulario público puede **crear** pedidos sin login (así lo pediste,
  para no exigirle cuenta al alumno) y la colección `pedidos` es de
  **lectura pública** para que el buscador de estado funcione sin
  autenticación. Esto significa que nombre, curso, email y estado de los
  pedidos son técnicamente accesibles por cualquiera que sepa consultar
  Firestore directamente (no solo desde la pantalla de "Consultar estado").
  Para un uso escolar interno esto suele ser un riesgo aceptable, pero si
  necesitás endurecerlo, la alternativa es mover la consulta de estado a
  una **Cloud Function callable** (requiere plan Blaze) que use el Admin
  SDK para leer Firestore server-side y devolver solo el estado, sin
  exponer la colección completa a lectura pública.
- **Solo** los usuarios que crees manualmente en Authentication pueden
  entrar a `/admin` y cambiar estados o borrar pedidos.
- Para un **visitante anónimo**, la vista pública no muestra ningún enlace
  al panel: se entra escribiendo `/admin` directamente en el navegador
  (guardala como favorito) o compartiendo la ruta solo con la cooperativa.
- Una vez que un usuario de la cooperativa **inicia sesión** (en `/admin`),
  Firebase Auth mantiene la sesión en ese navegador y la vista pública pasa
  a mostrar un enlace **"Panel de administración"** en el header, con un
  botón para **cerrar sesión**. Al cerrar sesión, el enlace desaparece
  automáticamente (sin recargar). Esto es solo un atajo de UI: la seguridad
  real la siguen aplicando las reglas de Firestore/Storage.

## 5. Comandos de Git para subir el proyecto a tu repositorio

Desde la carpeta del proyecto (`C:\Users\Usuario\Impresion3D-Cooperativa`):

```bash
git init
git add .
git commit -m "Sistema de pedidos de impresión 3D InnovaTec"
git branch -M main
git remote add origin https://github.com/NazarenoMoreno1/Impresion3D-Cooperativa.git
git push -u origin main
```

Si el repositorio remoto ya tiene commits (por ejemplo un README inicial
creado desde GitHub), primero traé esos cambios para no pisarlos:

```bash
git pull origin main --allow-unrelated-histories
```

y resolvé cualquier conflicto antes del `push`.
