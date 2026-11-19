import 'dotenv/config'
import { loadConfig } from './config'
import { openDb } from './db'
import { createApp } from './app'

const config = loadConfig()
const db = openDb(config.dbPath)
const app = createApp({ db, config })

app.listen(config.port, () => {
  console.log(`job-tracker backend listening on http://localhost:${config.port}`)
})
