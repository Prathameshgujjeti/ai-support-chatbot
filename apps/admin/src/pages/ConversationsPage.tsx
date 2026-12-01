import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bot, FileText, MessagesSquare, User } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useParams } from "react-router";
import { Badge, Button, Card, EmptyState, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { dateTime, errorMessage, timeAgo } from "../lib/format";
import type { ChatMessage, ConversationDetail, ConversationListItem, Page } from "../lib/types";

const PAGE_SIZE = 20;

function ConversationList({ selectedId }: { selectedId?: string }) {
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ["conversations", page],
    queryFn: () =>
      api<Page<ConversationListItem>>(`/api/admin/conversations?page=${page}&pageSize=${PAGE_SIZE}`),
    placeholderData: (previous) => previous,
  });

  if (list.isPending) return <Spinner />;
  if (list.isError) return <ErrorBanner message={errorMessage(list.error)} />;
  if (list.data.total === 0) {
    return (
      <EmptyState icon={<MessagesSquare className="size-6" aria-hidden />} title="No conversations yet">
        Chats from your website show up here. Try it out on the “Try your bot” page.
      </EmptyState>
    );
  }

  const pages = Math.ceil(list.data.total / PAGE_SIZE);
  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {list.data.items.map((c) => (
          <li key={c.id}>
            <NavLink
              to={`/conversations/${c.id}`}
              className={`block px-4 py-3 transition hover:bg-slate-50 ${c.id === selectedId ? "bg-brand-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{c.firstQuestion ?? "(no messages)"}</span>
                <span className="shrink-0 text-xs text-slate-500">{timeAgo(c.updatedAt)}</span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <span>{c.messageCount} messages</span>
                {c.hasUnanswered && <Badge tone="amber">Unanswered</Badge>}
                {c.status === "HANDED_OFF" && <Badge tone="blue">Handed off</Badge>}
              </div>
            </NavLink>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
          <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-slate-500">
            Page {page} of {pages}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

export function MessageBubble({
  message,
}: {
  message: Pick<ChatMessage, "role" | "content" | "unanswered"> & { sources?: { title: string }[] | null };
}) {
  const isUser = message.role === "USER";
  const sources = [...new Set((message.sources ?? []).map((s) => s.title))];
  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`mt-1 shrink-0 rounded-full p-1.5 ${isUser ? "bg-slate-200 text-slate-600" : "bg-brand-100 text-brand-700"}`}
      >
        {isUser ? (
          <User className="size-4" aria-label="Visitor" />
        ) : (
          <Bot className="size-4" aria-label="Bot" />
        )}
      </div>
      <div className={`max-w-[80%] ${isUser ? "items-end" : "items-start"} flex flex-col gap-1`}>
        <div
          className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${
            isUser ? "rounded-tr-sm bg-brand-600 text-white" : "rounded-tl-sm bg-slate-100 text-slate-800"
          }`}
        >
          {message.content}
        </div>
        {message.unanswered && <Badge tone="amber">Bot couldn't answer this</Badge>}
        {sources.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {sources.map((title) => (
              <span key={title} className="inline-flex items-center gap-1 text-xs text-slate-500">
                <FileText className="size-3" aria-hidden /> {title}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ConversationView({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: ["conversation", id],
    queryFn: () =>
      api<{ conversation: ConversationDetail }>(`/api/admin/conversations/${id}`).then((r) => r.conversation),
  });

  if (detail.isPending) return <Spinner />;
  if (detail.isError) return <ErrorBanner message={errorMessage(detail.error)} />;
  const c = detail.data;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-100 px-5 py-4">
        <Link
          to="/conversations"
          className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 lg:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden /> All conversations
        </Link>
        <div className="text-sm font-medium">Visitor {c.visitorEmail ?? c.visitorId.slice(0, 12)}</div>
        <div className="text-xs text-slate-500">Started {dateTime(c.createdAt)}</div>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {c.messages.map((m) => (
          <MessageBubble key={m.id} message={m} />
        ))}
      </div>
    </div>
  );
}

export function ConversationsPage() {
  const { id } = useParams();
  return (
    <>
      <PageHeader title="Conversations" description="Every chat between your bot and website visitors." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className={`overflow-hidden ${id ? "hidden lg:block" : ""}`}>
          <ConversationList selectedId={id} />
        </Card>
        <Card className={`min-h-[28rem] overflow-hidden ${id ? "" : "hidden lg:block"}`}>
          {id ? (
            <ConversationView id={id} />
          ) : (
            <EmptyState
              icon={<MessagesSquare className="size-6" aria-hidden />}
              title="Select a conversation"
            >
              Pick a chat on the left to read it.
            </EmptyState>
          )}
        </Card>
      </div>
    </>
  );
}
