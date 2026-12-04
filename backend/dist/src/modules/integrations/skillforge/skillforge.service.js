"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const prisma_1 = __importDefault(require("../../../config/prisma"));
const AppError_1 = __importDefault(require("../../../utils/AppError"));
const course_service_1 = __importDefault(require("../../course/course.service"));
const notification_service_1 = __importDefault(require("../../notification/notification.service"));
function parsePositiveBigInt(value, fieldName) {
    if (value === undefined || value === null || String(value).trim() === "") {
        throw new AppError_1.default(`${fieldName} is required.`, 400, "VALIDATION_ERROR");
    }
    const raw = String(value).trim();
    if (!/^\d+$/.test(raw)) {
        throw new AppError_1.default(`${fieldName} must be a valid positive integer.`, 400, "VALIDATION_ERROR");
    }
    const parsed = BigInt(raw);
    if (parsed <= BigInt(0)) {
        throw new AppError_1.default(`${fieldName} must be greater than zero.`, 400, "VALIDATION_ERROR");
    }
    return parsed;
}
function parseOptionalIsoDate(value, fieldName) {
    if (value === undefined || value === null || String(value).trim() === "") {
        return undefined;
    }
    const parsed = new Date(String(value).trim());
    if (isNaN(parsed.getTime())) {
        throw new AppError_1.default(`${fieldName} must be a valid ISO date string.`, 400, "VALIDATION_ERROR");
    }
    return parsed;
}
function getFrontendBaseUrl() {
    const raw = process.env.FRONTEND_URL?.trim() || "http://localhost:3000";
    return raw.replace(/\/+$/, "");
}
function resolveCourseDuration(course) {
    const durationMinutes = course.exactDurationSeconds > 0
        ? Math.ceil(course.exactDurationSeconds / 60)
        : course.targetDurationMinutes ?? course.duration ?? 0;
    const durationHours = durationMinutes > 0 ? Math.round((durationMinutes / 60) * 10) / 10 : 0;
    return { durationMinutes, durationHours };
}
class SkillForgeService {
    async getPublishedCourses(filters = {}) {
        const updatedSinceDate = parseOptionalIsoDate(filters.updatedSince, "updatedSince");
        const search = filters.search?.trim();
        const where = {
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
        const courses = await prisma_1.default.course.findMany({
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
                source: "SAKSHAM",
                courseCode: course.courseCode ?? null,
                shortName: course.shortName?.trim() || course.title,
                title: course.title,
                shortDescription: course.shortDescription ?? "",
                description: course.description ?? "",
                durationMinutes,
                durationHours,
                status: "PUBLISHED",
                isActive: true,
                visible: true,
                courseUrl: `${frontendBaseUrl}/courses/${course.id.toString()}/preview`,
                createdAt: course.createdAt.toISOString(),
                updatedAt: course.updatedAt.toISOString(),
            };
        });
        return {
            source: "SAKSHAM",
            total: formattedCourses.length,
            courses: formattedCourses,
        };
    }
    async enrollLearner(input) {
        const courseId = parsePositiveBigInt(input.courseId, "courseId");
        const email = input.employeeEmail?.trim() || "";
        const code = input.employeeCode?.trim() || "";
        const assignedBy = input.assignedBy?.trim() || "";
        const dueDate = parseOptionalIsoDate(input.dueDate, "dueDate");
        if (!email && !code) {
            throw new AppError_1.default("employeeEmail or employeeCode is required.", 400, "VALIDATION_ERROR");
        }
        const course = await prisma_1.default.course.findUnique({
            where: { id: courseId },
            select: {
                id: true,
                title: true,
                status: true,
                isActive: true,
            },
        });
        if (!course || !course.isActive) {
            throw new AppError_1.default(`Course #${courseId.toString()} not found.`, 404, "COURSE_NOT_FOUND");
        }
        if (course.status !== "PUBLISHED") {
            throw new AppError_1.default(`Course #${courseId.toString()} is not published (status: ${course.status}) and cannot be assigned.`, 400, "COURSE_NOT_PUBLISHED");
        }
        // Match learner by officialEmail first (case-insensitive), falling back to employeeCode
        let account = email
            ? await prisma_1.default.userAccount.findFirst({
                where: {
                    employee: { officialEmail: { equals: email } },
                },
                include: { employee: true },
            })
            : null;
        let matchedIdentifier = email;
        if (!account && code) {
            account = await prisma_1.default.userAccount.findFirst({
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
                ? await prisma_1.default.employee.findFirst({
                    where: { officialEmail: { equals: email } },
                })
                : null;
            if (!employeeRecord && code) {
                employeeRecord = await prisma_1.default.employee.findFirst({
                    where: { employeeCode: { equals: code } },
                });
            }
        }
        if (!employeeRecord) {
            throw new AppError_1.default(`Employee not found in Saksham for '${email || code}'.`, 404, "EMPLOYEE_NOT_FOUND");
        }
        if (employeeRecord.employmentStatus !== "ACTIVE" || (account && !account.isActive)) {
            throw new AppError_1.default(`Employee '${employeeRecord.officialEmail}' is inactive in Saksham.`, 400, "EMPLOYEE_INACTIVE");
        }
        let alreadyEnrolled = false;
        let enrollment;
        if (account && account.id === account.employeeId) {
            // Reuse standard courseService enrollment logic when UserAccount ID aligns with Employee FK
            const result = await course_service_1.default.adminEnrollUser(courseId, matchedIdentifier);
            alreadyEnrolled = result.alreadyEnrolled;
            enrollment = result.enrollment;
            if (alreadyEnrolled || !enrollment) {
                enrollment = await prisma_1.default.enrollment.findUnique({
                    where: {
                        userId_courseId: {
                            userId: employeeRecord.id,
                            courseId,
                        },
                    },
                });
            }
        }
        else {
            const existing = await prisma_1.default.enrollment.findUnique({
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
            }
            else {
                enrollment = await prisma_1.default.enrollment.create({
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
            enrollment = await prisma_1.default.enrollment.update({
                where: { id: enrollment.id },
                data: { dueDate },
            });
        }
        if (!alreadyEnrolled) {
            await notification_service_1.default.notifyEnrollment({
                userId: employeeRecord.id,
                courseId,
                courseTitle: course.title,
                enrolledBy: assignedBy ? `${assignedBy} (SkillForge)` : "SkillForge",
            });
            await prisma_1.default.auditLog
                .create({
                data: {
                    actorName: assignedBy ? `${assignedBy} (SkillForge)` : "SkillForge Integration",
                    action: "SkillForge Course Enrollment",
                    detail: `Auto-enrolled '${employeeRecord.officialEmail}' (${employeeRecord.employeeCode}) into course '${course.title}' (#${courseId.toString()})`,
                    type: "course",
                    ipAddress: "SkillForge",
                },
            })
                .catch(() => { });
        }
        const idNum = Number(courseId);
        return {
            alreadyEnrolled,
            source: "SAKSHAM",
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
    async getLearnerProgress(filters = {}) {
        const updatedSinceDate = parseOptionalIsoDate(filters.updatedSince, "updatedSince");
        const courseId = filters.courseId !== undefined && String(filters.courseId).trim() !== ""
            ? parsePositiveBigInt(filters.courseId, "courseId")
            : undefined;
        const email = filters.email?.trim();
        const where = {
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
        const enrollments = await prisma_1.default.enrollment.findMany({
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
            source: "SAKSHAM",
            total: records.length,
            records,
        };
    }
}
exports.default = new SkillForgeService();
