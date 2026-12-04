"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleCourseChat = void 0;
const asyncHandler_1 = __importDefault(require("../../utils/asyncHandler"));
const response_1 = require("../../utils/response");
const ai_service_1 = require("./ai.service");
// POST /api/courses/:id/chat
exports.handleCourseChat = (0, asyncHandler_1.default)(async (req, res) => {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { question, history } = req.body;
    if (!rawId || isNaN(Number(rawId))) {
        return (0, response_1.errorResponse)(res, "Invalid course ID", "BAD_REQUEST", 400);
    }
    if (!question || typeof question !== "string" || question.trim() === "") {
        return (0, response_1.errorResponse)(res, "Question is required", "BAD_REQUEST", 400);
    }
    const courseId = BigInt(rawId);
    const result = await ai_service_1.aiCourseService.processCourseChat(courseId, question.trim(), history || []);
    return (0, response_1.successResponse)(res, result, "AI response generated successfully");
});
