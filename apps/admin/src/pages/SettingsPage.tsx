import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, ErrorBanner, Field, inputClass, PageHeader, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { errorMessage } from "../lib/format";
import type { Workspace } from "../lib/types";

function CopyBlock({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <Button
          variant="ghost"
          className="px-2 py-1 text-xs"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              // Clipboard blocked; the text can still be selected manually.
            }
          }}
        >
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 text-xs leading-relaxed text-slate-100">
        <code>{value}</code>
      </pre>
    </div>
  );
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: () => api<{ workspace: Workspace }>("/api/admin/workspace").then((r) => r.workspace),
  });

  const [form, setForm] = useState({ name: "", handoffEmail: "", welcomeMessage: "" });
  useEffect(() => {
    if (workspace.data) {
      setForm({
        name: workspace.data.name,
        handoffEmail: workspace.data.handoffEmail ?? "",
        welcomeMessage: workspace.data.welcomeMessage ?? "",
      });
    }
  }, [workspace.data]);

  const save = useMutation({
    mutationFn: () => api<{ workspace: Workspace }>("/api/admin/workspace", { method: "PATCH", body: form }),
    onSuccess: ({ workspace: updated }) => {
      queryClient.setQueryData(["workspace"], updated);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });

  if (workspace.isPending) return <Spinner />;
  if (workspace.isError) return <ErrorBanner message={errorMessage(workspace.error)} />;

  const apiBase = (import.meta.env.VITE_API_URL as string | undefined) || window.location.origin;
  const snippet = `<script\n  src="${apiBase}/widget.js"\n  data-key="${workspace.data.widgetKey}"\n  data-api="${apiBase}"\n  defer\n></script>`;
  const curl = `curl -X POST ${apiBase}/api/widget/chat \\\n  -H "Content-Type: application/json" \\\n  -H "X-Widget-Key: ${workspace.data.widgetKey}" \\\n  -d '{"visitorId":"test-visitor-1","message":"Hello!"}'`;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <>
      <PageHeader
        title="Settings & embed"
        description="Your business details and how to add the chat to your website."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-semibold">Business settings</h2>
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <Field label="Business name" hint="Shown in the chat widget header.">
              <input
                className={inputClass}
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Welcome message" hint="The first thing visitors see when they open the chat.">
              <textarea
                className={`${inputClass} min-h-20`}
                required
                maxLength={300}
                value={form.welcomeMessage}
                onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
              />
            </Field>
            <Field label="Handoff email" hint="Where we email you when a visitor needs a human.">
              <input
                className={inputClass}
                type="email"
                value={form.handoffEmail}
                onChange={(e) => setForm({ ...form, handoffEmail: e.target.value })}
                placeholder="support@yourbusiness.com"
              />
            </Field>
            {save.isError && <ErrorBanner message={errorMessage(save.error)} />}
            <div className="flex items-center gap-3">
              <Button type="submit" loading={save.isPending}>
                Save changes
              </Button>
              {save.isSuccess && <span className="text-sm text-emerald-700">Saved</span>}
            </div>
          </form>
        </Card>

        <Card className="space-y-5 p-6">
          <div>
            <h2 className="font-semibold">Add the chat to your website</h2>
            <p className="mt-1 text-sm text-slate-500">
              Paste this just before the closing <code>&lt;/body&gt;</code> tag on every page where you want
              the chat.
            </p>
          </div>
          <CopyBlock label="Embed code" value={snippet} />
          <CopyBlock label="Widget key" value={workspace.data.widgetKey} />
          <CopyBlock label="Test from the command line" value={curl} />
        </Card>
      </div>
    </>
  );
}
