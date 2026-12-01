import { AlertTriangle } from "lucide-react";
import { useRouteError } from "react-router";
import { Button } from "./ui";

/** Shown instead of a blank page if a screen crashes. */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <AlertTriangle className="size-8 text-amber-500" aria-hidden />
      <h1 className="mt-3 text-lg font-semibold">Something went wrong on this page</h1>
      <p className="mt-1 text-sm text-slate-500">Try again. If it keeps happening, reload the app.</p>
      <Button className="mt-5" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  );
}
