import { createServer } from 'node:http'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { createHandler } from './handler.mjs'
import { nativeConnection, startDatabase } from './native-db.mjs'
import { verifyPassword } from './native-auth.mjs'

export async function runLocal(startWeb) {
  const webPort = Number(process.env.PORT || 5173)
  const apiPort = Number(process.env.API_PORT || 4174)
  const env = {
    APP_ORIGIN: 'http://127.0.0.1:' + webPort,
    ANALYTICS_MODE: process.env.ANALYTICS_MODE === 'off' ? 'off' : 'test',
    ANALYTICS_CAMPAIGNS: process.env.ANALYTICS_CAMPAIGNS,
    ANALYTICS_REFERRERS: process.env.ANALYTICS_REFERRERS,
  }
  const { promise: stopped, resolve: stop } = Promise.withResolvers()
  const signal = () => stop()
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP']
  for (const name of signals) process.on(name, signal)
  let db, sql, api, web
  try {
    db = await startDatabase(() => stop(new Error('Local PostgreSQL exited.')))
    sql = nativeConnection()
    env.RATE_LIMIT_SECRET = db.rateLimitSecret
    const handle = createHandler(env, { sql, verifyPassword })
    api = createServer((req, res) => {
      res.setHeader('X-Softlab-Backend', 'native')
      res.setHeader('X-Softlab-Analytics', env.ANALYTICS_MODE)
      return handle(req, res)
    })
    api.listen(apiPort, '127.0.0.1')
    await once(api, 'listening')
    console.log('SoftLab API listening on http://127.0.0.1:' + apiPort)
    if (startWeb) web = await startWeb(webPort, apiPort, stop)
    const failure = await stopped
    if (failure) throw failure
  } finally {
    try {
      if (web) await web.close()
      if (api?.listening) {
        const closed = once(api, 'close')
        api.close()
        api.closeAllConnections()
        await closed
      }
    } finally {
      await sql?.end({ timeout: 2 })
      await db?.close()
      for (const name of signals) process.off(name, signal)
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runLocal()
}
