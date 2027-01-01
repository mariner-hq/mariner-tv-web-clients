import type { Technical } from './technical.ts'
import type { transport } from './transport.ts'

// Media Info and Theater load independently but share the same viewer's last probe.
export const recent = new WeakMap<ReturnType<typeof transport>, { id: string; until: number; request: Promise<Technical> }>()
