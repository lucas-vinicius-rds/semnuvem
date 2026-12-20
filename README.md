# SemNuvem

Ferramentas de PDF, imagem, áudio, vídeo e IA que rodam direto no navegador — sem upload de arquivos, sem backend e sem conta.

**Demo:** [semnuvem.vercel.app](https://semnuvem.vercel.app)

![Tela inicial do SemNuvem](docs/home.png)

## Por que existe

Precisar juntar dois PDFs, converter uma foto do iPhone ou transcrever um áudio do WhatsApp não deveria exigir mandar arquivo pessoal para um servidor aleatório. Todo o processamento aqui acontece localmente usando JavaScript, Web Workers e WebAssembly.

Depois que o app e os recursos de cada ferramenta são carregados uma vez, ele continua funcionando offline como PWA.

## O que dá para fazer

**PDF**
- **Juntar PDFs** (`/pdf/juntar`) — combina vários arquivos com reordenação e miniaturas das páginas.
- **Organizar e Dividir** (`/pdf/organizar`) — gira, reordena, remove ou extrai páginas com miniaturas renderizadas em Web Worker.
- **Imagens para PDF** (`/pdf/imagens-para-pdf`) — gera PDF a partir de JPG, PNG, WebP e HEIC, com prévia da página, orientação, rotação e margens.
- **Conversor de PDF & Markdown** (`/pdf/converter`) — converte PDF para DOCX, PNG, JPG, WebP, TXT, Markdown ou HTML, e gera PDF vetorial a partir de Markdown.

**Imagem**
- **Conversor em Lote** (`/imagem/converter`) — converte entre PNG, JPG, WebP e AVIF (aceita HEIC de entrada), com escolha de cor de fundo e download em `.zip`.
- **Compressor** (`/imagem/comprimir`) — comprime imagens em Web Worker com comparador antes/depois e opção de modo pixelado (`144p`).

**Áudio e Vídeo**
- **Áudio e Vídeo** (`/midia/audio-video`) — usa `FFmpeg.wasm` single-threaded (sem depender de headers COOP/COEP) para extrair MP3, cortar trechos e gerar GIFs.

**IA local**
- **Removedor de Fundo** (`/ia/remover-fundo`) — roda localmente via `@imgly/background-removal`, com comparador antes/depois e opção de fundo transparente ou cor sólida.
- **Transcrição de Áudio** (`/ia/transcrever`) — Whisper (`@huggingface/transformers`) em Web Worker dedicado, com suporte a `.ogg`/WhatsApp, gravação pelo microfone e exportação em `.txt` ou `.srt`.

## Telas

| Removedor de Fundo com IA | Modo claro e personalização |
| :---: | :---: |
| ![Removedor de Fundo com IA](docs/tool-ai.png) | ![Modo claro e painel Personalizar](docs/customize-light.png) |

## Offline e PWA

- Instalável no computador ou celular pelo navegador.
- Service Worker com cache separado para o app, os arquivos de mídia (FFmpeg) e os modelos de IA.
- Controle de cache pela própria interface para ver quanto espaço está em uso e limpar quando quiser.
- Página dedicada para uso sem conexão (`/offline`).

## Personalização

Pelo menu de aparência no header (ou `Ctrl + ,`), tudo fica salvo no próprio navegador:
- Tema claro, escuro ou do sistema
- Cor por categoria ou cor única personalizada
- Densidade, arredondamento de cantos e redução de animações
- Papel de parede local (salvo em IndexedDB)
- Ferramentas fixadas na página inicial e formato/qualidade padrão de imagem

## Stack

- Next.js 16 (exportação estática), React 19, TypeScript e Tailwind CSS 4
- `pdf-lib`, `pdfjs-dist` e `docx`
- `browser-image-compression`, `heic2any` e `jszip`
- `FFmpeg.wasm` (`@ffmpeg/ffmpeg` / `@ffmpeg/core`)
- `@imgly/background-removal` e `@huggingface/transformers` (Whisper)

## Rodando localmente

Requer Node.js.

```bash
git clone https://github.com/lucas-vinicius-rds/semnuvem.git
cd semnuvem
npm install
npm run dev
```

No `postinstall`, `dev` e `build`, o script `scripts/copy-workers.mjs` copia os workers do `pdfjs-dist` e os arquivos do `FFmpeg.wasm` para `public/` (essas pastas ficam fora do Git).

### Scripts

```bash
npm run dev          # Desenvolvimento local
npm run lint         # ESLint
npm run typecheck    # Verificação de tipos com TypeScript
npm test             # Testes unitários e dos motores
npm run build        # Exportação estática em ./out
npm run test:export  # Valida HTML, workers, manifest/SW e assets em ./out
```

## Adicionando uma nova ferramenta

1. Registre os metadados em `src/registry/tools.ts`.
2. Implemente o motor isolado (com `import()` dinâmico) em `src/engines/<categoria>/`.
3. Crie a interface usando `ToolShell`, `DropzoneArea`, `ProcessingQueue` e `ResultActions` em `src/components/tools/`.
4. Exporte a rota em `src/app/<categoria>/<slug>/page.tsx` usando `buildToolMetadata(toolId)`.
