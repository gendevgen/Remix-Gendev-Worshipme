import JSZip from 'jszip';
import type {
  PlaylistItem,
  SlideContent,
  TypographyConfig,
  WorshipTheme,
} from '@/src/types';
import { savePersistentMediaBlob } from '@/src/utils/persistentMediaDb';

export type SupportedDocumentFormat =
  | 'pdf'
  | 'pptx'
  | 'docx'
  | 'doc'
  | 'rtf'
  | 'odp'
  | 'odt'
  | 'markdown'
  | 'html'
  | 'text'
  | 'images';

export type PdfConversionMode = 'visual' | 'smart_text' | 'hybrid';
export type SlideDensityPreset = 'compact' | 'balanced' | 'detailed';
export type ImportedContentKind = 'sermon' | 'announcement' | 'song';

export interface StructuredDocBlock {
  kind: 'heading' | 'paragraph' | 'bullet' | 'page_break';
  text: string;
  level?: number;
}

export interface ConvertedSlideDraft {
  id: string;
  label: string;
  title?: string;
  text: string;
  lines: string[];
  sectionType: SlideContent['sectionType'];
  operatorNotes?: string;
  reference?: string;
  isVisualSlide?: boolean;
  imageFit?: 'cover' | 'contain';
  backgroundUrl?: string;
  backgroundType?: SlideContent['backgroundType'];
  included: boolean;
  sourcePage?: number;
}

export interface DocumentConversionResult {
  title: string;
  format: SupportedDocumentFormat;
  detectedKind: ImportedContentKind;
  slides: ConvertedSlideDraft[];
  detectedBibleRefs: string[];
  warnings: string[];
  totalSourcePages: number;
}

export interface DocumentConversionOptions {
  pdfMode?: PdfConversionMode;
  density?: SlideDensityPreset;
  maxPdfPages?: number;
  onProgress?: (current: number, total: number, message: string) => void;
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif']);

export const ACCEPTED_DOCUMENT_EXTENSIONS =
  '.pdf,.pptx,.docx,.doc,.rtf,.odp,.odt,.txt,.md,.markdown,.html,.htm,.csv,.png,.jpg,.jpeg,.webp,.bmp';

export function getFileExtension(fileName: string): string {
  const clean = fileName.trim().toLowerCase();
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1) : '';
}

export function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function detectDocumentFormat(files: Array<{ name: string; type?: string }>): SupportedDocumentFormat | null {
  if (!files || files.length === 0) return null;
  if (files.every((f) => IMAGE_EXTENSIONS.has(getFileExtension(f.name)) || (f.type || '').startsWith('image/'))) {
    return 'images';
  }
  const primary = files[0];
  const ext = getFileExtension(primary.name);
  if (ext === 'pdf' || primary.type === 'application/pdf') return 'pdf';
  if (ext === 'pptx') return 'pptx';
  if (ext === 'docx') return 'docx';
  if (ext === 'doc') return 'doc';
  if (ext === 'rtf') return 'rtf';
  if (ext === 'odp') return 'odp';
  if (ext === 'odt') return 'odt';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'txt' || ext === 'csv' || ext === 'tsv') return 'text';
  if (IMAGE_EXTENSIONS.has(ext)) return 'images';
  return null;
}

export function naturalSortFiles<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((a, b) =>
    a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' })
  );
}

const BIBLE_BOOK_PATTERN =
  /\b(?:(?:1|2|3|I|II|III)\s*)?(?:Kejadian|Kej|Keluaran|Kel|Imamat|Im|Bilangan|Bil|Ulangan|Ul|Yosua|Yos|Hakim-hakim|Hak|Rut|Samuel|Sam|Raja-raja|Raj|Tawarikh|Taw|Ezra|Ezr|Nehemia|Neh|Ester|Est|Ayub|Ayb|Mazmur|Mzm|Maz|Amsal|Ams|Pengkhotbah|Pkh|Kidung\s+Agung|Kid|Yesaya|Yes|Yeremia|Yer|Ratapan|Rat|Yehezkiel|Yeh|Daniel|Dan|Hosea|Hos|Yoel|Amos|Obaja|Yunus|Yun|Mikha|Mik|Nahum|Nah|Habakuk|Hab|Zefanya|Zef|Hagai|Hag|Zakharia|Zak|Maleakhi|Mal|Matius|Mat|Markus|Mrk|Lukas|Luk|Yohanes|Yoh|Kisah\s+Para\s+Rasul|Kis|Roma|Rm|Korintus|Kor|Galatia|Gal|Efesus|Ef|Filipi|Flp|Kolose|Kol|Tesalonika|Tes|Timotius|Tim|Titus|Tit|Filemon|Flm|Ibrani|Ibr|Yakobus|Yak|Petrus|Ptr|Yudas|Yud|Wahyu|Why|Genesis|Exodus|Psalms?|Proverbs|Isaiah|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Hebrews|James|Peter|Revelation)\.?\s+\d{1,3}\s*:\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?\b/i;

export function detectBibleReferenceInText(text: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(BIBLE_BOOK_PATTERN);
  if (!match) return undefined;
  return match[0].replace(/\s+/g, ' ').replace(/\s*:\s*/g, ':').trim();
}

