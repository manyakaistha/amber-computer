import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Workspace } from "./workspace/Workspace";
import "./styles.css";
import "./workspace.css";
import "./workspace/theme.css";

// #/dev/states is a development-only fixture; the condition is constant-folded, so production builds drop the chunk.
const DevStates = import.meta.env.DEV ? lazy(() => import("./workspace/DevStates")) : null;

function Root() {
  const [dev, setDev] = useState(() => window.location.hash.startsWith("#/dev/states"));
  useEffect(() => {
    const on = () => setDev(window.location.hash.startsWith("#/dev/states"));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (DevStates && dev) return <Suspense fallback={null}><DevStates /></Suspense>;
  return <Workspace />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
