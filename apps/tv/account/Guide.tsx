import { useState } from 'preact/hooks'
import { setReading } from '../reading.ts'
import { strings as s } from '../strings.ts'
import { together } from '../party/title.ts'
import { Popup } from './Popup.tsx'
import { labels } from './options.ts'

type GuideText = [string, string, string, string, string, string]
const copy: Record<string, GuideText> & { en: GuideText } = {
  en: ['TV guide', 'Easy reading', 'This change lasts until you exit.',
    'Move across a row with Left and Right. Back returns to the top menu from a Home row.',
    'During playback, press Up to preview a position and Select to jump. Press Down for audio and subtitles.',
    'Join a room or choose a movie or episode. Everyone needs to be ready before playback starts.'],
  es: ['Guía de TV', 'Lectura fácil', 'Este cambio dura hasta que salgas.',
    'Recorre las filas con Izquierda y Derecha. Atrás vuelve al menú desde una fila de Inicio.',
    'Durante la reproducción, pulsa Arriba para previsualizar y Aceptar para saltar. Abajo muestra audio y subtítulos.',
    'Únete a una sala o elige una película o episodio. Todos deben estar listos para empezar.'],
  fr: ['Guide TV', 'Lecture facile', 'Ce réglage reste actif jusqu’à la fermeture.',
    'Parcourez une ligne avec Gauche et Droite. Depuis une ligne d’accueil, Retour rejoint le menu.',
    'Pendant la lecture, appuyez sur Haut pour prévisualiser puis OK pour avancer. Bas ouvre le son et les sous-titres.',
    'Rejoignez un salon ou choisissez un film ou un épisode. Tout le monde doit être prêt pour commencer.'],
  de: ['TV-Hilfe', 'Leichter lesen', 'Die Änderung gilt bis zum Beenden.',
    'Mit Links und Rechts durch die Reihe navigieren. Zurück führt auf der Startseite zum Menü.',
    'Während der Wiedergabe mit Auf die Vorschau öffnen und mit OK springen. Ab zeigt Ton und Untertitel.',
    'Raum betreten oder einen Film oder eine Folge auswählen. Vor dem Start müssen alle bereit sein.'],
  pt: ['Guia da TV', 'Leitura fácil', 'Esta alteração dura até sair.',
    'Use Esquerda e Direita para percorrer a fila. Voltar leva ao menu a partir de uma fila do início.',
    'Durante a reprodução, use Cima para pré-visualizar e OK para saltar. Baixo mostra áudio e legendas.',
    'Entre numa sala ou escolha um filme ou episódio. Todos têm de estar prontos para começar.'],
  ar: ['دليل التلفاز', 'قراءة سهلة', 'يستمر هذا التغيير حتى الخروج.',
    'تنقّل في الصف باليمين واليسار. يعيدك زر الرجوع إلى القائمة من صفوف الصفحة الرئيسية.',
    'أثناء التشغيل، اضغط لأعلى للمعاينة ثم موافق للانتقال. اضغط لأسفل للصوت والترجمة.',
    'انضم إلى غرفة أو اختر فيلمًا أو حلقة. يجب أن يكون الجميع جاهزين قبل البدء.'],
}

export function Guide() {
  const [large, change] = useState(document.documentElement.classList.contains('reading'))
  const [saved, report] = useState(true)
  const [title, reading, temporary, home, playback, party] = copy[document.documentElement.lang] ?? copy.en
  function toggle() {
    report(setReading(!large))
    change(!large)
  }
  return <Popup label={title}>{close => <div class="panel guide">
    <div data-row="guide">
      <button data-dismiss onClick={close}>{s.back}</button>
      <button aria-pressed={large} onClick={toggle}>{reading} · {large ? labels.yes : labels.no}</button>
    </div>
    {!saved && <p role="alert">{temporary}</p>}
    <h2>{s.home}</h2><p>{home}</p>
    <h2>{labels.playback}</h2><p>{playback}</p>
    <h2>{together()}</h2><p>{party}</p>
  </div>}</Popup>
}