export function detectContentKind(rawText: string, format: SupportedDocumentFormat): ImportedContentKind {
  if (format === 'pptx' || format === 'odp' || format === 'pdf' || format === 'images') {
    // Check if text clearly looks like song lyrics
    if (/\[(bait|verse|chorus|reff|bridge|intro|outro)\b/i.test(rawText)) {
      return 'song';
    }
    return 'sermon';
  }
  if (/\[(bait|verse|chorus|reff|bridge|pre-chorus|ending)\b/i.test(rawText)) {
    return 'song';
  }
  const lower = rawText.toLowerCase();
  const announcementHits = (
    lower.match(/\b(warta|pengumuman|jadwal ibadah|persembahan|sekretariat|rekening|kegiatan gereja|komisi|diakonia)\b/g) || []
  ).length;
  const sermonHits = (
    lower.match(/\b(khotbah|tema|pokok|poin|pendahuluan|kesimpulan|renungan|aplikasi|ayat pokok|firman tuhan)\b/g) || []
  ).length;

  if (announcementHits >= 2 && announcementHits > sermonHits) {
    return 'announcement';
  }
  return 'sermon';
}

function getDensityLimits(density: SlideDensityPreset): { maxLines: number; maxChars: number; maxCharsPerLine: number } {
  if (density === 'compact') {
    return { maxLines: 3, maxChars: 155, maxCharsPerLine: 52 };
  }
  if (density === 'detailed') {
    return { maxLines: 8, maxChars: 440, maxCharsPerLine: 68 };
  }
  return { maxLines: 5, maxChars: 270, maxCharsPerLine: 60 };
}

function splitLongTextCleanly(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  // Try sentence splitting first so ideas stay coherent
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const pushWordSplit = (longSentence: string) => {
    const words = longSentence.split(/\s+/);
    let buf = '';
    for (const w of words) {
      if (!buf) {
        buf = w;
      } else if ((buf + ' ' + w).length <= maxChars) {
        buf = `${buf} ${w}`;
      } else {
        chunks.push(buf);
        buf = w;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const s of sentences) {
    if (s.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWordSplit(s);
      continue;
    }
    if (!current) {
      current = s;
    } else if ((current + ' ' + s).length <= maxChars) {
      current = `${current} ${s}`;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Converts structured document blocks (headings, bullets, paragraphs, page breaks)
 * into balanced, projector-ready worship/sermon slides without ever cutting words mid-sentence.
 */
export function paginateBlocksIntoSlides(
  blocks: StructuredDocBlock[],
  options: {
    density?: SlideDensityPreset;
    defaultSectionType?: SlideContent['sectionType'];
    prefixId?: string;
  } = {}
): ConvertedSlideDraft[] {
  const density = options.density ?? 'balanced';
  const limits = getDensityLimits(density);
  const defaultSectionType = options.defaultSectionType ?? 'sermon';
  const prefixId = options.prefixId ?? `doc-${Date.now().toString(36)}`;

  const slides: ConvertedSlideDraft[] = [];
  let activeHeading = '';
  let currentLines: string[] = [];
  let currentChars = 0;

  const flushSlide = (forcedLabel?: string) => {
    const cleanedLines = currentLines.map((l) => l.trim()).filter(Boolean);
    if (cleanedLines.length === 0) return;

    const fullText = cleanedLines.join('\n');
    const bibleRef = detectBibleReferenceInText(fullText);
    const slideNum = slides.length + 1;
    const label = forcedLabel || activeHeading || (bibleRef ? `Ayat — ${bibleRef}` : `Slide ${slideNum}`);

    slides.push({
      id: `${prefixId}-s${slideNum}`,
      label: label.slice(0, 64),
      title: activeHeading || undefined,
      text: fullText,
      lines: cleanedLines,
      sectionType: defaultSectionType,
      reference: bibleRef,
      included: true,
      sourcePage: slideNum,
    });
    currentLines = [];
    currentChars = 0;
  };

  for (const rawBlock of blocks) {
    if (rawBlock.kind === 'page_break') {
      flushSlide();
      continue;
    }

    const cleanText = rawBlock.text.replace(/\r/g, '').trim();
    if (!cleanText) continue;

    if (rawBlock.kind === 'heading') {
      flushSlide();
      activeHeading = cleanText;
      currentLines.push(cleanText);
      currentChars = cleanText.length;
      // Top-level H1 / Title becomes a clean dedicated hero title slide if it's the first heading or short title
      if (rawBlock.level === 1 && slides.length === 0) {
        flushSlide(cleanText);
      }
      continue;
    }

    const subChunks = splitLongTextCleanly(cleanText, limits.maxChars);
    for (let i = 0; i < subChunks.length; i += 1) {
      const prefix = rawBlock.kind === 'bullet' && i === 0 && !/^[•\-–—*\d]/.test(subChunks[i]) ? '• ' : '';
      const piece = `${prefix}${subChunks[i]}`;
      const estimatedLines = Math.max(1, Math.ceil(piece.length / limits.maxCharsPerLine));
      const existingEstimatedLines = currentLines.reduce(
        (acc, l) => acc + Math.max(1, Math.ceil(l.length / limits.maxCharsPerLine)),
        0
      );

      if (
        currentLines.length > 0 &&
        (existingEstimatedLines + estimatedLines > limits.maxLines ||
          currentChars + piece.length > limits.maxChars)
      ) {
        flushSlide();
        // Carry over heading on continuation slides if heading is concise
        if (activeHeading && activeHeading.length <= 54 && currentLines.length === 0) {
          currentLines.push(activeHeading);
          currentChars = activeHeading.length;
        }
      }

      currentLines.push(piece);
      currentChars += piece.length;
    }
  }

  flushSlide();
  return slides;
}

function decodeXmlEntities(str: string): string {
  const safeFromCodePoint = (code: number) =>
    Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => safeFromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeFromCodePoint(parseInt(hex, 16)));
}

function extractParagraphsFromOoxml(xml: string, paragraphTag = 'a:p', textTag = 'a:t'): string[] {
  const paragraphs: string[] = [];
  const pRegex = new RegExp(`<${paragraphTag}\\b[^>]*>([\\s\\S]*?)<\\/${paragraphTag}>`, 'g');
  const tRegex = new RegExp(`<${textTag}\\b[^>]*>([\\s\\S]*?)<\\/${textTag}>`, 'g');

  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xml)) !== null) {
    const inner = pMatch[1];
    const parts: string[] = [];
    let tMatch: RegExpExecArray | null;
    tRegex.lastIndex = 0;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      parts.push(decodeXmlEntities(tMatch[1]));
    }
    const line = parts.join('').replace(/\s+/g, ' ').trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs;
}

/**
 * Pure parser for PowerPoint (.pptx) archives.
 * Preserves exact presentation slide order, extracts title, body, speaker notes,
 * and detects embedded slide images when slides are image-based (e.g., Canva/Keynote -> PPTX).
 */
export async function parsePptxArrayBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  options: {
    persistImages?: boolean;
    onProgress?: (current: number, total: number, message: string) => void;
  } = {}
): Promise<DocumentConversionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const title = stripFileExtension(fileName) || 'Presentasi PowerPoint';
  const warnings: string[] = [];

  // 1. Resolve exact slide order from ppt/presentation.xml + ppt/_rels/presentation.xml.rels
  const orderedSlidePaths: string[] = [];
  const presXmlFile = zip.file('ppt/presentation.xml');
  const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels');

  if (presXmlFile && presRelsFile) {
    const [presXml, relsXml] = await Promise.all([presXmlFile.async('text'), presRelsFile.async('text')]);
    const relMap = new Map<string, string>();
    const relRegex = /<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"[^>]*\/?>/g;
    let rm: RegExpExecArray | null;
    while ((rm = relRegex.exec(relsXml)) !== null) {
      relMap.set(rm[1], rm[2]);
    }
    const sldIdRegex = /<p:sldId\b[^>]*r:id="([^"]+)"[^>]*\/?>/g;
    let sm: RegExpExecArray | null;
    while ((sm = sldIdRegex.exec(presXml)) !== null) {
      const target = relMap.get(sm[1]);
      if (target) {
        const normalized = target.startsWith('/') ? target.slice(1) : `ppt/${target.replace(/^\.\.\//, '')}`;
        if (zip.file(normalized)) orderedSlidePaths.push(normalized);
      }
    }
  }

  // Fallback to natural-sorted ppt/slides/slide*.xml if presentation.xml didn't map slides
  if (orderedSlidePaths.length === 0) {
    const slideFiles = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    orderedSlidePaths.push(...slideFiles);
  }

  if (orderedSlidePaths.length === 0) {
    throw new Error('Tidak ditemukan slide di dalam file PPTX ini.');
  }

  const slides: ConvertedSlideDraft[] = [];
  const allRefs = new Set<string>();
  const combinedRawText: string[] = [];
  const prefixId = `pptx-${Date.now().toString(36)}`;

  for (let i = 0; i < orderedSlidePaths.length; i += 1) {
    const slidePath = orderedSlidePaths[i];
    const slideNum = i + 1;
    options.onProgress?.(slideNum, orderedSlidePaths.length, `Membaca slide PowerPoint ${slideNum}/${orderedSlidePaths.length}...`);

    const slideXml = await zip.file(slidePath)!.async('text');
    const paragraphs = extractParagraphsFromOoxml(slideXml, 'a:p', 'a:t');

    // Read slide relationships for speaker notes & embedded media images
    const slideFileName = slidePath.split('/').pop() || '';
    const slideRelPath = `ppt/slides/_rels/${slideFileName}.rels`;
    const slideRelFile = zip.file(slideRelPath);

    let speakerNotes = '';
    let embeddedImagePath: string | null = null;

    if (slideRelFile) {
      const relXml = await slideRelFile.async('text');
      const relTagRegex = /<Relationship\b[^>]*>/g;
      let tagMatch: RegExpExecArray | null;
      while ((tagMatch = relTagRegex.exec(relXml)) !== null) {
        const tag = tagMatch[0];
        const typeMatch = tag.match(/\bType="([^"]+)"/);
        const targetMatch = tag.match(/\bTarget="([^"]+)"/);
        if (!typeMatch || !targetMatch) continue;
        const relType = typeMatch[1];
        const rawTarget = targetMatch[1];

        if (relType.includes('notesSlide')) {
          const notePath = `ppt/${rawTarget.replace(/^\.\.\//, '')}`;
          const noteFile = zip.file(notePath);
          if (noteFile) {
            const noteXml = await noteFile.async('text');
            const noteParas = extractParagraphsFromOoxml(noteXml, 'a:p', 'a:t').filter(
              (line) => !/^\d+$/.test(line)
            );
            speakerNotes = noteParas.join('\n').trim();
          }
        } else if (relType.includes('/image') && !embeddedImagePath) {
          const imgPath = `ppt/${rawTarget.replace(/^\.\.\//, '')}`;
          if (zip.file(imgPath) && /\.(png|jpe?g|webp|gif|bmp)$/i.test(imgPath)) {
            embeddedImagePath = imgPath;
          }
        }
      }
    }

    const joinedText = paragraphs.join('\n').trim();
    combinedRawText.push(joinedText);
    const bibleRef = detectBibleReferenceInText(joinedText) || detectBibleReferenceInText(speakerNotes);
    if (bibleRef) allRefs.add(bibleRef);

    // If a PowerPoint slide has an embedded image and almost no text (e.g., Canva/Graphic slide),
    // render the embedded image directly as a crisp visual slide!
    if (embeddedImagePath && joinedText.length < 30 && options.persistImages !== false) {
      const imgZipFile = zip.file(embeddedImagePath);
      if (imgZipFile) {
        const ext = getFileExtension(embeddedImagePath);
        const mime =
          ext === 'png'
            ? 'image/png'
            : ext === 'webp'
            ? 'image/webp'
            : ext === 'gif'
            ? 'image/gif'
            : 'image/jpeg';
        const blob = await imgZipFile.async('blob');
        const typedBlob = new Blob([blob], { type: mime });
        const saved = await savePersistentMediaBlob(
          `${prefixId}-img-${slideNum}`,
          typedBlob,
          `${title}-slide-${slideNum}.${ext || 'jpg'}`,
          mime
        );
        slides.push({
          id: `${prefixId}-s${slideNum}`,
          label: joinedText || `Slide ${slideNum}`,
          text: '',
          lines: [],
          sectionType: 'sermon',
          operatorNotes: [joinedText, speakerNotes].filter(Boolean).join('\n\n') || undefined,
          reference: bibleRef,
          isVisualSlide: true,
          imageFit: 'contain',
          backgroundType: 'image',
          backgroundUrl: saved.ref,
          included: true,
          sourcePage: slideNum,
        });
        continue;
      }
    }

    if (!joinedText && !speakerNotes) {
      continue;
    }

    const slideTitle = paragraphs[0] && paragraphs[0].length <= 64 ? paragraphs[0] : `Slide ${slideNum}`;
    slides.push({
      id: `${prefixId}-s${slideNum}`,
      label: slideTitle,
      title: slideTitle,
      text: joinedText || speakerNotes,
      lines: paragraphs.length > 0 ? paragraphs : [speakerNotes],
      sectionType: 'sermon',
      operatorNotes: speakerNotes || undefined,
      reference: bibleRef,
      included: true,
      sourcePage: slideNum,
    });
  }

  if (slides.length === 0) {
    warnings.push('File PPTX tidak memiliki teks atau gambar yang dapat dibaca.');
  }

  return {
    title,
    format: 'pptx',
    detectedKind: detectContentKind(combinedRawText.join('\n'), 'pptx'),
    slides,
    detectedBibleRefs: Array.from(allRefs),
    warnings,
    totalSourcePages: orderedSlidePaths.length,
  };
}

