import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import { Painel } from "./components/Painel";
import { Bolha } from "./components/Bolha";
import { ouvirLinks } from "./abrir";
import { ouvirJanelas } from "./tema";

const janela = getCurrentWindow().label;
ouvirLinks();
if (janela !== "main") ouvirJanelas();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {janela === "painel" ? <Painel /> : janela === "bolha" ? <Bolha /> : <App />}
  </React.StrictMode>,
);
