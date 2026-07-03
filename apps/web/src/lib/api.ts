const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export interface VideoMeta {
  video_id:         string
  url:              string
  original_size_mb: number
  final_size_mb:    number
  compressed:       boolean
  metadata: {
    duration:     number
    fps:          number
    width:        number
    height:       number
    aspect_ratio: string
    has_audio:    boolean
  }
  message: string
}

export interface Preset {
  id:                   string
  profile_name:         string
  confidence_score:     number
  analyzed_from_videos: string[]
  profile_data:         Record<string, unknown>
  is_active:            boolean
  created_at:           string
}

export interface AnalyzeResult {
  message:        string
  preset_id:      string
  profile:        Preset
  analysis_notes: string[]
}

export async function uploadVideo(
  file: File,
  onProgress?: (pct: number) => void
): Promise<VideoMeta> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const form = new FormData()
    form.append('file', file)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText))
      } else {
        try {
          const err = JSON.parse(xhr.responseText)
          reject(new Error(err.error ?? 'Erro no upload'))
        } catch {
          reject(new Error('Erro no upload'))
        }
      }
    }

    xhr.onerror = () => reject(new Error('Falha de rede'))
    xhr.open('POST', `${BASE}/api/videos/upload`)
    xhr.send(form)
  })
}

export async function analyzeVideos(
  videoIds: string[],
  profileName: string
): Promise<AnalyzeResult> {
  const res = await fetch(`${BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ video_ids: videoIds, profile_name: profileName }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error ?? 'Erro na análise')
  }
  return res.json()
}

export async function listPresets(): Promise<Preset[]> {
  const res = await fetch(`${BASE}/api/presets`)
  if (!res.ok) throw new Error('Erro ao buscar presets')
  const data = await res.json()
  return data.presets
}

export async function getPreset(id: string): Promise<Preset> {
  const res = await fetch(`${BASE}/api/presets/${id}`)
  if (!res.ok) throw new Error('Preset não encontrado')
  const data = await res.json()
  return data.preset
}