/**
 * Pure parser for Microsoft Word (.docx) archives.
 * Extracts headings, bullet lists, paragraphs, and explicit page breaks into structured blocks.
 */
export async function parseDocxArrayBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  density: SlideDensityPreset = 'balanced'
): Promise<DocumentConversionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Struktur file DOCX tidak valid (word/document.xml tidak ditemukan).');
  }
  const xml = await docFile.async('text');
  const blocks: StructuredDocBlock[] = [];

  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(xml)) !== null) {
    const inner = match[1];
    const hasPageBreak = /<w:br\b[^>]*w:type="page"[^>]*\/?>/i.test(inner);
    const styleMatch = inner.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/i);
    const styleVal = (styleMatch?.[1] || '').toLowerCase();
    const isList = /<w:numPr\b/.test(inner);

    const textParts: string[] = [];
    let tm: RegExpExecArray | null;
    tRegex.lastIndex = 0;
    while ((tm = tRegex.exec(inner)) !== null) {
      textParts.push(decodeXmlEntities(tm[1]));
    }
    const line = textParts.join('').replace(/\s+/g, ' ').trim();

    if (line) {
      if (/(heading|title|subtitle|judul)/i.test(styleVal)) {
        const level = styleVal.includes('1') || styleVal.includes('title') ? 1 : 2;
        blocks.push({ kind: 'heading', text: line, level });
      } else if (isList) {
        blocks.push({ kind: 'bullet', text: line });
      } else {
        blocks.push({ kind: 'paragraph', text: line });
      }
    }

    if (hasPageBreak) {
      blocks.push({ kind: 'page_break', text: '' });
    }
  }

  const rawText = blocks.map((b) => b.text).join('\n');
  const detectedKind = detectContentKind(rawText, 'docx');
  const slides = paginateBlocksIntoSlides(blocks, {
    density,
    defaultSectionType: detectedKind === 'announcement' ? 'announcement' : detectedKind === 'song' ? 'verse' : 'sermon',
    prefixId: `docx-${Date.now().toString(36)}`,
  });

  const refs = Array.from(new Set(slides.map((s) => s.reference).filter((r): r is string => Boolean(r))));

  return {
    title: stripFileExtension(fileName) || 'Dokumen Word',
    format: 'docx',
    detectedKind,
    slides,
    detectedBibleRefs: refs,
    warnings: slides.length === 0 ? ['Tidak ada teks yang ditemukan di dalam file DOCX ini.'] : [],
    totalSourcePages: Math.max(1, slides.length),
  };
}

