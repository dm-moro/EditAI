# EditAI 🎬

> IA que aprende e replica o seu estilo de edição de vídeo.

---

## Estrutura do projeto

```
editai/
├── apps/
│   ├── api/          → Backend Node.js + Fastify
│   └── web/          → Frontend Next.js 14
├── packages/
│   └── types/        → Tipos TypeScript compartilhados (StyleProfile)
├── supabase_schema.sql
└── package.json
```

---

## Setup — Semana 1

### 1. Pré-requisitos

- Node.js 20+
- pnpm (a versão está em `packageManager`, no package.json; `corepack enable` instala)
- FFmpeg instalado localmente
  - Mac: `brew install ffmpeg`
  - Ubuntu: `sudo apt install ffmpeg`
  - Windows: https://ffmpeg.org/download.html

### 2. Instalar dependências

```bash
pnpm install
```

### 3. Configurar variáveis de ambiente

```bash
# API
cp apps/api/.env.example apps/api/.env

# Web
cp apps/web/.env.example apps/web/.env.local
```

Preencha os valores no Supabase:
- Acesse supabase.com → seu projeto → Settings → API
- Copie `URL`, `anon key` e `service_role key`

### 4. Criar banco de dados no Supabase

- Acesse supabase.com → SQL Editor → New query
- Cole e execute o conteúdo de `supabase_schema.sql`
- Crie o bucket: Storage → New bucket → nome: `editai` → público ✓

### 5. Rodar o projeto

```bash
# Rodar tudo junto
pnpm dev

# Ou separado
pnpm dev:api   → http://localhost:3001
pnpm dev:web   → http://localhost:3600
```

### 6. Testar a API

```bash
# Health check
curl http://localhost:3001/health

# Upload de vídeo de teste
curl -X POST http://localhost:3001/api/videos/upload \
  -F "file=@/caminho/para/video.mp4"
```

---

## Variáveis de ambiente

| Variável | Onde pegar |
|---|---|
| `SUPABASE_URL` | supabase.com → Settings → API |
| `SUPABASE_SERVICE_KEY` | supabase.com → Settings → API (service_role) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | supabase.com → Settings → API (anon) |
| `ANTHROPIC_API_KEY` | console.anthropic.com |

---

## Roadmap

- [x] Semana 1 — Fundação: monorepo, API, tipos, banco
- [ ] Semana 2 — FFprobe + Claude API (análise de frames)
- [ ] Semana 3 — Style Engine (gerar JSON completo)
- [ ] Semana 4 — Frontend: upload + visualizar preset
