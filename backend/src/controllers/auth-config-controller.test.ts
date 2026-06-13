import { describe, it, expect, vi } from "vitest";
import { getAuthConfigHandler } from "../controllers/auth-config-controller.js";
import type { Response, NextFunction } from "express";

describe("auth-config-controller", () => {
  it("calls res.json with auth config", () => {
    const json = vi.fn();
    const res = { json } as unknown as Response;
    const next = vi.fn() as NextFunction;

    getAuthConfigHandler({} as never, res, next);

    expect(json).toHaveBeenCalledWith({ mode: expect.stringMatching(/^(password|full)$/) });
  });
});
