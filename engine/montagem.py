#!/usr/bin/env python3
"""
EditAI — modo "montagem" (estilo @daniellymoro_).

Reels sem fala: sequência de clipes do trabalho, cortes secos,
marca d'água (ícone do Instagram + @) alternando de lado a cada clipe,
e cartão final com o logo animado (branco → degradê → branco).

Cada clipe é aparado/acelerado para caber na duração alvo e
renderizado uma única vez (sem perda dupla de qualidade).
"""
from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
W, H, FPS = 1080, 1920, 30

PRESET_MONTAGEM: dict = {
    "modo": "montagem",
    "duracao_alvo_sec": 45,     # duração dos clipes, sem contar o cartão final
    "velocidade_max": 2.0,      # aceleração máxima ao encurtar um clipe
    "clipe_min_sec": 2.5,       # nenhum clipe fica mais curto que isso
    "audio": "mudo",            # "mudo" (música entra no Instagram) ou "original"
    "marca": {
        "ativa": True,
        "texto": "@DANIELLYMORO_",
        "fonte": "BebasNeue-Regular.ttf",
        "tamanho_texto": 40,
        "tamanho_icone": 54,
        "opacidade": 0.92,
        # posições alternadas a cada clipe (fração da tela)
        "direita": {"x": 0.93, "y": 0.26},
        "esquerda": {"x": 0.07, "y": 0.55},
    },
    "cartao_final": {
        "ativo": True,
        "duracao_sec": 4.5,
        "texto": "@DANIELLYMORO_",
        "tamanho_icone": 158,
        "tamanho_texto": 64,
        "degrade": ["#7B2FF7", "#D300C5", "#FF0F5B"],
    },
    "gancho": {
        "duracao_sec": 2.5,
        "tamanho_texto": 104,
        "y": 0.15,              # fração da tela (abaixo da barra do Instagram)
        "largura_max": 0.86,
        "contorno": 7,
    },
    "export": {"crf": 18, "preset": "fast", "audio_bitrate": "192k"},
}


# ── utilidades ───────────────────────────────────────────────

def run(cmd: list[str]) -> None:
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg falhou: {p.stderr[-1500:]}")


