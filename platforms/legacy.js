// Chromium 53: supply the descriptor map used by bundled object spread.
if (!Object.getOwnPropertyDescriptors) {
  Object.defineProperty(Object, 'getOwnPropertyDescriptors', {
    configurable: true, writable: true,
    value: function (source) {
      var descriptors = Object.create(null)
      Reflect.ownKeys(source).forEach(function (key) {
        descriptors[key] = Object.getOwnPropertyDescriptor(source, key)
      })
      return descriptors
    }
  })
}
