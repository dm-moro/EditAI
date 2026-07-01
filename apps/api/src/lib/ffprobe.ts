import ffmpeg from 'fluent-ffmpeg'
import ffprobeInstaller from '@ffprobe-installer/ffprobe'

// Aponta para o binário embutido no pacote npm — sem precisar instalar FFmpeg no sistema
ffmpeg.setFfprobePath(ffprobeInstaller.path)

export interface VideoMetadata {
  duration:     number   // segundos
  fps:          number
  width:        number
  height:       number
  bitrate:      number   // kb/s
  codec_video:  string
  codec_audio:  string
  aspect_ratio: string
  has_audio:    boolean
}

export function extractVideoMetadata(videoUrl: string): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoUrl, (err, data) => {
      if (err) return reject(err)

      const videoStream = data.streams.find(s => s.codec_type === 'video')
      const audioStream = data.streams.find(s => s.codec_type === 'audio')

      if (!videoStream) return reject(new Error('Nenhuma stream de vídeo encontrada.'))

      // Calcula FPS a partir de "30000/1001" ou "30/1"
      const fpsRaw = videoStream.r_frame_rate ?? '30/1'
      const [num, den] = fpsRaw.split('/').map(Number)
      const fps = Math.round((num / den) * 100) / 100

      // Aspect ratio
      const w = videoStream.width  ?? 0
      const h = videoStream.height ?? 0
      const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b)
      const divisor = gcd(w, h)

      resolve({
        duration:     Number(data.format.duration ?? 0),
        fps,
        width:        w,
        height:       h,
        bitrate:      Math.round(Number(data.format.bit_rate ?? 0) / 1000),
        codec_video:  videoStream.codec_name ?? 'unknown',
        codec_audio:  audioStream?.codec_name ?? 'none',
        aspect_ratio: `${w / divisor}:${h / divisor}`,
        has_audio:    !!audioStream,
      })
    })
  })
}