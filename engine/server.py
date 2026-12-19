#!/usr/bin/env python3
"""
EditAI — servidor local.

- Página para o iPhone (GET /)
- Lotes (clipes enviados) e reels (vídeos montados): nome, status de
  publicação, legenda do post, reedição, duplicação, custos, datas
- Fila que renderiza um reel por vez (montagem.py ou reel.py)

Roda só em 127.0.0.1; o acesso pelo iPhone é via `tailscale serve`.

  engine/start.sh
"""
from __future__ import annotations

import json
import os
import queue
import re
import secrets
import shutil
import threading
import time
import traceback
from datetime import datetime
from pathlib import Path

import uvicorn
from fastapi import Body, FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse

import legenda
import montagem
import reel

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("EDITAI_DATA", ROOT / "data"))
LOTES = DATA / "lotes"
REELS = DATA / "reels"
PRESET_FILE = DATA / "preset.json"
PAGE = Path(__file__).resolve().parent / "web" / "index.html"
VIDEO_EXT = {".mov", ".mp4", ".m4v", ".avi", ".mkv"}

for d in (LOTES, REELS):
    d.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="EditAI")
lock = threading.RLock()  # protege leitura+escrita dos job.json


# ── helpers ──────────────────────────────────────────────────

def agora() -> str:
    return datetime.now().isoformat(timespec="seconds")


def new_id(prefix: str) -> str:
    return f"{prefix}{datetime.now():%Y%m%d-%H%M%S}-{secrets.token_hex(2)}"


def safe_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", Path(name).name) or "clipe.mov"


