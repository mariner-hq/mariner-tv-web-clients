import { localized } from '../language.ts'

const en = {
  add: 'Add to collection', create: 'New collection', edit: 'Edit collection',
  name: 'Collection name', save: 'Save', createAndAdd: 'Create and add', cancel: 'Cancel',
  member: 'Already added · Open', empty: 'Create your first collection below.',
  required: 'Enter a collection name.', saving: 'Saving…',
  saveFailed: 'Could not confirm the change. Check your collections before trying again.',
  created: 'Collection created.', addFailed: 'Could not confirm the addition. Try again.',
}

const es: typeof en = {
  add: 'Añadir a una colección', create: 'Nueva colección', edit: 'Editar colección',
  name: 'Nombre de la colección', save: 'Guardar', createAndAdd: 'Crear y añadir', cancel: 'Cancelar',
  member: 'Ya está en esta colección · Abrir', empty: 'Crea tu primera colección a continuación.',
  required: 'Escribe un nombre para la colección.', saving: 'Guardando…',
  saveFailed: 'No se pudo confirmar el cambio. Revisa tus colecciones antes de volver a intentarlo.',
  created: 'Colección creada.', addFailed: 'No se pudo confirmar si se añadió el título. Vuelve a intentarlo.',
}

export const labels = localized('collections', es, en)
