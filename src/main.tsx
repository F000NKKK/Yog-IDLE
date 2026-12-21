import React from "react";
import ReactDOM from "react-dom/client";
import { NativeTextMenu, ThemeProvider } from "substrate-platform-ui";
import App from "./App";
import "./editors";
import "./project/markdownLinks";
import "./locales/ru";
import "./locales/zh";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
      <NativeTextMenu />
    </ThemeProvider>
  </React.StrictMode>,
);
