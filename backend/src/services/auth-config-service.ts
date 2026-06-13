import { config } from "../config/index.js";
import type { AuthConfigResponse } from "../types/index.js";

export function getAuthConfig(): AuthConfigResponse {
  return {
    mode: config.authMode,
  };
}
