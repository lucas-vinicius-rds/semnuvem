import type { ToolCategoryId } from "./categories";

export type ToolStatus = "active" | "coming-soon";

export type ToolIconName =
  | "Combine"
  | "LayoutGrid"
  | "Images"
  | "FileCode2"
  | "ArrowLeftRight"
  | "Gauge"
  | "Eraser"
  | "Scissors"
  | "AudioLines";

export type ToolId =
  | "pdf-merge"
  | "pdf-organize"
  | "images-to-pdf"
  | "pdf-convert"
  | "image-convert"
  | "image-compress"
  | "ai-remove-bg"
  | "media-studio"
  | "ai-transcribe";

export interface ToolFaqItem {
  question: string;
  answer: string;
}

export interface ToolDefinition {
  id: ToolId;
  slug: string;
  category: ToolCategoryId;
  title: string;
  shortTitle: string;
  description: string;
  iconName: ToolIconName;
  status: ToolStatus;
  phase: 1 | 2;
  acceptedExtensions: string[];
  acceptAttr: string;
  keywords: string[];
  capabilities: string[];
  seo: {
    metaTitle: string;
    metaDescription: string;
    faq: ToolFaqItem[];
  };
}

export const TOOLS_REGISTRY: ToolDefinition[] = [
  {
    id: "pdf-merge",
    slug: "/pdf/juntar",
    category: "pdf",
    title: "Juntar PDFs",
    shortTitle: "Juntar PDFs",
    description:
      "Combine vários arquivos PDF em um único documento com reordenação por arrastar e soltar.",
    iconName: "Combine",
    status: "active",
    phase: 1,
    acceptedExtensions: [".pdf"],
    acceptAttr: "application/pdf,.pdf",
    keywords: ["juntar", "unir", "combinar", "merge", "pdf", "documentos", "contratos"],
    capabilities: ["Múltiplos PDFs", "Reordenação arrastável", "100% offline"],
    seo: {
      metaTitle: "Juntar PDFs Online Grátis e 100% Local | LokalKit",
      metaDescription:
        "Combine múltiplos PDFs em um só arquivo direto no navegador, sem enviar seus documentos para nenhum servidor. Privacidade total e sem cadastro.",
      faq: [
        {
          question: "Meus arquivos PDF são enviados para algum servidor?",
          answer:
            "Não. Toda a união acontece na memória do seu navegador usando WebAssembly/JavaScript local. Nenhum byte do seu PDF sai do seu dispositivo.",
        },
        {
          question: "Existe limite de quantidade de arquivos?",
          answer:
            "Não impomos limites artificiais nem marcas d'água. O limite depende apenas da memória disponível no seu computador ou celular.",
        },
        {
          question: "Posso escolher a ordem exata dos documentos?",
          answer:
            "Sim! Arraste os itens na lista ou use os botões de subir e descer antes de gerar o PDF unificado.",
        },
      ],
    },
  },
  {
    id: "pdf-organize",
    slug: "/pdf/organizar",
    category: "pdf",
    title: "Organizar e Dividir PDF",
    shortTitle: "Organizar / Dividir",
    description:
      "Visualize miniaturas das páginas para reordenar, girar, excluir ou extrair apenas as páginas desejadas.",
    iconName: "LayoutGrid",
    status: "active",
    phase: 1,
    acceptedExtensions: [".pdf"],
    acceptAttr: "application/pdf,.pdf",
    keywords: [
      "dividir",
      "organizar",
      "separar",
      "extrair",
      "girar",
      "rotacionar",
      "excluir paginas",
      "pdf",
      "split",
    ],
    capabilities: ["Miniaturas reais", "Girar e excluir", "Extrair intervalos"],
    seo: {
      metaTitle: "Organizar, Girar e Dividir PDF 100% no Navegador | LokalKit",
      metaDescription:
        "Reordene, gire, remova ou extraia páginas específicas de um PDF com visualização de miniaturas e privacidade absoluta no navegador.",
      faq: [
        {
          question: "Como extrair apenas algumas páginas de um PDF grande?",
          answer:
            "Clique nas miniaturas desejadas ou digite um intervalo como 1-3, 5, 8 e clique em 'Extrair selecionadas'.",
        },
        {
          question: "A qualidade original do texto e das imagens é preservada?",
          answer:
            "Sim. As miniaturas servem apenas para pré-visualização; o PDF final copia os objetos originais das páginas sem recompressão destrutiva.",
        },
        {
          question: "Posso girar apenas páginas específicas?",
          answer:
            "Sim, cada página tem controle individual de rotação de 90° em sentido horário com prévia imediata.",
        },
      ],
    },
  },
  {
    id: "images-to-pdf",
    slug: "/pdf/imagens-para-pdf",
    category: "pdf",
    title: "Imagens para PDF",
    shortTitle: "Imagens → PDF",
    description:
      "Transforme várias fotos (JPG, PNG, WebP ou HEIC) em um único PDF com controle de orientação e margens.",
    iconName: "Images",
    status: "active",
    phase: 1,
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"],
    acceptAttr: "image/jpeg,image/png,image/webp,.heic,.heif",
    keywords: [
      "imagens para pdf",
      "foto para pdf",
      "jpg para pdf",
      "png para pdf",
      "heic para pdf",
      "criar pdf",
    ],
    capabilities: ["A4, Carta ou Original", "Margens e orientação", "Suporte a Ctrl+V"],
    seo: {
      metaTitle: "Converter Imagens para PDF Localmente (JPG, PNG, WebP, HEIC) | LokalKit",
      metaDescription:
        "Junte fotos e capturas de tela em um PDF organizado direto no navegador. Escolha ordem, formato A4/Carta, orientação e margens sem upload.",
      faq: [
        {
          question: "Quais formatos de imagem são aceitos?",
          answer:
            "JPG, PNG, WebP e até fotos HEIC do iPhone, convertidas localmente antes de montar o PDF.",
        },
        {
          question: "Qual tamanho de página devo escolher?",
          answer:
            "Use 'A4' para imprimir ou enviar documentos padrão, ou 'Ajustar à imagem' para criar páginas no tamanho exato de cada foto sem bordas extras.",
        },
      ],
    },
  },
  {
    id: "pdf-convert",
    slug: "/pdf/converter",
    category: "pdf",
    title: "Conversor de PDF & Markdown",
    shortTitle: "Converter PDF / MD",
    description:
      "Converta PDF para Word (DOCX), imagens (PNG/JPG/WebP), TXT, Markdown ou HTML — e transforme arquivos .md em PDF.",
    iconName: "FileCode2",
    status: "active",
    phase: 1,
    acceptedExtensions: [".pdf", ".md", ".markdown"],
    acceptAttr: "application/pdf,.pdf,.md,.markdown,text/markdown",
    keywords: [
      "pdf para docx",
      "pdf para word",
      "pdf para imagem",
      "pdf para png",
      "pdf para jpg",
      "pdf para txt",
      "markdown para pdf",
      "md para pdf",
      "converter pdf",
    ],
    capabilities: ["PDF → DOCX / Imagens", "PDF → TXT / MD / HTML", "Markdown → PDF"],
    seo: {
      metaTitle: "Converter PDF para DOCX, Imagens, TXT e Markdown para PDF | LokalKit",
      metaDescription:
        "Converta PDF para Word (.docx), PNG, JPG, WebP, TXT, Markdown ou HTML e gere PDFs profissionais a partir de Markdown 100% no navegador.",
      faq: [
        {
          question: "Como funciona a conversão de PDF para DOCX sem servidor?",
          answer:
            "Em PDFs digitais com texto selecionável, o modo editável extrai parágrafos, títulos e quebras de página para um .docx válido no Word/Google Docs. Para PDFs escaneados, use o modo 'Páginas como imagem' para fidelidade visual exata.",
        },
        {
          question: "O PDF gerado a partir de Markdown tem texto selecionável?",
          answer:
            "Sim! O motor renderiza tipografia vetorial real (títulos, negrito, itálico, listas, blocos de código, citações e tabelas) com numeração de páginas opcional.",
        },
      ],
    },
  },
  {
    id: "image-convert",
    slug: "/imagem/converter",
    category: "imagem",
    title: "Conversor de Imagens em Lote",
    shortTitle: "Converter Imagens",
    description:
      "Converta dezenas de imagens entre PNG, JPG, WebP, AVIF e fotos HEIC do iPhone com download em .zip.",
    iconName: "ArrowLeftRight",
    status: "active",
    phase: 1,
    acceptedExtensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".heic", ".heif"],
    acceptAttr: "image/png,image/jpeg,image/webp,image/avif,.heic,.heif",
    keywords: [
      "converter imagem",
      "heic para jpg",
      "png para webp",
      "webp para png",
      "avif",
      "lote",
      "iphone",
    ],
    capabilities: ["Entrada HEIC (iPhone)", "Conversão em lote", "Download .zip"],
    seo: {
      metaTitle: "Conversor de Imagens em Lote (PNG, JPG, WebP, AVIF, HEIC) | LokalKit",
      metaDescription:
        "Converta fotos HEIC do iPhone, PNG, JPG, WebP e AVIF em lote direto no navegador com controle de qualidade e exportação em .zip.",
      faq: [
        {
          question: "Consigo converter fotos HEIC do iPhone sem instalar nada?",
          answer:
            "Sim! Basta arrastar os arquivos .heic ou .heif; o decodificador local é carregado sob demanda no seu navegador.",
        },
        {
          question: "O que acontece com o fundo transparente ao converter PNG para JPG?",
          answer:
            "Como o formato JPG não suporta transparência, você pode escolher a cor de fundo (branco por padrão) antes de converter.",
        },
        {
          question: "Por que AVIF pode aparecer indisponível no meu navegador?",
          answer:
            "Alguns navegadores ainda não oferecem codificação nativa de AVIF via Canvas. Quando isso ocorre, avisamos de forma transparente em vez de gerar um arquivo falso.",
        },
      ],
    },
  },
  {
    id: "image-compress",
    slug: "/imagem/comprimir",
    category: "imagem",
    title: "Compressor Inteligente",
    shortTitle: "Comprimir Imagens",
    description:
      "Reduza drasticamente o peso das imagens com slider interativo Antes / Depois e economia em tempo real.",
    iconName: "Gauge",
    status: "active",
    phase: 1,
    acceptedExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    acceptAttr: "image/jpeg,image/png,image/webp",
    keywords: [
      "comprimir imagem",
      "reduzir tamanho",
      "otimizar foto",
      "tinypng",
      "squoosh",
      "qualidade",
    ],
    capabilities: ["Slider Antes / Depois", "Web Worker rápido", "Lote + .zip"],
    seo: {
      metaTitle: "Comprimir Imagens Online com Comparador Antes/Depois | LokalKit",
      metaDescription:
        "Reduza o tamanho de fotos JPG, PNG e WebP sem perder nitidez, comparando Antes e Depois lado a lado 100% no seu navegador.",
      faq: [
        {
          question: "A compressão trava o navegador com fotos grandes?",
          answer:
            "Não. O processamento roda em Web Worker dedicado fora da thread principal da interface, mantendo os controles responsivos.",
        },
        {
          question: "E se a imagem já estiver muito otimizada?",
          answer:
            "Verificamos automaticamente o tamanho gerado; se o resultado não ficar menor que o original, preservamos o arquivo original para você nunca perder qualidade à toa.",
        },
      ],
    },
  },
  {
    id: "ai-remove-bg",
    slug: "/ia/remover-fundo",
    category: "ia",
    title: "Removedor de Fundo com IA",
    shortTitle: "Remover Fundo",
    description:
      "Recorte pessoas e produtos automaticamente usando IA rodando 100% no seu navegador com cache local.",
    iconName: "Eraser",
    status: "active",
    phase: 2,
    acceptedExtensions: [".png", ".jpg", ".jpeg", ".webp", ".heic", ".heif"],
    acceptAttr: "image/png,image/jpeg,image/webp,.heic,.heif",
    keywords: ["remover fundo", "ia", "recortar", "png transparente", "background", "produto"],
    capabilities: ["Modelo local em cache", "Antes / Depois", "Transparente ou cor"],
    seo: {
      metaTitle: "Removedor de Fundo com IA Grátis e 100% Local | LokalKit",
      metaDescription:
        "Remova o fundo de fotos de pessoas e produtos com IA rodando direto no seu navegador, sem enviar imagens para servidores e sem marca d'água.",
      faq: [
        {
          question: "Por que existe uma barra de download no primeiro uso?",
          answer:
            "Para que o recorte funcione 100% na sua máquina sem enviar fotos para a nuvem, o modelo de IA (~40 MB no modo rápido) é baixado uma única vez e fica salvo em cache no navegador.",
        },
        {
          question: "Posso trocar o fundo transparente por uma cor sólida?",
          answer:
            "Sim! Após o recorte, você pode alternar instantaneamente entre fundo transparente (PNG/WebP) ou qualquer cor sólida usando o seletor de cores.",
        },
      ],
    },
  },
  {
    id: "media-studio",
    slug: "/midia/audio-video",
    category: "midia",
    title: "Áudio e Vídeo (MP3, Corte e GIF)",
    shortTitle: "Áudio e Vídeo",
    description:
      "Extraia áudio MP3 de vídeos, corte trechos curtos e transforme clipes em GIF usando FFmpeg em WASM.",
    iconName: "Scissors",
    status: "active",
    phase: 2,
    acceptedExtensions: [".mp4", ".webm", ".mov", ".mkv", ".mp3", ".wav", ".ogg", ".m4a"],
    acceptAttr: "video/*,audio/*,.mp4,.webm,.mov,.mkv,.mp3,.wav,.ogg,.m4a",
    keywords: ["video", "audio", "mp3", "gif", "cortar", "ffmpeg", "extrair audio"],
    capabilities: ["Extrair MP3", "Cortar trecho", "Vídeo → GIF"],
    seo: {
      metaTitle: "Extrair MP3, Cortar Vídeo e Criar GIF no Navegador (FFmpeg) | LokalKit",
      metaDescription:
        "Extraia MP3 de vídeos, corte trechos de áudio/vídeo e gere GIFs otimizados localmente usando FFmpeg em WebAssembly, sem upload.",
      faq: [
        {
          question: "Funciona sem enviar meus vídeos para a nuvem?",
          answer:
            "Sim. O FFmpeg compila e roda localmente em WebAssembly no seu navegador. O núcleo (~30 MB) é carregado apenas quando você usa esta ferramenta.",
        },
        {
          question: "Qual a diferença entre corte instantâneo e corte preciso?",
          answer:
            "O corte instantâneo copia o stream sem recodificar (leva segundos), mas pode alinhar no keyframe mais próximo. O corte preciso recodifica no segundo exato escolhido.",
        },
      ],
    },
  },
  {
    id: "ai-transcribe",
    slug: "/ia/transcrever",
    category: "ia",
    title: "Transcrição Local de Áudio",
    shortTitle: "Transcrever Áudio",
    description:
      "Transcreva áudios do WhatsApp, reuniões ou gravações de microfone diretamente no dispositivo com Whisper.",
    iconName: "AudioLines",
    status: "active",
    phase: 2,
    acceptedExtensions: [".mp3", ".wav", ".ogg", ".opus", ".m4a", ".webm"],
    acceptAttr: "audio/*,.mp3,.wav,.ogg,.opus,.m4a,.webm",
    keywords: ["transcrever", "whisper", "audio para texto", "whatsapp", "reuniao", "legenda", "srt"],
    capabilities: ["Whisper em Worker", "WhatsApp (.ogg)", "Exportar .TXT / .SRT"],
    seo: {
      metaTitle: "Transcrever Áudio para Texto 100% Local com Whisper | LokalKit",
      metaDescription:
        "Transcreva áudios do WhatsApp, MP3, WAV ou gravações de microfone direto no navegador usando Whisper local, com exportação em TXT e legenda SRT.",
      faq: [
        {
          question: "Funciona com áudios encaminhados do WhatsApp?",
          answer:
            "Sim! Basta arrastar arquivos .ogg/.opus (ou MP3/M4A/WAV) que o navegador decodifica automaticamente para o Whisper local.",
        },
        {
          question: "Qual modelo Whisper escolher?",
          answer:
            "Use Whisper Tiny (~40 MB) para máxima velocidade em áudios curtos ou Whisper Base (~75 MB) para maior precisão em Português.",
        },
      ],
    },
  },
];

export function getToolById(id: ToolId): ToolDefinition | undefined {
  return TOOLS_REGISTRY.find((tool) => tool.id === id);
}

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  const normalized = slug.replace(/\/+$/, "");
  return TOOLS_REGISTRY.find((tool) => tool.slug === normalized);
}

export function getActiveTools(): ToolDefinition[] {
  return TOOLS_REGISTRY.filter((tool) => tool.status === "active");
}