def check_id(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", value):
        raise HTTPException(400, "id inválido")
    return value


def read_json(p: Path, default=None):
    try:
        return json.loads(p.read_text())
    except FileNotFoundError:
        return default


def write_json(p: Path, data) -> None:
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    tmp.replace(p)


def lote_dir(lote_id: str) -> Path:
    d = LOTES / check_id(lote_id)
    if not d.is_dir():
        raise HTTPException(404, "Lote não encontrado")
    return d


def reel_dir(reel_id: str) -> Path:
    d = REELS / check_id(reel_id)
    if not (d / "job.json").exists():
        raise HTTPException(404, "Reel não encontrado")
    return d


def lote_info(d: Path) -> dict:
    meta = read_json(d / "lote.json", {})
    clipes = sorted(f.name for f in d.iterdir() if f.suffix.lower() in VIDEO_EXT)
    return {
        "id": d.name,
        "nome": meta.get("nome", d.name),
        "criado_em": meta.get("criado_em"),
        "clipes": clipes,
        "tamanho_mb": round(sum((d / c).stat().st_size for c in clipes) / 1e6, 1),
    }


def current_preset() -> dict:
    salvo = read_json(PRESET_FILE, {})
    base = {**reel.DEFAULT_PRESET, "modo": "fala"} if salvo.get("modo") == "fala" else montagem.PRESET_MONTAGEM
    return reel.deep_merge(base, salvo)


def reel_info(d: Path) -> dict:
    job = read_json(d / "job.json", {})
    job["id"] = d.name
    job["tem_video"] = (d / "reel.mp4").exists()
    job["tem_capa"] = (d / "capa.jpg").exists()
    job["custo_total_usd"] = round(sum(c.get("usd", 0) for c in job.get("custos", [])), 5)
    job.setdefault("publicacao", "pendente")
    return job


def update_job(reel_id: str, **campos) -> dict:
    with lock:
        p = REELS / reel_id / "job.json"
        job = read_json(p)
        job.update(campos)
        write_json(p, job)
        return job


# ── fila de renderização ─────────────────────────────────────

jobs: "queue.Queue[str]" = queue.Queue()


def worker() -> None:
    while True:
        reel_id = jobs.get()
        d = REELS / reel_id
        try:
            if not (d / "job.json").exists():  # apagado enquanto estava na fila
                continue
            job = read_json(d / "job.json")
            ld = LOTES / job["lote_id"]
            log: list[str] = []

            def say(msg: str) -> None:
                log.append(f"{time.strftime('%H:%M:%S')} {msg}")
                update_job(reel_id, etapa=msg, log=log[-30:])
                print(f"[{reel_id}] {msg}", flush=True)

            update_job(reel_id, status="processando", iniciado_em=agora(), erro=None)
            preset = reel.deep_merge(current_preset(), job.get("ajustes_preset") or {})
            tmp_out = d / "reel.render.mp4"

            if preset.get("modo") == "fala":
                r = reel.make_reel([ld / c for c in job["ordem"]], tmp_out, preset, say=say)
                plano = None
            else:
                specs = job.get("cortes") or [{"arquivo": c} for c in job["ordem"]]
                clipes = [{**s, "arquivo": ld / s["arquivo"]} for s in specs]
                tmp_capa = d / "capa.render.jpg"
                r = montagem.fazer_montagem(clipes, tmp_out, preset, say=say,
                                            gancho=job.get("gancho") or None, capa=tmp_capa)
                tmp_capa.replace(d / "capa.jpg")
                plano = r["plano"]

            tmp_out.replace(d / "reel.mp4")
            for f in ("reel.transcript.json",):
                if (d / f"reel.render.transcript.json").exists():
                    (d / "reel.render.transcript.json").replace(d / f)
            update_job(reel_id, status="pronto", concluido_em=agora(), editado_em=agora(),
                       duracao_original=r["duration_original_sec"], duracao_final=r["duration_final_sec"],
                       plano=plano)
            say("Pronto ✔")
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            if (d / "job.json").exists():
                update_job(reel_id, status="erro", erro=str(e)[-500:])
        finally:
            jobs.task_done()


def recover_jobs() -> None:
    for d in sorted(REELS.iterdir()):
        job = read_json(d / "job.json")
        if job and job.get("status") in ("na_fila", "processando"):
            update_job(d.name, status="na_fila")
            jobs.put(d.name)


def enfileirar(reel_id: str) -> None:
    update_job(reel_id, status="na_fila", etapa="Na fila", erro=None, editado_em=agora())
    jobs.put(reel_id)


# ── página ───────────────────────────────────────────────────

@app.get("/", response_class=HTMLResponse)
def index():
    return PAGE.read_text(encoding="utf-8")


@app.get("/manifest.webmanifest")
def manifest():
    return {"name": "EditAI", "short_name": "EditAI", "start_url": "/", "display": "standalone",
            "background_color": "#0b0d12", "theme_color": "#0b0d12"}


# ── lotes ────────────────────────────────────────────────────

@app.get("/api/lotes")
def listar_lotes():
    return [lote_info(d) for d in sorted(LOTES.iterdir(), reverse=True) if d.is_dir()]


@app.post("/api/lotes")
def criar_lote(nome: str = Body("", embed=True)):
    d = LOTES / new_id("L")
    d.mkdir()
    write_json(d / "lote.json", {"nome": nome.strip() or d.name, "criado_em": agora()})
    return lote_info(d)


@app.post("/api/lotes/{lote_id}/clipes")
def enviar_clipe(lote_id: str, file: UploadFile):
    d = lote_dir(lote_id)
    name = safe_name(file.filename or "clipe.mov")
    if Path(name).suffix.lower() not in VIDEO_EXT:
        raise HTTPException(400, f"Formato não suportado: {name}")
    with open(d / name, "wb") as f:
        shutil.copyfileobj(file.file, f, length=4 * 1024 * 1024)
    return {"ok": True, "clipe": name}


@app.get("/api/lotes/{lote_id}/clipes/{clipe}/frames")
def frames_clipe(lote_id: str, clipe: str, n: int = 6):
    f = lote_dir(lote_id) / safe_name(clipe)
    if not f.exists():
        raise HTTPException(404, "Clipe não encontrado")
    return [{"t": t, "jpeg_base64": b} for t, b in legenda.frames_jpeg(f, n=min(n, 12), largura=360)]


@app.delete("/api/lotes/{lote_id}")
def apagar_lote(lote_id: str):
    shutil.rmtree(lote_dir(lote_id))
    return {"ok": True}


@app.post("/api/lotes/{lote_id}/montar")
def montar(lote_id: str, ordem: list[str] | None = Body(None), cortes: list[dict] | None = Body(None),
           ajustes_preset: dict | None = Body(None), gancho: str | None = Body(None),
           nome: str | None = Body(None)):
    info = lote_info(lote_dir(lote_id))
    ordem = ordem or ([c["arquivo"] for c in cortes] if cortes else info["clipes"])
    faltando = [c for c in ordem if c not in info["clipes"]]
    if not ordem or faltando:
        raise HTTPException(400, f"Clipes inválidos: {faltando or 'nenhum clipe'}")

    rd = REELS / new_id("R")
    rd.mkdir()
    write_json(rd / "job.json", {
        "nome": (nome or "").strip() or info["nome"], "lote_id": lote_id, "ordem": ordem,
        "cortes": cortes, "ajustes_preset": ajustes_preset or {}, "gancho": gancho or "",
        "publicacao": "pendente", "legenda_post": "", "custos": [],
        "criado_em": agora(), "editado_em": agora(), "log": [],
    })
    enfileirar(rd.name)
    return reel_info(rd)


# ── reels ────────────────────────────────────────────────────

@app.get("/api/reels")
def listar_reels():
    out = []
    for d in sorted(REELS.iterdir(), reverse=True):
        if (d / "job.json").exists():
            r = reel_info(d)
            r.pop("log", None)
            out.append(r)
    return out


@app.get("/api/reels/{reel_id}")
def ver_reel(reel_id: str):
    d = reel_dir(reel_id)
    info = reel_info(d)
    tr = read_json(d / "reel.transcript.json")
    if tr:
        info["transcricao"] = tr["text"]
    return info


@app.patch("/api/reels/{reel_id}")
def editar_reel(reel_id: str, nome: str | None = Body(None), publicacao: str | None = Body(None),
                legenda_post: str | None = Body(None), gancho: str | None = Body(None)):
    reel_dir(reel_id)
    campos: dict = {}
    if nome is not None:
        campos["nome"] = nome.strip() or "Sem nome"
    if publicacao is not None:
        if publicacao not in ("pendente", "postado"):
            raise HTTPException(400, "publicacao deve ser 'pendente' ou 'postado'")
        campos["publicacao"] = publicacao
        campos["postado_em"] = agora() if publicacao == "postado" else None
    if legenda_post is not None:
        campos["legenda_post"] = legenda_post
    if gancho is not None:
        campos["gancho"] = gancho
    campos["editado_em"] = agora()
    update_job(reel_id, **campos)
    return reel_info(REELS / reel_id)


@app.post("/api/reels/{reel_id}/reeditar")
def reeditar(reel_id: str, ordem: list[str] | None = Body(None), cortes: list[dict] | None = Body(None),
             ajustes_preset: dict | None = Body(None), gancho: str | None = Body(None)):
    d = reel_dir(reel_id)
    job = read_json(d / "job.json")
    if job.get("status") in ("na_fila", "processando"):
        raise HTTPException(409, "Este reel já está sendo editado.")
    campos: dict = {}
    if cortes is not None:
        campos["cortes"] = cortes or None
        if cortes:
            campos["ordem"] = [c["arquivo"] for c in cortes]
    if ordem is not None:
        campos["ordem"] = ordem
        campos.setdefault("cortes", None)
    clipes = lote_info(lote_dir(job["lote_id"]))["clipes"]
    if any(c not in clipes for c in campos.get("ordem", job["ordem"])) or not campos.get("ordem", job["ordem"]):
        raise HTTPException(400, "Clipes inválidos")
    if ajustes_preset is not None:
        campos["ajustes_preset"] = reel.deep_merge(job.get("ajustes_preset") or {}, ajustes_preset)
    if gancho is not None:
        campos["gancho"] = gancho
    update_job(reel_id, **campos)
    enfileirar(reel_id)
    return reel_info(d)


@app.post("/api/reels/{reel_id}/duplicar")
def duplicar(reel_id: str):
    src = reel_dir(reel_id)
    job = read_json(src / "job.json")
    if job.get("status") in ("na_fila", "processando"):
        raise HTTPException(409, "Espere a edição terminar para duplicar.")
    dst = REELS / new_id("R")
    dst.mkdir()
    for f in ("reel.mp4", "capa.jpg", "reel.transcript.json"):
        if (src / f).exists():
            shutil.copy2(src / f, dst / f)
    job.update(nome=f"{job.get('nome', '')} (cópia)", publicacao="pendente", postado_em=None,
               custos=[], criado_em=agora(), editado_em=agora(), duplicado_de=reel_id, log=[])
    write_json(dst / "job.json", job)
    return reel_info(dst)


@app.delete("/api/reels/{reel_id}")
def apagar_reel(reel_id: str):
    d = reel_dir(reel_id)
    with lock:
        shutil.rmtree(d)
    return {"ok": True}


@app.post("/api/reels/{reel_id}/legenda")
def gerar_legenda(reel_id: str, contexto: str = Body("", embed=True)):
    d = reel_dir(reel_id)
    if not (d / "reel.mp4").exists():
        raise HTTPException(400, "O vídeo ainda não está pronto.")
    job = read_json(d / "job.json")
    try:
        r = legenda.gerar(d / "reel.mp4", job.get("nome", ""), contexto)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"Falha ao gerar legenda: {e}")
    with lock:
        job = read_json(d / "job.json")
        job["legenda_post"] = r["legenda"]
        job["gancho_sugerido"] = r["gancho_video"]
        job.setdefault("custos", []).append(r["custo"])
        job["editado_em"] = agora()
        write_json(d / "job.json", job)
    return reel_info(d)


