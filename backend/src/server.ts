import 'dotenv/config'
import { loadConfig } from './config'
import { openDb } from './db'
import { createApp } from './app'

async function main() {
  const config = loadConfig()
  const url = config.dbPath === ':memory:' ? ':memory:' : `file:${config.dbPath}`
  const db = await openDb(url)
  const app = createApp({ db, config })
  app.listen(config.port, () => {
    console.log(`job-tracker backend listening on http://localhost:${config.port}`)
  })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
