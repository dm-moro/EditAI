export default function Home() {
  return (
    <main className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center gap-6 p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="text-xs font-semibold tracking-widest text-zinc-500 uppercase">
          Beta — Semana 1
        </span>
        <h1 className="text-5xl font-black tracking-tight">
          Edit<span className="text-orange-500">AI</span>
        </h1>
        <p className="text-zinc-400 text-lg max-w-md">
          IA que aprende e replica o seu estilo de edição de vídeo.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8 w-full max-w-2xl">
        {[
          { label: 'Upload de vídeos',    status: 'em breve',   color: 'zinc' },
          { label: 'Análise de estilo',   status: 'em breve',   color: 'zinc' },
          { label: 'Aplicar preset',      status: 'em breve',   color: 'zinc' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 flex flex-col gap-2"
          >
            <span className="text-sm font-semibold text-white">{item.label}</span>
            <span className="text-xs text-zinc-500">{item.status}</span>
          </div>
        ))}
      </div>

      <p className="text-zinc-600 text-xs mt-4">API: http://localhost:3001/health</p>
    </main>
  )
}
