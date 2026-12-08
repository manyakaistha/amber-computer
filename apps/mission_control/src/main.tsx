import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { SessionGate } from "./SessionGate";
import "./styles.css";
import "./workspace.css";
import "./materials.css";
import "./manager.css";
import "./navigation.css";
import "./conversation/conversation.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionGate><App /></SessionGate>
  </StrictMode>,
);
