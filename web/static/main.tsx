import React from "react";
import { createRoot } from "react-dom/client";
import "@radix-ui/themes/styles.css";
import { App } from "./src/App";
import "./styles.scss";

const mountNode = document.getElementById("root");

if (!mountNode) {
  throw new Error("Could not find the React root element.");
}

createRoot(mountNode).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
