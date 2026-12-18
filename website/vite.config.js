import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true
      },
      "/syncdesk-ws": {
        target: "ws://127.0.0.1:4545",
        ws: true,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/syncdesk-ws/, "") || "/",
        configure: (proxy) => {
          proxy.on("error", () => {});
          proxy.on("proxyReqWs", (_proxyReq, _req, socket) => {
            socket.on("error", () => {});
          });
          proxy.on("open", (proxySocket) => {
            proxySocket.on("error", () => {});
          });
        }
      },
      "/syncdesk-files": {
        target: "http://127.0.0.1:4546",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/syncdesk-files/, "") || "/",
        configure: (proxy) => {
          proxy.on("error", () => {});
        }
      }
    }
  }
});
