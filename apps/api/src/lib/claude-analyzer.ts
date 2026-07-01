import type { ExtractedFrame } from './frame-extractor'
import type { PartialStyleProfile } from '@editai/types'

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages'

const SYSTEM_PROMPT = `Você é um especialista em edição de vídeo para redes sociais, com profundo conhecimento em:
- Ritmo e pacing de cortes
- Color grading e mood visual
- Transições e efeitos de movimento
- Composição e enquadramento
- Estrutura narrativa para Reels e TikTok
- Design de texto e tipografia em vídeo
- Psicologia da atenção e retenção de audiência

Sua tarefa é analisar frames de vídeos e identificar padrões de edição com precisão técnica.
Sempre responda APENAS com JSON válido, sem texto antes ou depois, sem blocos de código markdown.`

function buildAnalysisPrompt(frameCount: number, duration: number): string {
  return `Analise estes ${frameCount} frames extraídos de um vídeo de ${duration.toFixed(1)} segundos.

Identifique os padrões de edição e retorne um JSON com esta estrutura exata:

{
  "pacing": {
    "rhythm_profile": "fast | medium | slow | dynamic",
    "energy_curve": "rising | falling | constant | wave | spike",
    "estimated_cuts_per_minute": number,
    "avg_scene_duration_ms": number,
    "pattern_interrupt_every_sec": number
  },
  "color_grading": {
    "overall_mood": "warm | cool | neutral | dramatic | vibrant | muted | cinematic",
    "brightness": number entre -1 e 1,
    "contrast": number entre -1 e 1,
    "saturation": number entre -1 e 1,
    "color_temperature_offset": number entre -500 e 500,
    "vignette_strength": number entre 0 e 1,
    "lut_preset": "none | cinematic_warm | moody_blue | high_contrast | natural | faded | orange_teal"
  },
  "text_overlays": {
    "has_hook_text": boolean,
    "hook_position": "top_center | center | bottom_center | top_left | bottom_left | none",
    "has_captions": boolean,
    "caption_style": "bold | regular | outlined | background_box | none",
    "font_weight_impression": "black | bold | semibold | regular",
    "text_animation_style": "fade | slide_up | typewriter | none | unknown"
  },
  "camera_motion": {
    "has_artificial_zoom": boolean,
    "zoom_style": "slow_zoom_in | slow_zoom_out | punch_zoom | none",
    "has_shake": boolean,
    "stabilization_level": "high | medium | low | none"
  },
  "narrative_structure": {
    "hook_type": "question | shocking_fact | visual_hook | bold_statement | pattern_interrupt | unknown",
    "arc_type": "problem_solution | before_after | tutorial_steps | story | listicle | unknown",
    "energy_distribution": "front_loaded | balanced | building | spike_and_hold"
  },
  "brand": {
    "has_logo_watermark": boolean,
    "watermark_position": "top_right | top_left | bottom_right | bottom_left | none",
    "color_palette": {
      "primary": "hex color detectado ou null",
      "secondary": "hex color detectado ou null"
    }
  },
  "confidence_score": number entre 0 e 1,
  "analysis_notes": "observações técnicas em português sobre o estilo detectado, máx 3 frases"
}`
}

export async function analyzeVideoWithClaude(
  frames: ExtractedFrame[],
  duration: number
): Promise<{ profile: Partial<PartialStyleProfile>; raw: unknown }> {

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY não configurada.')

  // Monta o conteúdo com todos os frames como imagens
  const imageContent = frames.map((frame) => ({
    type: 'image' as const,
    source: {
      type: 'base64' as const,
      media_type: 'image/jpeg' as const,
      data: frame.base64,
    },
  }))

  // Adiciona o prompt de análise após as imagens
  const textContent = {
    type: 'text' as const,
    text: buildAnalysisPrompt(frames.length, duration),
  }

  const response = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type':      'application/json',
      'x-api-key':         apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model:      'claude-sonnet-4-6',
      max_tokens: 2048,
      system:     SYSTEM_PROMPT,
      messages: [
        {
          role:    'user',
          content: [...imageContent, textContent],
        },
      ],
    }),
  })

  if (!response.ok) {
    const err = await response.text()
    throw new Error(`Claude API error ${response.status}: ${err}`)
  }

  const data = await response.json() as {
    content: Array<{ type: string; text?: string }>
  }

  const text = data.content
    .filter(b => b.type === 'text')
    .map(b => b.text ?? '')
    .join('')

  // Remove blocos markdown se o modelo os incluir mesmo com instrução
  const clean = text.replace(/```json|```/g, '').trim()

  const analysisResult = JSON.parse(clean)

  // Mapeia o resultado bruto para a estrutura do StyleProfile
  const profile: Partial<PartialStyleProfile> = {
    confidence_score: analysisResult.confidence_score ?? 0.5,
    pacing: {
      rhythm_profile:            analysisResult.pacing?.rhythm_profile ?? 'medium',
      energy_curve:              analysisResult.pacing?.energy_curve ?? 'constant',
      cut_frequency_per_minute:  analysisResult.pacing?.estimated_cuts_per_minute ?? 15,
      avg_scene_duration_ms:     analysisResult.pacing?.avg_scene_duration_ms ?? 3000,
      min_scene_duration_ms:     800,
      max_scene_duration_ms:     8000,
      beat_sync_enabled:         true,
      beat_sync_strength:        0.7,
      pattern_interrupt_every_sec: analysisResult.pacing?.pattern_interrupt_every_sec ?? 10,
      pause_strategy:            'micro_pause',
    },
    color_grading: {
      overall_mood:             analysisResult.color_grading?.overall_mood ?? 'neutral',
      lut_preset:               analysisResult.color_grading?.lut_preset ?? 'none',
      brightness:               analysisResult.color_grading?.brightness ?? 0,
      contrast:                 analysisResult.color_grading?.contrast ?? 0,
      saturation:               analysisResult.color_grading?.saturation ?? 0,
      vibrance:                 0.1,
      shadows:                  -0.05,
      midtones:                 0,
      highlights:               0,
      color_temperature_offset: analysisResult.color_grading?.color_temperature_offset ?? 0,
      tint:                     0,
      hsl_adjustments: {
        red:    { hue: 0, saturation: 0, luminance: 0 },
        orange: { hue: 0, saturation: 0, luminance: 0 },
        skin:   { hue: 0, saturation: 0, luminance: 0 },
      },
      vignette_strength: analysisResult.color_grading?.vignette_strength ?? 0,
      grain_amount:      0,
      sharpness:         0.1,
      clarity:           0.05,
      dehaze:            0,
    },
    narrative_structure: {
      hook: {
        type:         analysisResult.narrative_structure?.hook_type ?? 'visual_hook',
        duration_sec: 3,
        strategy:     'curiosity',
      },
      arc_type: analysisResult.narrative_structure?.arc_type ?? 'story',
      retention_hooks: {
        enabled:       true,
        frequency_sec: 10,
        types:         ['text_reveal', 'zoom_change', 'sfx_impact'],
      },
      cta: {
        type:       'follow',
        timing:     'end_only',
        verbal_cta: true,
        visual_cta: true,
      },
      energy_curve: [
        { position_pct: 0,    energy: 0.90 },
        { position_pct: 0.05, energy: 1.00 },
        { position_pct: 0.30, energy: 0.70 },
        { position_pct: 0.75, energy: 0.85 },
        { position_pct: 1.00, energy: 1.00 },
      ],
    },
  }

  return { profile, raw: analysisResult }
}
