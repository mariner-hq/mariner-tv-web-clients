const en = {
  everyone: 'Subtitles for everyone', personal: 'Only me',
  create: 'Create party', join: 'Join', leave: 'Leave party', ready: 'Ready', waiting: 'Not ready',
  start: 'Start', live: 'Live', lobby: 'Lobby', chat: 'Chat', send: 'Send', ended: 'Party ended',
  empty: 'No parties available', reconnect: 'Reconnecting…', minimum: 'Waiting for another viewer',
}
const translations: Record<string, typeof en> = {
  en,
  es: {
    everyone: 'Subtítulos para todos', personal: 'Solo para mí',
    create: 'Crear sala', join: 'Unirse', leave: 'Salir de la sala', ready: 'Listo', waiting: 'No listo',
    start: 'Empezar', live: 'En directo', lobby: 'Sala de espera', chat: 'Chat', send: 'Enviar', ended: 'Sala cerrada',
    empty: 'No hay salas disponibles', reconnect: 'Reconectando…', minimum: 'Esperando a otra persona',
  },
  fr: {
    everyone: 'Sous-titres pour tout le monde', personal: 'Pour moi uniquement',
    create: 'Créer une salle', join: 'Rejoindre', leave: 'Quitter la salle', ready: 'Prêt', waiting: 'Pas prêt',
    start: 'Démarrer', live: 'En cours', lobby: 'Salon', chat: 'Discussion', send: 'Envoyer', ended: 'Salle fermée',
    empty: 'Aucune salle disponible', reconnect: 'Reconnexion…', minimum: 'En attente d’une autre personne',
  },
  de: {
    everyone: 'Untertitel für alle', personal: 'Nur für mich',
    create: 'Gruppe erstellen', join: 'Beitreten', leave: 'Gruppe verlassen', ready: 'Bereit', waiting: 'Nicht bereit',
    start: 'Starten', live: 'Live', lobby: 'Lobby', chat: 'Chat', send: 'Senden', ended: 'Gruppe aufgelöst',
    empty: 'Keine Gruppen verfügbar', reconnect: 'Verbindung wird wiederhergestellt…', minimum: 'Warten auf weitere Zuschauer',
  },
  pt: {
    everyone: 'Legendas para todos', personal: 'Só para mim',
    create: 'Criar sala', join: 'Entrar', leave: 'Sair da sala', ready: 'Pronto', waiting: 'Não pronto',
    start: 'Iniciar', live: 'Ao vivo', lobby: 'Sala de espera', chat: 'Conversa', send: 'Enviar', ended: 'Sala encerrada',
    empty: 'Nenhuma sala disponível', reconnect: 'Reconectando…', minimum: 'À espera de outra pessoa',
  },
  ar: {
    everyone: 'الترجمة للجميع', personal: 'لي فقط',
    create: 'إنشاء غرفة', join: 'انضمام', leave: 'مغادرة الغرفة', ready: 'جاهز', waiting: 'غير جاهز',
    start: 'بدء', live: 'مباشر', lobby: 'غرفة الانتظار', chat: 'الدردشة', send: 'إرسال', ended: 'انتهت الجلسة',
    empty: 'لا توجد غرف متاحة', reconnect: 'جارٍ إعادة الاتصال…', minimum: 'بانتظار مشاهد آخر',
  },
}
export const labels = () => translations[document.documentElement.lang] ?? en
