/** App shell: sidebar navigation on desktop, top bar with a menu on mobile. */
import {
  Bot,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useAdmin, useAuth } from "../lib/auth";
import type { DashboardStats } from "../lib/types";

export function Layout() {
  const admin = useAdmin();
  const { logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  // Shared with the dashboard; used here for the "unanswered" count badge.
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: () => api<DashboardStats>("/api/admin/stats"),
    refetchInterval: 30_000,
  });

  const nav = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/documents", label: "Documents", icon: FileText },
    { to: "/conversations", label: "Conversations", icon: MessagesSquare },
    { to: "/handoffs", label: "Handoffs", icon: MessagesSquare, count: stats.data?.openHandoffs },
    { to: "/unanswered", label: "Unanswered", icon: HelpCircle, count: stats.data?.openUnanswered },
    { to: "/playground", label: "Try your bot", icon: Sparkles },
    { to: "/settings", label: "Settings & embed", icon: Settings },
  ];

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-4" aria-label="Main">
      <div className="mb-6 flex items-center gap-2.5 px-2">
        <div className="rounded-lg bg-brand-600 p-1.5 text-white">
          <Bot className="size-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900">SupportBot</div>
          <div className="truncate text-xs text-slate-500">{admin.workspace.name}</div>
        </div>
      </div>

      {nav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive
                ? "bg-brand-50 text-brand-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`
          }
        >
          <item.icon className="size-4" aria-hidden />
          <span className="flex-1">{item.label}</span>
          {!!item.count && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
              {item.count}
            </span>
          )}
        </NavLink>
      ))}

      <div className="mt-auto border-t border-slate-200 pt-4">
        <div className="px-3 text-sm">
          <div className="truncate font-medium text-slate-900">{admin.name}</div>
          <div className="truncate text-xs text-slate-500">{admin.email}</div>
        </div>
        <button
          onClick={logout}
          className="mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <LogOut className="size-4" aria-hidden /> Sign out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebar}</div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2 font-semibold">
          <Bot className="size-5 text-brand-600" aria-hidden /> SupportBot
        </div>
        <button
          onClick={() => setMenuOpen(true)}
          className="rounded-lg p-2 hover:bg-slate-100"
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <button
              onClick={() => setMenuOpen(false)}
              className="absolute top-4 right-4 rounded-lg p-2 hover:bg-slate-100"
              aria-label="Close menu"
            >
              <X className="size-5" />
            </button>
            {sidebar}
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
