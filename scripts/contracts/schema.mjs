import assert from 'node:assert/strict'

// Keep metadata separate from wire keys (including "type", "kind" and "items").
const options = Symbol('options')
const describe = shape => shape?.[options] ?? { shape }
const decorate = flags => shape => ({ [options]: { ...describe(shape), ...flags } })
export const optional = decorate({ optional: true })
export const nullable = decorate({ nullable: true })
export const choices = (...values) => decorate({ values })('string')
export const variants = (tag, cases) => decorate({ tag, cases })('object')

export function resolve(spec, schema, at) {
  const seen = new Set()
  while (schema?.$ref) {
    const ref = schema.$ref
    assert(ref.startsWith('#/') && !seen.has(ref), `${at}: unsupported reference ${ref}`)
    seen.add(ref)
    schema = ref.slice(2).split('/').reduce((node, key) => node?.[key], spec)
  }
  assert(schema, `${at}: missing definition`)
  return schema
}

function concrete(spec, schema, at) {
  const branches = schema.oneOf?.map(branch => resolve(spec, branch, at))
  if (!branches?.some(branch => branch.type === 'null')) return schema
  const rest = branches.filter(branch => branch.type !== 'null')
  assert.equal(rest.length, 1, `${at}: unexpected union`)
  return { ...rest[0], nullable: true }
}

function checkType(schema, expected, input, at) {
  const types = [schema.type].flat()
  const allowsNull = types.includes('null') || schema.nullable === true
  if (input ? expected.nullable : allowsNull) {
    assert(input ? allowsNull : expected.nullable, `${at}: incompatible nullability`)
  }
  const actual = types.filter(type => type !== 'null')
  const wanted = expected.shape
  const compatible = type => type === wanted || (!input && wanted === 'number' && type === 'integer')
  assert(actual.length && actual.every(compatible), `${at}: expected ${wanted}, got ${types}`)
}

function checkEnum(schema, expected, input, at) {
  const allowed = schema.enum ?? ('const' in schema ? [schema.const] : undefined)
  if (!allowed) {
    assert(!expected.closed, `${at}: missing enum`)
    return
  }
  if (input) assert(expected.values, `${at}: newly restricted input`)
  for (const value of expected.values ?? []) {
    assert(allowed.includes(value), `${at}: missing enum value ${value}`)
  }
  if (expected.closed && !input) {
    for (const value of allowed) assert(expected.values.includes(value), `${at}: unexpected enum value ${value}`)
  }
}

export const closed = decorate({ closed: true })

function checkVariants(spec, schema, { tag, cases }, input, at) {
  assert(schema.oneOf, `${at}: expected ${tag} variants`)
  assert(input || !schema.nullable, `${at}: nullable variants`)
  const branches = new Map()
  for (const raw of schema.oneOf) {
    const branch = resolve(spec, raw, at)
    const field = resolve(spec, branch.properties?.[tag], `${at}.${tag}`)
    assert.equal(field.enum?.length, 1, `${at}: expected one ${tag}`)
    const [value] = field.enum
    assert(!branches.has(value), `${at}: duplicate ${tag} ${value}`)
    if (!input) assert(Object.hasOwn(cases, value), `${at}: unexpected ${tag} ${value}`)
    branches.set(value, branch)
  }
  for (const [value, fields] of Object.entries(cases)) {
    checkSchema(spec, branches.get(value), { [tag]: choices(value), ...fields }, input, `${at}.${tag}=${value}`)
  }
}

function checkFields(spec, schema, fields, input, at) {
  const required = new Set(schema.required)
  if (input) {
    for (const key of required) {
      assert(Object.hasOwn(fields, key) && !describe(fields[key]).optional, `${at}.${key}: client may omit required input`)
    }
  }
  for (const [key, shape] of Object.entries(fields)) {
    if (!input && !describe(shape).optional) assert(required.has(key), `${at}.${key}: response must require field`)
    checkSchema(spec, schema.properties?.[key], shape, input, `${at}.${key}`)
  }
}

export function checkSchema(spec, raw, shape, input, at) {
  const schema = concrete(spec, resolve(spec, raw, at), at)
  const expected = describe(shape)
  if (expected.tag) return checkVariants(spec, schema, expected, input, at)
  const value = expected.shape
  if (value === 'unknown') {
    if (input) assert(!schema.type && !schema.oneOf && !schema.enum, `${at}: expected unconstrained JSON`)
    return
  }
  const type = Array.isArray(value) ? 'array' : typeof value === 'string' ? value : 'object'
  checkType(schema, { ...expected, shape: type }, input, at)
  checkEnum(schema, expected, input, at)
  if (type === 'array') checkSchema(spec, schema.items, value[0], input, `${at}[]`)
  if (type === 'object') checkFields(spec, schema, value, input, at)
}
