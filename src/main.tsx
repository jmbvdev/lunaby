import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
import "./sky.css";
import "./reports/report.css";
import { App } from "./App.tsx";

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
