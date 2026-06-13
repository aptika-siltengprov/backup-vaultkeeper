import { vi, describe, it, expect, beforeEach } from "vitest";

const mockDbGet = vi.hoisted(() => vi.fn());
const mockDbRun = vi.hoisted(() => vi.fn());
const mockBcryptHash = vi.hoisted(() => vi.fn());

vi.mock("../auth.js", () => ({
  db: { prepare: vi.fn(() => ({ get: mockDbGet, run: mockDbRun })) },
}));

vi.mock("bcryptjs", () => ({
  default: { hash: mockBcryptHash },
  hash: mockBcryptHash,
}));

import { resetPassword } from "./reset-password-service.js";

describe("resetPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hashes password and updates account when user found by email", async () => {
    mockDbGet.mockReturnValue({ id: "user-123" });
    mockBcryptHash.mockResolvedValue("$2a$10$hashedpassword");

    const result = await resetPassword({
      email: "test@test.com",
      newPassword: "new-secret",
    });

    expect(mockDbGet).toHaveBeenCalledWith("test@test.com");
    expect(mockBcryptHash).toHaveBeenCalledWith("new-secret", 10);
    expect(mockDbRun).toHaveBeenCalledWith("$2a$10$hashedpassword", "user-123");
    expect(result).toEqual({ ok: true });
  });

  it("returns error when user not found", async () => {
    mockDbGet.mockReturnValue(undefined);

    const result = await resetPassword({
      email: "missing@test.com",
      newPassword: "new-secret",
    });

    expect(mockBcryptHash).not.toHaveBeenCalled();
    expect(mockDbRun).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, error: "User not found" });
  });

  it("returns error when DB query fails", async () => {
    mockDbGet.mockImplementation(() => {
      throw new Error("DB error");
    });

    const result = await resetPassword({
      email: "test@test.com",
      newPassword: "new-secret",
    });

    expect(result).toEqual({ ok: false, error: "DB error" });
  });

  it("returns error when bcrypt fails", async () => {
    mockDbGet.mockReturnValue({ id: "user-123" });
    mockBcryptHash.mockRejectedValue(new Error("Hash failed"));

    const result = await resetPassword({
      email: "test@test.com",
      newPassword: "new-secret",
    });

    expect(result).toEqual({ ok: false, error: "Hash failed" });
  });

  it("returns error when update fails", async () => {
    mockDbGet.mockReturnValue({ id: "user-123" });
    mockBcryptHash.mockResolvedValue("$2a$10$hashedpassword");
    mockDbRun.mockImplementation(() => {
      throw new Error("Update failed");
    });

    const result = await resetPassword({
      email: "test@test.com",
      newPassword: "new-secret",
    });

    expect(result).toEqual({ ok: false, error: "Update failed" });
  });
});
