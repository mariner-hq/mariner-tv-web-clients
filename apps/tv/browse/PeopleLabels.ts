import { localized } from '../language.ts'

const en = {
  role: 'Role', all: 'All', actor: 'Actors', director: 'Directors', writer: 'Writers',
  credits: 'Most credits', name: 'Name A–Z', recent: 'Newest credit',
  count: 'Credits', related: 'Related titles',
}
const es: typeof en = {
  role: 'Rol', all: 'Todos', actor: 'Actores', director: 'Directores', writer: 'Guionistas',
  credits: 'Más créditos', name: 'Nombre A–Z', recent: 'Crédito más reciente',
  count: 'Créditos', related: 'Títulos relacionados',
}

export const labels = localized('people', es, en)
