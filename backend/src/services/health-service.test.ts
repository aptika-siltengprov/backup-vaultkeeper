import { describe, it, expect } from "vitest";
import { getHealthStatus } from "../services/health-service.js";

describe("health-service", () => {
  it('returns status "ok"', () => {
    const result = getHealthStatus();
    expect(result.status).toBe("ok");
  });

  it("returns a positive uptime number", () => {
    const result = getHealthStatus();
    expect(typeof result.uptime).toBe("number");
    expect(result.uptime).toBeGreaterThan(0);
  });

  it("returns a valid ISO timestamp", () => {
    const result = getHealthStatus();
    expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
  });
});
