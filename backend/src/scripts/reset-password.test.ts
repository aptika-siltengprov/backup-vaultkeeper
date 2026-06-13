import { vi, describe, it, expect, beforeEach } from "vitest";

const mockResetPassword = vi.hoisted(() => vi.fn());

vi.mock("../services/reset-password-service.js", () => ({
  resetPassword: mockResetPassword,
}));

const mockExit = vi.hoisted(() => vi.fn());
const mockLog = vi.hoisted(() => vi.fn());
const mockError = vi.hoisted(() => vi.fn());

vi.stubGlobal("process", {
  ...process,
  exit: mockExit,
});
vi.stubGlobal("console", {
  ...console,
  log: mockLog,
  error: mockError,
});

import { main } from "./reset-password.js";

describe("reset-password CLI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses args and calls resetPassword on success", async () => {
    mockResetPassword.mockResolvedValue({ ok: true });

    await main([
      "--email", "test@test.com",
      "--new-password", "new-secret",
    ]);

    expect(mockResetPassword).toHaveBeenCalledWith({
      email: "test@test.com",
      newPassword: "new-secret",
    });
    expect(mockLog).toHaveBeenCalledWith("Password reset successfully");
    expect(mockExit).toHaveBeenCalledWith(0);
  });

  it("prints error and exits 1 when resetPassword fails", async () => {
    mockResetPassword.mockResolvedValue({ ok: false, error: "User not found" });

    await main([
      "--email", "missing@test.com",
      "--new-password", "new-secret",
    ]);

    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("User not found"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it("prints usage and exits 1 when email is missing", async () => {
    await main([
      "--new-password", "new-secret",
    ]);

    expect(mockResetPassword).not.toHaveBeenCalled();
    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("Usage"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it("prints usage and exits 1 when new-password is missing", async () => {
    await main([
      "--email", "test@test.com",
    ]);

    expect(mockResetPassword).not.toHaveBeenCalled();
    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("Usage"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });
});
