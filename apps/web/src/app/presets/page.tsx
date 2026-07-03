'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { listPresets, type Preset } from '../../lib/api'

function ConfidenceBar({ score }: { score: number }) {
  const pct   = Math.round(score * 100)
  const color = pct >= 80 ? '#4ADE80' : pct >= 60 ? '#FCD34D' : '#F87171'
  return (
    <div className="flex items-center gap-2">
      <div style={{ flex: 1, height: 3, background: '#1E2D50', borderRadius: 2 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 2, transition: 'width .4s' }} />
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, color }}>{pct}%</span>
    </div>
  )
}

export default function PresetsPage() {
  const [presets, setPresets] = useState<Preset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState<string | null>(null)

  useEffect(() => {
    listPresets()
      .then(setPresets)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <main className="min-h-screen p-6 sm:p-10">
      <div className="max-w-2xl mx-auto flex flex-col gap-7">

        {/* Header */}
        <div className="flex items-end justify-between fade-up">
          <div className="flex flex-col gap-1">
            <Link href="/" style={{ color: '#475569', fontSize: 13 }}
              className="hover:text-white transition-colors w-fit">← Voltar</Link>
            <h1 className="text-3xl font-black mt-3 tracking-tight">
              Meus <span style={{ color: '#6C63FF' }}>presets</span>
            </h1>
          </div>
          <Link href="/upload" className="btn-primary" style={{ fontSize: 13, padding: '10px 20px' }}>
            + Novo
          </Link>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex items-center gap-3 fade-up" style={{ color: '#475569', fontSize: 13 }}>
            <div className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
            Carregando presets...
          </div>
        )}

        {/* Erro */}
        {error && (
          <div style={{
            background: 'rgba(163,45,45,.15)', border: '1px solid rgba(163,45,45,.4)',
            borderRadius: 12, padding: '12px 16px', color: '#FCA5A5', fontSize: 13,
          }}>
            {error}
          </div>
        )}

        {/* Empty */}
        {!loading && !presets.length && !error && (
          <div className="card-glass flex flex-col items-center gap-4 py-16 fade-up">
            <span style={{ fontSize: 48 }}>🎬</span>
            <p style={{ color: '#475569', fontSize: 14 }}>Nenhum preset ainda.</p>
            <Link href="/upload" style={{ color: '#6C63FF', fontSize: 13, fontWeight: 600 }}
              className="hover:text-indigo-300 transition-colors">
              Analisar meu primeiro vídeo →
            </Link>
          </div>
        )}

        {/* Lista */}
        <div className="flex flex-col gap-4">
          {presets.map((preset, idx) => {
            const pacing = preset.profile_data?.pacing as Record<string, unknown> | undefined
            const color  = preset.profile_data?.color_grading as Record<string, unknown> | undefined
            const narr   = preset.profile_data?.narrative_structure as Record<string, unknown> | undefined
            const hook   = (narr?.hook as Record<string, unknown> | undefined)

            return (
              <Link
                key={preset.id}
                href={`/presets/${preset.id}`}
                className={`card-glass p-6 block fade-up`}
                style={{ animationDelay: `${idx * .08}s` }}
              >
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <h2 className="font-bold" style={{ color: '#E2E8F0', fontSize: 16 }}>
                      {preset.profile_name}
                    </h2>
                    <p style={{ color: '#475569', fontSize: 11, marginTop: 3 }}>
                      {new Date(preset.created_at).toLocaleDateString('pt-BR', {
                        day: '2-digit', month: 'long', year: 'numeric'
                      })} · {preset.analyzed_from_videos?.length ?? 0} vídeo(s)
                    </p>
                  </div>
                  <span style={{
                    fontSize: 11, color: '#6C63FF', background: 'rgba(108,99,255,.12)',
                    border: '1px solid rgba(108,99,255,.25)', borderRadius: 20,
                    padding: '3px 10px', fontWeight: 600, whiteSpace: 'nowrap',
                  }}>
                    ver preset →
                  </span>
                </div>

                <ConfidenceBar score={preset.confidence_score} />

                <div className="flex flex-wrap gap-2 mt-4">
                  {pacing?.rhythm_profile ? (
                    <span className="tag tag-purple">⚡ {String(pacing.rhythm_profile)}</span>) : null}
                  {color?.overall_mood ? (
                    <span className="tag tag-cyan">🎨 {String(color.overall_mood)}</span> ) : null}
                  {hook?.type ? (
                    <span className="tag tag-blue">🎯 {String(hook.type).replace(/_/g, ' ')}</span> ) : null}
                  {pacing?.cut_frequency_per_minute ? (
                    <span className="tag tag-purple">✂️ {String(pacing.cut_frequency_per_minute)} cortes/min</span> ) : null}
                </div>
              </Link>
            )
          })}
        </div>

      </div>
    </main>
  )
}