import { vi, describe, it, expect, beforeEach } from "vitest";

const mockCreateUser = vi.hoisted(() => vi.fn());

vi.mock("../services/create-user-service.js", () => ({
  createUser: mockCreateUser,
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

import { main } from "./create-user.js";

describe("create-user CLI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses args and calls createUser on success", async () => {
    mockCreateUser.mockResolvedValue({ ok: true, userId: "user-123" });

    await main([
      "--email", "test@test.com",
      "--password", "secret123",
      "--name", "Test User",
      "--username", "testuser",
    ]);

    expect(mockCreateUser).toHaveBeenCalledWith({
      email: "test@test.com",
      password: "secret123",
      name: "Test User",
      username: "testuser",
    });
    expect(mockLog).toHaveBeenCalledWith(expect.stringContaining("user-123"));
    expect(mockExit).toHaveBeenCalledWith(0);
  });

  it("prints error and exits 1 when createUser fails", async () => {
    mockCreateUser.mockResolvedValue({ ok: false, error: "User already exists" });

    await main([
      "--email", "dup@test.com",
      "--password", "secret123",
      "--name", "Dup",
    ]);

    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("User already exists"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it("prints usage and exits 1 when email is missing", async () => {
    await main([
      "--password", "secret123",
      "--name", "No Email",
    ]);

    expect(mockCreateUser).not.toHaveBeenCalled();
    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("Usage"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it("prints usage and exits 1 when password is missing", async () => {
    await main([
      "--email", "test@test.com",
      "--name", "No Password",
    ]);

    expect(mockCreateUser).not.toHaveBeenCalled();
    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("Usage"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it("prints usage and exits 1 when name is missing", async () => {
    await main([
      "--email", "test@test.com",
      "--password", "secret123",
    ]);

    expect(mockCreateUser).not.toHaveBeenCalled();
    expect(mockError).toHaveBeenCalledWith(expect.stringContaining("Usage"));
    expect(mockExit).toHaveBeenCalledWith(1);
  });
});
