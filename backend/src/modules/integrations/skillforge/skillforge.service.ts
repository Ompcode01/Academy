import prisma from "../../../config/prisma";
import AppError from "../../../utils/AppError";
import courseService from "../../course/course.service";
import notificationService from "../../notification/notification.service";

export interface SkillForgeCourseFilters {
  search?: string;
  updatedSince?: string;
}

export interface SkillForgeEnrollInput {
  courseId?: number | string;
  employeeEmail?: string;
  employeeCode?: string;
  assignedBy?: string;
  dueDate?: string;
}

export interface SkillForgeProgressFilters {
  updatedSince?: string;
  courseId?: string;
  email?: string;
}

function parsePositiveBigInt(value: unknown, fieldName: string): bigint {
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new AppError(`${fieldName} is required.`, 400, "VALIDATION_ERROR");
  }
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw)) {
    throw new AppError(`${fieldName} must be a valid positive integer.`, 400, "VALIDATION_ERROR");
  }
  const parsed = BigInt(raw);
  if (parsed <= BigInt(0)) {
    throw new AppError(`${fieldName} must be greater than zero.`, 400, "VALIDATION_ERROR");
  }
  return parsed;
}

function parseOptionalIsoDate(value: unknown, fieldName: string): Date | undefined {
  if (value === undefined || value === null || String(value).trim() === "") {
    return undefined;
  }
  const parsed = new Date(String(value).trim());
  if (isNaN(parsed.getTime())) {
    throw new AppError(`${fieldName} must be a valid ISO date string.`, 400, "VALIDATION_ERROR");
  }
  return parsed;
}

