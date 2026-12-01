import { useQuery } from "@tanstack/react-query";
import { Bot, FileText, MessagesSquare, ShieldCheck, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, ErrorBanner, Field, inputClass } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/format";

type Mode = "login" | "register";

export function LoginPage() {
  const { login, register, startDemo } = useAuth();
  const demo = useQuery({
    queryKey: ["demo-enabled"],
    queryFn: () => api<{ enabled: boolean }>("/api/auth/demo").then((r) => r.enabled),
    retry: 1,
    staleTime: Infinity,
  });
  const [demoLoading, setDemoLoading] = useState(false);

  async function openDemo() {
    setError(null);
    setDemoLoading(true);
    try {
      await startDemo();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDemoLoading(false);
    }
  }
  const [mode, setMode] = useState<Mode>("login");
  const [form, setForm] = useState({ businessName: "", name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") await login(form.email, form.password);
      else await register(form);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-brand-600 p-12 text-white lg:flex">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <Bot className="size-6" aria-hidden /> SupportBot
        </div>
        <div>
          <h2 className="text-3xl font-semibold leading-tight">
            Answer customer questions instantly, from your own documents.
          </h2>
          <ul className="mt-8 space-y-4 text-brand-100">
            <li className="flex gap-3">
              <FileText className="size-5 shrink-0" aria-hidden /> Upload PDFs, help articles or web pages
            </li>
            <li className="flex gap-3">
              <MessagesSquare className="size-5 shrink-0" aria-hidden /> Add a chat widget to your site with
              one line
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="size-5 shrink-0" aria-hidden /> Hands off to your team when it isn't
              sure
            </li>
          </ul>
        </div>
        <p className="text-sm text-brand-100">AI customer support, grounded in your content.</p>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 text-lg font-semibold lg:hidden">
            <Bot className="size-6 text-brand-600" aria-hidden /> SupportBot
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "login" ? "Sign in to your dashboard" : "Create your support bot"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "login" ? "Welcome back." : "Set up your business account in a minute."}
          </p>

          {demo.data && (
            <div className="mt-8 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-100">
              <p className="text-sm font-medium text-brand-700">Just looking around?</p>
              <p className="mt-1 text-sm text-slate-600">
                Open a ready-made demo business with sample documents. No sign-up needed.
              </p>
              <Button className="mt-3 w-full" loading={demoLoading} onClick={openDemo}>
                <Sparkles className="size-4" aria-hidden /> Try the live demo
              </Button>
              {demoLoading && (
                <p className="mt-2 text-xs text-slate-500">
                  Waking up the demo server. The first visit can take up to a minute.
                </p>
              )}
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            {mode === "register" && (
              <>
                <Field label="Business name">
                  <input
                    className={inputClass}
                    required
                    minLength={2}
                    value={form.businessName}
                    onChange={update("businessName")}
                  />
                </Field>
                <Field label="Your name">
                  <input
                    className={inputClass}
                    required
                    minLength={2}
                    autoComplete="name"
                    value={form.name}
                    onChange={update("name")}
                  />
                </Field>
              </>
            )}
            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={update("email")}
              />
            </Field>
            <Field label="Password" hint={mode === "register" ? "At least 8 characters." : undefined}>
              <input
                className={inputClass}
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={form.password}
                onChange={update("password")}
              />
            </Field>

            {error && <ErrorBanner message={error} />}

            <Button type="submit" loading={submitting} className="w-full">
              {mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {mode === "login" ? "New here? " : "Already have an account? "}
            <button
              type="button"
              className="font-medium text-brand-600 hover:text-brand-700"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError(null);
              }}
            >
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>

          {import.meta.env.DEV && mode === "login" && (
            <p className="mt-8 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
              Local demo: <code>demo@example.com</code> / <code>demo-password-123</code> (after{" "}
              <code>npm run db:seed</code>)
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
