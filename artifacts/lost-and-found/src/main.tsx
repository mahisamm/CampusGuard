import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error('Missing #root element — index.html is not the document being served.');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