function getFrontendBaseUrl(): string {
  const raw = process.env.FRONTEND_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

function resolveCourseDuration(course: {
  exactDurationSeconds: number;
  targetDurationMinutes: number | null;
  duration: number | null;
}): { durationMinutes: number; durationHours: number } {
  const durationMinutes =
    course.exactDurationSeconds > 0
      ? Math.ceil(course.exactDurationSeconds / 60)
      : course.targetDurationMinutes ?? course.duration ?? 0;

  const durationHours =
    durationMinutes > 0 ? Math.round((durationMinutes / 60) * 10) / 10 : 0;

  return { durationMinutes, durationHours };
}

class SkillForgeService {
  async getPublishedCourses(filters: SkillForgeCourseFilters = {}) {
    const updatedSinceDate = parseOptionalIsoDate(filters.updatedSince, "updatedSince");
    const search = filters.search?.trim();

    const where: any = {
      status: "PUBLISHED",
      isActive: true,
    };

    if (updatedSinceDate) {
      where.updatedAt = { gte: updatedSinceDate };
    }

    if (search) {
      where.AND = [
        {
          OR: [
            { title: { contains: search } },
            { courseCode: { contains: search } },
            { shortName: { contains: search } },
          ],
        },
      ];
    }

    const courses = await prisma.course.findMany({
      where,
      select: {
        id: true,
        courseCode: true,
        shortName: true,
        title: true,
        shortDescription: true,
        description: true,
        duration: true,
        targetDurationMinutes: true,
        exactDurationSeconds: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });

    const frontendBaseUrl = getFrontendBaseUrl();

    const formattedCourses = courses.map((course) => {
      const { durationMinutes, durationHours } = resolveCourseDuration(course);
      const idNum = Number(course.id);

      return {
        id: Number.isSafeInteger(idNum) ? idNum : course.id.toString(),
        source: "SAKSHAM" as const,
        courseCode: course.courseCode ?? null,
        shortName: course.shortName?.trim() || course.title,
        title: course.title,
        shortDescription: course.shortDescription ?? "",
        description: course.description ?? "",
        durationMinutes,
        durationHours,
        status: "PUBLISHED" as const,
        isActive: true as const,
        visible: true as const,
        courseUrl: `${frontendBaseUrl}/courses/${course.id.toString()}/preview`,
        createdAt: course.createdAt.toISOString(),
        updatedAt: course.updatedAt.toISOString(),
      };
    });

    return {
      source: "SAKSHAM" as const,
      total: formattedCourses.length,
      courses: formattedCourses,
    };
  }

  async enrollLearner(input: SkillForgeEnrollInput) {
    const courseId = parsePositiveBigInt(input.courseId, "courseId");
    const email = input.employeeEmail?.trim() || "";
    const code = input.employeeCode?.trim() || "";
    const assignedBy = input.assignedBy?.trim() || "";
    const dueDate = parseOptionalIsoDate(input.dueDate, "dueDate");

    if (!email && !code) {
      throw new AppError(
        "employeeEmail or employeeCode is required.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        status: true,
        isActive: true,
      },
    });

    if (!course || !course.isActive) {
      throw new AppError(
        `Course #${courseId.toString()} not found.`,
        404,
        "COURSE_NOT_FOUND"
      );
    }

    if (course.status !== "PUBLISHED") {
      throw new AppError(
        `Course #${courseId.toString()} is not published (status: ${course.status}) and cannot be assigned.`,
        400,
        "COURSE_NOT_PUBLISHED"
      );
    }

    // Match learner by officialEmail first (case-insensitive), falling back to employeeCode
    let account = email
      ? await prisma.userAccount.findFirst({
          where: {
            employee: { officialEmail: { equals: email } },
          },
          include: { employee: true },
        })
      : null;

    let matchedIdentifier = email;

    if (!account && code) {
      account = await prisma.userAccount.findFirst({
        where: {
          employee: { employeeCode: { equals: code } },
        },
        include: { employee: true },
      });
      matchedIdentifier = code;
    }

    // Fallback: employee exists in employees table even if no user_account row exists
    let employeeRecord = account?.employee ?? null;
    if (!employeeRecord) {
      employeeRecord = email
        ? await prisma.employee.findFirst({
            where: { officialEmail: { equals: email } },
          })
        : null;

      if (!employeeRecord && code) {
        employeeRecord = await prisma.employee.findFirst({
          where: { employeeCode: { equals: code } },
        });
      }
    }

    if (!employeeRecord) {
      throw new AppError(
        `Employee not found in Saksham for '${email || code}'.`,
        404,
        "EMPLOYEE_NOT_FOUND"
      );
    }

    if (employeeRecord.employmentStatus !== "ACTIVE" || (account && !account.isActive)) {
      throw new AppError(
        `Employee '${employeeRecord.officialEmail}' is inactive in Saksham.`,
        400,
        "EMPLOYEE_INACTIVE"
      );
    }

    let alreadyEnrolled = false;
    let enrollment: any;

    if (account && account.id === account.employeeId) {
      // Reuse standard courseService enrollment logic when UserAccount ID aligns with Employee FK
      const result = await courseService.adminEnrollUser(courseId, matchedIdentifier);
      alreadyEnrolled = result.alreadyEnrolled;
      enrollment = result.enrollment;

      if (alreadyEnrolled || !enrollment) {
        enrollment = await prisma.enrollment.findUnique({
          where: {
            userId_courseId: {
              userId: employeeRecord.id,
              courseId,
            },
          },
        });
      }
    } else {
      const existing = await prisma.enrollment.findUnique({
        where: {
          userId_courseId: {
            userId: employeeRecord.id,
            courseId,
          },
        },
      });

      if (existing) {
        alreadyEnrolled = true;
        enrollment = existing;
      } else {
        enrollment = await prisma.enrollment.create({
          data: {
            userId: employeeRecord.id,
            courseId,
            status: "IN_PROGRESS",
            progress: 0,
            dueDate: dueDate ?? null,
          },
        });
      }
    }

    if (!alreadyEnrolled && dueDate && enrollment && !enrollment.dueDate) {
      enrollment = await prisma.enrollment.update({
        where: { id: enrollment.id },
        data: { dueDate },
      });
    }

    if (!alreadyEnrolled) {
      await notificationService.notifyEnrollment({
        userId: employeeRecord.id,
        courseId,
        courseTitle: course.title,
        enrolledBy: assignedBy ? `${assignedBy} (SkillForge)` : "SkillForge",
      });

      await prisma.auditLog
        .create({
          data: {
            actorName: assignedBy ? `${assignedBy} (SkillForge)` : "SkillForge Integration",
            action: "SkillForge Course Enrollment",
            detail: `Auto-enrolled '${employeeRecord.officialEmail}' (${employeeRecord.employeeCode}) into course '${course.title}' (#${courseId.toString()})`,
            type: "course",
            ipAddress: "SkillForge",
          },
        })
        .catch(() => {});
    }

    const idNum = Number(courseId);

    return {
      alreadyEnrolled,
      source: "SAKSHAM" as const,
      message: alreadyEnrolled
        ? `Employee '${employeeRecord.officialEmail}' is already enrolled in '${course.title}'.`
        : `Employee '${employeeRecord.officialEmail}' enrolled in '${course.title}'.`,
      enrollment: {
        courseId: Number.isSafeInteger(idNum) ? idNum : courseId.toString(),
        employeeEmail: employeeRecord.officialEmail,
        employeeCode: employeeRecord.employeeCode,
        status: enrollment?.status ?? "IN_PROGRESS",
        progress: Number(enrollment?.progress ?? 0),
        enrolledAt: enrollment?.enrolledAt ? enrollment.enrolledAt.toISOString() : null,
        dueDate: enrollment?.dueDate ? enrollment.dueDate.toISOString() : null,
      },
    };
  }

  async getLearnerProgress(filters: SkillForgeProgressFilters = {}) {
    const updatedSinceDate = parseOptionalIsoDate(filters.updatedSince, "updatedSince");
    const courseId =
      filters.courseId !== undefined && String(filters.courseId).trim() !== ""
        ? parsePositiveBigInt(filters.courseId, "courseId")
        : undefined;
    const email = filters.email?.trim();

    const where: any = {
      course: { isActive: true },
    };

    if (courseId !== undefined) {
      where.courseId = courseId;
    }

    if (email) {
      where.user = {
        officialEmail: { equals: email },
      };
    }

    if (updatedSinceDate) {
      where.OR = [
        { lastActivityAt: { gte: updatedSinceDate } },
        { completedAt: { gte: updatedSinceDate } },
        { enrolledAt: { gte: updatedSinceDate } },
      ];
    }

    const enrollments = await prisma.enrollment.findMany({
      where,
      select: {
        courseId: true,
        progress: true,
        status: true,
        completedAt: true,
        timeSpentSeconds: true,
        user: {
          select: {
            officialEmail: true,
          },
        },
      },
      orderBy: [{ lastActivityAt: "desc" }, { enrolledAt: "desc" }],
    });

    const records = enrollments.map((item) => {
      const cIdNum = Number(item.courseId);
      return {
        email: item.user.officialEmail,
        courseId: Number.isSafeInteger(cIdNum) ? cIdNum : item.courseId.toString(),
        progress: Number(item.progress),
        status: item.status,
        completedAt: item.completedAt ? item.completedAt.toISOString() : null,
        timeSpentSeconds: item.timeSpentSeconds,
      };
    });

    return {
      source: "SAKSHAM" as const,
      total: records.length,
      records,
    };
  }
}

export default new SkillForgeService();
