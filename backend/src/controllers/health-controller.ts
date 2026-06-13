import type { Request, Response, NextFunction } from "express";
import type { HealthResponse } from "../types/index.js";
import { getHealthStatus } from "../services/health-service.js";

export function getHealth(_req: Request, res: Response<HealthResponse>, _next: NextFunction): void {
  res.json(getHealthStatus());
}