/**
 * Pure parser for OpenDocument Presentation (.odp) & Text (.odt).
 */
export async function parseOpenDocumentArrayBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  format: 'odp' | 'odt',
  density: SlideDensityPreset = 'balanced'
): Promise<DocumentConversionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const contentFile = zip.file('content.xml');
  if (!contentFile) {
    throw new Error(`File .${format} tidak valid (content.xml tidak ditemukan).`);
  }
  const xml = await contentFile.async('text');
  const title = stripFileExtension(fileName) || 'Dokumen OpenDocument';

  if (format === 'odp') {
    const pageRegex = /<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/g;
    const slides: ConvertedSlideDraft[] = [];
    const refs = new Set<string>();
    const rawParts: string[] = [];
    const prefixId = `odp-${Date.now().toString(36)}`;

    let pageMatch: RegExpExecArray | null;
    while ((pageMatch = pageRegex.exec(xml)) !== null) {
      const pageXml = pageMatch[1];
      const paras = pageXml
        .match(/<text:p\b[^>]*>[\s\S]*?<\/text:p>/g)
        ?.map((p) => decodeXmlEntities(p.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim())
        .filter(Boolean) || [];

      if (paras.length === 0) continue;
      const text = paras.join('\n');
      rawParts.push(text);
      const ref = detectBibleReferenceInText(text);
      if (ref) refs.add(ref);
      const num = slides.length + 1;
      slides.push({
        id: `${prefixId}-s${num}`,
        label: paras[0].slice(0, 64) || `Slide ${num}`,
        title: paras[0].slice(0, 64),
        text,
        lines: paras,
        sectionType: 'sermon',
        reference: ref,
        included: true,
        sourcePage: num,
      });
    }

    return {
      title,
      format: 'odp',
      detectedKind: detectContentKind(rawParts.join('\n'), 'odp'),
      slides,
      detectedBibleRefs: Array.from(refs),
      warnings: slides.length === 0 ? ['Tidak ada slide teks pada file ODP ini.'] : [],
      totalSourcePages: Math.max(1, slides.length),
    };
  }

  // ODT text document
  const blocks: StructuredDocBlock[] = [];
  const nodeRegex = /<(text:h|text:p)\b[^>]*>([\s\S]*?)<\/\1>/g;
  let nm: RegExpExecArray | null;
  while ((nm = nodeRegex.exec(xml)) !== null) {
    const tag = nm[1];
    const text = decodeXmlEntities(nm[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    blocks.push({
      kind: tag === 'text:h' ? 'heading' : 'paragraph',
      text,
      level: tag === 'text:h' ? 1 : undefined,
    });
  }

  const rawText = blocks.map((b) => b.text).join('\n');
  const detectedKind = detectContentKind(rawText, 'odt');
  const slides = paginateBlocksIntoSlides(blocks, {
    density,
    defaultSectionType: detectedKind === 'announcement' ? 'announcement' : 'sermon',
    prefixId: `odt-${Date.now().toString(36)}`,
  });
  const refs = Array.from(new Set(slides.map((s) => s.reference).filter((r): r is string => Boolean(r))));

  return {
    title,
    format: 'odt',
    detectedKind,
    slides,
    detectedBibleRefs: refs,
    warnings: [],
    totalSourcePages: Math.max(1, slides.length),
  };
}

/**
 * Clean RTF text extractor (strips font tables, stylesheets, control words & decodes hex/unicode).
 */
export function extractTextFromRtf(rtf: string): string {
  return rtf
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|header|footer|object|\*)[\s\S]*?\}/gi, ' ')
    .replace(/\\par\b\s?/gi, '\n')
    .replace(/\\line\b\s?/gi, '\n')
    .replace(/\\tab\b\s?/gi, ' ')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, code) => {
      const n = Number(code);
      return String.fromCharCode(n < 0 ? n + 65536 : n);
    })
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Best-effort offline text extractor for legacy Word 97–2003 binary `.doc` files.
 */
