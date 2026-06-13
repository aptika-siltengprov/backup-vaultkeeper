import { describe, it, expect, vi } from "vitest";
import { getHealth } from "../controllers/health-controller.js";
import type { Response, NextFunction } from "express";

describe("health-controller", () => {
  it("calls res.json with health data including status ok", () => {
    const json = vi.fn();
    const res = { json } as unknown as Response;
    const next = vi.fn() as NextFunction;

    getHealth({} as never, res, next);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ok" })
    );
  });
});
