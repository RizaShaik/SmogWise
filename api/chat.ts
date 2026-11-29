import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleChat } from "../server/handlers/apiHandlers.js";

export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handleChat(req, res);
}
