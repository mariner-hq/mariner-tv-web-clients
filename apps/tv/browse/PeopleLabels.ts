import { localized } from '../language.ts'

const en = {
  role: 'Role', all: 'All', actor: 'Actors', director: 'Directors', writer: 'Writers',
  credits: 'Most credits', name: 'Name A–Z', recent: 'Newest credit',
  count: 'Credits', related: 'Related titles',
}

export const labels = localized('people', en)
