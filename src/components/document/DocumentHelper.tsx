"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FileText, X } from "lucide-react";
import type { Source } from "@/lib/types";
import { api } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { Overlay } from "@/components/ui/Overlay";
import { Sources } from "@/components/Sources";
import { SAMPLE_DOCUMENT } from "@/lib/demo";

const MAX_FILES = 6;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".xlsx",
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".html",
  ".htm",
  ".xml",
  ".rtf",
];
const ACCEPT = SUPPORTED_EXTENSIONS.join(",");

type Analysis = {
  fileName: string;
  fileType: string;
  mimeType: string;
  size: number;
  documentType: string;
  confidence: number;
  whatItIs: string;
  whatItMayBeUsedFor: string[];
  situationRelevance: string[];
  relevantToYou: string[];
  nonSensitiveFields: Array<{ label: string; value: string }>;
  caution: string;
  sources: Source[];
  engine: "featherless" | "local";
  redactionHits: number;
};

type Relationship = {
  kind: "related" | "mixed" | "unrelated";
  summary: string;
  connections: Array<{ documentNames: string[]; explanation: string }>;
};

type DocumentResponse = {
  documents: Analysis[];
  relationship: Relationship | null;
};

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function ResultCard({ analysis }: { analysis: Analysis }) {
  const { t } = useI18n();
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-[0.78rem] font-medium">{analysis.fileName}</p>
          <p className="muted-2 mt-0.5 text-[0.7rem]">
            {analysis.fileType} · {formatBytes(analysis.size)}
          </p>
        </div>
        <FileText aria-hidden className="muted-2 h-5 w-5 shrink-0" />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone={analysis.engine === "featherless" ? "accent" : "neutral"}>
          {analysis.engine === "featherless"
            ? t("common.poweredByFeatherless")
            : t("common.offlineEngine")}
        </Badge>
        <Badge tone={analysis.confidence >= 0.6 ? "accent" : "amber"}>
          {t("doc.confidence", { value: Math.round(analysis.confidence * 100) })}
        </Badge>
        {analysis.redactionHits > 0 && (
          <Badge tone="rose">
            {t("doc.redacted", { count: analysis.redactionHits })}
          </Badge>
        )}
      </div>

      <h3 className="font-display text-[1.2rem]">{analysis.documentType}</h3>
      <p className="muted mt-2 text-[0.9rem] leading-relaxed">{analysis.whatItIs}</p>

      {analysis.situationRelevance.length > 0 && (
        <section className="mt-4 rounded-xl bg-[var(--color-bg-success-soft)] px-4 py-3">
          <p className="mb-1.5 text-[0.7rem] font-medium tracking-wide uppercase">
            {t("doc.yourSituation")}
          </p>
          {analysis.situationRelevance.map((item, index) => (
            <p key={index} className="text-[0.84rem] leading-relaxed">
              {item}
            </p>
          ))}
        </section>
      )}

      {analysis.whatItMayBeUsedFor.length > 0 && (
        <section>
          <p className="muted-2 mt-4 mb-1.5 text-[0.7rem] font-medium tracking-wide uppercase">
            {t("doc.generalUses")}
          </p>
          <ul className="grid gap-1">
            {analysis.whatItMayBeUsedFor.map((use, index) => (
              <li key={index} className="flex gap-2 text-[0.86rem] leading-relaxed">
                <span aria-hidden className="muted-2">
                  —
                </span>
                <span>{use}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {analysis.nonSensitiveFields.length > 0 && (
        <dl className="surface-quiet mt-4 grid gap-1.5 rounded-xl px-4 py-3">
          {analysis.nonSensitiveFields.map((field, index) => (
            <div key={index} className="flex justify-between gap-4 text-[0.82rem]">
              <dt className="muted-2">{field.label}</dt>
              <dd className="text-end">{field.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {analysis.relevantToYou.length > 0 && (
        <section>
          <p className="muted-2 mt-4 mb-1.5 text-[0.7rem] font-medium tracking-wide uppercase">
            {t("doc.officialGuidance")}
          </p>
          <ul className="grid gap-1.5">
            {analysis.relevantToYou.map((guidance, index) => (
              <li key={index} className="muted text-[0.84rem] leading-relaxed">
                {guidance}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-4 rounded-xl bg-black/[0.035] px-4 py-3 text-[0.78rem] leading-relaxed dark:bg-white/[0.05]">
        {analysis.caution}
      </p>
      <Sources sources={analysis.sources} />
    </Card>
  );
}

export function DocumentHelper({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [result, setResult] = useState<DocumentResponse | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFiles = (incoming: File[]) => {
    setError(null);
    const unsupported = incoming.find(
      (file) => !SUPPORTED_EXTENSIONS.includes(extensionOf(file.name)),
    );
    if (unsupported) {
      setError(t("doc.unsupported", { name: unsupported.name }));
      return;
    }
    const oversized = incoming.find((file) => file.size > MAX_FILE_BYTES);
    if (oversized) {
      setError(t("doc.tooLarge", { name: oversized.name }));
      return;
    }

    setFiles((current) => {
      const next = [...current];
      for (const file of incoming) {
        const duplicate = next.some(
          (item) =>
            item.name === file.name &&
            item.size === file.size &&
            item.lastModified === file.lastModified,
        );
        if (!duplicate) next.push(file);
      }
      if (next.length > MAX_FILES) {
        setError(t("doc.fileLimit", { count: MAX_FILES }));
        return current;
      }
      return next;
    });
    setText("");
    setResult(null);
  };

  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  };

  const removeFile = (index: number) => {
    setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setResult(null);
  };

  const useSample = () => {
    setFiles([]);
    setText(SAMPLE_DOCUMENT);
    setResult(null);
    setError(null);
  };

  const analyze = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      if (files.length > 0) {
        const form = new FormData();
        files.forEach((file) => form.append("files", file));
        setResult(
          await api<DocumentResponse>("/api/document", {
            method: "POST",
            body: form,
          }),
        );
      } else {
        setResult(
          await api<DocumentResponse>("/api/document", {
            method: "POST",
            body: JSON.stringify({ text }),
          }),
        );
      }
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const canAnalyze = files.length > 0 || text.trim().length >= 20;
  const relationship =
    result?.relationship?.kind !== "unrelated" && result?.relationship?.connections.length
      ? result.relationship
      : null;

  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={t("doc.title")}
      subtitle={t("doc.uploadSubtitle")}
      side="center"
      width="max-w-4xl"
    >
      <div className="px-6 py-6">
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-[var(--color-amber-soft)] px-4 py-3 text-[0.8rem] leading-relaxed text-[var(--color-amber)] dark:bg-[#b06b1f]/15 dark:text-[#e0ac6b]">
          <span aria-hidden>⚠️</span>
          <span>{t("doc.uploadWarning")}</span>
        </p>

        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
          }}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`cursor-pointer rounded-2xl border border-dashed px-6 py-8 text-center transition-colors ${
            dragging
              ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
              : "border-[var(--border)] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
          }`}
        >
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            multiple
            accept={ACCEPT}
            onChange={onFileInput}
          />
          <FileText aria-hidden className="muted-2 mx-auto mb-3 h-7 w-7" />
          <p className="font-medium">{t("doc.dropTitle")}</p>
          <p className="muted-2 mx-auto mt-1 max-w-xl text-[0.78rem] leading-relaxed">
            {t("doc.dropHint")}
          </p>
        </div>

        {files.length > 0 && (
          <section className="mt-4">
            <p className="muted-2 mb-2 text-[0.7rem] font-medium tracking-wide uppercase">
              {t("doc.selectedCount", { count: files.length })}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {files.map((file, index) => (
                <div
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                  className="surface-quiet flex min-w-0 items-center gap-3 rounded-xl px-3 py-2.5"
                >
                  <FileText aria-hidden className="muted-2 h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.78rem] font-medium">{file.name}</p>
                    <p className="muted-2 text-[0.67rem]">{formatBytes(file.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      removeFile(index);
                    }}
                    className="muted-2 rounded-md p-1 transition-colors hover:bg-black/5 hover:text-[var(--fg)] dark:hover:bg-white/10"
                    aria-label={t("doc.removeFile", { name: file.name })}
                  >
                    <X aria-hidden className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <details className="mt-4" open={files.length === 0}>
          <summary className="muted-2 cursor-pointer text-[0.8rem] underline decoration-dotted underline-offset-4">
            {t("doc.orPaste")}
          </summary>
          <textarea
            className="field mt-3 resize-none font-mono text-[0.82rem] leading-relaxed"
            rows={6}
            value={text}
            disabled={files.length > 0}
            placeholder={t("doc.placeholder")}
            onChange={(event) => {
              setText(event.target.value);
              setResult(null);
            }}
          />
          <button
            type="button"
            onClick={useSample}
            className="muted-2 mt-2 text-[0.8rem] underline decoration-dotted underline-offset-4 transition-colors hover:text-[var(--fg)]"
          >
            {t("doc.sample")}
          </button>
        </details>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={analyze} loading={loading} disabled={!canAnalyze}>
            {loading ? t("doc.analyzing") : t("doc.analyze")}
          </Button>
          <span className="muted-2 text-[0.72rem]">{t("doc.noStorage")}</span>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-[var(--color-rose-soft)] px-4 py-3 text-[0.85rem] text-[var(--color-rose)] dark:bg-[#9b3d3d]/20 dark:text-[#e29a9a]"
          >
            {error}
          </p>
        )}

        {relationship && (
          <Card className="mt-6 border-[var(--color-accent)] p-5">
            <Badge tone="accent">{t("doc.relationshipTitle")}</Badge>
            <p className="mt-3 text-[0.9rem] leading-relaxed">{relationship.summary}</p>
            <div className="mt-3 grid gap-3">
              {relationship.connections.map((connection, index) => (
                <div key={index} className="surface-quiet rounded-xl px-4 py-3">
                  <p className="text-[0.72rem] font-medium">
                    {connection.documentNames.join(" + ")}
                  </p>
                  <p className="muted mt-1 text-[0.82rem] leading-relaxed">
                    {connection.explanation}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {result && (
          <div className="mt-6 grid gap-4">
            {result.documents.map((analysis, index) => (
              <ResultCard key={`${analysis.fileName}-${index}`} analysis={analysis} />
            ))}
          </div>
        )}
      </div>
    </Overlay>
  );
}
