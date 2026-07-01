import type { FastifyInstance } from 'fastify'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
)

export async function presetRoutes(app: FastifyInstance) {

  // GET /api/presets
  app.get('/', async (request, reply) => {
    const { data, error } = await supabase
      .from('style_profiles')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) return reply.status(500).send({ error: error.message })
    return { presets: data }
  })

  // GET /api/presets/:id
  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }

    const { data, error } = await supabase
      .from('style_profiles')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !data) return reply.status(404).send({ error: 'Preset não encontrado.' })
    return { preset: data }
  })

  // DELETE /api/presets/:id
  app.delete('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }

    const { error } = await supabase
      .from('style_profiles')
      .delete()
      .eq('id', id)

    if (error) return reply.status(500).send({ error: error.message })
    return { message: 'Preset removido com sucesso.' }
  })
}
