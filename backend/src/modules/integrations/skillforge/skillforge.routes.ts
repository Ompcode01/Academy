import { Router } from "express";
import { authenticateSkillForge } from "../../../middleware/serviceAuth.middleware";
import {
  getPublishedCourses,
  enrollLearner,
  getLearnerProgress,
} from "./skillforge.controller";

const router = Router();

// All SkillForge integration routes use service-token header authentication (never user JWT or query params)
router.use(authenticateSkillForge);

router.get("/courses", getPublishedCourses);
router.post("/enroll", enrollLearner);
router.get("/progress", getLearnerProgress);

export default router;
