"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const serviceAuth_middleware_1 = require("../../../middleware/serviceAuth.middleware");
const skillforge_controller_1 = require("./skillforge.controller");
const router = (0, express_1.Router)();
// All SkillForge integration routes use service-token header authentication (never user JWT or query params)
router.use(serviceAuth_middleware_1.authenticateSkillForge);
router.get("/courses", skillforge_controller_1.getPublishedCourses);
router.post("/enroll", skillforge_controller_1.enrollLearner);
router.get("/progress", skillforge_controller_1.getLearnerProgress);
exports.default = router;
