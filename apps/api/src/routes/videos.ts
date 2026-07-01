import type { FastifyInstance } from 'fastify'
import { createClient } from '@supabase/supabase-js'
import { v4 as uuidv4 } from 'uuid'
import { extractVideoMetadata } from '../lib/ffprobe'
import ffmpeg from 'fluent-ffmpeg'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'
import fs from 'fs'
import os from 'os'
import path from 'path'

ffmpeg.setFfmpegPath(ffmpegInstaller.path)
ffmpeg.setFfprobePath(ffprobeInstaller.path)

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
)

const MAX_SIZE_BYTES = 45 * 1024 * 1024  // 45MB — margem de segurança abaixo do limite de 50MB

/** Comprime o vídeo com FFmpeg se passar de 45MB */
function compressVideo(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        '-c:v libx264',    // codec H.264
        '-crf 28',         // qualidade (18=alta, 28=boa pra análise, 35=baixa)
        '-preset fast',    // velocidade de encode
        '-c:a aac',        // codec de áudio
        '-b:a 128k',       // bitrate de áudio
        '-vf scale=-2:720' // máximo 720p, mantém proporção
      ])
      .output(outputPath)
      .on('start', (cmd) => console.log('FFmpeg comprimindo...'))
      .on('progress', (p) => {
        if (p.percent) process.stdout.write(`\rCompressão: ${Math.round(p.percent)}%`)
      })
      .on('end', () => {
        console.log('\nCompressão concluída.')
        resolve()
      })
      .on('error', reject)
      .run()
  })
}

export async function videoRoutes(app: FastifyInstance) {

  // POST /api/videos/upload
  app.post('/upload', async (request, reply) => {
    const data = await request.file()

    if (!data) {
      return reply.status(400).send({ error: 'Nenhum arquivo enviado.' })
    }

    const allowedTypes = ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/x-matroska']
    if (!allowedTypes.includes(data.mimetype)) {
      return reply.status(400).send({ error: 'Formato não suportado. Use MP4, MOV, AVI ou MKV.' })
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'editai-upload-'))
    const ext = data.filename.split('.').pop() ?? 'mp4'
    const tmpInput  = path.join(tmpDir, `input.${ext}`)
    const tmpOutput = path.join(tmpDir, 'compressed.mp4')

    try {
      // 1. Salva o arquivo recebido em disco temporário
      app.log.info('Salvando vídeo temporariamente...')
      const buffer = await data.toBuffer()
      fs.writeFileSync(tmpInput, buffer)
      app.log.info(`Tamanho original: ${(buffer.length / 1024 / 1024).toFixed(1)}MB`)

      // 2. Comprime se necessário
      let finalPath = tmpInput
      let finalBuffer = buffer

      if (buffer.length > MAX_SIZE_BYTES) {
        app.log.info(`Vídeo grande (${(buffer.length/1024/1024).toFixed(1)}MB) — comprimindo...`)
        await compressVideo(tmpInput, tmpOutput)
        finalBuffer = fs.readFileSync(tmpOutput)
        finalPath = tmpOutput
        app.log.info(`Tamanho após compressão: ${(finalBuffer.length/1024/1024).toFixed(1)}MB`)
      }

      // 3. Extrai metadados
      const metadata = await extractVideoMetadata(finalPath)
      app.log.info(`Metadados: ${metadata.duration.toFixed(1)}s | ${metadata.width}x${metadata.height} | ${metadata.fps}fps`)

      // 4. Upload para o Supabase Storage
      const videoId = uuidv4()
      const storagePath = `videos/raw/${videoId}.mp4`

      const { error: uploadError } = await supabase.storage
        .from('editai')
        .upload(storagePath, finalBuffer, { contentType: 'video/mp4' })

      if (uploadError) throw uploadError

      const { data: { publicUrl } } = supabase.storage
        .from('editai')
        .getPublicUrl(storagePath)

      // 5. Salva no banco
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
          size_bytes:   finalBuffer.length,
          status:       'uploaded',
        })
        .select()
        .single()

      if (dbError) throw dbError

      return reply.status(201).send({
        video_id:         videoId,
        url:              publicUrl,
        original_size_mb: Number((buffer.length / 1024 / 1024).toFixed(1)),
        final_size_mb:    Number((finalBuffer.length / 1024 / 1024).toFixed(1)),
        compressed:       buffer.length > MAX_SIZE_BYTES,
        metadata,
        message: 'Vídeo enviado com sucesso! Use o video_id para análise.',
      })

    } catch (err) {
      app.log.error(err)
      return reply.status(500).send({
        error: 'Erro ao processar o vídeo.',
        detail: err instanceof Error ? err.message : String(err),
      })
    } finally {
      // Limpa arquivos temporários sempre
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  // GET /api/videos
  app.get('/', async (request, reply) => {
    const { data, error } = await supabase
      .from('videos')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) return reply.status(500).send({ error: error.message })
    return { videos: data }
  })

  // GET /api/videos/:id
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