#!/usr/bin/env python3
"""
EditAI — servidor MCP.

Expõe o EditAI como ferramentas para o Claude (Claude Desktop, Claude Code
ou, no futuro, conector remoto no app do iPhone). O Claude usa a sua
assinatura — sem gastar API — para escolher trechos olhando os clipes,
montar/reeditar reels e escrever gancho, legenda do post e hashtags.

Conversa com o servidor local (server.py), que precisa estar rodando.
"""
from __future__ import annotations

import base64
import os

import httpx
from mcp.server.mcpserver import Image, MCPServer

API = os.environ.get("EDITAI_URL", "http://127.0.0.1:8765")
PUBLIC = os.environ.get("EDITAI_PUBLIC_URL", API).rstrip("/")

mcp = MCPServer(
    "editai",
    instructions=(
        "EditAI monta Reels do Instagram (9:16) da @daniellymoro_, técnica em manutenção de MacBooks, "
        "notebooks e PCs gamer. Estilo padrão 'montagem': clipes sem fala, cortes secos, marca d'água "
        "@DANIELLYMORO_ e cartão final; a música é colocada depois no Instagram.\n"
        "Fluxo típico: listar_lotes → ver_frames_clipe em cada clipe para achar os melhores trechos → "
        "montar_reel com 'cortes' (inicio/fim/velocidade por clipe) e um 'gancho' curto → status_reel até "
        "'pronto' → ver_frames_reel para conferir → escrever a legenda do post (gancho na 1ª linha, o que "
        "foi feito, CTA para orçamento no direct, 8–12 hashtags) e salvar com editar_reel(legenda_post=...). "
        "Escrever a legenda aqui não gasta API. Nunca invente modelo/defeito que não apareça nos frames."
    ),
)


def call(method: str, path: str, **kw):
    try:
        r = httpx.request(method, API + path, timeout=120, **kw)
    except httpx.ConnectError:
        raise RuntimeError("O servidor do EditAI não está rodando. Inicie com: engine/start.sh")
    if r.status_code >= 400:
        raise RuntimeError(f"{r.status_code}: {r.text}")
    return r.json()


def resumo(r: dict) -> dict:
    if r.get("tem_video"):
        r["link_video"] = f"{PUBLIC}/reels/{r['id']}/video.mp4"
    if r.get("tem_capa"):
        r["link_capa"] = f"{PUBLIC}/reels/{r['id']}/capa.jpg"
    r.pop("log", None)
    return r


def imagens(frames: list[dict]) -> list:
    out: list = []
    for f in frames:
        out.append(f"t = {f['t']}s")
        out.append(Image(data=base64.b64decode(f["jpeg_base64"]), format="jpeg"))
    return out


# ── lotes e clipes ───────────────────────────────────────────

@mcp.tool()
def listar_lotes() -> list[dict]:
    """Lotes de clipes enviados pelo iPhone (mais recentes primeiro), com os nomes dos clipes."""
    return call("GET", "/api/lotes")


@mcp.tool()
def ver_frames_clipe(lote_id: str, clipe: str, quantidade: int = 6) -> list:
    """Mostra frames distribuídos ao longo de um clipe bruto, com o tempo (s) de cada um.
    Use para escolher o trecho mais interessante (inicio/fim) antes de montar."""
    return imagens(call("GET", f"/api/lotes/{lote_id}/clipes/{clipe}/frames", params={"n": quantidade}))


@mcp.tool()
def montar_reel(lote_id: str, nome: str = "", ordem: list[str] | None = None, cortes: list[dict] | None = None,
                gancho: str = "", ajustes_preset: dict | None = None) -> dict:
    """Coloca na fila a montagem de um Reel.

    ordem: nomes dos clipes na ordem (padrão: ordem de gravação). Deixar um clipe de fora = não usá-lo.
    cortes: controle fino, substitui 'ordem': [{"arquivo": "IMG_1158.mov", "inicio": 3.0, "fim": 12.5,
            "velocidade": 2.0}, ...] — campos omitidos são calculados automaticamente.
    gancho: texto curto em caixa alta nos primeiros 2,5 s (ex.: "ESQUENTAVA ATÉ DESLIGAR"); vazio = sem texto.
    ajustes_preset: ex. {"duracao_alvo_sec": 30, "audio": "original"}.
    """
    body = {"nome": nome, "ordem": ordem, "cortes": cortes, "gancho": gancho, "ajustes_preset": ajustes_preset}
    return resumo(call("POST", f"/api/lotes/{lote_id}/montar", json=body))


# ── reels ────────────────────────────────────────────────────

@mcp.tool()
def listar_reels() -> list[dict]:
    """Reels montados e em andamento, com status de edição, publicação (pendente/postado), datas e custos."""
    return [resumo(r) for r in call("GET", "/api/reels")]


@mcp.tool()
def status_reel(reel_id: str) -> dict:
    """Status detalhado de um Reel (etapa atual, log, plano de cortes usado, links)."""
    return resumo(call("GET", f"/api/reels/{reel_id}"))


@mcp.tool()
def ver_frames_reel(reel_id: str, quantidade: int = 6) -> list:
    """Frames do Reel já editado — para conferir o resultado e para escrever a legenda do post."""
    return imagens(call("GET", f"/api/reels/{reel_id}/frames", params={"n": quantidade}))


@mcp.tool()
def editar_reel(reel_id: str, nome: str | None = None, publicacao: str | None = None,
                legenda_post: str | None = None) -> dict:
    """Altera dados do Reel sem re-renderizar: nome, publicacao ("pendente" ou "postado") e legenda_post."""
    body = {k: v for k, v in {"nome": nome, "publicacao": publicacao, "legenda_post": legenda_post}.items()
            if v is not None}
    return resumo(call("PATCH", f"/api/reels/{reel_id}", json=body))


@mcp.tool()
def reeditar_reel(reel_id: str, ordem: list[str] | None = None, cortes: list[dict] | None = None,
                  gancho: str | None = None, ajustes_preset: dict | None = None) -> dict:
    """Refaz a edição de um Reel existente com outra ordem/cortes/gancho/duração (mesmo formato de montar_reel)."""
    body = {"ordem": ordem, "cortes": cortes, "gancho": gancho, "ajustes_preset": ajustes_preset}
    return resumo(call("POST", f"/api/reels/{reel_id}/reeditar", json={k: v for k, v in body.items() if v is not None}))


@mcp.tool()
def duplicar_reel(reel_id: str) -> dict:
    """Cria uma cópia do Reel (útil para testar outro gancho/duração sem perder o original)."""
    return resumo(call("POST", f"/api/reels/{reel_id}/duplicar"))


@mcp.tool()
def ler_transcricao(reel_id: str) -> str:
    """Texto falado (só para reels no modo 'fala'; os de montagem não têm fala)."""
    return call("GET", f"/api/reels/{reel_id}").get("transcricao") or "(sem transcrição — reel sem fala)"


# ── estilo ───────────────────────────────────────────────────

@mcp.tool()
def ver_preset() -> dict:
    """Preset de estilo atual (marca d'água, cartão final, gancho, duração, áudio, exportação)."""
    return call("GET", "/api/preset")


@mcp.tool()
def ajustar_preset(ajustes: dict) -> dict:
    """Altera o preset salvo (vale para os próximos reels). Mescla com o atual.
    Ex.: {"duracao_alvo_sec": 35, "marca": {"opacidade": 0.8}, "cartao_final": {"duracao_sec": 3.5}}"""
    return call("PATCH", "/api/preset", json=ajustes)


if __name__ == "__main__":
    mcp.run("stdio")
