'use client'
import Link from 'next/link'

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 p-8">

      {/* Hero */}
      <div className="flex flex-col items-center gap-4 text-center fade-up">
        <span className="badge-brand">Versão Beta</span>

        <h1 className="text-5xl font-black tracking-tight leading-tight glow-text">
          Edit<span style={{ color: '#6C63FF' }}>AI</span>
          <br />
          <span style={{ color: '#94A3B8', fontSize: '2.2rem', fontWeight: 700 }}>
            Edita como você
          </span>
        </h1>

        <p className="text-base max-w-md leading-relaxed fade-up fade-up-1"
           style={{ color: '#64748B' }}>
          IA que aprende e replica o seu estilo de edição de vídeo para Reels e TikTok.
        </p>
      </div>

      {/* CTAs */}
      <div className="flex flex-col sm:flex-row gap-4 fade-up fade-up-2">
        <Link href="/upload" className="btn-primary">
          Analisar vídeo →
        </Link>
        <Link href="/presets" className="btn-secondary">
          Meus presets
        </Link>
      </div>

      {/* Cards de feature */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl fade-up fade-up-3">
        {[
          {
            icon: '⚡',
            label: 'Ritmo & pacing',
            desc:  'Detecta cortes, beat sync e padrão de energia do seu conteúdo',
            tag: { text: 'pacing', cls: 'tag-purple' },
          },
          {
            icon: '🎨',
            label: 'Color grading',
            desc:  'Analisa mood, temperatura, contraste e estilo visual',
            tag: { text: 'visual', cls: 'tag-cyan' },
          },
          {
            icon: '🎯',
            label: 'Narrativa',
            desc:  'Identifica hook, arco e CTA do seu formato de vídeo',
            tag: { text: 'narrativa', cls: 'tag-blue' },
          },
        ].map(item => (
          <div key={item.label} className="card-glass p-5 flex flex-col gap-2">
            <span className="text-2xl">{item.icon}</span>
            <p className="font-bold text-sm" style={{ color: '#E2E8F0' }}>{item.label}</p>
            <p className="text-xs leading-relaxed" style={{ color: '#475569' }}>{item.desc}</p>
            <span className={`tag ${item.tag.cls} mt-1 w-fit`}>{item.tag.text}</span>
          </div>
        ))}
      </div>

      {/* Rodapé discreto */}
      <p className="text-xs fade-up fade-up-4" style={{ color: '#1E2D50' }}>
        API · localhost:3001 · Claude Sonnet 4.6
      </p>

    </main>
  )
}
