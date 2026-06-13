import { Router } from "express";
import { getAuthConfigHandler } from "../controllers/auth-config-controller.js";

const router = Router();

router.get("/config", getAuthConfigHandler);

export { router as authRouter };