@app.get("/api/reels/{reel_id}/frames")
def frames_reel(reel_id: str, n: int = 6):
    f = reel_dir(reel_id) / "reel.mp4"
    if not f.exists():
        raise HTTPException(404, "Vídeo ainda não está pronto")
    return [{"t": t, "jpeg_base64": b} for t, b in legenda.frames_jpeg(f, n=min(n, 12), largura=360)]


@app.get("/reels/{reel_id}/video.mp4")
def baixar(reel_id: str, baixar: int = 0):
    """Por padrão "inline" (toca no navegador/player). Com ?baixar=1, vira anexo para download.
    No iPhone, app da tela de início não abre anexos: por isso o padrão não é anexo."""
    d = reel_dir(reel_id)
    if not (d / "reel.mp4").exists():
        raise HTTPException(404, "Vídeo ainda não está pronto")
    nome = read_json(d / "job.json", {}).get("nome", reel_id)
    return FileResponse(d / "reel.mp4", media_type="video/mp4", filename=f"{safe_name(nome)}.mp4",
                        content_disposition_type="attachment" if baixar else "inline")


@app.get("/reels/{reel_id}/capa.jpg")
def capa(reel_id: str):
    f = reel_dir(reel_id) / "capa.jpg"
    if not f.exists():
        raise HTTPException(404, "Sem capa")
    return FileResponse(f, media_type="image/jpeg")


