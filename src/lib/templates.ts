/**
 * Starter templates written into a freshly created project so the preview
 * can mount immediately (before the LLM has generated anything). The LLM
 * will then modify these files based on the user's prompt.
 */

export type TemplateFile = { path: string; content: string };

const VITE_REACT: TemplateFile[] = [
  {
    path: "package.json",
    content: JSON.stringify(
      {
        name: "generated-app",
        private: true,
        version: "0.0.1",
        type: "module",
        scripts: {
          dev: "vite --host --port 5173",
          build: "vite build",
          preview: "vite preview --host --port 5173",
        },
        dependencies: {
          react: "^18.3.1",
          "react-dom": "^18.3.1",
        },
        devDependencies: {
          "@vitejs/plugin-react": "^4.3.4",
          vite: "^5.4.11",
        },
      },
      null,
      2,
    ),
  },
  {
    path: "vite.config.js",
    content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173 },
});
`,
  },
  {
    path: "index.html",
    content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Generated App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,
  },
  {
    path: "src/main.jsx",
    content: `import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
`,
  },
  {
    path: "src/App.jsx",
    content: `export default function App() {
  return (
    <main style={{ fontFamily: "system-ui", padding: 48, textAlign: "center" }}>
      <h1 style={{ fontSize: 40, marginBottom: 12 }}>Hello from your new app</h1>
      <p style={{ color: "#555" }}>
        Describe what you want to build in the chat, and I'll generate it here.
      </p>
    </main>
  );
}
`,
  },
  {
    path: "src/index.css",
    content: `* { box-sizing: border-box; }
body { margin: 0; background: #fafafa; color: #111; }
`,
  },
];

export const TEMPLATES = {
  "vite-react": VITE_REACT,
} as const;

export type TemplateKey = keyof typeof TEMPLATES;
