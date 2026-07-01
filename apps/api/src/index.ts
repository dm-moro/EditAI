import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'

import { healthRoutes }  from './routes/health'
import { videoRoutes }   from './routes/videos'
import { presetRoutes }  from './routes/presets'
import { analyzeRoutes } from './routes/analyze'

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

  await server.register(healthRoutes,  { prefix: '/health' })
  await server.register(videoRoutes,   { prefix: '/api/videos' })
  await server.register(presetRoutes,  { prefix: '/api/presets' })
  await server.register(analyzeRoutes, { prefix: '/api/analyze' })  // ← novo

  const PORT = Number(process.env.PORT ?? 3001)
  await server.listen({ port: PORT, host: '0.0.0.0' })
  console.log(`\n🚀 EditAI API rodando em http://localhost:${PORT}\n`)
  console.log('Rotas disponíveis:')
  console.log('  GET  /health')
  console.log('  POST /api/videos/upload')
  console.log('  GET  /api/videos')
  console.log('  POST /api/analyze')
  console.log('  GET  /api/analyze/status/:video_id')
  console.log('  GET  /api/presets\n')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})