import { localized } from '../language.ts'

const en = {
  genre: 'Genre', person: 'Person', kind: 'Type', year: 'Year', watched: 'Watch status',
  sort: 'Sort', favorites: 'Favorites only', clear: 'Reset filters', remove: 'Remove',
  movie: 'Movies', tv: 'TV shows', music: 'Music', seen: 'Watched', unseen: 'Unwatched',
  title_asc: 'Title A–Z', title_desc: 'Title Z–A', year_desc: 'Newest first', year_asc: 'Oldest first',
  rating_desc: 'Highest rated', runtime_asc: 'Shortest first', added_desc: 'Recently added',
  name: 'Cast or crew name', find: 'Find people', apply: 'Apply year', invalid: 'Enter a four-digit year.',
  noPeople: 'No matching people. Try another name.',
  hint: 'With filters or sorting, text matches titles. Use Person to filter by cast or crew.',
}

const es: typeof en = {
  genre: 'Género', person: 'Persona', kind: 'Tipo', year: 'Año', watched: 'Estado',
  sort: 'Orden', favorites: 'Solo favoritos', clear: 'Restablecer filtros', remove: 'Quitar',
  movie: 'Películas', tv: 'Series', music: 'Música', seen: 'Vistos', unseen: 'Sin ver',
  title_asc: 'Título A–Z', title_desc: 'Título Z–A', year_desc: 'Más recientes', year_asc: 'Más antiguos',
  rating_desc: 'Mejor valorados', runtime_asc: 'Más cortos', added_desc: 'Novedades',
  name: 'Nombre del reparto o equipo', find: 'Buscar personas', apply: 'Aplicar año', invalid: 'Escribe un año de cuatro cifras.',
  noPeople: 'No hay coincidencias. Prueba otro nombre.',
  hint: 'Con filtros u orden, el texto busca títulos. Usa Persona para filtrar por reparto o equipo.',
}

export const labels = localized('discovery', es, en)
