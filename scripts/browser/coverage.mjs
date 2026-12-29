import { createHash, randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import process from 'node:process'

export const digest = source => createHash('sha256').update(source).digest('hex')

export async function save(page) {
  const entries = await page.coverage.stopJSCoverage()
  const scripts = entries.filter(entry => entry.url.startsWith('file:') && entry.source)
    .map(({ source, functions }) => [digest(source), functions.flatMap(fn => fn.ranges)])
  await writeFile(`${process.env.TV_COVERAGE}/${randomUUID()}.json`, JSON.stringify(scripts))
}
