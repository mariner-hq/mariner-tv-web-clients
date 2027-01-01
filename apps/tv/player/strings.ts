import { localized } from '../language.ts'

export const labels = localized('player', {
  previous: 'Previous episode',
  commentary: 'Commentary', description: 'Audio description', standard: 'Default', reverted: 'Audio switch failed. Previous track restored.',
  chapters: 'Chapters', chapter: 'Chapter', credits: 'Skip credits',
  speed: 'Speed', quality: 'Quality', auto: 'Auto', rateError: 'This speed is unavailable.',
  cancel: 'Cancel autoplay', starts: 'Starts in',
  seek: 'Choose a position with Left or Right · OK to jump · Down to cancel',
  back: 'Rewind 10 seconds', forward: 'Forward 10 seconds',
})
