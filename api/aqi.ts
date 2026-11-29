import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleAqi } from "../server/handlers/apiHandlers.js";

export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handleAqi(req, res);
}
