import { readFileSync } from 'node:fs'
import process from 'node:process'
import console from 'node:console'
import { checkContracts } from './contracts/check.mjs'

const spec = JSON.parse(readFileSync(process.env.MARINER_SPEC ?? '../mariner-server/openapi/spec.json', 'utf8'))
const { count, pair, audio } = checkContracts(spec, process.env.MARINER_CONTRACT)
console.log(`Checked ${count} TV operations against OpenAPI (pairing: ${pair}, audio selection: ${audio})`)
