// Hash routes for the Amber field desk shell (issue #56 D13). No router dependency:
//   #/home  #/jobs  #/decisions  #/connections  #/new  #/start  #/settings
//   #/jobs/<jobId>/<view>   view = summary | workflow | evidence | search | decisions | plan | timeline | history | costs | completion
// An optional `?project=<id>` suffix carries the project used for create/connect (X-Amber-Project), so reload keeps it.
import { useCallback, useEffect, useState } from "react";

export type Page = "home" | "jobs" | "decisions" | "connections" | "new" | "start" | "settings";
export const JOB_VIEWS = ["summary", "workflow", "evidence", "search", "decisions", "plan", "timeline", "history", "costs", "completion"] as const;
export type JobView = typeof JOB_VIEWS[number];

export type Route =
  | { kind: "page"; page: Page; project: string }
  | { kind: "job"; jobId: string; view: JobView; project: string };

const PAGES: Page[] = ["home", "jobs", "decisions", "connections", "new", "start", "settings"];

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  const project = new URLSearchParams(query).get("project") ?? "";
  const parts = path.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  if (parts[0] === "jobs" && parts[1]) {
    const view = (JOB_VIEWS as readonly string[]).includes(parts[2] ?? "") ? parts[2] as JobView : "summary";
    return { kind: "job", jobId: parts[1], view, project };
  }
  const page = (PAGES as string[]).includes(parts[0] ?? "") ? parts[0] as Page : "home";
  return { kind: "page", page, project };
}

export function formatRoute(r: Route): string {
  const q = r.project ? `?project=${encodeURIComponent(r.project)}` : "";
  return r.kind === "job" ? `#/jobs/${encodeURIComponent(r.jobId)}/${r.view}${q}` : `#/${r.page}${q}`;
}

/** Current route plus link builders that preserve the project. Back/forward and reload restore from the hash. */
export function useHashRoute() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const project = route.project;
  const pageHref = useCallback((page: Page) => formatRoute({ kind: "page", page, project }), [project]);
  const jobHref = useCallback((jobId: string, view: JobView = "summary") => formatRoute({ kind: "job", jobId, view, project }), [project]);
  const go = useCallback((href: string, replace = false) => {
    if (replace) {
      window.history.replaceState(null, "", href);
      setRoute(parseHash(href));
    } else if (window.location.hash !== href) {
      window.location.hash = href;
    }
  }, []);
  const setProject = useCallback((p: string) => {
    const next = formatRoute({ ...parseHash(window.location.hash), project: p });
    window.history.replaceState(null, "", next);
    setRoute(parseHash(next));
  }, []);
  return { route, pageHref, jobHref, go, setProject };
}
