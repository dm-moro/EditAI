import type { FastifyInstance } from 'fastify'
import { createClient } from '@supabase/supabase-js'
import { v4 as uuidv4 } from 'uuid'
import { extractVideoMetadata } from '../lib/ffprobe'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
)

export async function videoRoutes(app: FastifyInstance) {

  // POST /api/videos/upload
  // Recebe um vídeo, salva no Supabase Storage e extrai metadados
  app.post('/upload', async (request, reply) => {
    const data = await request.file()

    if (!data) {
      return reply.status(400).send({ error: 'Nenhum arquivo enviado.' })
    }

    const allowedTypes = ['video/mp4', 'video/quicktime', 'video/x-msvideo']
    if (!allowedTypes.includes(data.mimetype)) {
      return reply.status(400).send({ error: 'Formato de vídeo não suportado. Use MP4, MOV ou AVI.' })
    }

    try {
      const videoId   = uuidv4()
      const extension = data.filename.split('.').pop() ?? 'mp4'
      const storagePath = `videos/raw/${videoId}.${extension}`

      // 1. Salva o vídeo no Supabase Storage
      const buffer = await data.toBuffer()
      const { error: uploadError } = await supabase.storage
        .from('editai')
        .upload(storagePath, buffer, { contentType: data.mimetype })

      if (uploadError) throw uploadError

      const { data: { publicUrl } } = supabase.storage
        .from('editai')
        .getPublicUrl(storagePath)

      // 2. Extrai metadados com FFprobe
      const metadata = await extractVideoMetadata(publicUrl)

      // 3. Salva registro no banco
      const { data: video, error: dbError } = await supabase
        .from('videos')
        .insert({
          id:           videoId,
          original_url: publicUrl,
          filename:     data.filename,
          duration_sec: metadata.duration,
          fps:          metadata.fps,
          width:        metadata.width,
          height:       metadata.height,
          size_bytes:   buffer.length,
          status:       'uploaded',
        })
        .select()
        .single()

      if (dbError) throw dbError

      return reply.status(201).send({
        video_id:    videoId,
        url:         publicUrl,
        metadata,
        message:     'Vídeo enviado com sucesso. Pronto para análise.',
      })

    } catch (err) {
      app.log.error(err)
      return reply.status(500).send({ error: 'Erro ao processar o vídeo.' })
    }
  })

  // GET /api/videos
  // Lista todos os vídeos do usuário
  app.get('/', async (request, reply) => {
    const { data, error } = await supabase
      .from('videos')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) return reply.status(500).send({ error: error.message })
    return { videos: data }
  })

  // GET /api/videos/:id
  // Retorna um vídeo específico com seus metadados
  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }

    const { data, error } = await supabase
      .from('videos')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !data) return reply.status(404).send({ error: 'Vídeo não encontrado.' })
    return { video: data }
  })
}
