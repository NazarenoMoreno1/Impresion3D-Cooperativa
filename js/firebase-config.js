// ================================================================
// CONFIGURACIÓN DE FIREBASE
// ----------------------------------------------------------------
// 1) Creá un proyecto en https://console.firebase.google.com
// 2) Agregá una "Web App" dentro del proyecto y copiá el objeto de
//    configuración que te da la consola (Project settings → General
//    → Your apps → SDK setup and configuration → "Config").
// 3) Pegá esos valores acá abajo, reemplazando los "TU_..." .
// 4) Habilitá en la consola: Authentication (método Email/Password),
//    Firestore Database y Storage. Ver README.md para el detalle
//    completo paso a paso, incluidas las reglas de seguridad.
// ================================================================
export const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID",
};

// Email de la cooperativa que recibe la notificación de cada pedido nuevo.
export const NOTIFY_EMAIL = "cooperativaetecum@gmail.com";
