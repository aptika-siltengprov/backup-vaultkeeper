export interface HealthResponse {
  status: "ok" | "error";
  uptime: number;
  timestamp: string;
}

export interface AuthConfigResponse {
  mode: "password" | "full";
}

