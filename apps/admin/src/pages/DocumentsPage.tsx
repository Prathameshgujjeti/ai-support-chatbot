import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FileUp, Globe, RefreshCw, Trash2, Type, UploadCloud } from "lucide-react";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  PageHeader,
  Spinner,
} from "../components/ui";
import { api } from "../lib/api";
import { errorMessage, timeAgo } from "../lib/format";
import type { DocumentStatus, KnowledgeDocument } from "../lib/types";

type Tab = "upload" | "text" | "url";

const statusBadge: Record<DocumentStatus, { tone: "green" | "amber" | "red" | "slate"; label: string }> = {
  READY: { tone: "green", label: "Ready" },
  PROCESSING: { tone: "amber", label: "Processing" },
  PENDING: { tone: "slate", label: "Queued" },
  FAILED: { tone: "red", label: "Failed" },
};

const sourceIcon = { PDF: FileText, TEXT: Type, URL: Globe };

function AddDocument() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("upload");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const add = useMutation({
    mutationFn: (request: { path: string; body: Record<string, unknown> | FormData }) =>
      api<{ document: KnowledgeDocument }>(request.path, { method: "POST", body: request.body }),
    onSuccess: () => {
      setTitle("");
      setText("");
      setUrl("");
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  function uploadFile(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    add.mutate({ path: "/api/documents/upload", body: form });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    uploadFile(event.dataTransfer.files[0]);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (tab === "text") add.mutate({ path: "/api/documents/text", body: { title, text } });
    if (tab === "url") add.mutate({ path: "/api/documents/url", body: { url } });
  }

  const tabs: { id: Tab; label: string; icon: typeof FileUp }[] = [
    { id: "upload", label: "Upload file", icon: FileUp },
    { id: "text", label: "Paste text", icon: Type },
    { id: "url", label: "Import web page", icon: Globe },
  ];

  return (
    <Card className="mb-6">
      <div className="flex gap-1 border-b border-slate-200 px-4 pt-3" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              add.reset();
            }}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${
              tab === t.id
                ? "border-brand-600 text-brand-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <t.icon className="size-4" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-4 p-5">
        {tab === "upload" && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
              dragging ? "border-brand-500 bg-brand-50" : "border-slate-300"
            }`}
          >
            <UploadCloud className="size-8 text-slate-400" aria-hidden />
            <p className="mt-3 text-sm font-medium">Drag a file here, or</p>
            <Button
              variant="secondary"
              className="mt-3"
              loading={add.isPending}
              onClick={() => fileInput.current?.click()}
            >
              Choose file
            </Button>
            <p className="mt-3 text-xs text-slate-500">PDF, .txt or .md, up to 10 MB</p>
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                uploadFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        )}

        {tab === "text" && (
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Title">
              <input
                className={inputClass}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Shipping policy"
              />
            </Field>
            <Field label="Text" hint="FAQs, policies, product details: anything customers ask about.">
              <textarea
                className={`${inputClass} min-h-40`}
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <Button type="submit" loading={add.isPending}>
              Add document
            </Button>
          </form>
        )}

        {tab === "url" && (
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Page URL" hint="A public page, like your FAQ or help center article.">
              <input
                className={inputClass}
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://yourbusiness.com/faq"
              />
            </Field>
            <Button type="submit" loading={add.isPending}>
              Import page
            </Button>
          </form>
        )}

        {add.isError && <ErrorBanner message={errorMessage(add.error)} />}
        {add.isSuccess && (
          <p className="text-sm text-emerald-700">
            Added “{add.data.document.title}”. It's being processed now.
          </p>
        )}
      </div>
    </Card>
  );
}

export function DocumentsPage() {
  const queryClient = useQueryClient();
  const documents = useQuery({
    queryKey: ["documents"],
    queryFn: () => api<{ documents: KnowledgeDocument[] }>("/api/documents").then((r) => r.documents),
    // Poll while anything is still being processed.
    refetchInterval: (query) =>
      query.state.data?.some((d) => d.status === "PENDING" || d.status === "PROCESSING") ? 1500 : false,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["documents"] });
    void queryClient.invalidateQueries({ queryKey: ["stats"] });
  };
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/documents/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const reprocess = useMutation({
    mutationFn: (id: string) => api(`/api/documents/${id}/reprocess`, { method: "POST" }),
    onSuccess: refresh,
  });

  return (
    <>
      <PageHeader
        title="Documents"
        description="Everything your bot knows. It answers only from these documents."
      />
      <AddDocument />

      <Card>
        {documents.isPending && <Spinner />}
        {documents.isError && (
          <div className="p-4">
            <ErrorBanner message={errorMessage(documents.error)} />
          </div>
        )}
        {documents.data?.length === 0 && (
          <EmptyState icon={<FileText className="size-6" aria-hidden />} title="No documents yet">
            Add your FAQ, policies or product info above. Your bot can answer as soon as one is ready.
          </EmptyState>
        )}
        {!!documents.data?.length && (
          <ul className="divide-y divide-slate-100">
            {documents.data.map((doc) => {
              const Icon = sourceIcon[doc.source];
              const badge = statusBadge[doc.status];
              return (
                <li key={doc.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <div className="rounded-lg bg-slate-100 p-2 text-slate-500">
                    <Icon className="size-5" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{doc.title}</div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                      {doc.sourceUrl ?? doc.source} · added {timeAgo(doc.createdAt)}
                      {doc.status === "READY" &&
                        ` · ${doc.chunkCount} section${doc.chunkCount === 1 ? "" : "s"}`}
                    </div>
                    {doc.error && <div className="mt-1 text-xs text-red-600">{doc.error}</div>}
                  </div>
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      className="px-2"
                      title="Process again"
                      aria-label={`Process ${doc.title} again`}
                      onClick={() => reprocess.mutate(doc.id)}
                      disabled={doc.status === "PROCESSING" || doc.status === "PENDING"}
                    >
                      <RefreshCw className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      className="px-2 hover:text-red-600"
                      title="Delete"
                      aria-label={`Delete ${doc.title}`}
                      onClick={() => {
                        if (confirm(`Delete “${doc.title}”? The bot will no longer use it.`))
                          remove.mutate(doc.id);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
