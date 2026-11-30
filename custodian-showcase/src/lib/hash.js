// Same scheme as custodian-audit-log: entry_hash = sha256(canonical JSON of
// the entry including prev_hash), genesis prev_hash is 64 zeros.
export const GENESIS = '0'.repeat(64)

const canonical = (obj) =>
  JSON.stringify(obj, Object.keys(obj).sort())

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const hashEntry = (e, prevHash) =>
  sha256(canonical({ id: e.id, event: e.event, source: e.source, payload: JSON.stringify(e.payload), ts: e.ts, prev_hash: prevHash }))

export async function appendEntry(chain, { event, source, payload }) {
  const prev = chain.length ? chain[chain.length - 1].hash : GENESIS
  const entry = { id: chain.length + 1, event, source, payload, ts: new Date().toISOString(), prev_hash: prev }
  entry.hash = await hashEntry(entry, prev)
  return [...chain, entry]
}

export async function verifyChain(chain) {
  const breaks = []
  let expectedPrev = GENESIS
  for (const e of chain) {
    const recomputed = await hashEntry(e, e.prev_hash)
    if (recomputed !== e.hash) breaks.push({ id: e.id, reason: 'Entry contents changed after it was hashed' })
    else if (e.prev_hash !== expectedPrev) breaks.push({ id: e.id, reason: 'prev_hash does not match previous entry' })
    expectedPrev = e.hash
  }
  return breaks
}
