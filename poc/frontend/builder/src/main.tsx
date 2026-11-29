import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import BuilderWeb from "./Builder.web";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BuilderWeb />
  </StrictMode>,
);
