import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleHealth } from "../server/handlers/apiHandlers.js";

export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handleHealth(req, res);
}
