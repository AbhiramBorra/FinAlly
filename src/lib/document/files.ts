import "server-only";

import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import readXlsxFile from "read-excel-file/node";

export const MAX_DOCUMENT_FILES = 6;
export const MAX_DOCUMENT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_TOTAL_BYTES = 15 * 1024 * 1024;
export const MAX_EXTRACTED_CHARACTERS = 20_000;

export type ExtractedDocument = {
  fileName: string;
  fileType: string;
  mimeType: string;
  size: number;
  text: string;
};

type SupportedFormat = {
  label: string;
  mimeTypes: readonly string[];
};

const FORMATS: Record<string, SupportedFormat> = {
  ".pdf": { label: "PDF", mimeTypes: ["application/pdf"] },
  ".docx": {
    label: "Word document",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/octet-stream",
    ],
  },
  ".xlsx": {
    label: "Excel workbook",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/octet-stream",
    ],
  },
  ".txt": { label: "Text file", mimeTypes: ["text/plain"] },
  ".md": { label: "Markdown file", mimeTypes: ["text/markdown", "text/plain"] },
  ".csv": { label: "CSV file", mimeTypes: ["text/csv", "text/plain"] },
  ".json": { label: "JSON file", mimeTypes: ["application/json", "text/plain"] },
  ".html": { label: "HTML file", mimeTypes: ["text/html", "text/plain"] },
  ".htm": { label: "HTML file", mimeTypes: ["text/html", "text/plain"] },
  ".xml": {
    label: "XML file",
    mimeTypes: ["application/xml", "text/xml", "text/plain"],
  },
  ".rtf": {
    label: "Rich Text document",
    mimeTypes: ["application/rtf", "text/rtf", "text/plain"],
  },
};

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".html",
  ".htm",
  ".xml",
  ".rtf",
]);

export const DOCUMENT_ACCEPT = Object.entries(FORMATS)
  .flatMap(([extension, format]) => [extension, ...format.mimeTypes])
  .filter((value, index, all) => all.indexOf(value) === index)
  .join(",");

export class DocumentFileError extends Error {
  readonly status: number;

  constructor(message: string, status = 422) {
    super(message);
    this.name = "DocumentFileError";
    this.status = status;
  }
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
}

function normalizeText(value: string): string {
  return value
    .replace(/\0/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\t ]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim()
    .slice(0, MAX_EXTRACTED_CHARACTERS);
}

function decodeHtmlEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"',
  };
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#")) {
      const hex = entity[1]?.toLowerCase() === "x";
      const codePoint = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

function extractMarkupText(value: string): string {
  return decodeHtmlEntities(
    value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, "\n"),
  );
}

function extractRtfText(value: string): string {
  return value
    .replace(/\\'[0-9a-f]{2}/gi, (match) =>
      String.fromCharCode(Number.parseInt(match.slice(2), 16)),
    )
    .replace(/\\par[d]?\b/g, "\n")
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "");
}

function ensureMagicBytes(extension: string, buffer: Buffer): void {
  if (extension === ".pdf" && buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new DocumentFileError("That .pdf file does not appear to be a valid PDF.");
  }
  if (
    (extension === ".docx" || extension === ".xlsx") &&
    buffer.subarray(0, 2).toString("ascii") !== "PK"
  ) {
    throw new DocumentFileError(
      `That ${extension} file does not appear to be a valid ${FORMATS[extension].label}.`,
    );
  }
}

async function extractPdf(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}

async function extractSpreadsheet(buffer: Buffer): Promise<string> {
  const sheets = await readXlsxFile(buffer);
  return sheets
    .slice(0, 20)
    .map(({ sheet, data }) => {
      const rows = data.slice(0, 500).map((row) =>
        row
          .slice(0, 50)
          .map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "")))
          .join(" | "),
      );
      return [`Sheet: ${sheet}`, ...rows].join("\n");
    })
    .join("\n\n");
}

export function validateDocumentFiles(files: File[]): void {
  if (files.length === 0) {
    throw new DocumentFileError("Attach at least one document.");
  }
  if (files.length > MAX_DOCUMENT_FILES) {
    throw new DocumentFileError(`Attach no more than ${MAX_DOCUMENT_FILES} files at a time.`);
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > MAX_DOCUMENT_TOTAL_BYTES) {
    throw new DocumentFileError("Those files are too large together. Keep the total under 15 MB.");
  }

  for (const file of files) {
    const extension = extensionOf(file.name);
    const format = FORMATS[extension];
    if (!format) {
      throw new DocumentFileError(
        `${file.name} is not supported. Use PDF, DOCX, XLSX, TXT, Markdown, CSV, JSON, HTML, XML, or RTF.`,
      );
    }
    if (file.size === 0) {
      throw new DocumentFileError(`${file.name} is empty.`);
    }
    if (file.size > MAX_DOCUMENT_FILE_BYTES) {
      throw new DocumentFileError(`${file.name} is over the 5 MB per-file limit.`);
    }
    if (file.type && !format.mimeTypes.includes(file.type)) {
      throw new DocumentFileError(`${file.name} has a file type that does not match its extension.`);
    }
  }
}

export async function extractDocument(file: File): Promise<ExtractedDocument> {
  const extension = extensionOf(file.name);
  const format = FORMATS[extension];
  if (!format) {
    throw new DocumentFileError(`${file.name} is not a supported document type.`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  ensureMagicBytes(extension, buffer);

  try {
    let text: string;
    if (extension === ".pdf") {
      text = await extractPdf(buffer);
    } else if (extension === ".docx") {
      text = (await mammoth.extractRawText({ buffer })).value;
    } else if (extension === ".xlsx") {
      text = await extractSpreadsheet(buffer);
    } else if (TEXT_EXTENSIONS.has(extension)) {
      const decoded = buffer.toString("utf8");
      if (extension === ".html" || extension === ".htm" || extension === ".xml") {
        text = extractMarkupText(decoded);
      } else if (extension === ".rtf") {
        text = extractRtfText(decoded);
      } else {
        text = decoded;
      }
    } else {
      throw new DocumentFileError(`${file.name} is not a supported document type.`);
    }

    const normalized = normalizeText(text);
    if (normalized.length < 20) {
      const scannedHint = extension === ".pdf" ? " It may be a scanned image without selectable text." : "";
      throw new DocumentFileError(
        `I couldn't find enough readable text in ${file.name}.${scannedHint}`,
      );
    }

    return {
      fileName: file.name.slice(0, 180),
      fileType: format.label,
      mimeType: file.type || format.mimeTypes[0],
      size: file.size,
      text: normalized,
    };
  } catch (error) {
    if (error instanceof DocumentFileError) throw error;
    console.warn(`[document.extract] ${file.name}`, error);
    throw new DocumentFileError(`I couldn't read ${file.name}. It may be damaged or password-protected.`);
  }
}
