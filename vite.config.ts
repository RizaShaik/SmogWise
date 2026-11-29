import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { VercelRequest, VercelResponse } from "@vercel/node";

class PayloadTooLargeError extends Error {
  constructor() {
    super("Payload too large");
    this.name = "PayloadTooLargeError";
  }
}

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      size += Buffer.byteLength(chunk, "utf8");
      if (size > 64 * 1024) {
        req.destroy();
        reject(new PayloadTooLargeError());
        return;
      }
      body += chunk;
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function localApiDevPlugin(): Plugin {
  return {
    name: "smogwise-local-api",
    async configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), "");
      for (const [key, value] of Object.entries(env)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }

      const {
        handleAqi,
        handleChat,
        handleGeocode,
        handleHealth,
        handlePlan,
      } = await import("./server/handlers/apiHandlers");

      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const rawUrl = req.url ?? "";
        if (!rawUrl.startsWith("/api/")) {
          next();
          return;
        }

        const parsedUrl = new URL(rawUrl, "http://localhost");
        const query: Record<string, string> = {};
        parsedUrl.searchParams.forEach((value, key) => {
          query[key] = value;
        });

        let body: unknown = undefined;
        if (req.method === "POST") {
          try {
            const rawBody = await readRawBody(req);
            body = rawBody.length > 0 ? JSON.parse(rawBody) : {};
          } catch (error) {
            const tooLarge = error instanceof PayloadTooLargeError;
            res.statusCode = tooLarge ? 413 : 400;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                error: {
                  code: tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
                  message: tooLarge
                    ? "Request body exceeds maximum allowed size."
                    : "Malformed JSON request body.",
                },
              })
            );
            return;
          }
        }

        const vercelReq = {
          method: req.method,
          query,
          body,
          headers: req.headers,
          socket: req.socket,
        } as unknown as VercelRequest;

        const vercelRes = {
          status(code: number) {
            res.statusCode = code;
            return vercelRes;
          },
          setHeader(name: string, value: string | string[]) {
            res.setHeader(name, value);
            return vercelRes;
          },
          json(payload: unknown) {
            if (!res.hasHeader("Content-Type")) {
              res.setHeader("Content-Type", "application/json");
            }
            res.end(JSON.stringify(payload));
            return vercelRes;
          },
        } as unknown as VercelResponse;

        switch (parsedUrl.pathname) {
          case "/api/health":
            await handleHealth(vercelReq, vercelRes);
            return;
          case "/api/geocode":
            await handleGeocode(vercelReq, vercelRes);
            return;
          case "/api/aqi":
            await handleAqi(vercelReq, vercelRes);
            return;
          case "/api/plan":
            await handlePlan(vercelReq, vercelRes);
            return;
          case "/api/chat":
            await handleChat(vercelReq, vercelRes);
            return;
          default:
            res.statusCode = 404;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: { code: "NOT_FOUND", message: "Endpoint not found." } }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiDevPlugin()],
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "shared"),
      "@server": path.resolve(__dirname, "server"),
      "@": path.resolve(__dirname, "src"),
    },
  },
});
