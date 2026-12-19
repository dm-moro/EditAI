#!/usr/bin/env python3
"""
EditAI — motor de edição de Reels.

Pega vários clipes brutos (ex.: gravados no iPhone), junta na ordem,
corta silêncios, gera legendas palavra-a-palavra no estilo do preset
e exporta um MP4 pronto para o Instagram Reels (1080x1920, H.264).

Uso:
  engine/.venv/bin/python engine/reel.py clipe1.mov clipe2.mov -o saida.mp4 [--preset preset.json]

Gera também saida.transcript.json (texto + tempos) para revisão.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent

W, H, FPS = 1080, 1920, 30

DEFAULT_PRESET: dict = {
    "name": "Padrão (provisório)",
    "silence": {
        "enabled": True,
        "min_gap_sec": 0.45,     # pausas maiores que isso são cortadas
        "pad_before_sec": 0.08,  # respiro antes de cada fala
        "pad_after_sec": 0.12,   # respiro depois de cada fala
    },
    "captions": {
        "enabled": True,
        "font": "Liberation Sans",
        "font_size": 78,
        "bold": True,
        "uppercase": False,
        "color": "#FFFFFF",
        "highlight_color": "#FFD400",
        "outline_color": "#000000",
        "outline": 6,
        "shadow": 0,
        "max_words": 3,
        "position_y_pct": 0.68,  # 0 = topo, 1 = base (UI do Reels cobre ~20% de baixo)
    },
    "audio": {"loudness_lufs": -14},
    "transcription": {"model": "small", "language": "pt"},
    "export": {"crf": 19, "preset": "medium", "audio_bitrate": "192k"},
}


# ── utilidades ───────────────────────────────────────────────

def run(cmd: list[str]) -> None:
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        sys.stderr.write(proc.stderr[-4000:])
        raise RuntimeError(f"Falhou: {' '.join(cmd[:4])} …")


def log(msg: str) -> None:
    print(f"[editai] {msg}", flush=True)


def deep_merge(base: dict, override: dict) -> dict:
    out = dict(base)
    for k, v in override.items():
        out[k] = deep_merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def probe(path: Path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(out)


# ── 1. normalização de cada clipe ────────────────────────────

def normalize_clip(src: Path, dst: Path) -> None:
    """HDR→SDR, rotação, preenche 1080x1920 (crop central), 30fps, áudio 48k estéreo."""
    info = probe(src)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    hdr = v.get("color_transfer") in ("smpte2084", "arib-std-b67")

    vf = []
    if hdr:  # vídeos HDR/Dolby Vision do iPhone ficam lavados sem isso
        vf += [
            "zscale=t=linear:npl=100", "format=gbrpf32le", "zscale=p=bt709",
            "tonemap=hable:desat=0", "zscale=t=bt709:m=bt709:r=tv",
        ]
    vf += [
        f"scale={W}:{H}:force_original_aspect_ratio=increase",
        f"crop={W}:{H}", f"fps={FPS}", "setsar=1", "format=yuv420p",
    ]

    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(src)]
    if not has_audio:
        cmd += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
    cmd += [
        "-vf", ",".join(vf),
        "-map", "0:v:0", "-map", "0:a:0" if has_audio else "1:a:0",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
        "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-shortest", str(dst),
    ]
    run(cmd)


def concat(clips: list[Path], dst: Path) -> None:
    lst = dst.with_suffix(".txt")
    lst.write_text("".join(f"file '{c.as_posix()}'\n" for c in clips))
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(dst)])


# ── 2. transcrição ───────────────────────────────────────────

@dataclass
class Word:
    text: str
    start: float
    end: float


def transcribe(media: Path, model_name: str, language: str, say=None) -> list[Word]:
    say = say or log
    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError as e:
        raise RuntimeError(
            'O modo "fala" precisa do Whisper: engine/.venv/bin/pip install -r engine/requirements-fala.txt'
        ) from e

    # Decodifica o áudio com o ffmpeg do sistema (16kHz mono float32), evitando o PyAV
    pcm = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(media), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
        capture_output=True, check=True,
    ).stdout
    audio = np.frombuffer(pcm, dtype=np.float32)

    say(f"Transcrevendo com Whisper '{model_name}' (CPU)… na 1ª vez baixa o modelo")
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(
        audio, language=language, word_timestamps=True, vad_filter=True,
    )
    words: list[Word] = []
    for seg in segments:
        for w in seg.words or []:
            t = w.word.strip()
            if t:
                words.append(Word(t, float(w.start), float(w.end)))
    return words


# ── 3. corte de silêncio ─────────────────────────────────────

def keep_segments(words: list[Word], duration: float, cfg: dict) -> list[tuple[float, float]]:
    """Intervalos a manter: blocos de fala, unindo falas separadas por pausas curtas."""
    if not cfg["enabled"] or not words:
        return [(0.0, duration)]
    segs: list[list[float]] = []
    for w in words:
        a = max(0.0, w.start - cfg["pad_before_sec"])
        b = min(duration, w.end + cfg["pad_after_sec"])
        if segs and a - segs[-1][1] <= cfg["min_gap_sec"]:
            segs[-1][1] = max(segs[-1][1], b)
        else:
            segs.append([a, b])
    return [(round(a, 3), round(b, 3)) for a, b in segs if b - a > 0.15]


def remap(words: list[Word], segs: list[tuple[float, float]]) -> list[Word]:
    """Converte tempos das palavras para a timeline já cortada."""
    out, offset = [], 0.0
    for a, b in segs:
        for w in words:
            if w.start >= a and w.end <= b + 1e-3:
                out.append(Word(w.text, w.start - a + offset, w.end - a + offset))
        offset += b - a
    return out


# ── 4. legendas ASS ──────────────────────────────────────────

def ass_color(hex_color: str) -> str:
    h = hex_color.lstrip("#")
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H00{b}{g}{r}".upper()


def ass_time(t: float) -> str:
    t = max(0.0, t)
    cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def build_ass(words: list[Word], cfg: dict) -> str:
    margin_v = int(H * (1 - cfg["position_y_pct"]))
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{cfg['font']},{cfg['font_size']},{ass_color(cfg['color'])},&H000000FF,{ass_color(cfg['outline_color'])},&H80000000,{-1 if cfg['bold'] else 0},0,0,0,100,100,0,0,1,{cfg['outline']},{cfg['shadow']},2,80,80,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    hl = ass_color(cfg["highlight_color"])
    fmt = (lambda s: s.upper()) if cfg["uppercase"] else (lambda s: s)
    lines = []
    n = max(1, cfg["max_words"])
    groups = [words[i:i + n] for i in range(0, len(words), n)]
    for gi, group in enumerate(groups):
        group_end = groups[gi + 1][0].start if gi + 1 < len(groups) else group[-1].end + 0.4
        for wi, w in enumerate(group):
            start = w.start
            end = group[wi + 1].start if wi + 1 < len(group) else group_end
            if end <= start:
                continue
            parts = [
                f"{{\\c{hl}}}{fmt(x.text)}{{\\r}}" if j == wi else fmt(x.text)
                for j, x in enumerate(group)
            ]
            lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Cap,,0,0,0,,{' '.join(parts)}")
    return header + "\n".join(lines) + "\n"


# ── 5. render final ──────────────────────────────────────────

def ff_escape(p: Path) -> str:
    return p.as_posix().replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def render(src: Path, segs: list[tuple[float, float]], ass: Path | None, dst: Path,
           preset: dict, fonts_dir: Path) -> None:
    sel = "+".join(f"between(t,{a},{b})" for a, b in segs)
    vf = f"select='{sel}',setpts=N/FRAME_RATE/TB"
    if ass:
        vf += f",ass='{ff_escape(ass)}':fontsdir='{ff_escape(fonts_dir)}'"
    af = f"aselect='{sel}',asetpts=N/SR/TB,loudnorm=I={preset['audio']['loudness_lufs']}:TP=-1.5:LRA=11"

    script = dst.with_suffix(".filters.txt")
    script.write_text(f"[0:v]{vf}[v];[0:a]{af}[a]")
    ex = preset["export"]
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(src),
        "-filter_complex_script", str(script), "-map", "[v]", "-map", "[a]",
        "-c:v", "libx264", "-profile:v", "high", "-preset", ex["preset"], "-crf", str(ex["crf"]),
        "-pix_fmt", "yuv420p", "-r", str(FPS),
        "-c:a", "aac", "-b:a", ex["audio_bitrate"], "-ar", "48000",
        "-movflags", "+faststart", str(dst),
    ])
    script.unlink(missing_ok=True)


# ── pipeline ─────────────────────────────────────────────────

def make_reel(clips: list[Path], out: Path, preset: dict, keep_tmp: bool = False, say=None) -> dict:
    say = say or log
    tmp = Path(tempfile.mkdtemp(prefix="editai-"))
    try:
        norm = []
        for i, c in enumerate(clips, 1):
            say(f"Normalizando clipe {i}/{len(clips)}: {c.name}")
            d = tmp / f"n{i:03d}.mp4"
            normalize_clip(c, d)
            norm.append(d)

        joined = tmp / "joined.mp4"
        concat(norm, joined)
        duration = float(probe(joined)["format"]["duration"])
        say(f"Clipes unidos: {duration:.1f}s")

        tr = preset["transcription"]
        words = transcribe(joined, tr["model"], tr["language"], say)
        say(f"{len(words)} palavras transcritas")

        segs = keep_segments(words, duration, preset["silence"])
        kept = sum(b - a for a, b in segs)
        say(f"Corte de silêncio: {duration:.1f}s → {kept:.1f}s ({len(segs)} trechos)")

        new_words = remap(words, segs)
        ass = None
        if preset["captions"]["enabled"] and new_words:
            ass = tmp / "captions.ass"
            ass.write_text(build_ass(new_words, preset["captions"]), encoding="utf-8")

        say("Renderizando versão final…")
        out.parent.mkdir(parents=True, exist_ok=True)
        render(joined, segs, ass, out, preset, HERE / "fonts")

        result = {
            "output": str(out),
            "duration_original_sec": round(duration, 2),
            "duration_final_sec": round(kept, 2),
            "segments": segs,
            "text": " ".join(w.text for w in words),
            "words": [w.__dict__ for w in new_words],
        }
        out.with_suffix(".transcript.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
        say(f"Pronto: {out}")
        return result
    finally:
        if keep_tmp:
            say(f"Temporários mantidos em {tmp}")
        else:
            shutil.rmtree(tmp, ignore_errors=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="EditAI — monta um Reel a partir de clipes")
    ap.add_argument("clips", nargs="+", type=Path, help="clipes na ordem desejada")
    ap.add_argument("-o", "--output", type=Path, required=True)
    ap.add_argument("--preset", type=Path, help="JSON com overrides do preset padrão")
    ap.add_argument("--keep-tmp", action="store_true")
    args = ap.parse_args()

    preset = DEFAULT_PRESET
    if args.preset:
        preset = deep_merge(DEFAULT_PRESET, json.loads(args.preset.read_text()))
    make_reel(args.clips, args.output, preset, args.keep_tmp)


if __name__ == "__main__":
    main()
