/** Shapes of the API responses the admin panel uses. Mirrors apps/server. */

export interface Workspace {
  id: string;
  name: string;
  widgetKey: string;
  handoffEmail: string | null;
  welcomeMessage?: string;
}

export interface Admin {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  workspace: Workspace;
}

export interface AuthResponse {
  token: string;
  admin: Admin;
}

export type DocumentStatus = "PENDING" | "PROCESSING" | "READY" | "FAILED";
export type DocumentSource = "PDF" | "TEXT" | "URL";

export interface KnowledgeDocument {
  id: string;
  title: string;
  source: DocumentSource;
  sourceUrl: string | null;
  status: DocumentStatus;
  error: string | null;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  documents: { total: number; ready: number; failed: number };
  last30Days: { conversations: number; questions: number; unanswered: number; answerRate: number | null };
  openUnanswered: number;
  openHandoffs: number;
}

export interface ConversationListItem {
  id: string;
  visitorId: string;
  visitorEmail: string | null;
  status: "OPEN" | "HANDED_OFF" | "CLOSED";
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  firstQuestion: string | null;
  hasUnanswered: boolean;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface MessageSource {
  chunkId: string;
  documentId: string;
  title: string;
  similarity: number;
}

export interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  unanswered: boolean;
  sources: MessageSource[] | null;
  createdAt: string;
}

export interface ConversationDetail {
  id: string;
  visitorId: string;
  visitorEmail: string | null;
  status: string;
  createdAt: string;
  messages: ChatMessage[];
}

export interface UnansweredQuestion {
  id: string;
  content: string;
  createdAt: string;
  resolvedAt: string | null;
  conversationId: string;
}

export interface WidgetReply {
  conversationId: string;
  messageId: string;
  answer: string;
  canAnswer: boolean;
  sources: { documentId: string; title: string }[];
  suggestHandoff: boolean;
}
