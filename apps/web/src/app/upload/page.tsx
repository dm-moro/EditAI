'use client'
import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { uploadVideo, analyzeVideos, type VideoMeta } from '../../lib/api'

type Step = 'idle' | 'uploading' | 'analyzing' | 'done' | 'error'

interface UploadedFile {
  file: File
  meta?: VideoMeta
}

export default function UploadPage() {
  const router   = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)

  const [step, setStep]               = useState<Step>('idle')
  const [files, setFiles]             = useState<UploadedFile[]>([])
  const [progress, setProgress]       = useState(0)
  const [profileName, setProfileName] = useState('Meu Estilo Reel')
  const [error, setError]             = useState<string | null>(null)
  const [notes, setNotes]             = useState<string[]>([])
  const [dragging, setDragging]       = useState(false)

  const handleFiles = (selected: FileList | null) => {
    if (!selected) return
    const valid = Array.from(selected).filter(f =>
      ['video/mp4', 'video/quicktime', 'video/x-msvideo'].includes(f.type)
    )
    if (!valid.length) { setError('Selecione arquivos MP4, MOV ou AVI.'); return }
    if (valid.length > 5) { setError('Máximo de 5 vídeos por análise.'); return }
    setError(null)
    setFiles(valid.map(f => ({ file: f })))
    setStep('idle')
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleAnalyze = async () => {
    if (!files.length) return
    setError(null)
    try {
      setStep('uploading')
      const metas: VideoMeta[] = []
      for (let i = 0; i < files.length; i++) {
        const meta = await uploadVideo(files[i].file, pct =>
          setProgress(Math.round((i / files.length) * 100 + pct / files.length))
        )
        metas.push(meta)
        setFiles(prev => prev.map((x, idx) => idx === i ? { ...x, meta } : x))
      }
      setStep('analyzing')
      const result = await analyzeVideos(metas.map(m => m.video_id), profileName)
      setNotes(result.analysis_notes ?? [])
      setStep('done')
      setTimeout(() => router.push(`/presets/${result.preset_id}`), 2200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado')
      setStep('error')
    }
  }

  const isIdle     = step === 'idle' || step === 'error'
  const isLoading  = step === 'uploading' || step === 'analyzing'

  return (
    <main className="min-h-screen p-6 sm:p-10">
      <div className="max-w-xl mx-auto flex flex-col gap-7">

        {/* Header */}
        <div className="flex flex-col gap-1 fade-up">
          <Link href="/" style={{ color: '#475569', fontSize: 13 }}
            className="hover:text-white transition-colors w-fit">← Voltar</Link>
          <h1 className="text-3xl font-black mt-3 tracking-tight">
            Analisar <span style={{ color: '#6C63FF' }}>vídeos</span>
          </h1>
          <p style={{ color: '#64748B', fontSize: 14 }}>
            Envie de 1 a 5 Reels seus. A IA detecta seu estilo de edição.
          </p>
        </div>

        {/* Drop zone */}
        {isIdle && (
          <div
            className={`drop-zone fade-up fade-up-1 ${dragging ? 'active' : ''}`}
            onDrop={handleDrop}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onClick={() => inputRef.current?.click()}
          >
            <span style={{ fontSize: 40 }}>🎬</span>
            <div className="text-center flex flex-col gap-1">
              <p className="font-bold text-sm" style={{ color: '#E2E8F0' }}>
                Arraste seus vídeos aqui
              </p>
              <p style={{ color: '#475569', fontSize: 12 }}>
                ou clique para selecionar · MP4, MOV, AVI · até 5 arquivos
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/x-msvideo"
              multiple
              className="hidden"
              onChange={e => handleFiles(e.target.files)}
            />
          </div>
        )}

        {/* Lista de arquivos */}
        {files.length > 0 && step !== 'done' && (
          <div className="flex flex-col gap-2 fade-up fade-up-2">
            {files.map((f, i) => (
              <div key={i} className="card-glass px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span style={{ fontSize: 20 }}>🎥</span>
                  <div>
                    <p className="text-sm font-medium" style={{ color: '#E2E8F0' }}>{f.file.name}</p>
                    <p style={{ color: '#475569', fontSize: 11 }}>
                      {(f.file.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                </div>
                {f.meta
                  ? <span className="tag tag-green">✓ enviado</span>
                  : <span style={{ color: '#475569', fontSize: 11 }}>aguardando</span>
                }
              </div>
            ))}
          </div>
        )}

        {/* Nome do preset */}
        {files.length > 0 && isIdle && (
          <div className="flex flex-col gap-2 fade-up fade-up-2">
            <label style={{ fontSize: 13, color: '#94A3B8', fontWeight: 500 }}>
              Nome do preset
            </label>
            <input
              className="input-dark"
              type="text"
              value={profileName}
              onChange={e => setProfileName(e.target.value)}
              placeholder="Ex: Meu Estilo Reel, Tutorial TI..."
            />
          </div>
        )}

        {/* Erro */}
        {error && (
          <div className="fade-up" style={{
            background: 'rgba(163,45,45,.15)',
            border: '1px solid rgba(163,45,45,.4)',
            borderRadius: 12,
            padding: '12px 16px',
            color: '#FCA5A5',
            fontSize: 13,
          }}>
            {error}
          </div>
        )}

        {/* Progresso de upload */}
        {step === 'uploading' && (
          <div className="flex flex-col gap-3 fade-up">
            <div className="flex justify-between" style={{ fontSize: 13 }}>
              <span style={{ color: '#94A3B8' }}>Enviando e comprimindo...</span>
              <span style={{ color: '#6C63FF', fontWeight: 700 }}>{progress}%</span>
            </div>
            <div className="progress-bar">
              <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {/* Analisando */}
        {step === 'analyzing' && (
          <div className="card-glass flex flex-col items-center gap-5 py-10 fade-up">
            <div className="spinner" />
            <div className="text-center flex flex-col gap-1">
              <p className="font-bold" style={{ color: '#E2E8F0' }}>
                Claude está analisando seus vídeos...
              </p>
              <p style={{ color: '#475569', fontSize: 13 }}>
                Extraindo 12 frames · detectando padrões de edição
              </p>
            </div>
          </div>
        )}

        {/* Sucesso */}
        {step === 'done' && (
          <div className="flex flex-col gap-4 fade-up">
            <div style={{
              background: 'rgba(5,37,16,.6)',
              border: '1px solid rgba(74,222,128,.2)',
              borderRadius: 12,
              padding: '16px 20px',
            }}>
              <p className="font-bold" style={{ color: '#4ADE80' }}>✓ Análise concluída!</p>
              <p style={{ color: '#475569', fontSize: 13, marginTop: 4 }}>
                Redirecionando para o preset...
              </p>
            </div>
            {notes.map((n, i) => (
              <div key={i} className="card-glass p-4">
                <p style={{ fontSize: 13, color: '#94A3B8', lineHeight: 1.6 }}>{n}</p>
              </div>
            ))}
          </div>
        )}

        {/* Botão */}
        {files.length > 0 && isIdle && (
          <button
            onClick={handleAnalyze}
            disabled={isLoading}
            className="btn-primary w-full justify-center fade-up fade-up-3"
            style={{ fontSize: 15, padding: '14px 0' }}
          >
            Analisar com IA →
          </button>
        )}

      </div>
    </main>
  )
}
