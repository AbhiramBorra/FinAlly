import { analyzeDocumentSet } from "@/lib/ai/document";
import { ensureUser } from "@/lib/db/repo";
import {
  DocumentFileError,
  extractDocument,
  validateDocumentFiles,
  type ExtractedDocument,
} from "@/lib/document/files";
import { jsonError, requestLocale, safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function pastedDocument(text: string): ExtractedDocument {
  const trimmed = text.trim();
  if (trimmed.length < 20) {
    throw new DocumentFileError(
      "Paste a little more of the document so I can tell what it is.",
    );
  }
  if (trimmed.length > 20_000) {
    throw new DocumentFileError("That pasted document is too long. Keep it under 20,000 characters.");
  }
  return {
    fileName: "Pasted document",
    fileType: "Pasted text",
    mimeType: "text/plain",
    size: new TextEncoder().encode(trimmed).byteLength,
    text: trimmed,
  };
}

async function documentsFromRequest(req: Request): Promise<ExtractedDocument[]> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
    const pastedText = form.get("text");
    if (files.length > 0) {
      validateDocumentFiles(files);
      return Promise.all(files.map(extractDocument));
    }
    if (typeof pastedText === "string") return [pastedDocument(pastedText)];
    throw new DocumentFileError("Attach at least one document.");
  }

  if (contentType.includes("application/json")) {
    const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
    if (typeof body?.text === "string") return [pastedDocument(body.text)];
  }

  throw new DocumentFileError(
    "Attach a supported document or paste its text before asking for an explanation.",
  );
}

export async function POST(req: Request) {
  try {
    const inputs = await documentsFromRequest(req);
    return safeHandler(async () => {
      const id = userIdFrom(req);
      const user = ensureUser(id);
      const locale = requestLocale(req, user.profile.preferredLanguage);
      // File contents are analyzed in memory and are never written to the database.
      const result = await analyzeDocumentSet(inputs, locale, user.profile);
      return {
        ...result,
        // Keep the original single-document response shape for older clients.
        analysis: result.documents.length === 1 ? result.documents[0] : undefined,
      };
    }, "document.analyze");
  } catch (error) {
    if (error instanceof DocumentFileError) {
      return jsonError(error.message, error.status);
    }
    console.error("[document.upload]", error);
    return jsonError("I couldn't read those files. Please check them and try again.", 422);
  }
}
