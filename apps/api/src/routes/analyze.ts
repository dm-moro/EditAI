import type { FastifyInstance } from 'fastify'
import { createClient } from '@supabase/supabase-js'
import { v4 as uuidv4 } from 'uuid'
import { extractVideoMetadata } from '../lib/ffprobe'
import { extractFrames }        from '../lib/frame-extractor'
import { analyzeVideoWithClaude } from '../lib/claude-analyzer'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
)

export async function analyzeRoutes(app: FastifyInstance) {

  /**
   * POST /api/analyze
   * Body: { video_ids: string[] }  ← IDs de vídeos já upados
   *
   * Fluxo:
   *  1. Busca URLs dos vídeos no banco
   *  2. Extrai frames de cada vídeo com FFmpeg
   *  3. Manda frames pro Claude analisar
   *  4. Mescla os resultados em um único StyleProfile
   *  5. Salva no banco e retorna
   */
  app.post<{ Body: { video_ids: string[]; profile_name?: string } }>(
    '/',
    async (request, reply) => {
      const { video_ids, profile_name = 'Meu Estilo' } = request.body

      if (!video_ids?.length) {
        return reply.status(400).send({ error: 'Envie ao menos um video_id.' })
      }
      if (video_ids.length > 5) {
        return reply.status(400).send({ error: 'Máximo de 5 vídeos por análise.' })
      }

      // 1. Busca os vídeos no banco
      const { data: videos, error: fetchError } = await supabase
        .from('videos')
        .select('id, original_url, duration_sec')
        .in('id', video_ids)

      if (fetchError || !videos?.length) {
        return reply.status(404).send({ error: 'Nenhum vídeo encontrado.' })
      }

      app.log.info(`Iniciando análise de ${videos.length} vídeo(s)...`)

      try {
        // Marca vídeos como "analisando"
        await supabase
          .from('videos')
          .update({ status: 'analyzing' })
          .in('id', video_ids)

        // 2 & 3. Para cada vídeo: extrai frames e analisa com Claude
        const analysisResults = []

        for (const video of videos) {
          app.log.info(`Extraindo frames: ${video.id}`)

          const frames = await extractFrames(video.original_url, 12)
          app.log.info(`${frames.length} frames extraídos. Enviando ao Claude...`)

          const result = await analyzeVideoWithClaude(frames, video.duration_sec ?? 30)
          analysisResults.push(result)

          app.log.info(`Análise concluída. Confiança: ${result.raw.confidence_score}`)
        }

        // 4. Mescla perfis (média ponderada pela confiança)
        const merged = mergeProfiles(analysisResults)

        // 5. Salva o Style Profile no banco
        const profileId = uuidv4()
        const { data: saved, error: saveError } = await supabase
          .from('style_profiles')
          .insert({
            id:                   profileId,
            profile_name,
            analyzed_from_videos: video_ids,
            confidence_score:     merged.confidence_score,
            profile_data:         merged,
          })
          .select()
          .single()

        if (saveError) throw saveError

        // Marca vídeos como analisados
        await supabase
          .from('videos')
          .update({ status: 'analyzed' })
          .in('id', video_ids)

        return reply.status(201).send({
          message:   'Análise concluída com sucesso!',
          preset_id: profileId,
          profile:   saved,
          analysis_notes: analysisResults.map(r => r.raw.analysis_notes),
        })

      } catch (err) {
        app.log.error(err)

        await supabase
          .from('videos')
          .update({ status: 'error' })
          .in('id', video_ids)

        return reply.status(500).send({
          error: 'Erro durante a análise. Verifique os logs.',
          detail: err instanceof Error ? err.message : String(err),
        })
      }
    }
  )

  /**
   * GET /api/analyze/status/:video_id
   * Retorna o status de análise de um vídeo
   */
  app.get<{ Params: { video_id: string } }>(
    '/status/:video_id',
    async (request, reply) => {
      const { video_id } = request.params

      const { data, error } = await supabase
        .from('videos')
        .select('id, status, created_at, updated_at')
        .eq('id', video_id)
        .single()

      if (error || !data) return reply.status(404).send({ error: 'Vídeo não encontrado.' })
      return { video: data }
    }
  )
}

// ── Utilitário: mescla múltiplos perfis em um único ──
function mergeProfiles(results: Array<{ profile: Record<string, unknown>; raw: Record<string, unknown> }>) {
  if (results.length === 1) return results[0].profile

  // Estratégia simples: usa o perfil de maior confiança como base
  const sorted = [...results].sort(
    (a, b) => (Number(b.raw.confidence_score) - Number(a.raw.confidence_score))
  )

  const base = sorted[0].profile as Record<string, unknown>
  const avgConfidence = results.reduce((sum, r) => sum + Number(r.raw.confidence_score), 0) / results.length

  return {
    ...base,
    confidence_score: Number(avgConfidence.toFixed(2)),
  }
}
