// PDF Text Extractor - Page-by-page extraction with pdfjs-dist
// Extracts text from PDFs without loading entire document into memory

import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import type { ExtractedPage, PDFMetadata, ExtractionResult } from './types';

// Polyfill browser APIs for Node.js before loading pdfjs-dist
async function setupNodePolyfills() {
  if (typeof globalThis.DOMMatrix === 'undefined') {
    try {
      const canvas = await import('canvas');
      // @ts-expect-error - polyfilling global
      globalThis.DOMMatrix = canvas.DOMMatrix;
      // @ts-expect-error - polyfilling global
      globalThis.ImageData = canvas.ImageData;
      // @ts-expect-error - polyfilling global
      globalThis.Path2D = canvas.Path2D;
    } catch {
      // Canvas not available, text extraction should still work
    }
  }
}

// Dynamic import for pdfjs-dist legacy build (Node.js compatible)
let pdfjsLib: typeof import('pdfjs-dist/legacy/build/pdf.mjs');

async function getPdfJs() {
  if (!pdfjsLib) {
    await setupNodePolyfills();
    // Use legacy build for Node.js compatibility
    pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsLib;
}

export async function extractPDFMetadata(pdfPath: string): Promise<PDFMetadata> {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const doc = await pdfjs.getDocument({ data }).promise;

  try {
    const metadata = await doc.getMetadata();
    const info = metadata.info as Record<string, unknown>;

    return {
      title: info?.Title as string | undefined,
      author: info?.Author as string | undefined,
      subject: info?.Subject as string | undefined,
      creator: info?.Creator as string | undefined,
      producer: info?.Producer as string | undefined,
      creationDate: info?.CreationDate ? new Date(info.CreationDate as string) : undefined,
      modificationDate: info?.ModDate ? new Date(info.ModDate as string) : undefined,
    };
  } finally {
    doc.cleanup();
    doc.destroy();
  }
}

export async function extractPageText(pdfPath: string, pageNumber: number): Promise<ExtractedPage> {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const doc = await pdfjs.getDocument({ data }).promise;

  try {
    if (pageNumber < 1 || pageNumber > doc.numPages) {
      throw new Error(`Invalid page number: ${pageNumber}. PDF has ${doc.numPages} pages.`);
    }

    const page = await doc.getPage(pageNumber);
    const textContent = await page.getTextContent();

    // Combine text items with proper spacing
    const text = textContent.items
      .map((item) => {
        if ('str' in item) {
          return item.str;
        }
        return '';
      })
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;

    return {
      pageNumber,
      text,
      wordCount,
    };
  } finally {
    doc.cleanup();
    doc.destroy();
  }
}

export async function* extractPagesIterator(
  pdfPath: string,
  onProgress?: (current: number, total: number) => void
): AsyncGenerator<ExtractedPage> {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const doc = await pdfjs.getDocument({ data }).promise;

  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const textContent = await page.getTextContent();

      const text = textContent.items
        .map((item) => {
          if ('str' in item) {
            return item.str;
          }
          return '';
        })
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;

      if (onProgress) {
        onProgress(i, doc.numPages);
      }

      yield {
        pageNumber: i,
        text,
        wordCount,
      };
    }
  } finally {
    doc.cleanup();
    doc.destroy();
  }
}

export async function extractAllPages(
  pdfPath: string,
  onProgress?: (current: number, total: number) => void
): Promise<ExtractionResult> {
  const pdfjs = await getPdfJs();

  // Validate file exists
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found: ${pdfPath}`);
  }

  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const doc = await pdfjs.getDocument({ data }).promise;

  try {
    const pages: ExtractedPage[] = [];
    let totalWords = 0;

    // Extract metadata
    const metadataResult = await doc.getMetadata();
    const info = metadataResult.info as Record<string, unknown>;

    const metadata: PDFMetadata = {
      title: info?.Title as string | undefined,
      author: info?.Author as string | undefined,
      subject: info?.Subject as string | undefined,
      creator: info?.Creator as string | undefined,
      producer: info?.Producer as string | undefined,
      creationDate: info?.CreationDate ? new Date(info.CreationDate as string) : undefined,
      modificationDate: info?.ModDate ? new Date(info.ModDate as string) : undefined,
    };

    // Extract pages one by one
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const textContent = await page.getTextContent();

      const text = textContent.items
        .map((item) => {
          if ('str' in item) {
            return item.str;
          }
          return '';
        })
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;
      totalWords += wordCount;

      pages.push({
        pageNumber: i,
        text,
        wordCount,
      });

      if (onProgress) {
        onProgress(i, doc.numPages);
      }
    }

    return {
      pages,
      metadata,
      totalPages: doc.numPages,
      totalWords,
    };
  } finally {
    doc.cleanup();
    doc.destroy();
  }
}

export async function getPageCount(pdfPath: string): Promise<number> {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await fsPromises.readFile(pdfPath));
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    return doc.numPages;
  } finally {
    doc.cleanup();
    doc.destroy();
  }
}

export function getFileSize(pdfPath: string): number {
  const stats = fs.statSync(pdfPath);
  return stats.size;
}