# ── rascunhos (vindos do MoroCompany ou de outro cliente da integração) ──

def _mudar_rascunho(reel_id: str, rascunho_id: str, status: str) -> dict:
    with lock:
        d = reel_dir(reel_id)
        job = read_json(d / "job.json")
        r = next((x for x in job.get("rascunhos", []) if x["id"] == rascunho_id), None)
        if not r:
            raise HTTPException(404, "Rascunho não encontrado")
        r["status"] = status
        if status == "usado":
            if r["tipo"] == "legenda":
                job["legenda_post"] = r["texto"]
            else:
                job["gancho"] = r["texto"]
        job["editado_em"] = agora()
        write_json(d / "job.json", job)
    return reel_info(d)


@app.post("/api/reels/{reel_id}/rascunhos/{rascunho_id}/usar")
def usar_rascunho(reel_id: str, rascunho_id: str):
    return _mudar_rascunho(reel_id, check_id(rascunho_id), "usado")


@app.post("/api/reels/{reel_id}/rascunhos/{rascunho_id}/descartar")
def descartar_rascunho(reel_id: str, rascunho_id: str):
    return _mudar_rascunho(reel_id, check_id(rascunho_id), "descartado")


# ── API de integração v1 (MoroCompany) ───────────────────────
# Só leitura + rascunhos. Nada é publicado nem renderizado por ela. Exige
# Authorization: Bearer <EDITAI_INTEGRATION_KEY>; sem a chave configurada, fica desligada (404).

def _chave_integracao() -> str | None:
    if os.environ.get("EDITAI_INTEGRATION_KEY"):
        return os.environ["EDITAI_INTEGRATION_KEY"].strip()
    env = Path(__file__).resolve().parent / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("EDITAI_INTEGRATION_KEY="):
                return line.split("=", 1)[1].strip().strip('"') or None
    return None


