import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Circle, FileText, HelpCircle, MessagesSquare, Target } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Card, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { useAdmin } from "../lib/auth";
import { errorMessage, percent } from "../lib/format";
import type { DashboardStats } from "../lib/types";

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className="text-slate-400">{icon}</span>
      </div>
      <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </Card>
  );
}

export function DashboardPage() {
  const admin = useAdmin();
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api<DashboardStats>("/api/admin/stats") });

  if (stats.isPending) return <Spinner />;
  if (stats.isError) return <ErrorBanner message={errorMessage(stats.error)} />;
  const s = stats.data;

  const steps = [
    { done: s.documents.ready > 0, label: "Add your first document", to: "/documents" },
    { done: s.last30Days.questions > 0, label: "Ask your bot a test question", to: "/playground" },
    { done: false, label: "Add the chat widget to your website", to: "/settings" },
  ];

  return (
    <>
      <PageHeader
        title={`Welcome back, ${admin.name.split(" ")[0]}`}
        description="How your support bot is doing over the last 30 days."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Answer rate"
          value={percent(s.last30Days.answerRate)}
          hint="Questions answered from your documents"
          icon={<Target className="size-5" aria-hidden />}
        />
        <StatCard
          label="Conversations"
          value={s.last30Days.conversations}
          hint={`${s.last30Days.questions} questions asked`}
          icon={<MessagesSquare className="size-5" aria-hidden />}
        />
        <StatCard
          label="Needs attention"
          value={s.openUnanswered}
          hint="Unanswered questions to review"
          icon={<HelpCircle className="size-5" aria-hidden />}
        />
        <StatCard
          label="Documents"
          value={s.documents.ready}
          hint={s.documents.failed ? `${s.documents.failed} failed to process` : `${s.documents.total} total`}
          icon={<FileText className="size-5" aria-hidden />}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-semibold">Get set up</h2>
          <ul className="mt-4 space-y-1">
            {steps.map((step) => (
              <li key={step.label}>
                <Link
                  to={step.to}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"
                >
                  {step.done ? (
                    <CheckCircle2 className="size-5 text-emerald-500" aria-label="Done" />
                  ) : (
                    <Circle className="size-5 text-slate-300" aria-label="To do" />
                  )}
                  <span className={step.done ? "text-slate-500 line-through" : "font-medium"}>
                    {step.label}
                  </span>
                  <ArrowRight className="ml-auto size-4 text-slate-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold">Improve your answers</h2>
          <p className="mt-2 text-sm text-slate-600">
            Every question the bot couldn't answer shows a gap in your documents. Review them, add a document
            that covers the answer, and mark them resolved.
          </p>
          <Link
            to="/unanswered"
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            Review {s.openUnanswered} unanswered question{s.openUnanswered === 1 ? "" : "s"}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Card>
      </div>
    </>
  );
}
