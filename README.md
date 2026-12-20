# SemNuvem

Canivete suíço de mídia e documentos que roda **100% no navegador** — sem upload de arquivos, sem backend e compatível com hospedagem estática gratuita (Cloudflare Pages, Vercel, Netlify).

## Ferramentas Ativas (Fases 1 e 2)

- **Juntar PDFs** (`/pdf/juntar`) — combinar múltiplos PDFs com reordenação e miniaturas expansíveis das páginas.
- **Organizar e Dividir PDF** (`/pdf/organizar`) — miniaturas locais via Web Worker (`pdfjs-dist`), girar, reordenar, excluir, extrair páginas e renomeação opcional.
- **Imagens para PDF** (`/pdf/imagens-para-pdf`) — converter JPG, PNG, WebP e HEIC em PDF com prévia ao vivo da folha, rotação 90°, orientação e margens.
- **Conversor de PDF & Markdown** (`/pdf/converter`) — converter PDF para DOCX (Word), PNG, JPG, WebP, TXT, Markdown ou HTML, e gerar PDFs vetoriais a partir de Markdown.
- **Conversor de Imagens em Lote** (`/imagem/converter`) — conversão entre PNG, JPG, WebP, AVIF e entrada HEIC (iPhone) com seletor de cores HSV e `.zip`.
- **Compressor Inteligente** (`/imagem/comprimir`) — compressão via Web Worker com comparador **Antes / Depois** e modo **Pixelado (`144p`)**.
- **Removedor de Fundo com IA** (`/ia/remover-fundo`) — `@imgly/background-removal` local com cache do modelo, comparador Antes/Depois e fundo transparente ou cor sólida.
- **Áudio e Vídeo (MP3, Corte e GIF)** (`/midia/audio-video`) — `FFmpeg.wasm` single-threaded local (sem exigir COOP/COEP) para extrair MP3, cortar trechos e gerar GIFs otimizados.
- **Transcrição Local de Áudio** (`/ia/transcrever`) — Whisper (`@huggingface/transformers`) em Web Worker dedicado com suporte a `.ogg`/WhatsApp, microfone local e exportação `.txt`/`.srt`.

## Personalização Persistente

O painel **Personalizar** (header ou `Ctrl + ,`) salva localmente no navegador (`localStorage` + script anti-FOUC):
- Tema (Claro, Escuro, Sistema)
- Modo de cores (Híbrido por categoria ou Cor única personalizada)
- Superfície (Minimalista puro ou Matiz suave)
- Densidade, arredondamento de cantos e redução de animações
- Ferramentas fixadas na Home e padrões de qualidade/formato de imagem

## Scripts

```bash
npm run dev          # Servidor de desenvolvimento
npm run lint         # ESLint (flat config Next.js + TypeScript)
npm run typecheck    # Verificação TypeScript
npm test             # Suíte unitária e de motores (tests/unit.test.mjs)
npm run build        # Exportação estática completa em ./out
npm run test:export  # Verifica HTML, workers, PWA manifest/SW e assets em ./out
```

## Como adicionar uma nova ferramenta

1. Cadastre o metadado da ferramenta em `src/registry/tools.ts`.
2. Crie o motor isolado com `import()` dinâmico em `src/engines/<categoria>/`.
3. Crie o componente usando o Esqueleto Único (`ToolShell`, `DropzoneArea`, `ProcessingQueue`, `ResultActions`) em `src/components/tools/`.
4. Exporte a página em `src/app/<categoria>/<slug>/page.tsx` usando `buildToolMetadata(toolId)`.
