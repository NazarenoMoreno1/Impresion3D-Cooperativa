// ================================================================
// CONFIGURACIÓN DE EMAILJS (notificación automática por correo)
// ----------------------------------------------------------------
// EmailJS envía el correo directamente desde el navegador, sin
// backend y sin necesitar el plan pago (Blaze) de Firebase. Es
// gratis hasta 200 emails/mes.
//
// 1) Creá una cuenta gratis en https://www.emailjs.com
// 2) "Email Services" → agregá un servicio (por ejemplo, conectá tu
//    cuenta de Gmail) → copiá el Service ID.
// 3) "Email Templates" → creá una plantilla nueva → abrí el editor
//    en modo código ("Code Editor") → pegá el contenido de
//    email-template.html → copiá el Template ID.
//    Importante: en la configuración del template, el campo
//    "To email" debe usar la variable {{to_email}} (ya se envía con
//    el valor de NOTIFY_EMAIL desde js/app.js).
// 4) "Account" → "General" → copiá tu Public Key.
// 5) Reemplazá los 3 valores de abajo por los tuyos.
// 6) En el template de EmailJS, poné en el campo "To email" la variable
//    {{to_email}} y en "Reply To" la variable {{reply_to}} (opcional, así
//    la cooperativa le responde directo al alumno).
// ================================================================
export const EMAILJS_PUBLIC_KEY = "0TgIf28eRAIToD702";
export const EMAILJS_SERVICE_ID = "service_4paaql3";
export const EMAILJS_TEMPLATE_ID = "template_15y9x4k";

// Email de la cooperativa que recibe la notificación de cada pedido nuevo.
export const NOTIFY_EMAIL = "cooperativaetecum@gmail.com";

// ----------------------------------------------------------------
// LOGO del encabezado del CORREO.
// El sitio usa assets/logo.svg en todos lados, pero los clientes de email
// (Gmail, Outlook) NO renderizan SVG. Para el mail hace falta un PNG del
// MISMO logo: exportá assets/logo.svg a PNG (p. ej. 240x240), subilo a un
// lugar público y pegá la URL acá. Opciones:
//   - assets/logo.png dentro de tu deploy (GitHub Pages / Firebase Hosting), o
//   - un archivo subido a Firebase Storage (usá su "download URL").
// Si la URL no carga, el correo igual se ve bien: el encabezado usa el
// degradado de marca + el texto "InnovaTec" como respaldo.
export const LOGO_URL =
  "https://nazarenomoreno1.github.io/Impresion3D-Cooperativa/assets/logo.png";