def autenticar(request: Request) -> None:
    import hmac
    chave = _chave_integracao()
    if not chave:
        raise HTTPException(404, "Integração desligada: defina EDITAI_INTEGRATION_KEY no EditAI.")
    enviada = request.headers.get("authorization", "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(enviada.encode(), chave.encode()):
        raise HTTPException(401, "Chave de integração inválida.")


LIMITES_RASCUNHO = {"legenda": 2200, "gancho": 80}  # 2.200 = limite de legenda do Instagram


def reel_para_integracao(r: dict) -> dict:
    pendentes = [x for x in r.get("rascunhos", []) if x.get("status") == "pendente"]
    return {
        "id": r["id"],
        "nome": r.get("nome", ""),
        "caminho": f"/#r-{r['id']}",
        "status": r.get("status"),
        "publicacao": r.get("publicacao", "pendente"),
        "criado_em": r.get("criado_em"),
        "editado_em": r.get("editado_em"),
        "postado_em": r.get("postado_em"),
        "duracao_sec": r.get("duracao_final"),
        "clipes": len(r.get("ordem") or []),
        "gancho": r.get("gancho") or "",
        "tem_legenda": bool((r.get("legenda_post") or "").strip()),
        "legenda": (r.get("legenda_post") or "")[:2200],
        "rascunhos_pendentes": len(pendentes),
    }


def todos_os_reels() -> list[dict]:
    return [reel_info(d) for d in sorted(REELS.iterdir(), reverse=True) if (d / "job.json").exists()]


@app.get("/api/integracao/v1/status")
def integ_status(request: Request):
    autenticar(request)
    return {"ok": True, "versao": "1", "plataforma": "EditAI"}


@app.get("/api/integracao/v1/resumo")
def integ_resumo(request: Request):
    autenticar(request)
    from datetime import timedelta
    reels = todos_os_reels()
    limite = (datetime.now() - timedelta(days=30)).isoformat()
    postados = [r for r in reels if r.get("publicacao") == "postado"]
    usados = {r.get("lote_id") for r in reels}
    lotes = [d.name for d in LOTES.iterdir() if d.is_dir()]
    return {
        "reels": {
            "total": len(reels),
            "postados": len(postados),
            "pendentes": len(reels) - len(postados),
            "prontos_para_postar": sum(1 for r in reels if r.get("status") == "pronto" and r.get("publicacao") != "postado"),
            "em_edicao": sum(1 for r in reels if r.get("status") in ("na_fila", "processando")),
            "com_erro": sum(1 for r in reels if r.get("status") == "erro"),
            "pendentes_sem_legenda": sum(1 for r in reels if r.get("publicacao") != "postado"
                                          and not (r.get("legenda_post") or "").strip()),
        },
        "postados_ultimos_30_dias": sum(1 for r in postados if (r.get("postado_em") or "") >= limite),
        "ultimo_postado_em": max((r.get("postado_em") or "" for r in postados), default="") or None,
        "lotes_sem_reel": sum(1 for l in lotes if l not in usados),
        "custo_api_30_dias_usd": round(sum(c.get("usd", 0) for r in reels for c in r.get("custos", [])
                                           if (c.get("em") or "") >= limite), 4),
        "gerado_em": agora(),
    }


@app.get("/api/integracao/v1/reels")
def integ_reels(request: Request, publicacao: str | None = None, limite: int = 30):
    autenticar(request)
    if publicacao not in (None, "pendente", "postado"):
        raise HTTPException(400, "publicacao deve ser pendente ou postado")
    reels = [r for r in todos_os_reels() if publicacao is None or r.get("publicacao", "pendente") == publicacao]
    return {"reels": [reel_para_integracao(r) for r in reels[: max(1, min(limite, 100))]]}


@app.post("/api/integracao/v1/reels/{reel_id}/rascunhos")
def integ_rascunho(request: Request, reel_id: str, tipo: str = Body(...), texto: str = Body(...),
                   autor: str = Body(...), justificativa: str = Body("")):
    autenticar(request)
    if tipo not in LIMITES_RASCUNHO:
        raise HTTPException(400, "tipo deve ser legenda ou gancho")
    texto = texto.strip()
    if not texto or len(texto) > LIMITES_RASCUNHO[tipo]:
        raise HTTPException(400, f"{tipo}: entre 1 e {LIMITES_RASCUNHO[tipo]} caracteres")
    with lock:
        d = reel_dir(reel_id)
        job = read_json(d / "job.json")
        lista = job.setdefault("rascunhos", [])
        igual = next((x for x in lista if x["tipo"] == tipo and x["texto"] == texto), None)
        if igual:
            return {"id": igual["id"], "reel": reel_id, "caminho": f"/#r-{reel_id}", "criado": False}
        novo = {"id": secrets.token_hex(4), "tipo": tipo, "texto": texto, "justificativa": justificativa.strip()[:1000],
                "autor": autor.strip()[:120] or "Integração", "criado_em": agora(), "status": "pendente"}
        lista.append(novo)
        job["editado_em"] = agora()
        write_json(d / "job.json", job)
    return {"id": novo["id"], "reel": reel_id, "caminho": f"/#r-{reel_id}", "criado": True}


# ── preset ───────────────────────────────────────────────────

@app.get("/api/preset")
def ver_preset():
    return current_preset()


@app.patch("/api/preset")
def ajustar_preset(ajustes: dict = Body(...)):
    write_json(PRESET_FILE, reel.deep_merge(read_json(PRESET_FILE, {}), ajustes))
    return current_preset()


def main() -> None:
    recover_jobs()
    threading.Thread(target=worker, daemon=True).start()
    port = int(os.environ.get("EDITAI_PORT", "8765"))
    print(f"\n🎬 EditAI em http://127.0.0.1:{port}\n", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main()
