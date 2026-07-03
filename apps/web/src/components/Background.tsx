'use client'
import { useEffect, useRef } from 'react'

const COLORS = ['#6C63FF','#5548E0','#06B6D4','#8B5CF6','#3B82F6','#22D3EE']

interface Particle {
  x: number; y: number
  vx: number; vy: number
  r: number; color: string; alpha: number
}

interface ShootingStar {
  x: number; y: number
  vx: number; vy: number
  len: number; alpha: number
  life: number; maxLife: number
  color: string
}

interface Ring {
  x: number; y: number
  r: number; alpha: number; color: string
}

export function Background() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!

    let raf: number
    let W = 0, H = 0

    const particles: Particle[] = []
    const shooters: ShootingStar[] = []
    const rings: Ring[] = []

    function init() {
      W = canvas!.width  = window.innerWidth
      H = canvas!.height = window.innerHeight

      particles.length = 0
      rings.length     = 0

      for (let i = 0; i < 55; i++) {
        particles.push({
          x: Math.random() * W,
          y: Math.random() * H,
          vx: (Math.random() - .5) * 0.25,
          vy: (Math.random() - .5) * 0.25,
          r: Math.random() * 1.6 + 0.3,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          alpha: Math.random() * 0.5 + 0.08,
        })
      }

      for (let i = 0; i < 4; i++) {
        rings.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: Math.random() * 80 + 40,
          alpha: Math.random() * 0.05 + 0.02,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
        })
      }
    }

    function spawnShooter() {
      const edge = Math.random() < .5 ? 'top' : 'left'
      const angle = (Math.random() * 30 + 30) * (Math.PI / 180)
      const speed = Math.random() * 3 + 2
      shooters.push({
        x: edge === 'top' ? Math.random() * W : -20,
        y: edge === 'top' ? -20 : Math.random() * H * .5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        len: Math.random() * 80 + 60,
        alpha: Math.random() * .6 + .3,
        life: 0,
        maxLife: Math.random() * 60 + 60,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      })
    }

    let shooterTimer = 0

    function draw() {
      ctx.clearRect(0, 0, W, H)

      // Rings
      rings.forEach(r => {
        ctx.beginPath()
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2)
        ctx.strokeStyle = r.color
        ctx.globalAlpha = r.alpha
        ctx.lineWidth = .5
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(r.x, r.y, r.r * 1.7, 0, Math.PI * 2)
        ctx.globalAlpha = r.alpha * .4
        ctx.stroke()
        ctx.globalAlpha = 1
      })

      // Connections
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x
          const dy = particles[i].y - particles[j].y
          const d  = Math.sqrt(dx * dx + dy * dy)
          if (d < 100) {
            ctx.beginPath()
            ctx.moveTo(particles[i].x, particles[i].y)
            ctx.lineTo(particles[j].x, particles[j].y)
            ctx.strokeStyle = '#6C63FF'
            ctx.globalAlpha = (1 - d / 100) * 0.07
            ctx.lineWidth   = .5
            ctx.stroke()
            ctx.globalAlpha = 1
          }
        }
      }

      // Particles
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy
        if (p.x < 0 || p.x > W) p.vx *= -1
        if (p.y < 0 || p.y > H) p.vy *= -1
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle  = p.color
        ctx.globalAlpha = p.alpha
        ctx.fill()
        ctx.globalAlpha = 1
      })

      // Shooting stars
      shooterTimer++
      if (shooterTimer > 120 + Math.random() * 180) {
        spawnShooter()
        shooterTimer = 0
      }

      for (let i = shooters.length - 1; i >= 0; i--) {
        const s = shooters[i]
        s.x += s.vx; s.y += s.vy; s.life++
        const progress = s.life / s.maxLife
        const a        = s.alpha * (1 - progress)

        // Cauda (gradiente manual)
        const tailX = s.x - s.vx * (s.len / Math.sqrt(s.vx*s.vx + s.vy*s.vy))
        const tailY = s.y - s.vy * (s.len / Math.sqrt(s.vx*s.vx + s.vy*s.vy))

        const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y)
        grad.addColorStop(0, 'rgba(255,255,255,0)')
        grad.addColorStop(0.6, `rgba(108,99,255,${a * .5})`)
        grad.addColorStop(1, `rgba(255,255,255,${a})`)

        ctx.beginPath()
        ctx.moveTo(tailX, tailY)
        ctx.lineTo(s.x, s.y)
        ctx.strokeStyle = grad
        ctx.lineWidth   = 1.5
        ctx.globalAlpha = 1
        ctx.stroke()

        // Ponta brilhante
        ctx.beginPath()
        ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2)
        ctx.fillStyle  = '#fff'
        ctx.globalAlpha = a
        ctx.fill()
        ctx.globalAlpha = 1

        if (s.life >= s.maxLife || s.x > W + 100 || s.y > H + 100) {
          shooters.splice(i, 1)
        }
      }

      raf = requestAnimationFrame(draw)
    }

    init()
    draw()

    const onResize = () => init()
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <canvas
      ref={ref}
      id="editai-bg"
      aria-hidden="true"
    />
  )
}
