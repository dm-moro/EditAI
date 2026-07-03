import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Background } from '../components/Background'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'EditAI — Edita como você',
  description: 'IA que aprende e replica o seu estilo de edição de vídeo.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={inter.className}>
        <Background />
        <div className="page-content">
          {children}
        </div>
      </body>
    </html>
  )
}
