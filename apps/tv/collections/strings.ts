import { localized } from '../language.ts'

const en = {
  add: 'Add to collection', create: 'New collection', edit: 'Edit collection',
  name: 'Collection name', save: 'Save', createAndAdd: 'Create and add', cancel: 'Cancel',
  member: 'Already added · Open', empty: 'Create your first collection below.',
  required: 'Enter a collection name.', saving: 'Saving…',
  saveFailed: 'Could not confirm the change. Check your collections before trying again.',
  created: 'Collection created.', addFailed: 'Could not confirm the addition. Try again.',
}

export const labels = localized('collections', en)
