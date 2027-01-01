import { array, boolean, nullish, object, string, type InferOutput } from 'valibot'
import * as endpoints from './operations.ts'
import { webVtt } from './captions.ts'
import type { transport } from './transport.ts'

const label = nullish(string())
const candidate = object({
  provider: string(), provider_file_id: string(), language: label, title: label,
  release_name: label, hearing_impaired: boolean(), forced: boolean(),
})
export type Candidate = InferOutput<typeof candidate>
type Client = ReturnType<typeof transport>

export function searchCaptions(client: Client, id: string) {
  return client.read(array(candidate), endpoints.candidates, { id })
}

export async function previewCaption(client: Client, id: string, body: Candidate) {
  const response = await client.request(endpoints.previewCaption, { id, body })
  return webVtt(client, response)
}