export function extractTextFromLegacyDoc(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  // Check if the .doc file is actually RTF or HTML disguised with a .doc extension (very common!)
  const headerAscii = new TextDecoder('latin1').decode(bytes.slice(0, 64));
  if (headerAscii.trimStart().startsWith('{\\rtf')) {
    return extractTextFromRtf(new TextDecoder('latin1').decode(bytes));
  }
  if (/<html|<body|<!doctype/i.test(headerAscii)) {
    return stripHtmlToPlainText(new TextDecoder('utf-8', { fatal: false }).decode(bytes));
  }

  // Extract UTF-16LE runs (standard Word 97-2003 text storage)
  const utf16Chunks: string[] = [];
  let run = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      code === 13 ||
      code === 10 ||
      code === 9
    ) {
      run += code === 13 ? '\n' : String.fromCharCode(code);
    } else {
      if (run.trim().length >= 24 && /[a-zA-Z]{3,}\s+[a-zA-Z]{2,}/.test(run)) {
        utf16Chunks.push(run.trim());
      }
      run = '';
    }
  }
  if (run.trim().length >= 24) utf16Chunks.push(run.trim());

  const combinedUtf16 = utf16Chunks
    .filter((c) => !/(Root Entry|WordDocument|Microsoft|Normal\.dot|Times New Roman|Calibri|Cambria|Arial|HYPERLINK|MERGEFORMAT)/i.test(c))
    .join('\n\n');

  if (combinedUtf16.length >= 40) {
    return combinedUtf16.replace(/\n{3,}/g, '\n\n').trim();
  }

  // Fallback Latin1 printable runs
  const latin = new TextDecoder('latin1').decode(bytes);
  const asciiRuns = (latin.match(/[A-Za-z0-9À-ÿ.,;:!?'"()\-–—\s\r\n]{24,}/g) || [])
    .map((s) => s.replace(/\r/g, '\n').trim())
    .filter(
      (s) =>
        /[a-zA-Z]{3,}\s+[a-zA-Z]{2,}/.test(s) &&
        !/(Root Entry|WordDocument|Microsoft Office|Times New Roman|Calibri|HYPERLINK|Table|SummaryInformation)/i.test(s)
    );
  return asciiRuns.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi, '\n\n# $2\n\n')
    .replace(/<hr\b[^>]*\/?>/gi, '\n\n---\n\n')
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, '\n• $1')
    .replace(/<(?:br|\/p|\/div|\/tr)\b[^>]*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Pure parser for Markdown, HTML, RTF, Legacy DOC, and Plain Text into structured blocks.
 */
export function parseTextDocumentToBlocks(rawText: string): StructuredDocBlock[] {
  const lines = rawText.replace(/\r/g, '').split('\n');
  const blocks: StructuredDocBlock[] = [];
  let paraBuf: string[] = [];

  const flushPara = () => {
    const joined = paraBuf.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) {
      blocks.push({ kind: 'paragraph', text: joined });
    }
    paraBuf = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushPara();
      continue;
    }
    if (/^(-{3,}|\*{3,}|={3,}|\[slide(?:\s*\d+)?\])$/i.test(line)) {
      flushPara();
      blocks.push({ kind: 'page_break', text: '' });
      continue;
    }
    const mdHeading = line.match(/^(#{1,3})\s+(.+)$/);
    if (mdHeading) {
      flushPara();
      blocks.push({
        kind: 'heading',
        level: mdHeading[1].length,
        text: mdHeading[2].trim(),
      });
      continue;
    }
    if (/^([•\-*–—]|\d+[.)]|[A-Za-z][.)])\s+/.test(line)) {
      flushPara();
      blocks.push({
        kind: 'bullet',
        text: line.replace(/^[-*–—]\s+/, '• '),
      });
      continue;
    }
    // Short ALL-CAPS or bracketed heading line (e.g. "POIN 1: KASIH ALLAH" or "[Chorus]")
    if (
      (line.length <= 58 && /^[A-Z0-9\s:.,'"!?&/-]{5,}$/.test(line) && /[A-Z]{3,}/.test(line)) ||
      /^\[[^\]]{2,30}\]$/.test(line)
    ) {
      flushPara();
      blocks.push({ kind: 'heading', level: 2, text: line });
      continue;
    }
    paraBuf.push(line);
  }
  flushPara();
  return blocks;
}

/**
 * Groups PDF.js text items by baseline Y-coordinate into clean reading-order lines + headings.
 */
function extractPdfPageBlocks(
  items: Array<{ str?: string; transform?: number[]; height?: number }>
): { blocks: StructuredDocBlock[]; plainText: string } {
  interface LineBucket {
    y: number;
    maxFont: number;
    tokens: Array<{ x: number; text: string }>;
  }

  const buckets: LineBucket[] = [];
  const fontSizes: number[] = [];

  for (const item of items) {
    const text = (item.str || '').trim();
    if (!text) continue;
    const transform = item.transform || [12, 0, 0, 12, 0, 0];
    const x = Number(transform[4] ?? 0);
    const y = Number(transform[5] ?? 0);
    const fontSize = Math.abs(Number(item.height || transform[0] || 12));
    if (fontSize > 0) fontSizes.push(fontSize);

    let bucket = buckets.find((b) => Math.abs(b.y - y) <= Math.max(4, fontSize * 0.45));
    if (!bucket) {
      bucket = { y, maxFont: fontSize, tokens: [] };
      buckets.push(bucket);
    }
    bucket.maxFont = Math.max(bucket.maxFont, fontSize);
    bucket.tokens.push({ x, text });
  }

  // Sort top-to-bottom (higher PDF Y first), then left-to-right
  buckets.sort((a, b) => b.y - a.y);

  const sortedSizes = [...fontSizes].sort((a, b) => a - b);
  const medianFont = sortedSizes.length > 0 ? sortedSizes[Math.floor(sortedSizes.length / 2)] : 12;

  const blocks: StructuredDocBlock[] = [];
  const plainLines: string[] = [];

  for (const b of buckets) {
    b.tokens.sort((a, c) => a.x - c.x);
    const line = b.tokens.map((t) => t.text).join(' ').replace(/\s+/g, ' ').trim();
    if (!line) continue;
    // Skip standalone page number footers
    if (/^\d{1,3}$/.test(line) && b.y < 55) continue;

    plainLines.push(line);
    if (b.maxFont >= medianFont * 1.28 && line.length <= 80) {
      blocks.push({ kind: 'heading', level: 2, text: line });
    } else if (/^[•\-*–—]\s+/.test(line)) {
      blocks.push({ kind: 'bullet', text: line });
    } else {
      blocks.push({ kind: 'paragraph', text: line });
    }
  }

  return { blocks, plainText: plainLines.join('\n') };
}

async function renderPdfPageToBlob(
  page: {
    getViewport: (opts: { scale: number }) => { width: number; height: number };
    render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
      promise: Promise<void>;
    };
  },
  maxWidth = 1600
): Promise<Blob> {
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(2.2, Math.max(1, maxWidth / Math.max(1, baseViewport.width)));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung Canvas 2D untuk render PDF.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal mengonversi halaman PDF menjadi gambar slide.'));
      },
      'image/jpeg',
      0.88
    );
  });
}

