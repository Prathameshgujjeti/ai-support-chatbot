/** Human requests stay visible until an admin resolves them. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, HelpCircle, MessagesSquare, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Badge, Button, Card, EmptyState, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { errorMessage, timeAgo } from "../lib/format";
interface UnansweredQuestion {
  id: string;
  visitorEmail: string;
  reason: string | null;
  createdAt: string;
  resolvedAt: string | null;
  conversationId: string;
}

export function HandoffsPage() {
  const queryClient = useQueryClient();
  const [showResolved, setShowResolved] = useState(false);

  const questions = useQuery({
    queryKey: ["handoffs", showResolved],
    queryFn: () =>
      api<{ handoffs: UnansweredQuestion[] }>(`/api/admin/handoffs?includeResolved=${showResolved}`).then(
        (r) => r.handoffs,
      ),
  });

  const resolve = useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      api(`/api/admin/handoffs/${id}/resolve`, { method: "POST", body: { resolved } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["handoffs"] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Handoffs"
        description="Visitors waiting for a reply from your team."
        actions={
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              className="size-4 rounded border-slate-300 accent-brand-600"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
            />
            Show resolved
          </label>
        }
      />

      <Card>
        {questions.isPending && <Spinner />}
        {questions.isError && (
          <div className="p-4">
            <ErrorBanner message={errorMessage(questions.error)} />
          </div>
        )}
        {resolve.isError && (
          <div className="p-4">
            <ErrorBanner message={errorMessage(resolve.error)} />
          </div>
        )}
        {questions.data?.length === 0 && (
          <EmptyState icon={<CheckCircle2 className="size-6" aria-hidden />} title="All caught up">
            No requests waiting for your team.
          </EmptyState>
        )}
        {!!questions.data?.length && (
          <ul className="divide-y divide-slate-100">
            {questions.data.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <HelpCircle
                  className={`size-5 shrink-0 ${q.resolvedAt ? "text-slate-300" : "text-amber-500"}`}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${q.resolvedAt ? "text-slate-400" : ""}`}>
                    <a href={`mailto:${q.visitorEmail}`}>{q.visitorEmail}</a> — {q.reason}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Asked {timeAgo(q.createdAt)} ·{" "}
                    <Link
                      to={`/conversations/${q.conversationId}`}
                      className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                    >
                      <MessagesSquare className="size-3" aria-hidden /> View conversation
                    </Link>
                  </p>
                </div>
                {q.resolvedAt ? (
                  <>
                    <Badge tone="green">Resolved</Badge>
                    <Button variant="ghost" onClick={() => resolve.mutate({ id: q.id, resolved: false })}>
                      <RotateCcw className="size-4" aria-hidden /> Reopen
                    </Button>
                  </>
                ) : (
                  <Button variant="secondary" onClick={() => resolve.mutate({ id: q.id, resolved: true })}>
                    <CheckCircle2 className="size-4" aria-hidden /> Mark resolved
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
