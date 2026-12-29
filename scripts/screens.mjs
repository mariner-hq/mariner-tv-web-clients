import { build } from 'esbuild'
import { resolve } from 'node:path'

// Classic bundles run on file: and on TV engines that predate ES modules.
// Share the shell's Preact instance (including hooks) and transport types.
const shared = new Map([
  ['preact', 'h,Fragment'],
  ['preact/hooks', 'useState,useLayoutEffect,useEffect,useRef,useMemo,useCallback'],
  [resolve('apps/tv/strings.ts'), 'strings'],
  [resolve('apps/tv/language.ts'), 'localized,switchLanguage'],
  [resolve('apps/tv/Icon.tsx'), 'Icon'],
  [resolve('apps/tv/remote.ts'), 'focusControl,mediaKeys,remoteCode'],
  [resolve('apps/tv/api/transport.ts'), 'RequestError'],
  [resolve('apps/tv/api/captions.ts'), 'captionTracks,captionBlob,primaryAudio'],
  [resolve('packages/playback/index.ts'), 'clock,clampSeek,resumePoint'],
])

// One export list for both sides. Never expose a viewer or session here.
export const startup = {
  resolveDir: resolve('.'),
  contents: [
    "import './apps/tv/main.tsx'",
    ...Array.from(shared, ([path, names]) => `export {${names}} from ${JSON.stringify(path)}`),
  ].join('\n'),
}

const shell = {
  name: 'shell',
  setup(builder) {
    builder.onResolve({ filter: /.*/ }, ({ path, resolveDir }) => {
      const key = path.startsWith('.') ? resolve(resolveDir, path) : path
      if (shared.has(key)) return { path: key, namespace: 'shell' }
    })
    builder.onLoad({ filter: /.*/, namespace: 'shell' }, ({ path }) => ({
      contents: `export const {${shared.get(path)}} = MarinerShell`,
    }))
  },
}

export async function screens(options) {
  const entries = { Player: 'apps/tv/player/Player.tsx', Editor: 'apps/tv/browse/Editor.tsx', Account: 'apps/tv/account/Account.tsx' }
  for (const [name, entry] of Object.entries(entries)) {
    const result = await build({ ...options, entryPoints: [entry], globalName: `Mariner${name}`,
      plugins: [shell], metafile: true })
    if (Object.keys(result.metafile.inputs).some(path => path.includes('node_modules/'))) {
      throw Error(`${name} bundles a duplicate runtime dependency`)
    }
  }
}