async function convertPdfFile(
  file: File,
  options: DocumentConversionOptions
): Promise<DocumentConversionResult> {
  const pdfMode: PdfConversionMode = options.pdfMode ?? 'visual';
  const density: SlideDensityPreset = options.density ?? 'balanced';
  const maxPages = options.maxPdfPages ?? 80;
  const title = stripFileExtension(file.name) || 'Presentasi PDF';
  const warnings: string[] = [];

  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPages = pdfDoc.numPages;
    const pagesToProcess = Math.min(totalPages, maxPages);
    if (totalPages > maxPages) {
      warnings.push(`PDF memiliki ${totalPages} halaman. Demi performa proyektor, ${maxPages} halaman pertama dikonversi.`);
    }

    const slides: ConvertedSlideDraft[] = [];
    const allRefs = new Set<string>();
    const allPlainText: string[] = [];
    const prefixId = `pdf-${Date.now().toString(36)}`;

    for (let p = 1; p <= pagesToProcess; p += 1) {
      options.onProgress?.(p, pagesToProcess, `Mengonversi halaman PDF ${p}/${pagesToProcess}...`);
      const page = await pdfDoc.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const isLandscapeSlide = viewport.width >= viewport.height * 1.1;

      let extractedBlocks: StructuredDocBlock[] = [];
      let plainText = '';
      try {
        const textContent = await page.getTextContent();
        const parsed = extractPdfPageBlocks(
          textContent.items as Array<{ str?: string; transform?: number[]; height?: number }>
        );
        extractedBlocks = parsed.blocks;
        plainText = parsed.plainText;
      } catch {
        // Scanned PDF page with no text layer — still renders cleanly in visual mode
      }

      if (plainText) allPlainText.push(plainText);
      const pageRef = detectBibleReferenceInText(plainText);
      if (pageRef) allRefs.add(pageRef);

      const shouldRenderVisual =
        pdfMode === 'visual' ||
        (pdfMode === 'hybrid' && (isLandscapeSlide || plainText.length < 60));

      if (shouldRenderVisual) {
        const blob = await renderPdfPageToBlob(page as never, 1600);
        const saved = await savePersistentMediaBlob(
          `${prefixId}-p${p}`,
          blob,
          `${title}-hal-${p}.jpg`,
          'image/jpeg'
        );
        const firstLine = plainText.split('\n')[0]?.trim() || '';
        slides.push({
          id: `${prefixId}-s${slides.length + 1}`,
          label: firstLine && firstLine.length <= 54 ? firstLine : `Halaman ${p}`,
          title: firstLine || `Halaman ${p}`,
          text: '',
          lines: [],
          sectionType: 'sermon',
          operatorNotes: plainText || undefined,
          reference: pageRef,
          isVisualSlide: true,
          imageFit: 'contain',
          backgroundType: 'image',
          backgroundUrl: saved.ref,
          included: true,
          sourcePage: p,
        });
      } else {
        if (extractedBlocks.length === 0) {
          // Fallback to visual render if scanned PDF page has no extractable text
          const blob = await renderPdfPageToBlob(page as never, 1600);
          const saved = await savePersistentMediaBlob(
            `${prefixId}-p${p}`,
            blob,
            `${title}-hal-${p}.jpg`,
            'image/jpeg'
          );
          slides.push({
            id: `${prefixId}-s${slides.length + 1}`,
            label: `Halaman ${p} (Scan)`,
            text: '',
            lines: [],
            sectionType: 'sermon',
            isVisualSlide: true,
            imageFit: 'contain',
            backgroundType: 'image',
            backgroundUrl: saved.ref,
            included: true,
            sourcePage: p,
          });
        } else {
          const pageSlides = paginateBlocksIntoSlides(extractedBlocks, {
            density,
            defaultSectionType: 'sermon',
            prefixId: `${prefixId}-p${p}`,
          }).map((sl, idx) => ({
            ...sl,
            label: sl.title || `Hal ${p}${idx > 0 ? `.${idx + 1}` : ''}`,
            sourcePage: p,
          }));
          slides.push(...pageSlides);
        }
      }
    }

    return {
      title,
      format: 'pdf',
      detectedKind: detectContentKind(allPlainText.join('\n'), 'pdf'),
      slides,
      detectedBibleRefs: Array.from(allRefs),
      warnings,
      totalSourcePages: totalPages,
    };
  } finally {
    const disposable = pdfDoc as unknown as {
      destroy?: () => Promise<void>;
      cleanup?: () => Promise<void>;
    };
    if (typeof disposable.destroy === 'function') {
      await disposable.destroy().catch(() => {});
    } else if (typeof disposable.cleanup === 'function') {
      await disposable.cleanup().catch(() => {});
    }
  }
}

