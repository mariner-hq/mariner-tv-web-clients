const en = {
  intro: 'Pick a title or join friends. Play, pause and seek together.',
  rooms: 'Open parties', host: 'Hosted by', first: 'Be the first to start one.',
  invite: 'Ask friends on this server to open Watch Together and join your party.',
  check: 'Select Ready when you’re settled in.', wait: 'Waiting for everyone to get ready.',
  go: 'Everyone’s ready. Start when you like.', here: 'In the party',
  creating: 'Creating party…', joining: 'Joining party…', connecting: 'Connecting to the party…',
}
const translations: Record<string, typeof en> = {
  es: {
    intro: 'Elige un título o únete a tus amigos. Compartid la reproducción, las pausas y los saltos.',
    rooms: 'Salas abiertas', host: 'Organiza', first: 'Crea la primera sala.',
    invite: 'Pide a tus amigos del servidor que abran Ver juntos y entren en tu sala.',
    check: 'Selecciona Listo cuando quieras empezar.', wait: 'Esperando a que todos estén listos.',
    go: 'Todos listos. Empieza cuando quieras.', here: 'En la sala',
    creating: 'Creando sala…', joining: 'Entrando en la sala…', connecting: 'Conectando a la sala…',
  },
  fr: {
    intro: 'Choisissez un titre ou rejoignez vos amis. Lecture, pause et avance sont synchronisées.',
    rooms: 'Salons ouverts', host: 'Organisé par', first: 'Créez le premier salon.',
    invite: 'Invitez vos amis du serveur à ouvrir Regarder ensemble et à rejoindre votre salon.',
    check: 'Sélectionnez Prêt pour signaler que vous êtes installé.', wait: 'En attente des autres participants.',
    go: 'Tout le monde est prêt. Lancez la lecture.', here: 'Dans le salon',
    creating: 'Création du salon…', joining: 'Entrée dans le salon…', connecting: 'Connexion au salon…',
  },
  de: {
    intro: 'Titel wählen oder Freunden beitreten. Gemeinsam abspielen, pausieren und spulen.',
    rooms: 'Offene Gruppen', host: 'Gastgeber', first: 'Erstelle die erste Gruppe.',
    invite: 'Freunde auf diesem Server können unter „Gemeinsam ansehen“ deiner Gruppe beitreten.',
    check: 'Wähle „Bereit“, wenn es losgehen kann.', wait: 'Warten, bis alle bereit sind.',
    go: 'Alle sind bereit. Du kannst starten.', here: 'In der Gruppe',
    creating: 'Gruppe wird erstellt…', joining: 'Gruppe beitreten…', connecting: 'Verbindung zur Gruppe…',
  },
  pt: {
    intro: 'Escolha um título ou junte-se aos amigos. Reproduzam, pausem e avancem juntos.',
    rooms: 'Salas abertas', host: 'Anfitrião', first: 'Crie a primeira sala.',
    invite: 'Peça aos amigos deste servidor para abrirem Assistir juntos e entrarem na sua sala.',
    check: 'Selecione Pronto quando quiser começar.', wait: 'À espera que todos estejam prontos.',
    go: 'Todos prontos. Comece quando quiser.', here: 'Na sala',
    creating: 'A criar sala…', joining: 'A entrar na sala…', connecting: 'A ligar à sala…',
  },
  ar: {
    intro: 'اختر عنوانًا أو انضم إلى أصدقائك. شغّلوا وأوقفوا وتقدّموا معًا.',
    rooms: 'الجلسات المفتوحة', host: 'المضيف', first: 'كن أول من ينشئ جلسة.',
    invite: 'اطلب من أصدقائك على هذا الخادم فتح «المشاهدة معًا» والانضمام إلى جلستك.',
    check: 'اختر «جاهز» عندما تستعد للمشاهدة.', wait: 'في انتظار استعداد الجميع.',
    go: 'الجميع جاهزون. ابدأ متى شئت.', here: 'في الجلسة',
    creating: 'جارٍ إنشاء الجلسة…', joining: 'جارٍ الانضمام…', connecting: 'جارٍ الاتصال بالجلسة…',
  },
}
export const copy = () => translations[document.documentElement.lang] ?? en
