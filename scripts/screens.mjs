import { build } from 'esbuild'
import { resolve } from 'node:path'

// Classic bundles run on file: and on TV engines that predate ES modules.
// Share the shell's Preact instance (including hooks) and transport types.
const shared = new Map([
  ['preact', 'h,Fragment'],
  ['valibot', 'array,object,string,number,boolean,nullish,nullable,optional,exactOptional,parse,pipe,regex,minValue,literal,strictObject,variant,picklist,strictTuple,safeParse'],
  [resolve('apps/tv/api/endpoints.ts'), 'endpoints'],
  [resolve('apps/tv/api/probeCache.ts'), 'recent'],
  ['preact/hooks', 'useState,useLayoutEffect,useEffect,useRef,useMemo,useCallback'],
  [resolve('apps/tv/strings.ts'), 'strings'],
  [resolve('apps/tv/language.ts'), 'localized,switchLanguage'],
  [resolve('apps/tv/Icon.tsx'), 'Icon'],
  [resolve('apps/tv/PlayerLoader.tsx'), 'PlayerLoader'],
  [resolve('apps/tv/Artwork.tsx'), 'Artwork'],
  [resolve('apps/tv/remote.ts'), 'focusControl,mediaKeys,remoteCode,listenRemote'],
  [resolve('apps/tv/deferred.tsx'), 'Connect'],
  [resolve('apps/tv/api/transport.ts'), 'RequestError,MissingEndpoint,transport,proxyOrigin,serverOrigin'],
  [resolve('apps/tv/api/session.ts'), 'authentication,logout,login,remember'],
  [resolve('packages/playback/index.ts'), 'clock,clampSeek,resumePoint,reachedEnd'],
])

const theater = new Map([
  ['../api/technical.ts', 'technical,probe'],
  ['hls.ts', 'attach,attachParty'],
  ['Drawer.tsx', 'Drawer,Choice'],
  ['Captions.tsx', 'Captions'],
  ['Transport.tsx', 'Timeline,Transport'],
  ['strings.ts', 'labels'],
  ['buffering.ts', 'useDelayedRetry'],
].map(([file, names]) => [resolve('apps/tv/player', file), names]))

// One export list for both sides. Never expose a viewer or session here.
function exportsFrom(modules) {
  return Array.from(modules, ([path, names]) => `export {${names}} from ${JSON.stringify(path)}`)
}

export const startup = {
  resolveDir: resolve('.'),
  contents: ["import './apps/tv/main.tsx'", ...exportsFrom(shared)].join('\n'),
}

function imports(name, modules) {
  return {
    name,
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path, resolveDir }) => {
        const key = path.startsWith('.') ? resolve(resolveDir, path) : path
        if (modules.has(key)) return { path: key, namespace: name }
      })
      builder.onLoad({ filter: /.*/, namespace: name }, ({ path }) => ({
        contents: `export const {${modules.get(path)}} = ${name}`,
      }))
    },
  }
}

export async function screens(options) {
  const entries = { Theater: null, Discover: 'apps/tv/discovery/Discover.tsx',
    SignIn: 'apps/tv/SignIn.tsx',
    MediaInfo: 'apps/tv/browse/MediaInfo.tsx',
    Pairing: 'apps/tv/Pairing.tsx', Player: 'apps/tv/player/Player.tsx', Editor: 'apps/tv/browse/Editor.tsx',
    Account: 'apps/tv/account/Account.tsx', Party: 'apps/tv/party/Party.tsx' }
  for (const [name, entry] of Object.entries(entries)) {
    const plugins = [imports('MarinerShell', shared)]
    if (name === 'Player' || name === 'Party') plugins.push(imports('MarinerTheater', theater))
    const input = entry ? { entryPoints: [entry] }
      : { stdin: { resolveDir: resolve('.'), contents: exportsFrom(theater).join('\n') }, entryNames: name }
    const result = await build({ ...options, ...input, globalName: `Mariner${name}`, plugins, metafile: true })
    if (Object.keys(result.metafile.inputs).some(path => path.includes('node_modules/'))) {
      throw Error(`${name} bundles a duplicate runtime dependency`)
    }
  }
}