async function convertImagesToSlides(
  files: File[],
  options: DocumentConversionOptions
): Promise<DocumentConversionResult> {
  const sorted = naturalSortFiles(files);
  const title =
    sorted.length === 1
      ? stripFileExtension(sorted[0].name) || 'Slide Gambar'
      : `${stripFileExtension(sorted[0].name).replace(/\d+$/, '').trim() || 'Presentasi Gambar'} (${sorted.length} Slide)`;
  const prefixId = `imgdeck-${Date.now().toString(36)}`;
  const slides: ConvertedSlideDraft[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const f = sorted[i];
    options.onProgress?.(i + 1, sorted.length, `Menyimpan gambar slide ${i + 1}/${sorted.length}...`);
    const saved = await savePersistentMediaBlob(
      `${prefixId}-${i + 1}`,
      f,
      f.name,
      f.type || 'image/jpeg'
    );
    slides.push({
      id: `${prefixId}-s${i + 1}`,
      label: stripFileExtension(f.name) || `Slide ${i + 1}`,
      text: '',
      lines: [],
      sectionType: 'sermon',
      isVisualSlide: true,
      imageFit: 'contain',
      backgroundType: 'image',
      backgroundUrl: saved.ref,
      included: true,
      sourcePage: i + 1,
    });
  }

  return {
    title,
    format: 'images',
    detectedKind: 'sermon',
    slides,
    detectedBibleRefs: [],
    warnings: [],
    totalSourcePages: sorted.length,
  };
}

/**
 * Main browser entry point: converts PDF, PPTX, DOCX, DOC, RTF, ODP, ODT, TXT, MD, HTML, or Images
 * into structured, previewable worship slides 100% offline.
 */
export async function convertDocumentFilesToSlides(
  files: File[],
  options: DocumentConversionOptions = {}
): Promise<DocumentConversionResult> {
  if (!files || files.length === 0) {
    throw new Error('Pilih minimal satu file dokumen terlebih dahulu.');
  }

  const format = detectDocumentFormat(files);
  if (!format) {
    throw new Error(
      'Format file belum didukung. Gunakan PDF, PPTX, DOCX, DOC, RTF, ODP, ODT, TXT, MD, HTML, atau Gambar (PNG/JPG/WebP).'
    );
  }

  const density = options.density ?? 'balanced';

  if (format === 'images') {
    return convertImagesToSlides(files, options);
  }

  const file = files[0];

  if (format === 'pdf') {
    return convertPdfFile(file, options);
  }

  if (format === 'pptx') {
    const buffer = await file.arrayBuffer();
    return parsePptxArrayBuffer(buffer, file.name, {
      persistImages: true,
      onProgress: options.onProgress,
    });
  }

  if (format === 'docx') {
    options.onProgress?.(1, 2, 'Membaca struktur dokumen Word (.docx)...');
    const buffer = await file.arrayBuffer();
    const res = await parseDocxArrayBuffer(buffer, file.name, density);
    options.onProgress?.(2, 2, 'Selesai menyusun slide!');
    return res;
  }

  if (format === 'odp' || format === 'odt') {
    options.onProgress?.(1, 2, `Membaca dokumen OpenDocument (.${format})...`);
    const buffer = await file.arrayBuffer();
    const res = await parseOpenDocumentArrayBuffer(buffer, file.name, format, density);
    options.onProgress?.(2, 2, 'Selesai menyusun slide!');
    return res;
  }

  if (format === 'doc') {
    options.onProgress?.(1, 2, 'Mengekstrak teks dari Word lama (.doc)...');
    const buffer = await file.arrayBuffer();
    const text = extractTextFromLegacyDoc(buffer);
    const blocks = parseTextDocumentToBlocks(text);
    const detectedKind = detectContentKind(text, 'doc');
    const slides = paginateBlocksIntoSlides(blocks, {
      density,
      defaultSectionType: detectedKind === 'announcement' ? 'announcement' : 'sermon',
      prefixId: `doc-${Date.now().toString(36)}`,
    });
    const refs = Array.from(new Set(slides.map((s) => s.reference).filter((r): r is string => Boolean(r))));
    const warnings =
      slides.length === 0
        ? ['Format .doc lama ini sulit dibaca langsung. Simpan sebagai .docx atau .pdf dari Microsoft Word untuk hasil terbaik.']
        : ['File .doc lama diekstrak secara offline. Periksa pratinjau slide sebelum menayangkan.'];
    options.onProgress?.(2, 2, 'Selesai!');
    return {
      title: stripFileExtension(file.name) || 'Dokumen Word',
      format: 'doc',
      detectedKind,
      slides,
      detectedBibleRefs: refs,
      warnings,
      totalSourcePages: Math.max(1, slides.length),
    };
  }

  // RTF, HTML, Markdown, TXT
  options.onProgress?.(1, 2, 'Memproses dokumen teks menjadi slide...');
  const raw = await file.text();
  const normalizedText =
    format === 'rtf'
      ? extractTextFromRtf(raw)
      : format === 'html'
      ? stripHtmlToPlainText(raw)
      : raw;

  const blocks = parseTextDocumentToBlocks(normalizedText);
  const detectedKind = detectContentKind(normalizedText, format);
  const slides = paginateBlocksIntoSlides(blocks, {
    density,
    defaultSectionType:
      detectedKind === 'announcement' ? 'announcement' : detectedKind === 'song' ? 'verse' : 'sermon',
    prefixId: `txt-${Date.now().toString(36)}`,
  });
  const refs = Array.from(new Set(slides.map((s) => s.reference).filter((r): r is string => Boolean(r))));
  options.onProgress?.(2, 2, 'Selesai!');

  return {
    title: stripFileExtension(file.name) || 'Dokumen Slide',
    format,
    detectedKind,
    slides,
    detectedBibleRefs: refs,
    warnings: slides.length === 0 ? ['Dokumen teks tidak memiliki isi untuk dijadikan slide.'] : [],
    totalSourcePages: Math.max(1, slides.length),
  };
}

