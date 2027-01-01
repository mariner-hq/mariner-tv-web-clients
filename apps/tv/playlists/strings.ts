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

export const labels = localized('playlists', en)