def probe(path: Path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(out)


def duracao(path: Path) -> float:
    return float(probe(path)["format"]["duration"])


def hex_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


# ── gráficos (Pillow) ────────────────────────────────────────

def icone_instagram(size: int, cores: list[str] | None = None) -> Image.Image:
    """Glifo do Instagram (contorno). Branco, ou com degradê diagonal se `cores`."""
    s = size * 4  # desenha grande e reduz → bordas suaves
    mask = Image.new("L", (s, s), 0)
    d = ImageDraw.Draw(mask)
    stroke = round(s * 0.085)
    pad = stroke // 2 + 2
    d.rounded_rectangle([pad, pad, s - pad, s - pad], radius=round(s * 0.28), outline=255, width=stroke)
    c, r = s / 2, s * 0.215
    d.ellipse([c - r, c - r, c + r, c + r], outline=255, width=stroke)
    dr, dx, dy = s * 0.055, s * 0.76, s * 0.24
    d.ellipse([dx - dr, dy - dr, dx + dr, dy + dr], fill=255)

    if cores:
        grad = Image.new("RGB", (s, s))
        stops = [hex_rgb(c) for c in cores]
        gp = grad.load()
        for y in range(0, s, 2):
            for x in range(0, s, 2):
                t = min(1.0, max(0.0, (x + (s - y)) / (2 * s)))  # baixo-esquerda → cima-direita
                seg = min(int(t * (len(stops) - 1)), len(stops) - 2)
                lt = t * (len(stops) - 1) - seg
                a, b = stops[seg], stops[seg + 1]
                col = tuple(round(a[k] + (b[k] - a[k]) * lt) for k in range(3))
                for yy in (y, y + 1):
                    for xx in (x, x + 1):
                        if yy < s and xx < s:
                            gp[xx, yy] = col
        img = grad.convert("RGBA")
    else:
        img = Image.new("RGBA", (s, s), (255, 255, 255, 255))
    img.putalpha(mask)
    return img.resize((size, size), Image.LANCZOS)


def marca_dagua(cfg: dict, lado: str) -> Image.Image:
    """Ícone em cima, @ embaixo; alinhado à esquerda ou à direita conforme o lado."""
    font = ImageFont.truetype(str(HERE / "fonts" / cfg["fonte"]), cfg["tamanho_texto"])
    l, t, r, b = font.getbbox(cfg["texto"])
    tw, th = r - l, b - t
    ic = icone_instagram(cfg["tamanho_icone"])
    gap = round(cfg["tamanho_icone"] * 0.35)
    w = max(tw, ic.width)
    img = Image.new("RGBA", (w, ic.height + gap + th + 4), (0, 0, 0, 0))
    ix = 0 if lado == "esquerda" else w - ic.width
    img.alpha_composite(ic, (ix, 0))
    tx = 0 if lado == "esquerda" else w - tw
    ImageDraw.Draw(img).text((tx - l, ic.height + gap - t), cfg["texto"], font=font, fill=(255, 255, 255, 255))
    if cfg["opacidade"] < 1:
        a = img.getchannel("A").point(lambda v: round(v * cfg["opacidade"]))
        img.putalpha(a)
    return img


def cartao(cfg: dict, fonte: str, degrade: bool) -> Image.Image:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ic = icone_instagram(cfg["tamanho_icone"], cfg["degrade"] if degrade else None)
    cy = round(H * 0.476)
    img.alpha_composite(ic, ((W - ic.width) // 2, cy - ic.height // 2))
    font = ImageFont.truetype(str(HERE / "fonts" / fonte), cfg["tamanho_texto"])
    l, t, r, b = font.getbbox(cfg["texto"])
    ImageDraw.Draw(img).text(((W - (r - l)) // 2 - l, round(H * 0.565) - t), cfg["texto"], font=font, fill="white")
    return img


def quebrar(texto: str, font: ImageFont.FreeTypeFont, largura: int) -> list[str]:
    linhas, atual = [], ""
    for palavra in texto.split():
        teste = f"{atual} {palavra}".strip()
        if font.getlength(teste) <= largura or not atual:
            atual = teste
        else:
            linhas.append(atual)
            atual = palavra
    return linhas + ([atual] if atual else [])


def texto_gancho(texto: str, cfg: dict, fonte: str, escala: float = 1.0) -> Image.Image:
    """Texto grande (caixa alta, contorno preto) para os primeiros segundos ou capa."""
    font = ImageFont.truetype(str(HERE / "fonts" / fonte), round(cfg["tamanho_texto"] * escala))
    texto = "".join(ch for ch in texto if ord(ch) < 0x2000).strip()  # a fonte não tem emoji
    linhas = quebrar(texto.upper(), font, round(W * cfg["largura_max"]))
    asc, desc = font.getmetrics()
    lh = round((asc + desc) * 0.98)
    img = Image.new("RGBA", (W, lh * len(linhas) + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    sw = round(cfg["contorno"] * escala)
    for n, ln in enumerate(linhas):
        d.text((W // 2, 20 + n * lh), ln, font=font, fill="white", anchor="ma",
               stroke_width=sw, stroke_fill="black")
    return img


def gerar_capa(item: dict, dst: Path, gancho: str | None, preset: dict) -> None:
    """Capa a partir do clipe original (sem marca d'água nem gancho já aplicados)."""
    frame = dst.with_suffix(".frame.jpg")
    t = item["inicio"] + min(1.0, (item["fim"] - item["inicio"]) / 2)
    run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", str(item["arquivo"]), "-frames:v", "1",
         "-vf", f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}", str(frame)])
    img = Image.open(frame).convert("RGBA")
    frame.unlink(missing_ok=True)
    if gancho:
        txt = texto_gancho(gancho, preset["gancho"], preset["marca"]["fonte"], escala=1.25)
        img.alpha_composite(txt, (0, (H - txt.height) // 2))
    img.convert("RGB").save(dst, quality=92)


def posicao(img: Image.Image, cfg: dict, lado: str) -> tuple[int, int]:
    p = cfg[lado]
    x = round(W * p["x"]) - (0 if lado == "esquerda" else img.width)
    return x, round(H * p["y"])


# ── plano de cortes ──────────────────────────────────────────

def planejar(clipes: list[dict], preset: dict) -> list[dict]:
    """Define início, fim e velocidade de cada clipe para caber na duração alvo.

    `clipes`: [{"arquivo": Path, "inicio"?: s, "fim"?: s, "velocidade"?: x}]
    Valores informados (ex.: escolhidos pelo Claude) são respeitados.
    """
    alvo, vmax, vmin_dur = preset["duracao_alvo_sec"], preset["velocidade_max"], preset["clipe_min_sec"]
    itens = []
    for c in clipes:
        total = duracao(c["arquivo"])
        a = max(0.0, float(c.get("inicio") or 0))
        b = min(total, float(c.get("fim") or total))
        itens.append({**c, "inicio": a, "fim": b, "fonte_sec": b - a})

    soma = sum(i["fonte_sec"] for i in itens)
    for i in itens:
        if i.get("velocidade"):
            continue
        if soma <= alvo:
            i["velocidade"] = 1.0
            continue
        cota = max(vmin_dur, alvo * i["fonte_sec"] / soma)
        vel = min(vmax, max(1.0, i["fonte_sec"] / cota))
        usado = min(i["fonte_sec"], cota * vel)
        meio = (i["inicio"] + i["fim"]) / 2  # pega o trecho central do clipe
        i["inicio"], i["fim"] = max(i["inicio"], meio - usado / 2), min(i["fim"], meio + usado / 2)
        i["velocidade"] = round(vel, 3)

    for i in itens:
        i["saida_sec"] = round((i["fim"] - i["inicio"]) / i["velocidade"], 2)
        i["inicio"], i["fim"] = round(i["inicio"], 2), round(i["fim"], 2)
    return itens


# ── renderização ─────────────────────────────────────────────

ENC = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-ar", "48000", "-ac", "2"]


def render_clipe(item: dict, dst: Path, overlays: list[tuple[Path, int, int, str | None]], preset: dict) -> None:
    """overlays: [(png, x, y, enable_expr|None)] aplicados em ordem sobre o clipe."""
    src = item["arquivo"]
    info = probe(src)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    tem_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    hdr = v.get("color_transfer") in ("smpte2084", "arib-std-b67")
    vel = item["velocidade"]
    dur_out = item["saida_sec"]

    vf = []
    if hdr:
        vf += ["zscale=t=linear:npl=100", "format=gbrpf32le", "zscale=p=bt709",
               "tonemap=hable:desat=0", "zscale=t=bt709:m=bt709:r=tv"]
    vf += [f"scale={W}:{H}:force_original_aspect_ratio=increase", f"crop={W}:{H}",
           f"setpts=(PTS-STARTPTS)/{vel}", f"fps={FPS}", "setsar=1"]
    chain = f"[0:v]{','.join(vf)}[s0]"

    cmd = ["ffmpeg", "-y", "-v", "error", "-ss", str(item["inicio"]), "-to", str(item["fim"]), "-i", str(src)]
    for n, (png, x, y, enable) in enumerate(overlays, start=1):
        cmd += ["-i", str(png)]
        en = f":enable='{enable}'" if enable else ""
        chain += f";[s{n - 1}][{n}:v]overlay={x}:{y}:format=auto{en}[s{n}]"
    chain += f";[s{len(overlays)}]format=yuv420p[v]"

    if preset["audio"] == "original" and tem_audio:
        atempo, r = [], vel
        while r > 2.0:
            atempo.append("atempo=2.0")
            r /= 2.0
        atempo.append(f"atempo={r:.4f}")
        chain += f";[0:a]{','.join(atempo)},aresample=48000[a]"
    else:
        cmd += ["-f", "lavfi", "-t", str(dur_out), "-i", "anullsrc=r=48000:cl=stereo"]
        chain += f";[{len(overlays) + 1}:a]anull[a]"

    ex = preset["export"]
    cmd += ["-filter_complex", chain, "-map", "[v]", "-map", "[a]", "-t", str(dur_out),
            *ENC, "-preset", ex["preset"], "-crf", str(ex["crf"]), "-b:a", ex["audio_bitrate"], str(dst)]
    run(cmd)


def render_cartao(dst: Path, tmp: Path, preset: dict, wm_esq: Path | None, wm_xy: tuple[int, int]) -> None:
    cfg = preset["cartao_final"]
    fonte = preset["marca"]["fonte"]
    branco, grad = tmp / "cartao_branco.png", tmp / "cartao_degrade.png"
    cartao(cfg, fonte, False).save(branco)
    cartao(cfg, fonte, True).save(grad)

    pre = 0.4                     # instante só com a marca pequena no preto
    d = cfg["duracao_sec"] + pre
    fi, fo = pre + 0.35, d - 0.9  # degradê entra e sai
    chain = (
        f"color=black:s={W}x{H}:r={FPS}:d={d}[bg];"
        f"[1:v]format=rgba,fade=in:st={pre}:d=0.15:alpha=1[w];"
        f"[2:v]format=rgba,fade=in:st={fi}:d=0.4:alpha=1,fade=out:st={fo}:d=0.4:alpha=1[g];"
        f"[bg][w]overlay=0:0:enable='gte(t,{pre})'[b1];[b1][g]overlay=0:0[b2]"
    )
    inputs = ["-loop", "1", "-t", str(d), "-i", str(branco), "-loop", "1", "-t", str(d), "-i", str(grad)]
    if wm_esq:
        inputs += ["-loop", "1", "-t", str(d), "-i", str(wm_esq)]
        chain += f";[b2][3:v]overlay={wm_xy[0]}:{wm_xy[1]}:enable='lt(t,{pre})',format=yuv420p[v]"
    else:
        chain += ";[b2]format=yuv420p[v]"
    ex = preset["export"]
    run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo",
         *inputs, "-filter_complex", chain, "-map", "[v]", "-map", "0:a", "-t", str(d),
         *ENC, "-preset", ex["preset"], "-crf", str(ex["crf"]), "-b:a", ex["audio_bitrate"], str(dst)])


def fazer_montagem(clipes: list[dict], out: Path, preset: dict, say=print,
                   gancho: str | None = None, capa: Path | None = None) -> dict:
    tmp = Path(tempfile.mkdtemp(prefix="editai-mont-"))
    try:
        plano = planejar(clipes, preset)
        total = sum(i["saida_sec"] for i in plano)
        say(f"Plano: {len(plano)} clipes → {total:.1f}s (+ cartão final)")

        m = preset["marca"]
        wms: dict[str, tuple[Path, tuple[int, int]]] = {}
        if m["ativa"]:
            for lado in ("direita", "esquerda"):
                img = marca_dagua(m, lado)
                p = tmp / f"marca_{lado}.png"
                img.save(p)
                wms[lado] = (p, posicao(img, m, lado))

        gancho_png = None
        if gancho:
            g = preset["gancho"]
            gancho_png = tmp / "gancho.png"
            texto_gancho(gancho, g, m["fonte"]).save(gancho_png)

        partes, t0 = [], 0.0
        for n, item in enumerate(plano):
            # com gancho no topo, começa pela esquerda para não sobrepor a marca
            lado = ("direita", "esquerda")[(n + (1 if gancho else 0)) % 2]
            ov = []
            if lado in wms:
                ov.append((wms[lado][0], *wms[lado][1], None))
            if gancho_png and t0 < preset["gancho"]["duracao_sec"]:
                ate = preset["gancho"]["duracao_sec"] - t0
                ov.append((gancho_png, 0, round(H * preset["gancho"]["y"]), f"lt(t,{ate:.2f})"))
            say(f"Editando clipe {n + 1}/{len(plano)}: {item['arquivo'].name} "
                f"({item['inicio']:.1f}–{item['fim']:.1f}s, {item['velocidade']}x)")
            p = tmp / f"p{n:03d}.mp4"
            render_clipe(item, p, ov, preset)
            partes.append(p)
            t0 += item["saida_sec"]

        if preset["cartao_final"]["ativo"]:
            say("Gerando cartão final…")
            p = tmp / "cartao.mp4"
            wm, xy = wms.get("esquerda", (None, (0, 0)))
            render_cartao(p, tmp, preset, wm, xy)
            partes.append(p)

        say("Juntando tudo…")
        lst = tmp / "lista.txt"
        lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in partes))
        out.parent.mkdir(parents=True, exist_ok=True)
        run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
             "-c", "copy", "-movflags", "+faststart", str(out)])

        if capa:
            say("Gerando capa…")
            gerar_capa(plano[0], capa, gancho, preset)

        return {
            "output": str(out),
            "duration_original_sec": round(sum(duracao(c["arquivo"]) for c in clipes), 2),
            "duration_final_sec": round(duracao(out), 2),
            "plano": [{**i, "arquivo": i["arquivo"].name} for i in plano],
        }
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
