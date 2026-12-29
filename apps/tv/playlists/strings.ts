import { localized } from '../language.ts'

const en = {
  name: 'Playlist name',
  hint: 'Matches update automatically. Press OK to cycle through options.',
  and: 'Match all rules', or: 'Match any rule', all: 'All titles',
  add: 'Add rule', remove: 'Remove rule', save: 'Save playlist', saving: 'Saving…', cancel: 'Cancel',
  watched: 'Watched', yes: 'Yes', no: 'No', year: 'Year', gte: 'At least', lte: 'At most',
  title: 'Title contains', added_within_days: 'Added in the last (days)',
  genre: 'Genre', in: 'Includes', not_in: 'Excludes', choose: 'Choose genre',
  sort: 'Sort', title_asc: 'Title A–Z', year_desc: 'Newest year', added_desc: 'Recently added',
  rating_desc: 'Highest rated', custom: 'Saved order',
  invalid: 'Enter a name and complete each rule. Use positive whole numbers for years and days.',
  failed: 'Could not save. Check your connection and try again.',
  unsupported: 'This TV can’t edit these rules. Your playlist is unchanged.',
}

const es: typeof en = {
  name: 'Nombre de la lista',
  hint: 'La lista se actualiza automáticamente. Pulsa OK para cambiar de opción.',
  and: 'Cumplir todas las reglas', or: 'Cumplir alguna regla', all: 'Todos los títulos',
  add: 'Añadir regla', remove: 'Quitar regla', save: 'Guardar lista', saving: 'Guardando…', cancel: 'Cancelar',
  watched: 'Visto', yes: 'Sí', no: 'No', year: 'Año', gte: 'Como mínimo', lte: 'Como máximo',
  title: 'El título contiene', added_within_days: 'Añadido en los últimos días',
  genre: 'Género', in: 'Incluye', not_in: 'Excluye', choose: 'Elegir género',
  sort: 'Orden', title_asc: 'Título A–Z', year_desc: 'Año más reciente', added_desc: 'Novedades',
  rating_desc: 'Mejor valoración', custom: 'Orden guardado',
  invalid: 'Escribe un nombre y completa cada regla. Usa enteros positivos para años y días.',
  failed: 'No se pudo guardar. Comprueba la conexión e inténtalo de nuevo.',
  unsupported: 'Este televisor no puede editar estas reglas. Tu lista no ha cambiado.',
}
export const labels = localized('playlists', es, en)
