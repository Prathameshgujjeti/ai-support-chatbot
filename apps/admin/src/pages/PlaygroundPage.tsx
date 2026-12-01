/**
 * Lets the admin chat with their own bot exactly as a website visitor would,
 * through the same public widget API.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, RotateCcw, Send, UserRound } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Card, ErrorBanner, PageHeader } from "../components/ui";
import { api } from "../lib/api";
import { useAdmin } from "../lib/auth";
import { errorMessage } from "../lib/format";
import type { WidgetReply } from "../lib/types";
import { MessageBubble } from "./ConversationsPage";

interface Turn {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  unanswered: boolean;
  sources?: { title: string }[];
  suggestHandoff?: boolean;
}

const SAMPLE_QUESTIONS = [
  "What are your opening hours?",
  "How long does delivery take?",
  "Can I return an item?",
];

export function PlaygroundPage() {
  const admin = useAdmin();
  const queryClient = useQueryClient();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [input, setInput] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const send = useMutation({
    mutationFn: (message: string) =>
      api<WidgetReply>("/api/widget/chat", {
        method: "POST",
        headers: { "X-Widget-Key": admin.workspace.widgetKey },
        body: { visitorId: `playground-${admin.id}`, conversationId, message },
      }),
    onMutate: (message) => {
      setTurns((t) => [...t, { id: crypto.randomUUID(), role: "USER", content: message, unanswered: false }]);
    },
    onSuccess: (reply) => {
      setConversationId(reply.conversationId);
      setTurns((t) => [
        ...t,
        {
          id: reply.messageId,
          role: "ASSISTANT",
          content: reply.answer,
          unanswered: false,
          sources: reply.sources,
          suggestHandoff: reply.suggestHandoff,
        },
      ]);
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  function ask(message: string) {
    const trimmed = message.trim();
    if (!trimmed || send.isPending) return;
    setInput("");
    send.mutate(trimmed);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    ask(input);
  }

  return (
    <>
      <PageHeader
        title="Try your bot"
        description="Chat with your bot exactly as a website visitor would. These chats appear in Conversations too."
        actions={
          turns.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                setTurns([]);
                setConversationId(undefined);
                send.reset();
              }}
            >
              <RotateCcw className="size-4" aria-hidden /> New chat
            </Button>
          )
        }
      />

      <Card className="mx-auto flex h-[min(70vh,40rem)] max-w-3xl flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 bg-brand-600 px-5 py-3 text-white">
          <Bot className="size-5" aria-hidden />
          <div>
            <div className="text-sm font-semibold">{admin.workspace.name}</div>
            <div className="text-xs text-brand-100">Support assistant</div>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          {turns.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm text-slate-500">Ask anything your documents cover. Try one of these:</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => ask(q)}
                    className="rounded-full bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((turn) => (
            <div key={turn.id}>
              <MessageBubble message={turn} />
              {turn.suggestHandoff && (
                <div className="mt-2 ml-10">
                  <Badge tone="amber">
                    <UserRound className="size-3" aria-hidden /> Visitor would be offered a human
                  </Badge>
                </div>
              )}
            </div>
          ))}
          {send.isPending && (
            <div className="flex items-center gap-2 pl-10 text-sm text-slate-500">
              <span className="flex gap-1" aria-label="Bot is typing">
                <span className="size-1.5 animate-bounce rounded-full bg-slate-400" />
                <span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:150ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:300ms]" />
              </span>
            </div>
          )}
          {send.isError && <ErrorBanner message={errorMessage(send.error)} />}
          <div ref={bottom} />
        </div>

        <form onSubmit={onSubmit} className="flex gap-2 border-t border-slate-100 p-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Type a question…"
            aria-label="Your question"
            className="flex-1 rounded-lg border-0 bg-slate-100 px-4 py-2.5 text-sm focus:ring-2 focus:ring-brand-600 focus:outline-none"
          />
          <Button type="submit" disabled={!input.trim()} loading={send.isPending} aria-label="Send">
            <Send className="size-4" aria-hidden />
          </Button>
        </form>
      </Card>
    </>
  );
}
