'use client'
import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { getPreset, type Preset } from '../../../lib/api'

type Tab = 'visual' | 'audio' | 'narrative' | 'raw'

function Section({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <div className="card-glass p-5 flex flex-col gap-4">
      <h2 className="font-bold text-sm flex items-center gap-2" style={{ color: '#E2E8F0' }}>
        <span>{icon}</span> {title}
      </h2>
      {children}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string | number | boolean }) {
  const display = typeof value === 'boolean'
    ? value
      ? <span className="tag tag-green">✓ sim</span>
      : <span className="tag" style={{ background: '#1E2D50', color: '#475569' }}>✗ não</span>
    : <span style={{ color: '#E2E8F0', fontSize: 13, fontWeight: 500 }}>{String(value)}</span>

  return (
    <div className="flex items-center justify-between py-2" style={{ borderBottom: '1px solid #1E2D50' }}>
      <span style={{ color: '#475569', fontSize: 12 }}>{label}</span>
      {display}
    </div>
  )
}

function Bar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(((value + 1) / 2) * 100)
  const col = value > 0.1 ? '#6C63FF' : value < -0.1 ? '#06B6D4' : '#2D3A6E'
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between" style={{ fontSize: 11 }}>
        <span style={{ color: '#475569' }}>{label}</span>
        <span style={{ color: '#94A3B8' }}>{value > 0 ? `+${value}` : value}</span>
      </div>
      <div style={{ width: '100%', height: 4, background: '#1E2D50', borderRadius: 2 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: col, borderRadius: 2, transition: 'width .4s' }} />
      </div>
    </div>
  )
}

