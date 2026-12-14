import { run } from './run.js'

run().catch(error => {
  // Messages from our own clients are already free of secrets; anything else is reduced to its text only.
  console.error(`Run failed: ${error instanceof Error ? error.message : 'unexpected error'}`)
  process.exit(1)
})
