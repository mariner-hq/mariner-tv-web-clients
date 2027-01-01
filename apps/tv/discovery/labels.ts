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

export const labels = localized('discovery', en)