export default function PresetDetailPage() {
  const { id }   = useParams<{ id: string }>()
  const [preset, setPreset]   = useState<Preset | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab]         = useState<Tab>('visual')
  const [copied, setCopied]   = useState(false)

  useEffect(() => {
    getPreset(id).then(setPreset).finally(() => setLoading(false))
  }, [id])

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="spinner" />
    </div>
  )
  if (!preset) return (
    <div className="min-h-screen flex items-center justify-center" style={{ color: '#475569' }}>
      Preset não encontrado.
    </div>
  )

  const d      = preset.profile_data
  const pacing = d?.pacing              as Record<string, unknown> ?? {}
  const color  = d?.color_grading       as Record<string, unknown> ?? {}
  const text   = d?.text_overlays       as Record<string, unknown> ?? {}
  const motion = d?.camera_motion       as Record<string, unknown> ?? {}
  const audio  = d?.audio               as Record<string, unknown> ?? {}
  const narr   = d?.narrative_structure as Record<string, unknown> ?? {}
  const hook   = narr?.hook             as Record<string, unknown> ?? {}
  const cta    = narr?.cta              as Record<string, unknown> ?? {}
  const hookTxt= (text?.hook_text       as Record<string, unknown>) ?? {}
  const caption= (text?.caption_style   as Record<string, unknown>) ?? {}
  const voice  = (audio?.voice          as Record<string, unknown>) ?? {}
  const ducking= (audio?.ducking        as Record<string, unknown>) ?? {}
  const sfx    = (audio?.sfx            as Record<string, unknown>) ?? {}
  const artMot = (motion?.artificial_motion as Record<string, unknown>) ?? {}
  const zoomP  = (motion?.zoom_punch_on_cut as Record<string, unknown>) ?? {}

  const tabs: { key: Tab; label: string }[] = [
    { key: 'visual',    label: '🎨 Visual'    },
    { key: 'audio',     label: '🎙️ Áudio'     },
    { key: 'narrative', label: '🎯 Narrativa'  },
    { key: 'raw',       label: '{ } JSON'      },
  ]

  const handleCopy = () => {
    navigator.clipboard.writeText(JSON.stringify(d, null, 2))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <main className="min-h-screen p-6 sm:p-10">
      <div className="max-w-2xl mx-auto flex flex-col gap-7">

        {/* Header */}
        <div className="flex flex-col gap-1 fade-up">
          <Link href="/presets" style={{ color: '#475569', fontSize: 13 }}
            className="hover:text-white transition-colors w-fit">← Presets</Link>
          <div className="flex items-start justify-between mt-3 gap-4">
            <h1 className="text-3xl font-black tracking-tight">{preset.profile_name}</h1>
            <div className="flex flex-col items-end gap-0.5">
              <span style={{ fontSize: 28, fontWeight: 900, color: '#6C63FF', lineHeight: 1 }}>
                {Math.round(preset.confidence_score * 100)}%
              </span>
              <span style={{ fontSize: 10, color: '#475569' }}>confiança</span>
            </div>
          </div>
          <p style={{ color: '#475569', fontSize: 12, marginTop: 4 }}>
            {new Date(preset.created_at).toLocaleDateString('pt-BR', {
              day: '2-digit', month: 'long', year: 'numeric'
            })} · {preset.analyzed_from_videos?.length} vídeo(s)
          </p>
        </div>

        {/* Tabs */}
        <div className="fade-up fade-up-1" style={{
          display: 'flex', gap: 4,
          background: '#0D1424', padding: 4,
          borderRadius: 12, border: '1px solid #1E2D50',
        }}>
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                flex: 1,
                padding: '8px 4px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                transition: 'background .15s, color .15s',
                background: tab === t.key ? '#6C63FF' : 'transparent',
                color: tab === t.key ? '#fff' : '#475569',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab: Visual */}
        {tab === 'visual' && (
          <div className="flex flex-col gap-4 fade-up">
            <Section title="Ritmo & Pacing" icon="⚡">
              <Row label="Perfil de ritmo"          value={String(pacing.rhythm_profile ?? '—')} />
              <Row label="Curva de energia"          value={String(pacing.energy_curve ?? '—')} />
              <Row label="Cortes por minuto"         value={Number(pacing.cut_frequency_per_minute ?? 0)} />
              <Row label="Duração média de cena"    value={`${pacing.avg_scene_duration_ms ?? 0}ms`} />
              <Row label="Beat sync"                value={Boolean(pacing.beat_sync_enabled)} />
              <Row label="Pattern interrupt a cada" value={`${pacing.pattern_interrupt_every_sec ?? 0}s`} />
            </Section>

            <Section title="Color Grading" icon="🎨">
              <Row label="Mood geral" value={String(color.overall_mood ?? '—')} />
              <Row label="LUT"        value={String(color.lut_preset ?? 'none')} />
              <Row label="Temperatura" value={`${Number(color.color_temperature_offset ?? 0) > 0 ? '+' : ''}${color.color_temperature_offset ?? 0}K`} />
              <Row label="Vinheta"    value={`${Math.round(Number(color.vignette_strength ?? 0) * 100)}%`} />
              <div className="flex flex-col gap-3 pt-1">
                <Bar label="Brilho"     value={Number(color.brightness ?? 0)} />
                <Bar label="Contraste"  value={Number(color.contrast ?? 0)} />
                <Bar label="Saturação"  value={Number(color.saturation ?? 0)} />
                <Bar label="Vibrance"   value={Number(color.vibrance ?? 0)} />
              </div>
            </Section>

            <Section title="Texto & Overlays" icon="✍️">
              <Row label="Hook text"            value={Boolean(hookTxt.enabled)} />
              <Row label="Posição do hook"      value={String(hookTxt.position ?? '—')} />
              <Row label="Legenda word-by-word" value={Boolean(caption.enabled)} />
              <Row label="Estilo de highlight"  value={String(caption.highlight_style ?? '—')} />
            </Section>

            <Section title="Movimento de câmera" icon="🎥">
              <Row label="Estabilização"       value={Boolean(motion.stabilization_enabled)} />
              <Row label="Movimento artificial" value={Boolean(artMot.enabled)} />
              <Row label="Zoom punch no corte" value={Boolean(zoomP.enabled)} />
            </Section>
          </div>
        )}

        {/* Tab: Áudio */}
        {tab === 'audio' && (
          <div className="flex flex-col gap-4 fade-up">
            <Section title="Ducking — voz sobre música" icon="🎙️">
              <Row label="Ativo"              value={Boolean(ducking.enabled)} />
              <Row label="Redução da música"  value={`${ducking.music_duck_db ?? 0} dB`} />
              <Row label="Attack"             value={`${ducking.duck_attack_ms ?? 0}ms`} />
              <Row label="Release"            value={`${ducking.duck_release_ms ?? 0}ms`} />
            </Section>

            <Section title="Tratamento da voz" icon="🎚️">
              <Row label="Corte de grave"    value={`${voice.eq_low_cut_hz ?? 0} Hz`} />
              <Row label="Boost de presença" value={`+${voice.eq_presence_boost_db ?? 0} dB @ ${voice.eq_presence_boost_hz ?? 0}Hz`} />
              <Row label="De-esser"          value={Boolean(voice.de_esser_enabled)} />
              <Row label="Redução de ruído"  value={Boolean(voice.noise_reduction_enabled)} />
              <Row label="Compressor ratio"  value={`${voice.compressor_ratio ?? 0}:1`} />
            </Section>

            <Section title="SFX" icon="💥">
              <Row label="Whoosh nas transições" value={Boolean(sfx.whoosh_on_transition)} />
              <Row label="Tipo de whoosh"        value={String(sfx.whoosh_type ?? '—')} />
              <Row label="Impact no texto"       value={Boolean(sfx.impact_on_text_appear)} />
              <Row label="Tipo de impact"        value={String(sfx.impact_type ?? '—')} />
            </Section>
          </div>
        )}

        {/* Tab: Narrativa */}
        {tab === 'narrative' && (
          <div className="flex flex-col gap-4 fade-up">
            <Section title="Hook & Abertura" icon="🎯">
              <Row label="Tipo de hook"  value={String(hook.type ?? '—').replace(/_/g, ' ')} />
              <Row label="Estratégia"    value={String(hook.strategy ?? '—')} />
              <Row label="Duração"       value={`${hook.duration_sec ?? 0}s`} />
            </Section>

            <Section title="Arco narrativo" icon="📖">
              <Row label="Tipo de arco"       value={String(narr.arc_type ?? '—').replace(/_/g, ' ')} />
              <Row label="Retenção ativa"     value={Boolean((narr?.retention_hooks as Record<string, unknown>)?.enabled)} />
              <Row label="Frequência do hook" value={`a cada ${(narr?.retention_hooks as Record<string, unknown>)?.frequency_sec ?? 10}s`} />
            </Section>

            <Section title="CTA" icon="📣">
              <Row label="Tipo"       value={String(cta.type ?? '—')} />
              <Row label="Timing"     value={String(cta.timing ?? '—').replace(/_/g, ' ')} />
              <Row label="CTA verbal" value={Boolean(cta.verbal_cta)} />
              <Row label="CTA visual" value={Boolean(cta.visual_cta)} />
            </Section>
          </div>
        )}

        {/* Tab: JSON */}
        {tab === 'raw' && (
          <div className="fade-up" style={{ position: 'relative' }}>
            <button
              onClick={handleCopy}
              style={{
                position: 'absolute', top: 12, right: 12,
                background: copied ? '#052510' : '#1E2D50',
                color: copied ? '#4ADE80' : '#94A3B8',
                border: `1px solid ${copied ? 'rgba(74,222,128,.3)' : '#2D3A6E'}`,
                borderRadius: 8, padding: '5px 12px',
                fontSize: 11, fontWeight: 600, cursor: 'pointer',
                transition: 'all .2s', zIndex: 2,
              }}
            >
              {copied ? '✓ copiado' : 'copiar JSON'}
            </button>
            <pre style={{
              background: '#0D1424',
              border: '1px solid #1E2D50',
              borderRadius: 16,
              padding: '48px 20px 20px',
              fontSize: 11,
              color: '#4ADE80',
              overflow: 'auto',
              maxHeight: 560,
              lineHeight: 1.6,
            }}>
              {JSON.stringify(d, null, 2)}
            </pre>
          </div>
        )}

      </div>
    </main>
  )
}
