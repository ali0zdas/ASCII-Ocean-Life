import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const PAGES = ["light", "dark", "blueprints"];
const root = fileURLToPath(new URL(".", import.meta.url));

function cleanUrls(): Plugin {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    const url = req.url ?? "";
    const path = url.split("?")[0];
    const name = path.slice(1);
    if (PAGES.includes(name)) req.url = `/${name}.html${url.slice(path.length)}`;
    next();
  };
  return {
    name: "clean-urls",
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

export default defineConfig({
  // Relative base so the production build works both locally and under the
  // GitHub Pages project subpath (/ASCII-Ocean-Life/) from the gh-pages branch.
  base: "./",
  plugins: [cleanUrls()],
  build: {
    rollupOptions: {
      input: Object.fromEntries(["index", ...PAGES].map((p) => [p, `${root}${p}.html`])),
    },
  },
});
