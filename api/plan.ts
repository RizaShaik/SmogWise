import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handlePlan } from "../server/handlers/apiHandlers.js";

export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handlePlan(req, res);
}
