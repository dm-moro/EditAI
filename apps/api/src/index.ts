import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'

import { healthRoutes } from './routes/health'
import { videoRoutes }  from './routes/videos'
import { presetRoutes } from './routes/presets'

async function main() {
  const server = Fastify({
    logger: {
      transport: {
        target: 'pino-pretty',
        options: { colorize: true },
      },
    },
  })

  await server.register(cors, {
    origin: process.env.WEB_URL ?? 'http://localhost:3000',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  })

  await server.register(multipart, {
    limits: {
      fileSize: 500 * 1024 * 1024,
      files: 10,
    },
  })

  await server.register(healthRoutes, { prefix: '/health' })
  await server.register(videoRoutes,  { prefix: '/api/videos' })
  await server.register(presetRoutes, { prefix: '/api/presets' })

  const PORT = Number(process.env.PORT ?? 3001)
  await server.listen({ port: PORT, host: '0.0.0.0' })
  console.log(`\n🚀 EditAI API rodando em http://localhost:${PORT}\n`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})