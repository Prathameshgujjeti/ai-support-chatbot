/**
 * Isolated, dependency-free chat UI. All untrusted content is rendered as text.
 *
 * The host element uses `all:initial`, which also resets inherited fonts, so the
 * font is set on the widget's own top-level elements (.panel, .bubble), not :host.
 */
(() => {
  const script = document.currentScript as HTMLScriptElement | null;
  const key = script?.dataset.key;
  const base = (script?.dataset.api ?? new URL(script?.src ?? location.href).origin).replace(/\/$/, "");
  if (!key) return;
  const storageKey = `supportbot:${base}:${key}`;
  let visitorId = crypto.randomUUID() as string;
  let conversationId: string | undefined;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (saved && typeof saved === "object" && "visitorId" in saved && typeof saved.visitorId === "string") {
      visitorId = saved.visitorId;
      if ("conversationId" in saved && typeof saved.conversationId === "string")
        conversationId = saved.conversationId;
    }
  } catch {
    /* Storage may be disabled by the host browser. */
  }
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ visitorId, conversationId }));
    } catch {
      /* Memory-only chat still works. */
    }
  }
  save();
  const host = document.createElement("div");
  host.style.cssText = "all:initial;position:fixed;bottom:20px;right:20px;z-index:2147483647";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
.panel,.bubble{font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#172033;letter-spacing:normal;text-align:left}*{box-sizing:border-box}button,input,textarea{font:inherit}button{cursor:pointer;background:#4338ca;color:white;border:0;border-radius:10px;padding:10px 16px}button:disabled{opacity:.6;cursor:wait}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}[hidden]{display:none!important}.panel{width:360px;height:min(600px,80vh);background:white;border:1px solid #ddd;border-radius:18px;box-shadow:0 12px 50px #0003;display:flex;flex-direction:column;overflow:hidden;margin-bottom:12px}header{background:#4338ca;color:white;padding:16px;display:flex;align-items:start;gap:8px}h2{font-size:17px;margin:0}header p{margin:4px 0 0}header div{flex:1}.messages{padding:16px;overflow:auto;flex:1;min-height:0}.message{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f9;padding:10px;border-radius:10px;margin:0 0 12px}.user{background:#eef2ff;margin-left:30px}small{display:block;color:#475569}form{padding:12px;display:grid;gap:8px;border-top:1px solid #ddd}input,textarea{width:100%;padding:10px;border:1px solid #94a3b8;border-radius:8px;color:#172033;background:white}.error{color:#b91c1c;padding:0 12px}.bubble{float:right;border-radius:30px}.handoff{background:#f8fafc}.close{padding:3px 9px}
@media(max-width:479px){:host{bottom:12px!important;right:12px!important}.panel{position:fixed;inset:0;width:100vw;height:100dvh;margin:0;border-radius:0}.panel:not([hidden])~.bubble{display:none}}
</style><section class="panel" hidden role="dialog" aria-label="Customer support"><header><div><h2>Support</h2><p class="welcome"></p></div><button class="close" aria-label="Close chat">×</button></header><div class="messages" role="log" aria-live="polite"></div><p class="error" role="alert" hidden></p><form class="handoff" hidden><strong>Talk to a person</strong><label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label>Note (optional)<textarea name="note" maxlength="2000"></textarea></label><button>Request a reply</button></form><form class="chat"><label for="question">Your message</label><input id="question" required maxlength="2000" autocomplete="off"><button>Send</button></form></section><button class="bubble" aria-label="Open support chat" aria-expanded="false">Chat with us</button>`;
  document.body.append(host);
  function select<T extends Element>(selector: string): T {
    return root.querySelector<T>(selector)!;
  }
  const panel = select<HTMLElement>(".panel"),
    bubble = select<HTMLButtonElement>(".bubble"),
    input = select<HTMLInputElement>("#question"),
    messages = select<HTMLElement>(".messages"),
    error = select<HTMLElement>(".error"),
    handoff = select<HTMLFormElement>(".handoff");
  async function api<T>(path: string, body?: object): Promise<T> {
    const response = await fetch(`${base}/api/widget/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "X-Widget-Key": key!, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error("Support is temporarily unavailable. Please try again.");
    return response.json() as Promise<T>;
  }
  function showError() {
    error.textContent = "We couldn't reach support. Please try again.";
    error.hidden = false;
  }
  let configured = false;
  async function configure() {
    if (configured) return;
    try {
      const config = await api<{ name: string; welcomeMessage: string }>("config");
      select("h2").textContent = config.name;
      select(".welcome").textContent = config.welcomeMessage;
      configured = true;
    } catch {
      showError();
    }
  }
  function close() {
    panel.hidden = true;
    bubble.setAttribute("aria-expanded", "false");
    bubble.focus();
  }
  bubble.onclick = () => {
    if (!panel.hidden) {
      close();
      return;
    }
    panel.hidden = false;
    bubble.setAttribute("aria-expanded", "true");
    input.focus();
    void configure();
  };
  select<HTMLButtonElement>(".close").onclick = close;
  root.addEventListener("keydown", (event) => {
    if (event instanceof KeyboardEvent && event.key === "Escape") close();
  });
  function message(text: string, user = false) {
    const node = document.createElement("div");
    node.className = `message ${user ? "user" : ""}`;
    node.textContent = text;
    messages.append(node);
    messages.scrollTop = messages.scrollHeight;
    return node;
  }
  const chat = select<HTMLFormElement>(".chat");
  chat.onsubmit = async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    error.hidden = true;
    message(text, true);
    input.value = "";
    const typing = message("Typing…");
    typing.setAttribute("role", "status");
    const send = chat.querySelector("button")!;
    send.disabled = true;
    input.disabled = true;
    try {
      const reply = await api<{
        conversationId: string;
        answer: string;
        sources: { title: string }[];
        suggestHandoff: boolean;
      }>("chat", { visitorId, conversationId, message: text });
      conversationId = reply.conversationId;
      save();
      typing.remove();
      const answer = message(reply.answer);
      if (reply.sources.length) {
        const sources = document.createElement("small");
        sources.textContent = `Sources: ${reply.sources.map((source) => source.title).join(", ")}`;
        answer.append(sources);
      }
      handoff.hidden = !reply.suggestHandoff;
    } catch {
      typing.remove();
      input.value = text;
      showError();
    } finally {
      send.disabled = false;
      input.disabled = false;
      if (!panel.hidden) input.focus();
    }
  };
  handoff.onsubmit = async (event) => {
    event.preventDefault();
    error.hidden = true;
    const button = handoff.querySelector("button")!;
    button.disabled = true;
    const data = new FormData(handoff);
    try {
      await api("handoff", { visitorId, conversationId, email: data.get("email"), note: data.get("note") });
      handoff.hidden = true;
      message("Your request has been sent. Our team will reply by email.");
    } catch {
      showError();
    } finally {
      button.disabled = false;
    }
  };
})();
