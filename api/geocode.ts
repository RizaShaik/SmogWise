import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleGeocode } from "../server/handlers/apiHandlers.js";

export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handleGeocode(req, res);
}