/**
 * Builds a complete PlaylistItem integrated with GENDEV WORSHIPME themes, typography,
 * visual presentation slide handling, and optional automatic Bible slide styling.
 */
export function buildPlaylistItemFromConvertedSlides(params: {
  title: string;
  format: SupportedDocumentFormat;
  contentKind: ImportedContentKind;
  slides: ConvertedSlideDraft[];
  theme?: WorshipTheme;
  applyBibleStyleToScriptureSlides?: boolean;
}): PlaylistItem {
  const includedSlides = params.slides.filter((s) => s.included);
  const theme = params.theme;

  const builtSlides: SlideContent[] = includedSlides.map((draft, idx) => {
    const isVisual = Boolean(draft.isVisualSlide && draft.backgroundUrl);
    const shouldBeScripture = Boolean(
      !isVisual && params.applyBibleStyleToScriptureSlides && draft.reference
    );
    const sectionType: SlideContent['sectionType'] = shouldBeScripture
      ? 'scripture'
      : params.contentKind === 'announcement'
      ? 'announcement'
      : params.contentKind === 'song'
      ? draft.sectionType || 'verse'
      : 'sermon';

    if (isVisual) {
      return {
        id: draft.id || `imp-v-${idx + 1}`,
        label: draft.label || `Slide ${idx + 1}`,
        sectionType,
        text: draft.text || '',
        lines: draft.lines || [],
        backgroundType: 'image',
        backgroundUrl: draft.backgroundUrl,
        operatorNotes: draft.operatorNotes,
        reference: draft.reference,
        isVisualSlide: true,
        imageFit: draft.imageFit || 'contain',
      };
    }

    return {
      id: draft.id || `imp-t-${idx + 1}`,
      label: draft.label || `Slide ${idx + 1}`,
      sectionType,
      text: draft.text,
      lines: draft.lines.length > 0 ? draft.lines : draft.text.split('\n').filter(Boolean),
      backgroundType: theme?.backgroundType,
      backgroundUrl:
        theme?.backgroundType === 'image' || theme?.backgroundType === 'video'
          ? theme.backgroundUrl
          : undefined,
      motionPreset: theme?.backgroundType === 'motion' ? theme.motionPreset : undefined,
      customMotionPalette: theme?.backgroundType === 'motion' ? theme.customMotionPalette : undefined,
      backgroundColor: theme?.backgroundType === 'color' ? theme.backgroundColor : undefined,
      operatorNotes: draft.operatorNotes,
      reference: draft.reference,
      bibleVersion: shouldBeScripture ? 'TB' : undefined,
    };
  });

  const firstVisual = builtSlides.find((s) => s.isVisualSlide && s.backgroundUrl);
  const hasOnlyVisuals = builtSlides.length > 0 && builtSlides.every((s) => s.isVisualSlide);
  const customTyp: Partial<TypographyConfig> | undefined = !hasOnlyVisuals && theme?.typography
    ? {
        ...theme.typography,
        displayMode: params.contentKind === 'song' ? theme.typography.displayMode : 'paragraph',
      }
    : undefined;

  return {
    id: `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type: params.contentKind,
    title: params.title.trim() || 'Presentasi Dokumen',
    subtitle: `Impor ${params.format.toUpperCase()} • ${builtSlides.length} slide`,
    rawLyrics:
      params.contentKind === 'song'
        ? builtSlides.map((s) => s.text).filter(Boolean).join('\n\n')
        : undefined,
    themeId: !hasOnlyVisuals ? theme?.id : undefined,
    backgroundType: hasOnlyVisuals ? 'image' : theme?.backgroundType || (firstVisual ? 'image' : 'motion'),
    backgroundUrl: hasOnlyVisuals
      ? firstVisual?.backgroundUrl
      : theme?.backgroundType === 'image' || theme?.backgroundType === 'video'
      ? theme.backgroundUrl
      : undefined,
    motionPreset: !hasOnlyVisuals && theme?.backgroundType === 'motion' ? theme.motionPreset : undefined,
    customMotionPalette:
      !hasOnlyVisuals && theme?.backgroundType === 'motion' ? theme.customMotionPalette : undefined,
    backgroundColor:
      !hasOnlyVisuals && theme?.backgroundType === 'color' ? theme.backgroundColor : undefined,
    customTypography: customTyp,
    slides: builtSlides,
  };
}
