import { Request, Response } from "express";
import asyncHandler from "../../../utils/asyncHandler";
import skillforgeService from "./skillforge.service";

// GET /api/integrations/skillforge/courses
export const getPublishedCourses = asyncHandler(async (req: Request, res: Response) => {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const updatedSince =
    typeof req.query.updatedSince === "string" ? req.query.updatedSince : undefined;

  const result = await skillforgeService.getPublishedCourses({ search, updatedSince });

  return res.status(200).json({
    success: true,
    ...result,
  });
});

// POST /api/integrations/skillforge/enroll
export const enrollLearner = asyncHandler(async (req: Request, res: Response) => {
  const { courseId, employeeEmail, employeeCode, assignedBy, dueDate } = req.body || {};

  const result = await skillforgeService.enrollLearner({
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
export const getLearnerProgress = asyncHandler(async (req: Request, res: Response) => {
  const updatedSince =
    typeof req.query.updatedSince === "string" ? req.query.updatedSince : undefined;
  const courseId =
    typeof req.query.courseId === "string" ? req.query.courseId : undefined;
  const email = typeof req.query.email === "string" ? req.query.email : undefined;

  const result = await skillforgeService.getLearnerProgress({
    updatedSince,
    courseId,
    email,
  });

  return res.status(200).json({
    success: true,
    ...result,
  });
});
