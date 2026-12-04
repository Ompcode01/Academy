"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardStats = void 0;
const prisma_1 = __importDefault(require("../config/prisma"));
const getDashboardStats = async (userContext) => {
    const { role, employeeId, departmentId } = userContext;
    const toBigIntSafe = (val) => {
        if (!val)
            return null;
        try {
            const str = String(val).trim();
            if (!str || isNaN(Number(str)))
                return null;
            return BigInt(str);
        }
        catch {
            return null;
        }
    };
    const empId = toBigIntSafe(employeeId);
    const deptId = toBigIntSafe(departmentId);
    const superAdminOrAdminCreator = {
        creator: {
            assignedRoles: {
                some: {
                    role: {
                        roleCode: { in: ["SUPER_ADMIN", "ADMIN"] },
                    },
                    isActive: true,
                },
            },
        },
    };
    // Build course filter based on role
    let courseWhere = { isActive: true };
    switch (role) {
        case "SUPER_ADMIN":
            break;
        case "ADMIN":
            courseWhere.OR = [
                ...(deptId !== null ? [{ departmentId: deptId }] : []),
                { departmentId: null },
            ];
            break;
        case "TEACHER":
            courseWhere.OR = [
                ...(empId !== null ? [{ creatorId: empId }, { teachers: { some: { teacherId: empId } } }] : []),
                ...(deptId !== null ? [{ departmentId: deptId }] : []),
                { departmentId: null },
                { departmentId: BigInt(5) },
                superAdminOrAdminCreator,
            ];
            break;
        case "LEARNER":
            courseWhere.status = "PUBLISHED";
            courseWhere.OR = [
                ...(deptId !== null ? [{ departmentId: deptId }] : []),
                { departmentId: null },
                superAdminOrAdminCreator,
            ];
            break;
        case "GUEST":
            courseWhere.status = "PUBLISHED";
            break;
        default:
            courseWhere.status = "PUBLISHED";
    }
    // Build enrollment filter based on role
    let enrollmentWhere = { course: { isActive: true } };
    if (role === "LEARNER" && empId !== null) {
        enrollmentWhere.userId = empId;
    }
    else if (role === "TEACHER" || role === "ADMIN") {
        enrollmentWhere.courseId = {
            in: (await prisma_1.default.course.findMany({
                where: courseWhere,
                select: { id: true },
            })).map((c) => c.id),
        };
    }
    const [coursesCount, publishedCoursesCount, draftCoursesCount, employeesCount, departmentsCount, enrollmentsCount, completedEnrollments,] = await Promise.all([
        prisma_1.default.course.count({ where: courseWhere }),
        prisma_1.default.course.count({ where: { ...courseWhere, status: "PUBLISHED" } }),
        prisma_1.default.course.count({ where: { ...courseWhere, status: "DRAFT" } }),
        role === "SUPER_ADMIN"
            ? prisma_1.default.employee.count({ where: { employmentStatus: "ACTIVE" } })
            : role === "ADMIN"
                ? prisma_1.default.employee.count({ where: { ...(deptId !== null ? { departmentId: deptId } : {}), employmentStatus: "ACTIVE" } })
                : prisma_1.default.employee.count({ where: { employmentStatus: "ACTIVE" } }),
        prisma_1.default.department.count({ where: { isActive: true } }),
        prisma_1.default.enrollment.count({ where: enrollmentWhere }),
        prisma_1.default.enrollment.count({ where: { ...enrollmentWhere, status: "COMPLETED" } }),
    ]);
    const completionRate = enrollmentsCount > 0
        ? Math.round((completedEnrollments / enrollmentsCount) * 100 * 10) / 10
        : 0;
    // Calculate total issued certificates from issuedCertificate table
    const totalCertificatesIssued = await prisma_1.default.issuedCertificate.count();
    // For Teacher / Admin assignment evaluation metrics
    const teacherCourseIds = (await prisma_1.default.course.findMany({
        where: courseWhere,
        select: { id: true },
    })).map((c) => c.id);
    const [pendingAssignmentsCount, approvedAssignmentsCount,] = await Promise.all([
        prisma_1.default.assessmentSubmission.count({
            where: {
                submissionType: { in: ["ASSIGNMENT", "FEEDBACK"] },
                courseId: { in: teacherCourseIds },
                status: { in: ["SUBMITTED", "PENDING"] },
            },
        }),
        prisma_1.default.assessmentSubmission.count({
            where: {
                submissionType: { in: ["ASSIGNMENT", "FEEDBACK"] },
                courseId: { in: teacherCourseIds },
                status: { in: ["GRADED", "EVALUATED", "APPROVED", "PASSED"] },
            },
        }),
    ]);
    return {
        coursesCount,
        publishedCoursesCount,
        draftCoursesCount,
        employeesCount,
        departmentsCount,
        activeEnrollments: enrollmentsCount,
        completedEnrollments,
        completionRate,
        totalCertificatesIssued,
        pendingAssignmentsCount,
        approvedAssignmentsCount,
    };
};
exports.getDashboardStats = getDashboardStats;
