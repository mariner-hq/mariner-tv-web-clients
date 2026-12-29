const en = {
  tagline: 'Your media. Your server. Your rules, forever.',
  signIn: 'Sign in', signOut: 'Sign out', address: 'Server address',
  username: 'Username', password: 'Password', remember: 'Stay signed in on this TV',
  http: 'HTTP sends your password and session without encryption. Use HTTPS on untrusted networks.',
  invalid: 'Enter the server address including http:// or https:// and port, without a path.',
  loginFailed: 'Check your username and password and try again.',
  expired: 'Your session expired. Sign in again.',
  offline: 'Cannot reach Mariner. Check your connection and server address.',
  limit: 'Too many attempts. Wait a few minutes before trying again.',
  retry: 'Try again', change: 'Use another account', working: 'Connecting…',
  storage: 'Could not save your session on this TV.',
  localOnly: 'Signed out here. Revoke this session from another device.',
  device: 'Device information', back: 'Back', contrast: 'High contrast', dark: 'Mariner Dark',
}

const es: typeof en = {
  tagline: 'Tus archivos. Tu servidor. Tus reglas, para siempre.',
  signIn: 'Iniciar sesión', signOut: 'Cerrar sesión', address: 'Dirección del servidor',
  username: 'Usuario', password: 'Contraseña', remember: 'Mantener la sesión en este televisor',
  http: 'HTTP envía tus datos sin cifrar. Usa HTTPS en redes que no sean de confianza.',
  invalid: 'Escribe la dirección con http:// o https:// y el puerto, sin ruta.',
  loginFailed: 'Comprueba tu usuario y contraseña e inténtalo de nuevo.',
  expired: 'Tu sesión ha caducado. Inicia sesión de nuevo.',
  offline: 'No se pudo conectar. Comprueba la red y la dirección del servidor.',
  limit: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  retry: 'Reintentar', change: 'Cambiar de cuenta', working: 'Conectando…',
  storage: 'No se pudo guardar la sesión en este televisor.',
  localOnly: 'Sesión cerrada aquí. Revócala desde otro dispositivo.',
  device: 'Información del dispositivo', back: 'Volver', contrast: 'Alto contraste', dark: 'Mariner oscuro',
}

export const spanish = navigator.language.startsWith('es')
export const strings = spanish ? es : en
