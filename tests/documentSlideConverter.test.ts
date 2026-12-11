import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  buildPlaylistItemFromConvertedSlides,
  detectBibleReferenceInText,
  detectContentKind,
  detectDocumentFormat,
  extractTextFromRtf,
  naturalSortFiles,
  paginateBlocksIntoSlides,
  parseDocxArrayBuffer,
  parseOpenDocumentArrayBuffer,
  parsePptxArrayBuffer,
  parseTextDocumentToBlocks,
  stripHtmlToPlainText,
} from '@/src/utils/documentSlideConverter';
import { BUILT_IN_WORSHIP_THEMES } from '@/src/utils/worshipThemes';

async function buildSamplePptxBuffer(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
       <p:sldIdLst>
         <p:sldId id="256" r:id="rId2"/>
         <p:sldId id="257" r:id="rId1"/>
       </p:sldIdLst>
     </p:presentation>`
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
     <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
       <Relationship Id="rId1" Target="slides/slide2.xml"/>
       <Relationship Id="rId2" Target="slides/slide1.xml"/>
     </Relationships>`
  );
  zip.file(
    'ppt/slides/slide1.xml',
    `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
       <a:p><a:r><a:t>Khotbah Minggu: Kasih yang Mengubahkan</a:t></a:r></a:p>
       <a:p><a:r><a:t>Bacaan: Yohanes 3:16</a:t></a:r></a:p>
     </p:sld>`
  );
  zip.file(
    'ppt/slides/_rels/slide1.xml.rels',
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
       <Relationship Id="rIdNote1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>
     </Relationships>`
  );
  zip.file(
    'ppt/notesSlides/notesSlide1.xml',
    `<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
       <a:p><a:r><a:t>Tekankan kasih karunia kepada jemaat</a:t></a:r></a:p>
     </p:notes>`
  );
  zip.file(
    'ppt/slides/slide2.xml',
    `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
       <a:p><a:r><a:t>Poin 1: Hidup dalam Terang</a:t></a:r></a:p>
       <a:p><a:r><a:t>Berjalan dalam kebenaran setiap hari</a:t></a:r></a:p>
     </p:sld>`
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

async function buildSampleDocxBuffer(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
       <w:body>
         <w:p>
           <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
           <w:r><w:t>Pengharapan di Tengah Badai</w:t></w:r>
         </w:p>
         <w:p>
           <w:r><w:t>Mazmur 23:1-4 mengingatkan kita bahwa Tuhan adalah Gembala yang baik.</w:t></w:r>
         </w:p>
         <w:p>
           <w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr>
           <w:r><w:t>Tetap berdoa dalam segala keadaan</w:t></w:r>
         </w:p>
         <w:p>
           <w:r><w:br w:type="page"/></w:r>
         </w:p>
         <w:p>
           <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
           <w:r><w:t>Kesimpulan &amp; Aplikasi</w:t></w:r>
         </w:p>
         <w:p>
           <w:r><w:t>Percaya penuh pada penyertaan Tuhan hari ini.</w:t></w:r>
         </w:p>
       </w:body>
     </w:document>`
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

async function buildSampleOdpBuffer(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    'content.xml',
    `<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
       <office:body><office:presentation>
         <draw:page draw:name="page1">
           <text:p>Warta Jemaat Minggu Ini</text:p>
           <text:p>Ibadah Pemuda Sabtu 18:00 WIB</text:p>
         </draw:page>
         <draw:page draw:name="page2">
           <text:p>Ayat Hafalan: Roma 8:28</text:p>
         </draw:page>
       </office:presentation></office:body>
     </office:document-content>`
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

describe('Smart Document-to-Slide Converter', () => {
  it('detects all supported formats and natural-sorts slide image filenames', () => {
    expect(detectDocumentFormat([{ name: 'khotbah.pdf' }])).toBe('pdf');
    expect(detectDocumentFormat([{ name: 'materi.PPTX' }])).toBe('pptx');
    expect(detectDocumentFormat([{ name: 'ringkasan.docx' }])).toBe('docx');
    expect(detectDocumentFormat([{ name: 'lama.doc' }])).toBe('doc');
    expect(detectDocumentFormat([{ name: 'naskah.rtf' }])).toBe('rtf');
    expect(detectDocumentFormat([{ name: 'libre.odp' }])).toBe('odp');
    expect(detectDocumentFormat([{ name: 'catatan.md' }])).toBe('markdown');
    expect(
      detectDocumentFormat([{ name: 'slide2.png' }, { name: 'slide10.png' }, { name: 'slide1.png' }])
    ).toBe('images');

    const sorted = naturalSortFiles([
      { name: 'Slide 10.jpg' },
      { name: 'Slide 2.jpg' },
      { name: 'Slide 1.jpg' },
    ]);
    expect(sorted.map((f) => f.name)).toEqual(['Slide 1.jpg', 'Slide 2.jpg', 'Slide 10.jpg']);
  });

  it('parses PPTX in exact presentation order, extracts speaker notes, and detects Bible references', async () => {
    const buf = await buildSamplePptxBuffer();
    const res = await parsePptxArrayBuffer(buf, 'Khotbah_Minggu.pptx', { persistImages: false });

    expect(res.format).toBe('pptx');
    expect(res.title).toBe('Khotbah Minggu');
    expect(res.slides).toHaveLength(2);
    // Presentation order puts rId2 (slide1) before rId1 (slide2)
    expect(res.slides[0].text).toContain('Kasih yang Mengubahkan');
    expect(res.slides[0].operatorNotes).toContain('Tekankan kasih karunia');
    expect(res.slides[0].reference).toBe('Yohanes 3:16');
    expect(res.detectedBibleRefs).toContain('Yohanes 3:16');
    expect(res.slides[1].text).toContain('Poin 1: Hidup dalam Terang');
  });

  it('parses DOCX headings, bullet lists, page breaks, and XML entities cleanly', async () => {
    const buf = await buildSampleDocxBuffer();
    const res = await parseDocxArrayBuffer(buf, 'Sermon_Outline.docx', 'balanced');

    expect(res.format).toBe('docx');
    expect(res.slides.length).toBeGreaterThanOrEqual(3);
    expect(res.slides[0].text).toBe('Pengharapan di Tengah Badai');
    expect(res.detectedBibleRefs).toContain('Mazmur 23:1-4');
    const allText = res.slides.map((s) => s.text).join('\n');
    expect(allText).toContain('• Tetap berdoa dalam segala keadaan');
    expect(allText).toContain('Kesimpulan & Aplikasi');
  });

  it('parses ODP slides, RTF, HTML, and Markdown cleanly into paginated slides', async () => {
    const odpBuf = await buildSampleOdpBuffer();
    const odpRes = await parseOpenDocumentArrayBuffer(odpBuf, 'Warta.odp', 'odp');
    expect(odpRes.slides).toHaveLength(2);
    expect(odpRes.detectedBibleRefs).toContain('Roma 8:28');

    const rtfText = extractTextFromRtf('{\\rtf1{\\fonttbl{\\f0 Arial;}}Judul Khotbah\\par Isi paragraf pertama.}');
    expect(rtfText).toContain('Judul Khotbah');
    expect(rtfText).toContain('Isi paragraf pertama.');

    const htmlText = stripHtmlToPlainText('<h1>Tema Ibadah</h1><p>Tuhan menyertai kita.</p><hr/><ul><li>Poin A</li></ul>');
    const blocks = parseTextDocumentToBlocks(htmlText);
    const slides = paginateBlocksIntoSlides(blocks, { density: 'compact' });
    expect(slides.length).toBeGreaterThanOrEqual(2);
    expect(detectBibleReferenceInText('Bacaan kita hari ini adalah 1 Korintus 13:4-7.')).toBe('1 Korintus 13:4-7');
    expect(detectContentKind('[Bait 1]\nTuhan baik\n[Reff]\nHaleluya', 'text')).toBe('song');
  });

  it('builds a PlaylistItem respecting selected WorshipTheme, scripture styling, and visual slides', async () => {
    const buf = await buildSamplePptxBuffer();
    const res = await parsePptxArrayBuffer(buf, 'Khotbah.pptx', { persistImages: false });
    const chosenTheme = BUILT_IN_WORSHIP_THEMES[0];

    const playlistItem = buildPlaylistItemFromConvertedSlides({
      title: 'Khotbah Minggu',
      format: 'pptx',
      contentKind: 'sermon',
      slides: [
        ...res.slides,
        {
          id: 'vis-1',
          label: 'Grafik Visual',
          text: '',
          lines: [],
          sectionType: 'sermon',
          isVisualSlide: true,
          imageFit: 'contain',
          backgroundType: 'image',
          backgroundUrl: 'idb://test-slide-3',
          included: true,
        },
      ],
      theme: chosenTheme,
      applyBibleStyleToScriptureSlides: true,
    });

    expect(playlistItem.type).toBe('sermon');
    expect(playlistItem.slides).toHaveLength(3);
    // Slide 0 had Yohanes 3:16 -> promoted to scripture sectionType
    expect(playlistItem.slides[0].sectionType).toBe('scripture');
    expect(playlistItem.slides[0].reference).toBe('Yohanes 3:16');
    // Slide 1 gets chosen WorshipTheme motion preset
    expect(playlistItem.slides[1].motionPreset).toBe(chosenTheme.motionPreset);
    // Slide 2 stays pure visual uncropped slide
    expect(playlistItem.slides[2].isVisualSlide).toBe(true);
    expect(playlistItem.slides[2].imageFit).toBe('contain');
    expect(playlistItem.slides[2].backgroundUrl).toBe('idb://test-slide-3');
  });
});
