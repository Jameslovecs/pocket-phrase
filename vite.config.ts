import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "preview-host-redirect",
      // Match our static host so offline tests exercise redirected index responses.
      configurePreviewServer(server) {
        server.middlewares.use((request, response, next) => {
          if (request.url === "/index.html") {
            response.writeHead(302, { Location: "/" });
            response.end();
            return;
          }
          next();
        });
      },
    },
  ],
  worker: { format: "es" },
  build: { target: "es2022" },
  server: { host: "127.0.0.1" },
});
