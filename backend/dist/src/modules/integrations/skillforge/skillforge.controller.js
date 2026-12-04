"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLearnerProgress = exports.enrollLearner = exports.getPublishedCourses = void 0;
const asyncHandler_1 = __importDefault(require("../../../utils/asyncHandler"));
const skillforge_service_1 = __importDefault(require("./skillforge.service"));
// GET /api/integrations/skillforge/courses
exports.getPublishedCourses = (0, asyncHandler_1.default)(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const updatedSince = typeof req.query.updatedSince === "string" ? req.query.updatedSince : undefined;
    const result = await skillforge_service_1.default.getPublishedCourses({ search, updatedSince });
    return res.status(200).json({
        success: true,
        ...result,
    });
});
// POST /api/integrations/skillforge/enroll
exports.enrollLearner = (0, asyncHandler_1.default)(async (req, res) => {
    const { courseId, employeeEmail, employeeCode, assignedBy, dueDate } = req.body || {};
    const result = await skillforge_service_1.default.enrollLearner({
        courseId,
        employeeEmail,
        employeeCode,
        assignedBy,
        dueDate,
    });
    const statusCode = result.alreadyEnrolled ? 200 : 201;
    return res.status(statusCode).json({
        success: true,
        ...result,
    });
});
// GET /api/integrations/skillforge/progress
exports.getLearnerProgress = (0, asyncHandler_1.default)(async (req, res) => {
    const updatedSince = typeof req.query.updatedSince === "string" ? req.query.updatedSince : undefined;
    const courseId = typeof req.query.courseId === "string" ? req.query.courseId : undefined;
    const email = typeof req.query.email === "string" ? req.query.email : undefined;
    const result = await skillforge_service_1.default.getLearnerProgress({
        updatedSince,
        courseId,
        email,
    });
    return res.status(200).json({
        success: true,
        ...result,
    });
});
