"""
EditAI — legenda do post (Instagram) via Claude API, com registro de custo.

Usa frames do reel pronto + contexto opcional digitado pela usuária.
Pelo MCP (Claude Desktop/Code) a legenda sai sem custo de API; aqui é o
caminho automático, a partir do botão na página do iPhone.
"""
from __future__ import annotations

import base64
import json
import os
import subprocess
from datetime import datetime
from pathlib import Path

import anthropic

ROOT = Path(__file__).resolve().parent.parent
MODELO = "claude-opus-5-5"

# US$ por 1M de tokens (entrada, saída) — tabela de preços da Anthropic
PRECOS = {
    "claude-opus-5-5": (4.00, 20.00),
    "claude-opus-5": (5.00, 25.00),
    "claude-opus-4-8": (5.00, 25.00),
    "claude-sonnet-5-5": (2.00, 10.00),
    "claude-haiku-5-5": (0.10, 0.50),
}

SISTEMA = """Você escreve legendas de Reels do Instagram para @daniellymoro_, técnica que faz
manutenção de MacBooks, notebooks e PCs gamer (limpeza, troca de pasta térmica, bateria,
tela, upgrades, montagem). Os vídeos não têm fala: mostram o trabalho na bancada.

Escreva em português do Brasil, tom próximo e confiante, sem exagero de emojis (no máximo 3).
Estrutura: 1ª linha é um gancho curto que faz parar de rolar; depois 1–3 frases sobre o que
foi feito e o resultado; uma chamada para ação (comentar, salvar, chamar no direct para orçamento);
por fim 8–12 hashtags relevantes (mistura de nicho e alcance, incluindo locais se o contexto der).
Nunca invente marca/modelo/defeito que não esteja visível nos frames ou no contexto.

Responda APENAS com JSON: {"legenda": "...", "gancho_video": "texto curto (até 6 palavras) para a tela inicial do reel"}"""


def _api_key() -> str | None:
    if os.environ.get("ANTHROPIC_API_KEY"):
        return os.environ["ANTHROPIC_API_KEY"]
    env = ROOT / "apps" / "api" / ".env"  # reaproveita a chave já configurada no projeto
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("ANTHROPIC_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"') or None
    return None


def frames_jpeg(video: Path, n: int = 6, largura: int = 540) -> list[tuple[float, str]]:
    dur = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
        capture_output=True, text=True, check=True).stdout)
    out = []
    for k in range(n):
        t = dur * (k + 0.5) / n
        jpg = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
             "-vf", f"scale={largura}:-2", "-q:v", "4", "-f", "image2", "-c:v", "mjpeg", "-"],
            capture_output=True, check=True).stdout
        out.append((round(t, 2), base64.standard_b64encode(jpg).decode()))
    return out


def custo_usd(modelo: str, uso) -> float:
    pin, pout = PRECOS.get(modelo, PRECOS[MODELO])
    entrada = (uso.input_tokens or 0) + (getattr(uso, "cache_creation_input_tokens", 0) or 0) * 1.25 \
        + (getattr(uso, "cache_read_input_tokens", 0) or 0) * 0.1
    return round((entrada * pin + (uso.output_tokens or 0) * pout) / 1_000_000, 5)


def gerar(video: Path, nome: str, contexto: str = "") -> dict:
    key = _api_key()
    if not key:
        raise RuntimeError("ANTHROPIC_API_KEY não configurada (apps/api/.env ou variável de ambiente).")
    client = anthropic.Anthropic(api_key=key)

    conteudo: list[dict] = []
    for t, b64 in frames_jpeg(video):
        conteudo.append({"type": "text", "text": f"Frame em {t}s:"})
        conteudo.append({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b64}})
    conteudo.append({"type": "text", "text": f"Título interno do reel: {nome}\nContexto da Danielly: {contexto or '(nenhum)'}"})

    resp = client.beta.messages.create(
        model=MODELO,
        max_tokens=4000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "low"},
        system=SISTEMA,
        messages=[{"role": "user", "content": conteudo}],
    )
    if resp.stop_reason == "refusal":
        raise RuntimeError("O modelo recusou gerar esta legenda.")

    texto = "".join(b.text for b in resp.content if b.type == "text").strip()
    texto = texto.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    try:
        dados = json.loads(texto)
    except json.JSONDecodeError:
        dados = {"legenda": texto, "gancho_video": ""}

    modelo_usado = resp.model or MODELO
    return {
        "legenda": dados.get("legenda", "").strip(),
        "gancho_video": dados.get("gancho_video", "").strip(),
        "custo": {
            "descricao": "Legenda do post (Claude API)",
            "modelo": modelo_usado,
            "tokens_entrada": resp.usage.input_tokens,
            "tokens_saida": resp.usage.output_tokens,
            "usd": custo_usd(modelo_usado, resp.usage),
            "em": datetime.now().isoformat(timespec="seconds"),
        },
    }
