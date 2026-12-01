import { createBrowserRouter, Navigate, Outlet, RouterProvider } from "react-router";
import { Layout } from "./components/Layout";
import { RouteError } from "./components/RouteError";
import { Spinner } from "./components/ui";
import { useAuth } from "./lib/auth";
import { ConversationsPage } from "./pages/ConversationsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { LoginPage } from "./pages/LoginPage";
import { PlaygroundPage } from "./pages/PlaygroundPage";
import { SettingsPage } from "./pages/SettingsPage";
import { HandoffsPage } from "./pages/HandoffsPage";
import { UnansweredPage } from "./pages/UnansweredPage";

/** Shows the page only to signed-in admins; everyone else goes to /login. */
function RequireAuth() {
  const { admin, loading } = useAuth();
  if (loading) return <Spinner />;
  return admin ? <Outlet /> : <Navigate to="/login" replace />;
}

function GuestOnly() {
  const { admin, loading } = useAuth();
  if (loading) return <Spinner />;
  return admin ? <Navigate to="/" replace /> : <Outlet />;
}

const router = createBrowserRouter([
  { element: <GuestOnly />, children: [{ path: "/login", element: <LoginPage /> }] },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        errorElement: <RouteError />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: "documents", element: <DocumentsPage /> },
          { path: "conversations/:id?", element: <ConversationsPage /> },
          { path: "handoffs", element: <HandoffsPage /> },
          { path: "unanswered", element: <UnansweredPage /> },
          { path: "playground", element: <PlaygroundPage /> },
          { path: "settings", element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export function App() {
  return <RouterProvider router={router} />;
}
