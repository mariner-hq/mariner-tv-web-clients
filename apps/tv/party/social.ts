const en = {
  away: 'Away', you: 'You', history: 'Chat history', react: 'React', latest: 'Latest messages',
  names: ['Love', 'Fire', 'Laugh', 'Like', 'Wow', 'Sad', 'Adore', 'Thanks', 'Celebrate', 'Relieved'],
}
const translations: Record<string, typeof en> = {
  en,
  es: {
    away: 'Ausente', you: 'Tú', history: 'Historial del chat', react: 'Reaccionar', latest: 'Últimos mensajes',
    names: ['Amor', 'Fuego', 'Risa', 'Me gusta', 'Sorpresa', 'Tristeza', 'Me encanta', 'Gracias', 'Celebración', 'Alivio'],
  },
  fr: {
    away: 'Absent', you: 'Vous', history: 'Historique du chat', react: 'Réagir', latest: 'Derniers messages',
    names: ['Amour', 'Feu', 'Rire', 'J’aime', 'Surprise', 'Tristesse', 'J’adore', 'Merci', 'Fête', 'Soulagement'],
  },
  de: {
    away: 'Abwesend', you: 'Du', history: 'Chatverlauf', react: 'Reagieren', latest: 'Neueste Nachrichten',
    names: ['Liebe', 'Feuer', 'Lachen', 'Gefällt mir', 'Staunen', 'Trauer', 'Verliebt', 'Danke', 'Feiern', 'Erleichterung'],
  },
  pt: {
    away: 'Ausente', you: 'Você', history: 'Histórico da conversa', react: 'Reagir', latest: 'Mensagens recentes',
    names: ['Amor', 'Fogo', 'Riso', 'Gostei', 'Surpresa', 'Tristeza', 'Adorei', 'Agradecer', 'Festa', 'Alívio'],
  },
  ar: {
    away: 'غائب', you: 'أنت', history: 'سجل الدردشة', react: 'تفاعل', latest: 'أحدث الرسائل',
    names: ['حب', 'نار', 'ضحك', 'إعجاب', 'دهشة', 'حزن', 'عشق', 'شكر', 'احتفال', 'ارتياح'],
  },
}
export const social = () => translations[document.documentElement.lang] ?? en
