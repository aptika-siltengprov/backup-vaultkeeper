import type { Request, Response, NextFunction } from "express";
import type { AuthConfigResponse } from "../types/index.js";
import { getAuthConfig } from "../services/auth-config-service.js";

export function getAuthConfigHandler(
  _req: Request,
  res: Response<AuthConfigResponse>,
  _next: NextFunction
): void {
  res.json(getAuthConfig());
}
