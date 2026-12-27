// Turns user files into { name, kind, pages[] }. Runs entirely in the browser.
const MAX_BYTES = 15 * 1024 * 1024;

export class IngestError extends Error {}

export async function readFile(file) {
  const name = file.name || 'Untitled';
  const ext = name.toLowerCase().split('.').pop();
  if (file.size > MAX_BYTES) throw new IngestError(`${name} is larger than 15 MB.`);
  if (ext === 'pdf' || file.type === 'application/pdf') return readPdf(file, name);
  if (['txt', 'md', 'markdown', 'text'].includes(ext) || file.type.startsWith('text/')) {
    const text = (await file.text()).replace(/\r\n?/g, '\n').trim();
    if (!text) throw new IngestError(`${name} is empty.`);
    if (/\u0000/.test(text)) throw new IngestError(`${name} doesn't look like a text file.`);
    return { name, kind: 'txt', pages: [text] };
  }
  throw new IngestError(`${name} isn't supported. Use a PDF with selectable text, or a .txt or .md file.`);
}

async function readPdf(file, name) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  } catch (err) {
    if (err?.name === 'PasswordException') throw new IngestError(`${name} is password-protected.`);
    throw new IngestError(`${name} couldn't be opened. It may be damaged.`);
  }
  if (doc.numPages > 400) throw new IngestError(`${name} has more than 400 pages.`);
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      text += item.str;
      text += item.hasEOL ? '\n' : (item.str.endsWith(' ') ? '' : ' ');
    }
    pages.push(text.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim());
  }
  if (!pages.join('').trim()) throw new IngestError(`${name} has no selectable text. It may be a scan; Source Review can't read images yet.`);
  return { name, kind: 'pdf', pages };
}

export const wordCount = (pages) => pages.join(' ').split(/\s+/).filter(Boolean).length;
export const charCount = (pages) => pages.reduce((n, p) => n + p.length, 0);
