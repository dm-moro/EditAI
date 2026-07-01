import ffmpeg from 'fluent-ffmpeg'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'
import fs from 'fs'
import os from 'os'
import path from 'path'

ffmpeg.setFfmpegPath(ffmpegInstaller.path)
ffmpeg.setFfprobePath(ffprobeInstaller.path)

export interface ExtractedFrame {
  timestamp_sec: number
  base64:        string
}

/** Baixa o vídeo de uma URL para um arquivo temporário local */
async function downloadVideo(url: string, destPath: string): Promise<void> {
  console.log('Baixando vídeo para processamento local...')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Falha ao baixar vídeo: ${response.status}`)
  const buffer = await response.arrayBuffer()
  fs.writeFileSync(destPath, Buffer.from(buffer))
  console.log(`Vídeo baixado: ${(buffer.byteLength / 1024 / 1024).toFixed(1)}MB`)
}

/** Extrai N frames distribuídos ao longo do vídeo */
export async function extractFrames(
  videoUrl: string,
  totalFrames = 12
): Promise<ExtractedFrame[]> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'editai-frames-'))
  const localVideo = path.join(tmpDir, 'video.mp4')

  try {
    // 1. Baixa o vídeo localmente (evita SIGSEGV do ffprobe com URLs remotas)
    await downloadVideo(videoUrl, localVideo)

    // 2. Pega a duração via ffprobe no arquivo local
    const duration = await getVideoDuration(localVideo)
    console.log(`Duração detectada: ${duration.toFixed(1)}s`)

    // 3. Distribui timestamps uniformemente
    const interval    = duration / (totalFrames + 1)
    const timestamps  = Array.from({ length: totalFrames }, (_, i) =>
      Number(((i + 1) * interval).toFixed(2))
    )

    // 4. Extrai os frames
    const frames: ExtractedFrame[] = []
    let completed = 0

    await new Promise<void>((resolve, reject) => {
      timestamps.forEach((ts) => {
        const framePath = path.join(tmpDir, `frame_${ts}.jpg`)

        ffmpeg(localVideo)
          .seekInput(ts)
          .frames(1)
          .size('720x?')
          .outputOptions(['-q:v 3'])
          .output(framePath)
          .on('end', () => {
            try {
              const buffer = fs.readFileSync(framePath)
              frames.push({ timestamp_sec: ts, base64: buffer.toString('base64') })
            } catch {
              // frame não gerado — ignora
            }
            completed++
            if (completed === timestamps.length) resolve()
          })
          .on('error', () => {
            completed++
            if (completed === timestamps.length) resolve()
          })
          .run()
      })
    })

    frames.sort((a, b) => a.timestamp_sec - b.timestamp_sec)
    console.log(`${frames.length} frames extraídos com sucesso.`)
    return frames

  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

function getVideoDuration(localPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(localPath, (err, data) => {
      if (err) return reject(err)
      resolve(Number(data.format.duration ?? 0))
    })
  })
}