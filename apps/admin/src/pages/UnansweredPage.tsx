import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, HelpCircle, MessagesSquare, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Badge, Button, Card, EmptyState, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { errorMessage, timeAgo } from "../lib/format";
import type { UnansweredQuestion } from "../lib/types";

export function UnansweredPage() {
  const queryClient = useQueryClient();
  const [showResolved, setShowResolved] = useState(false);

  const questions = useQuery({
    queryKey: ["unanswered", showResolved],
    queryFn: () =>
      api<{ questions: UnansweredQuestion[] }>(`/api/admin/unanswered?includeResolved=${showResolved}`).then(
        (r) => r.questions,
      ),
  });

  const resolve = useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      api(`/api/admin/unanswered/${id}/resolve`, { method: "POST", body: { resolved } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["unanswered"] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Unanswered questions"
        description="Questions your documents didn't cover. Add a document with the answer, then mark them resolved."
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
            Your bot has answered everything visitors asked.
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
                    “{q.content}”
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
