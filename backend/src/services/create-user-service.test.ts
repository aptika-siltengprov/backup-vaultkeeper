import { vi, describe, it, expect, beforeEach } from "vitest";

const mockSignUpEmail = vi.hoisted(() => vi.fn());

vi.mock("../auth.js", () => ({
  auth: { api: { signUpEmail: mockSignUpEmail } },
}));

import { createUser } from "./create-user-service.js";

describe("createUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls signUpEmail with email, password, name, and username", async () => {
    mockSignUpEmail.mockResolvedValue({ user: { id: "user-123" } });

    const result = await createUser({
      email: "test@test.com",
      password: "secret123",
      name: "Test User",
      username: "testuser",
    });

    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: "test@test.com",
        password: "secret123",
        name: "Test User",
        username: "testuser",
      },
    });
    expect(result).toEqual({ ok: true, userId: "user-123" });
  });

  it("calls signUpEmail without username when not provided", async () => {
    mockSignUpEmail.mockResolvedValue({ user: { id: "user-456" } });

    const result = await createUser({
      email: "test@test.com",
      password: "secret123",
      name: "Test User",
    });

    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: "test@test.com",
        password: "secret123",
        name: "Test User",
      },
    });
    expect(result).toEqual({ ok: true, userId: "user-456" });
  });

  it("returns error when signUpEmail throws (e.g. duplicate email)", async () => {
    mockSignUpEmail.mockRejectedValue(new Error("User already exists"));

    const result = await createUser({
      email: "existing@test.com",
      password: "secret123",
      name: "Existing",
    });

    expect(result).toEqual({ ok: false, error: "User already exists" });
  });
});
