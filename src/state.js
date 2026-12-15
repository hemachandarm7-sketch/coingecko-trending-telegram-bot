import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Tiny JSON state file. A missing or corrupt file just means "nothing seen yet". */
export function loadSeen(dir) {
  try {
    const parsed = JSON.parse(readFileSync(join(dir, 'seen.json'), 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch { return {} }
}

export function saveSeen(dir, seen) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'seen.json'), `${JSON.stringify(seen, null, 2)}\n`)
}

export function loadMeta(dir) {
  try { const parsed = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')); return parsed && typeof parsed === 'object' ? parsed : {} } catch { return {} }
}

export function saveMeta(dir, meta) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`)
}
