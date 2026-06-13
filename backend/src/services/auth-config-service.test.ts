import { describe, it, expect } from "vitest";
import { getAuthConfig } from "../services/auth-config-service.js";

describe("auth-config-service", () => {
  it("returns an object with a mode property", () => {
    const result = getAuthConfig();
    expect(result).toHaveProperty("mode");
  });

  it('mode is either "password" or "full"', () => {
    const result = getAuthConfig();
    expect(["password", "full"]).toContain(result.mode);
  });
});
