# EditAI — motor local

Monta Reels (1080x1920) no estilo @daniellymoro_ a partir de clipes do iPhone:
corta e acelera cada clipe para caber na duração, aplica a marca d'água
(@DANIELLYMORO_ alternando de lado), gancho opcional nos primeiros segundos,
cartão final com o logo animado e gera a capa. A música entra depois, no Instagram.

## Rodar

```bash
engine/start.sh            # servidor em http://127.0.0.1:8765
```

O modo padrão (montagem) não usa o Whisper. Só o modo "fala", para vídeos com
narração, precisa dele: `engine/.venv/bin/pip install -r engine/requirements-fala.txt`
(e baixa o modelo, ~500 MB, na primeira transcrição).

## Usar pelo iPhone (Tailscale)

1. No iPhone, app Tailscale ligado.
2. No PC (uma vez): `sudo tailscale serve --bg 8765`
3. Safari: https://dev-moro.tail85713d.ts.net → Compartilhar → **Adicionar à Tela de Início**.

Na página: enviar clipes, renomear (✎), marcar Postado/Pendente, filtrar,
gerar/editar/copiar a legenda do post, reeditar (gancho, duração, áudio, ordem),
duplicar, apagar, salvar no Rolo da Câmera e baixar a capa. Cada Reel mostra as datas
de criação/edição e o custo de API (só a legenda gerada pelo botão ✨ custa, ~US$ 0,03).

## Usar com o Claude (MCP, sem gastar API)

Registrado no Claude Desktop (`~/.config/Claude/claude_desktop_config.json`) e no
Claude Code (`.mcp.json`). Com o servidor rodando, peça por exemplo:
"olha os clipes do último lote, escolhe os melhores trechos, monta um reel de 30 s
com um gancho forte e escreve a legenda do post".

Ferramentas: `listar_lotes`, `ver_frames_clipe`, `montar_reel`, `listar_reels`, `status_reel`,
`ver_frames_reel`, `editar_reel`, `reeditar_reel`, `duplicar_reel`, `ler_transcricao`,
`ver_preset`, `ajustar_preset`.

## Estilo

`data/preset.json` guarda ajustes sobre o padrão (`engine/montagem.py`, `PRESET_MONTAGEM`).
Para vídeos com fala (legendas palavra a palavra + corte de silêncio): `{"modo": "fala"}`.

## Dados

`data/lotes/<id>/` clipes · `data/reels/<id>/` `reel.mp4`, `capa.jpg`, `job.json` (ignorado pelo git).
