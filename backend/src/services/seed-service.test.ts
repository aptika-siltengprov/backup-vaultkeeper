import { vi, describe, it, expect, beforeEach } from "vitest";

const mockDbGet = vi.hoisted(() => vi.fn());
const mockSignUpEmail = vi.hoisted(() => vi.fn());
const mockConfig = vi.hoisted(() => ({ authOwnerPassword: "test-password" as string | undefined }));
const mockLogger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));

vi.mock("../auth.js", () => ({
  db: { prepare: vi.fn(() => ({ get: mockDbGet })) },
  auth: { api: { signUpEmail: mockSignUpEmail } },
}));

vi.mock("../config/index.js", () => ({
  config: mockConfig,
}));

vi.mock("../utils/logger.js", () => ({
  logger: mockLogger,
}));

import { seedOwner } from "./seed-service.js";

describe("seedOwner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig.authOwnerPassword = "test-password";
  });

  it("skips seeding when AUTH_OWNER_PASSWORD is not set", async () => {
    mockConfig.authOwnerPassword = undefined;

    await seedOwner();

    expect(mockDbGet).not.toHaveBeenCalled();
    expect(mockSignUpEmail).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(
      "Owner seeding skipped: AUTH_OWNER_PASSWORD is not set"
    );
  });

  it("skips seeding when owner already exists", async () => {
    mockDbGet.mockReturnValue({ id: "existing-id" });

    await seedOwner();

    expect(mockSignUpEmail).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(
      "Owner account already exists (owner@mail.local)"
    );
  });

  it("creates owner when not found and password is set", async () => {
    mockDbGet.mockReturnValue(undefined);

    await seedOwner();

    expect(mockSignUpEmail).toHaveBeenCalledWith({
      body: {
        email: "owner@mail.local",
        name: "Owner",
        password: "test-password",
      },
    });
    expect(mockLogger.info).toHaveBeenCalledWith(
      "Owner account successfully seeded"
    );
  });

  it("throws when DB query fails", async () => {
    mockDbGet.mockImplementation(() => {
      throw new Error("DB query failed");
    });

    await expect(seedOwner()).rejects.toThrow("DB query failed");
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it("throws when signUpEmail fails", async () => {
    mockDbGet.mockReturnValue(undefined);
    mockSignUpEmail.mockRejectedValue(new Error("Signup failed"));

    await expect(seedOwner()).rejects.toThrow("Signup failed");
    expect(mockLogger.error).toHaveBeenCalled();
  });
});
