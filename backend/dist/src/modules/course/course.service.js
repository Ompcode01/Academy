"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const course_repository_1 = __importDefault(require("./course.repository"));
const prisma_1 = __importDefault(require("../../config/prisma"));
const XLSX = __importStar(require("xlsx"));
const notification_service_1 = __importDefault(require("../notification/notification.service"));
const guestGrant_service_1 = __importDefault(require("../../services/guestGrant.service"));
const AppError_1 = __importDefault(require("../../utils/AppError"));
const durationCalculator_1 = require("../../utils/durationCalculator");
class CourseService {
    async getAllCourses(filters = {}, userContext) {
        // Build role-scoped where clause
        const scopeWhere = await this.buildScopeFilter(userContext);
        const result = await course_repository_1.default.findAll(filters, scopeWhere);
        // Enrich courses with creatorInfo for Guest/Learner/Admin UI
        const enrichedCourses = result.courses.map((course) => {
            const creatorRoles = course.creator?.assignedRoles?.map((r) => r.role?.roleCode) || [];
            const creatorRole = creatorRoles.includes("SUPER_ADMIN")
                ? "SUPER_ADMIN"
                : creatorRoles.includes("ADMIN")
                    ? "ADMIN"
                    : "TEACHER";
            const creatorName = course.creator
                ? `${course.creator.firstName} ${course.creator.lastName}`
                : "System Administrator";
            const creatorDepartment = course.department?.departmentName || course.creator?.department?.departmentName || "Global Organization";
            return {
                ...course,
                creatorInfo: {
                    creatorRole,
                    creatorName,
                    creatorDepartment,
                },
            };
        });
        return {
            ...result,
            courses: enrichedCourses,
        };
    }
    /**
     * Build Prisma where-clause additions based on the user's role:
     * - SUPER_ADMIN: all courses (no extra filter)
     * - ADMIN: courses in their department OR created by SUPER_ADMIN / ADMIN OR global courses OR created by themselves
     * - TEACHER: courses in their department OR created by SUPER_ADMIN / ADMIN OR global courses OR created by themselves
     * - LEARNER: PUBLISHED courses in their department OR created by SUPER_ADMIN / ADMIN OR global published courses
     * - GUEST: only PUBLISHED courses permitted by GuestAccessGrant
     */
    async buildScopeFilter(userContext) {
        if (!userContext)
            return {};
        const { role, employeeId, departmentId } = userContext;
        switch (role) {
            case "SUPER_ADMIN":
                return {}; // Super Admin sees all courses across all departments
            case "ADMIN":
                return {
                    OR: [
                        { departmentId: null },
                        { departmentId: BigInt(5) },
                        ...(departmentId ? [{ departmentId }] : []),
                        ...(employeeId ? [{ creatorId: employeeId }] : []),
                        ...(employeeId ? [{ teachers: { some: { teacherId: employeeId } } }] : []),
                    ],
                };
            case "TEACHER":
                return {
                    OR: [
                        { departmentId: null },
                        { departmentId: BigInt(5) },
                        ...(departmentId ? [{ departmentId }] : []),
                        ...(employeeId ? [{ teachers: { some: { teacherId: employeeId } } }] : []),
                        ...(employeeId ? [{ creatorId: employeeId }] : []),
                    ],
                };
            case "LEARNER":
                return {
                    status: "PUBLISHED",
                    OR: [
                        { departmentId: null },
                        { departmentId: BigInt(5) },
                        ...(departmentId ? [{ departmentId }] : []),
                        ...(employeeId ? [{ enrollments: { some: { userId: employeeId } } }] : []),
                    ],
                };
            case "GUEST": {
                const { isGlobal, departmentIds } = await guestGrant_service_1.default.getGuestPermittedDepartmentIds(employeeId);
                if (isGlobal) {
                    return { status: "PUBLISHED" };
                }
                return {
                    status: "PUBLISHED",
                    OR: [
                        { departmentId: null },
                        { departmentId: BigInt(5) },
                        ...(departmentIds.length > 0 ? [{ departmentId: { in: departmentIds } }] : []),
                    ],
                };
            }
            default:
                return { status: "PUBLISHED" };
        }
    }
    async getCourseById(id, userContext) {
        const course = await course_repository_1.default.findById(id);
        if (!course) {
            throw new AppError_1.default("Course not found", 404);
        }
        // Determine creator role & info
        const creatorRoles = course.creator?.assignedRoles?.map((r) => r.role?.roleCode) || [];
        const creatorRole = creatorRoles.includes("SUPER_ADMIN")
            ? "SUPER_ADMIN"
            : creatorRoles.includes("ADMIN")
                ? "ADMIN"
                : "TEACHER";
        const creatorName = course.creator
            ? `${course.creator.firstName} ${course.creator.lastName}`
            : "System Administrator";
        const creatorDepartment = course.department
            ? course.department.departmentName
            : course.creator?.department?.departmentName || "Global Organization";
        const creatorInfo = {
            creatorRole,
            creatorName,
            creatorDepartment,
        };
        // If user is GUEST, enforce scope & sanitize sensitive content URLs & assessment payloads
        if (userContext?.role === "GUEST") {
            if (course.status !== "PUBLISHED") {
                throw new Error("Course is not available in Guest Preview mode.");
            }
            // Check Guest grant permission
            const { isGlobal, departmentIds } = await guestGrant_service_1.default.getGuestPermittedDepartmentIds(userContext.employeeId);
            if (!isGlobal) {
                const courseDeptId = course.departmentId;
                const isPermittedDept = courseDeptId ? departmentIds.some((d) => d.toString() === courseDeptId.toString()) : true;
                if (!isPermittedDept) {
                    throw new Error("Access Denied: Guest access permission not granted for this department's courses.");
                }
            }
            // Sanitize learning content items to prevent payload exposure
            const sanitizedSections = (course.sections || []).map((sec) => ({
                ...sec,
                contents: (sec.contents || []).map((cnt) => ({
                    ...cnt,
                    contentUrl: null,
                    quizConfigJson: null,
                    assignmentConfigJson: null,
                    metaData: null,
                    fileSize: null,
                    isLockedForGuest: true,
                })),
            }));
            return {
                ...course,
                sections: sanitizedSections,
                creatorInfo,
                isGuestPreview: true,
            };
        }
        // Ensure Feedback sections are ALWAYS sorted at the very end of the curriculum sections list
        if (course.sections && course.sections.length > 1) {
            const normalSections = [];
            const feedbackSections = [];
            for (const sec of course.sections) {
                const isFb = sec.title?.trim().toLowerCase().includes("course feedback") ||
                    sec.title?.trim().toLowerCase().includes("end-of-course feedback") ||
                    (Array.isArray(sec.contents) &&
                        sec.contents.some((c) => c.contentType?.toUpperCase() === "FEEDBACK"));
                if (isFb)
                    feedbackSections.push(sec);
                else
                    normalSections.push(sec);
            }
            course.sections = [...normalSections, ...feedbackSections];
        }
        return {
            ...course,
            creatorInfo,
        };
    }
    async createCourse(data) {
        const isDraft = String(data.status || "").toUpperCase() === "DRAFT";
        const { teacherIds, enrolledUserIds, sections, ...createFields } = data;
        if (createFields.courseCode) {
            createFields.courseCode = createFields.courseCode.trim().toUpperCase();
            const existingWithCode = await prisma_1.default.course.findFirst({
                where: { courseCode: createFields.courseCode },
            });
            if (existingWithCode) {
                // If code conflict, append a unique suffix
                createFields.courseCode = `${createFields.courseCode}-${Date.now().toString().slice(-3)}`;
            }
        }
        const course = await course_repository_1.default.create(createFields);
        if (sections && Array.isArray(sections) && sections.length > 0) {
            await this.saveCourseSectionsAndContents(course.id, sections, undefined, isDraft);
        }
        if (teacherIds && teacherIds.length > 0) {
            await this.assignTeachers(course.id, teacherIds);
        }
        if (enrolledUserIds && enrolledUserIds.length > 0) {
            const uniqueUserIds = Array.from(new Set(enrolledUserIds));
            for (const uIdStr of uniqueUserIds) {
                try {
                    const uId = BigInt(uIdStr);
                    await prisma_1.default.enrollment.upsert({
                        where: {
                            userId_courseId: {
                                userId: uId,
                                courseId: course.id,
                            },
                        },
                        create: {
                            userId: uId,
                            courseId: course.id,
                            status: "IN_PROGRESS",
                            progress: 0,
                        },
                        update: {},
                    });
                }
                catch (e) {
                    console.error("Batch enrollment error for user:", uIdStr, e);
                }
            }
        }
        // Trigger course creation and enrollment notifications. A draft is not yet
        // visible to anyone, so it is announced only once it is actually published.
        if (!isDraft) {
            notification_service_1.default.notifyCourseCreated({
                id: course.id,
                title: course.title,
                departmentId: course.departmentId,
                creatorId: course.creatorId,
            });
        }
        return this.getCourseById(course.id);
    }
    /**
     * Look up a category to hang an unfinished draft on when the author never got
     * as far as choosing one. Courses require a category at the database level,
     * so a draft needs something to point at.
     */
    async getFallbackCategoryId() {
        const category = await prisma_1.default.category.findFirst({
            where: { isActive: true },
            orderBy: { id: "asc" },
            select: { id: true },
        });
        return category?.id ?? null;
    }
    async saveCourseSectionsAndContents(courseId, sections, existingSections, isDraft = false) {
        if (!sections || !Array.isArray(sections) || sections.length === 0)
            return;
        // Build lookup map of existing content item configs by title to preserve legacy data if needed
        const existingContentMap = new Map();
        if (existingSections && Array.isArray(existingSections)) {
            existingSections.forEach((sec) => {
                (sec.contents || []).forEach((cnt) => {
                    if (cnt.title) {
                        existingContentMap.set(cnt.title.trim().toLowerCase(), cnt);
                    }
                });
            });
        }
        // Partition sections so Feedback sections are created last (highest sectionOrder)
        // AND deduplicate feedback sections so only 1 feedback section is created per course
        const normalSecs = [];
        let singleFbSec = null;
        for (const sec of sections) {
            const secTitleLower = (sec.title || "").trim().toLowerCase();
            const isFb = secTitleLower.includes("course feedback") ||
                secTitleLower.includes("end-of-course feedback") ||
                secTitleLower.includes("feedback & evaluation") ||
                (Array.isArray(sec.contents) &&
                    sec.contents.length > 0 &&
                    sec.contents.some((c) => (c.contentType || "").toUpperCase().includes("FEEDBACK")));
            if (isFb)
                singleFbSec = sec;
            else
                normalSecs.push(sec);
        }
        const orderedSections = [...normalSecs, ...(singleFbSec ? [singleFbSec] : [])];
        let courseTotalExactSecs = 0;
        let hasFeedbackInCourse = false;
        const seenContentKeysInCourse = new Set();
        for (let sIdx = 0; sIdx < orderedSections.length; sIdx++) {
            const secData = orderedSections[sIdx];
            const sectionTitle = secData.title || `Module ${sIdx + 1}`;
            const targetSecMins = secData.targetDurationMinutes || secData.targetDuration || (secData.durationHours ? secData.durationHours * 60 : null);
            const section = await prisma_1.default.courseSection.create({
                data: {
                    courseId,
                    title: sectionTitle,
                    description: secData.description || null,
                    sectionOrder: sIdx + 1,
                    targetDurationMinutes: targetSecMins ? Number(targetSecMins) : null,
                    isPublished: !isDraft,
                },
            });
            const contentsList = (secData.contents && Array.isArray(secData.contents)) ? secData.contents : [];
            let sectionExactSecs = 0;
            // Pass 1: Partition into non-Udemy and Udemy contents
            const nonUdemyContents = [];
            const udemyContents = [];
            for (const cnt of contentsList) {
                const cType = (cnt.contentType || "LESSON").toUpperCase().trim();
                if (cType === "UDEMY" || cType === "EXTERNAL") {
                    udemyContents.push(cnt);
                }
                else {
                    nonUdemyContents.push(cnt);
                }
            }
            let otherContentsSumSeconds = 0;
            const contentsToInsert = [];
            for (let cIdx = 0; cIdx < nonUdemyContents.length; cIdx++) {
                const cntData = nonUdemyContents[cIdx];
                const cntTypeUpper = (cntData.contentType || "LESSON").toUpperCase().trim();
                const isFbItem = cntTypeUpper === "FEEDBACK" || cntTypeUpper === "FEEDBACK_SURVEY" || cntTypeUpper === "SURVEY";
                if (isFbItem) {
                    if (hasFeedbackInCourse) {
                        // Skip adding duplicate feedback survey to this course
                        continue;
                    }
                    hasFeedbackInCourse = true;
                }
                const cntTitleKey = (cntData.title || "").trim().toLowerCase();
                const contentKey = `${cntTypeUpper}:${cntTitleKey}`;
                if (seenContentKeysInCourse.has(contentKey)) {
                    // Skip duplicate content item in this course
                    continue;
                }
                seenContentKeysInCourse.add(contentKey);
                const existingCnt = existingContentMap.get(cntTitleKey);
                // 1. Resolve quizConfigJson
                let quizJson = null;
                if (typeof cntData.quizConfigJson === "object" && cntData.quizConfigJson !== null) {
                    quizJson = JSON.stringify(cntData.quizConfigJson);
                }
                else if (typeof cntData.quizConfigJson === "string" && cntData.quizConfigJson.trim() !== "") {
                    quizJson = cntData.quizConfigJson.trim();
                }
                else if (typeof cntData.feedbackConfigJson === "object" && cntData.feedbackConfigJson !== null) {
                    quizJson = JSON.stringify(cntData.feedbackConfigJson);
                }
                else if (typeof cntData.feedbackConfigJson === "string" && cntData.feedbackConfigJson.trim() !== "") {
                    quizJson = cntData.feedbackConfigJson.trim();
                }
                else if (typeof cntData.feedbackConfig === "object" && cntData.feedbackConfig !== null) {
                    quizJson = JSON.stringify(cntData.feedbackConfig);
                }
                else if (typeof cntData.quizConfig === "object" && cntData.quizConfig !== null) {
                    quizJson = JSON.stringify(cntData.quizConfig);
                }
                else if (cntData.questions && Array.isArray(cntData.questions) && cntData.questions.length > 0) {
                    quizJson = JSON.stringify({
                        title: cntData.title || "Quiz Assessment",
                        questions: cntData.questions,
                        totalMarks: cntData.maxMarks || cntData.totalMarks || 100,
                        durationMinutes: cntData.duration || 15,
                        passingPercentage: cntData.passingPercentage || 70,
                    });
                }
                else if (existingCnt && existingCnt.quizConfigJson) {
                    quizJson = typeof existingCnt.quizConfigJson === "string" ? existingCnt.quizConfigJson : JSON.stringify(existingCnt.quizConfigJson);
                }
                // 2. Resolve assignmentConfigJson
                let assignmentJson = null;
                if (typeof cntData.assignmentConfigJson === "object" && cntData.assignmentConfigJson !== null) {
                    assignmentJson = JSON.stringify(cntData.assignmentConfigJson);
                }
                else if (typeof cntData.assignmentConfigJson === "string" && cntData.assignmentConfigJson.trim() !== "") {
                    assignmentJson = cntData.assignmentConfigJson.trim();
                }
                else if (typeof cntData.assignmentConfig === "object" && cntData.assignmentConfig !== null) {
                    assignmentJson = JSON.stringify(cntData.assignmentConfig);
                }
                else if (existingCnt && existingCnt.assignmentConfigJson) {
                    assignmentJson = typeof existingCnt.assignmentConfigJson === "string" ? existingCnt.assignmentConfigJson : JSON.stringify(existingCnt.assignmentConfigJson);
                }
                else if (cntData.contentType === "ASSIGNMENT") {
                    assignmentJson = JSON.stringify({
                        title: cntData.title || "Practical Assignment",
                        instructions: cntData.description || cntData.instructions || "Complete practical assignment.",
                        maxMarks: cntData.maxMarks || cntData.maxScore || 100,
                        deadline: cntData.deadline || cntData.dueDate || "",
                        allowedFileTypes: cntData.allowedFileTypes || ["PDF", "DOC", "DOCX", "ZIP"],
                    });
                }
                let customDurationMins = cntData.duration || cntData.durationMinutes || null;
                if (!customDurationMins && assignmentJson) {
                    try {
                        const p = JSON.parse(assignmentJson);
                        if (p && (p.durationMinutes || p.duration)) {
                            customDurationMins = Number(p.durationMinutes || p.duration);
                        }
                    }
                    catch (_) { }
                }
                const calcRes = (0, durationCalculator_1.calculateContentDuration)({
                    contentType: cntData.contentType || "LESSON",
                    contentUrl: cntData.contentUrl || cntData.videoUrl || null,
                    description: cntData.description || cntData.instructions || null,
                    durationMinutes: customDurationMins,
                    pageCount: cntData.pageCount || cntData.pages || null,
                    slideCount: cntData.slideCount || cntData.slides || null,
                    wordCount: cntData.wordCount || cntData.words || null,
                    questions: cntData.questions || null,
                    quizConfigJson: quizJson,
                    assignmentConfigJson: assignmentJson,
                });
                otherContentsSumSeconds += calcRes.exactDurationSeconds;
                contentsToInsert.push({
                    sectionId: section.id,
                    title: cntData.title || `Content ${cIdx + 1}`,
                    contentType: cntData.contentType || "LESSON",
                    contentUrl: cntData.contentUrl || cntData.videoUrl || null,
                    description: cntData.description || cntData.instructions || null,
                    duration: calcRes.durationMinutes,
                    exactDurationSeconds: calcRes.exactDurationSeconds,
                    durationSource: calcRes.durationSource,
                    durationMetadata: JSON.stringify(calcRes.metadata),
                    contentOrder: cntData.contentOrder || cIdx + 1,
                    isMandatory: true,
                    isPublished: !isDraft,
                    quizConfigJson: quizJson,
                    assignmentConfigJson: assignmentJson,
                });
            }
            // Pass 2: Calculate Udemy contents with provisional time allocation
            for (let cIdx = 0; cIdx < udemyContents.length; cIdx++) {
                const cntData = udemyContents[cIdx];
                const calcRes = (0, durationCalculator_1.calculateContentDuration)({
                    contentType: cntData.contentType || "UDEMY",
                    contentUrl: cntData.contentUrl || cntData.videoUrl || null,
                    description: cntData.description || cntData.instructions || null,
                    durationMinutes: cntData.duration || cntData.durationMinutes || null,
                    targetSectionMinutes: targetSecMins ? Number(targetSecMins) : 60,
                    otherContentsSumSeconds,
                });
                if (calcRes.blocked) {
                    throw new Error(calcRes.blockReason || "Target section duration exceeded. Cannot allocate time for Udemy content.");
                }
                contentsToInsert.push({
                    sectionId: section.id,
                    title: cntData.title || `Udemy Content`,
                    contentType: cntData.contentType || "UDEMY",
                    contentUrl: cntData.contentUrl || cntData.videoUrl || null,
                    description: cntData.description || cntData.instructions || null,
                    duration: calcRes.durationMinutes,
                    exactDurationSeconds: calcRes.exactDurationSeconds,
                    durationSource: calcRes.durationSource,
                    durationMetadata: JSON.stringify({ ...calcRes.metadata, warning: calcRes.warning }),
                    contentOrder: cntData.contentOrder || nonUdemyContents.length + cIdx + 1,
                    isMandatory: true,
                    isPublished: !isDraft,
                    quizConfigJson: null,
                    assignmentConfigJson: null,
                });
            }
            for (const itemData of contentsToInsert) {
                await prisma_1.default.learningContent.create({ data: itemData });
                sectionExactSecs += itemData.exactDurationSeconds;
            }
            await prisma_1.default.courseSection.update({
                where: { id: section.id },
                data: { exactDurationSeconds: sectionExactSecs },
            });
            courseTotalExactSecs += sectionExactSecs;
        }
        const rounded = (0, durationCalculator_1.formatRoundedDuration)(courseTotalExactSecs);
        await prisma_1.default.course.update({
            where: { id: courseId },
            data: {
                exactDurationSeconds: courseTotalExactSecs,
                duration: rounded.roundedHours,
            },
        });
    }
    async updateCourse(id, data, userContext) {
        const isDraft = String(data.status || "").toUpperCase() === "DRAFT";
        const existing = await this.getCourseById(id);
        if (data.courseCode) {
            data.courseCode = data.courseCode.trim().toUpperCase();
            const existingWithCode = await prisma_1.default.course.findFirst({
                where: {
                    courseCode: data.courseCode,
                    id: { not: id },
                },
            });
            if (existingWithCode) {
                // Append suffix if conflict with another course
                data.courseCode = `${data.courseCode}-${Date.now().toString().slice(-3)}`;
            }
        }
        const existingSections = existing?.sections || [];
        // Rule 11 & Teacher Assignment Guard: Teachers can ONLY edit assigned or created courses
        if (userContext?.role === "TEACHER") {
            const teacherEmpId = userContext.employeeId ? BigInt(userContext.employeeId) : null;
            const isCreator = existing?.creatorId && teacherEmpId ? existing.creatorId === teacherEmpId : false;
            const isAssignedTeacher = (existing?.teachers || []).some((t) => (t.teacherId ? BigInt(t.teacherId) === teacherEmpId : BigInt(t.teacher?.id || t.id) === teacherEmpId));
            if (!isCreator && !isAssignedTeacher) {
                throw new Error("Forbidden: You can only edit courses assigned to you as a teacher.");
            }
            delete data.departmentId;
            delete data.enrolledUserIds;
            delete data.teacherIds;
            delete data.enrollmentType;
        }
        const { enrolledUserIds, teacherIds, sections, ...courseData } = data;
        courseData.updatedAt = new Date();
        const course = await course_repository_1.default.update(id, courseData);
        // A draft is a mirror of the builder's current state, so an empty array is a
        // meaningful instruction ("the author deleted every module") and must clear
        // the stored sections. For a published save an empty array is treated as
        // "nothing to change", preserving the existing curriculum.
        if (Array.isArray(sections) && (sections.length > 0 || isDraft)) {
            // Soft-delete existing learning contents AND course sections for clean update
            await prisma_1.default.learningContent.updateMany({
                where: { section: { courseId: id } },
                data: { isActive: false },
            });
            await prisma_1.default.courseSection.updateMany({
                where: { courseId: id },
                data: { isActive: false },
            });
            await this.saveCourseSectionsAndContents(id, sections, existingSections, isDraft);
        }
        else if (!isDraft) {
            // Publishing without resending the curriculum: bring any sections and
            // contents that were written while this was a draft live with the course.
            await prisma_1.default.courseSection.updateMany({
                where: { courseId: id, isActive: true, isPublished: false },
                data: { isPublished: true },
            });
            await prisma_1.default.learningContent.updateMany({
                where: { section: { courseId: id, isActive: true }, isPublished: false },
                data: { isPublished: true },
            });
        }
        if (teacherIds && userContext?.role !== "TEACHER") {
            await this.assignTeachers(id, teacherIds);
        }
        if (enrolledUserIds && enrolledUserIds.length > 0 && userContext?.role !== "TEACHER") {
            const uniqueUserIds = Array.from(new Set(enrolledUserIds));
            for (const uIdStr of uniqueUserIds) {
                try {
                    const uId = BigInt(uIdStr);
                    const isNew = !(await prisma_1.default.enrollment.findUnique({ where: { userId_courseId: { userId: uId, courseId: course.id } } }));
                    await prisma_1.default.enrollment.upsert({
                        where: {
                            userId_courseId: {
                                userId: uId,
                                courseId: course.id,
                            },
                        },
                        create: {
                            userId: uId,
                            courseId: course.id,
                            status: "IN_PROGRESS",
                            progress: 0,
                        },
                        update: {},
                    });
                    if (isNew) {
                        notification_service_1.default.notifyEnrollment({
                            userId: uId,
                            courseId: course.id,
                            courseTitle: course.title,
                            enrolledBy: userContext?.username || "Administrator",
                        });
                        notification_service_1.default.syncLearnerCalendarEventsOnEnrollment(uId, course.id);
                    }
                }
                catch (e) {
                    console.error("Batch enrollment error for user:", uIdStr, e);
                }
            }
        }
        // Rule 7, 8, 13: Notify enrolled learners & creators/admins about content
        // updates. Autosaving an unfinished draft is not a content update anyone
        // should be paged about, so drafts are skipped.
        if (!isDraft) {
            const updaterName = userContext?.username || "Instructor";
            const updaterRole = userContext?.role || "TEACHER";
            notification_service_1.default.notifyCourseUpdated({
                courseId: id,
                courseTitle: course.title,
                updaterName,
                updaterRole,
                addedOrUpdatedTitle: data.title || "Curriculum & Lessons",
                contentType: "Course Update",
            });
        }
        return this.getCourseById(id);
    }
    async deleteCourse(id, forcePermanent = false) {
        const existing = await prisma_1.default.course.findUnique({ where: { id } });
        if (!existing) {
            throw new AppError_1.default("Course not found or already deleted", 404);
        }
        const isAlreadyArchived = existing.status === "ARCHIVED" || !existing.isActive;
        // If course is already archived/inactive or forcePermanent flag is set, permanently delete from DB
        if (forcePermanent || isAlreadyArchived) {
            await prisma_1.default.$transaction([
                prisma_1.default.userLessonProgress.deleteMany({ where: { courseId: id } }),
                prisma_1.default.assessmentSubmission.deleteMany({ where: { courseId: id } }),
                prisma_1.default.issuedCertificate.deleteMany({ where: { courseId: id } }),
                prisma_1.default.event.updateMany({ where: { courseId: id }, data: { courseId: null } }),
                prisma_1.default.courseTeacher.deleteMany({ where: { courseId: id } }),
                prisma_1.default.certificateTemplate.deleteMany({ where: { courseId: id } }),
                prisma_1.default.enrollment.deleteMany({ where: { courseId: id } }),
                prisma_1.default.course.delete({ where: { id } }),
            ]);
            return { id: id.toString(), deleted: true, permanentlyDeleted: true };
        }
        // Soft-delete / Archive active or draft course on first delete action
        await prisma_1.default.$transaction([
            prisma_1.default.courseSection.updateMany({ where: { courseId: id }, data: { isActive: false } }),
            prisma_1.default.course.update({ where: { id }, data: { status: "ARCHIVED", isActive: false } }),
        ]);
        return { id: id.toString(), deleted: true, archived: true };
    }
    async assignTeachers(courseId, teacherIdStrs) {
        // Delete existing teachers not in list and insert new ones
        const teacherIds = teacherIdStrs.map((s) => BigInt(s));
        await prisma_1.default.courseTeacher.deleteMany({
            where: {
                courseId,
                teacherId: { notIn: teacherIds },
            },
        });
        for (const tId of teacherIds) {
            await prisma_1.default.courseTeacher.upsert({
                where: {
                    courseId_teacherId: {
                        courseId,
                        teacherId: tId,
                    },
                },
                create: {
                    courseId,
                    teacherId: tId,
                },
                update: {},
            });
        }
        // Notify assigned teachers
        const cObj = await prisma_1.default.course.findUnique({ where: { id: courseId }, select: { title: true } });
        if (cObj && teacherIds.length > 0) {
            notification_service_1.default.notifyTeacherAssigned({
                courseId,
                courseTitle: cObj.title,
                teacherIds,
            });
        }
    }
    async verifyUser(identifier) {
        const trimmed = identifier.trim();
        if (!trimmed) {
            throw new Error("Username or email is required");
        }
        let account = await prisma_1.default.userAccount.findFirst({
            where: {
                OR: [
                    { username: { equals: trimmed } },
                    { employee: { officialEmail: { equals: trimmed } } },
                    { employee: { employeeCode: { equals: trimmed } } },
                ],
            },
            include: {
                employee: true,
            },
        });
        if (!account) {
            account = await prisma_1.default.userAccount.findFirst({
                where: {
                    OR: [
                        { username: { contains: trimmed } },
                        { employee: { officialEmail: { contains: trimmed } } },
                        { employee: { employeeCode: { contains: trimmed } } },
                        { employee: { firstName: { contains: trimmed } } },
                        { employee: { lastName: { contains: trimmed } } },
                    ],
                },
                include: {
                    employee: true,
                },
            });
        }
        if (!account) {
            throw new Error(`User '${trimmed}' not found in system database.`);
        }
        if (!account.isActive || account.employee.employmentStatus !== "ACTIVE") {
            throw new Error(`User '${trimmed}' account is inactive.`);
        }
        return {
            userId: account.id.toString(),
            username: account.username,
            email: account.employee.officialEmail,
            name: `${account.employee.firstName} ${account.employee.lastName}`,
        };
    }
    async verifyBulkFile(fileBuffer) {
        const workbook = XLSX.read(fileBuffer, { type: "buffer" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        const identifiers = [];
        rows.forEach((row) => {
            if (!row || row.length === 0)
                return;
            const cellVal = String(row[0] || "").trim();
            const lower = cellVal.toLowerCase();
            if (cellVal &&
                lower !== "username" &&
                lower !== "email" &&
                lower !== "employee username" &&
                lower !== "user name") {
                identifiers.push(cellVal);
            }
        });
        if (identifiers.length === 0) {
            const jsonRows = XLSX.utils.sheet_to_json(worksheet);
            jsonRows.forEach((row) => {
                const val = row.username || row.Username || row.email || row.Email || row.user || Object.values(row)[0];
                if (val) {
                    identifiers.push(String(val).trim());
                }
            });
        }
        const uniqueIdentifiers = Array.from(new Set(identifiers));
        let successCount = 0;
        let failedCount = 0;
        const enrolledUsers = [];
        const failedUsers = [];
        for (const rawId of uniqueIdentifiers) {
            const identifier = rawId.trim();
            if (!identifier)
                continue;
            const account = await prisma_1.default.userAccount.findFirst({
                where: {
                    OR: [
                        { username: { equals: identifier } },
                        { employee: { officialEmail: { equals: identifier } } },
                        { employee: { employeeCode: { equals: identifier } } },
                    ],
                },
                include: {
                    employee: true,
                },
            });
            if (!account) {
                failedCount++;
                failedUsers.push({
                    identifier,
                    reason: "User not found in database",
                });
                continue;
            }
            if (!account.isActive || account.employee.employmentStatus !== "ACTIVE") {
                failedCount++;
                failedUsers.push({
                    identifier,
                    reason: "User account or employment status is inactive",
                });
                continue;
            }
            successCount++;
            enrolledUsers.push({
                userId: account.id.toString(),
                username: account.username,
                email: account.employee.officialEmail,
                name: `${account.employee.firstName} ${account.employee.lastName}`,
            });
        }
        return {
            totalProcessed: uniqueIdentifiers.length,
            successCount,
            failedCount,
            enrolledUsers,
            failedUsers,
        };
    }
    // Enrollment Operations
    async selfEnrollCourse(userId, courseId) {
        const course = await this.getCourseById(courseId);
        if (!course) {
            throw new Error("Course not found");
        }
        if (course.enrollmentType === "ADMIN_ASSIGNED" || course.enrollmentType === "MANUAL") {
            const existing = await prisma_1.default.enrollment.findUnique({
                where: { userId_courseId: { userId, courseId } },
            });
            if (!existing) {
                throw new Error("Self-enrollment is restricted for this course. Access must be assigned by an Administrator.");
            }
        }
        let enrollment = await prisma_1.default.enrollment.findUnique({
            where: {
                userId_courseId: { userId, courseId },
            },
        });
        if (!enrollment) {
            enrollment = await prisma_1.default.enrollment.create({
                data: {
                    userId,
                    courseId,
                    status: "IN_PROGRESS",
                    progress: 0,
                },
            });
        }
        return enrollment;
    }
    async adminEnrollUser(courseId, identifier) {
        const course = await this.getCourseById(courseId);
        if (!course) {
            throw new Error("Course not found");
        }
        const trimmed = identifier.trim();
        if (!trimmed) {
            throw new Error("Username or email is required");
        }
        const account = await prisma_1.default.userAccount.findFirst({
            where: {
                OR: [
                    { username: { equals: trimmed } },
                    { employee: { officialEmail: { equals: trimmed } } },
                    { employee: { employeeCode: { equals: trimmed } } },
                ],
            },
            include: {
                employee: true,
            },
        });
        if (!account) {
            throw new Error(`User with username or email '${trimmed}' not found in database.`);
        }
        if (!account.isActive || account.employee.employmentStatus !== "ACTIVE") {
            throw new Error(`User '${trimmed}' is inactive in the system.`);
        }
        const existing = await prisma_1.default.enrollment.findUnique({
            where: {
                userId_courseId: {
                    userId: account.id,
                    courseId,
                },
            },
        });
        if (existing) {
            return {
                alreadyEnrolled: true,
                user: {
                    userId: account.id.toString(),
                    username: account.username,
                    name: `${account.employee.firstName} ${account.employee.lastName}`,
                    email: account.employee.officialEmail,
                },
                message: `User '${account.employee.firstName} ${account.employee.lastName}' (${account.username}) is already enrolled.`,
            };
        }
        const newEnrollment = await prisma_1.default.enrollment.create({
            data: {
                userId: account.id,
                courseId,
                status: "IN_PROGRESS",
                progress: 0,
            },
        });
        return {
            alreadyEnrolled: false,
            enrollment: newEnrollment,
            user: {
                userId: account.id.toString(),
                username: account.username,
                name: `${account.employee.firstName} ${account.employee.lastName}`,
                email: account.employee.officialEmail,
            },
            message: `User '${account.employee.firstName} ${account.employee.lastName}' (${account.username}) successfully enrolled.`,
        };
    }
    async bulkEnrollUsers(courseId, fileBuffer) {
        const course = await this.getCourseById(courseId);
        if (!course) {
            throw new Error("Course not found");
        }
        const workbook = XLSX.read(fileBuffer, { type: "buffer" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        const identifiers = [];
        // Extract identifiers from rows
        rows.forEach((row) => {
            if (!row || row.length === 0)
                return;
            const cellVal = String(row[0] || "").trim();
            const lower = cellVal.toLowerCase();
            if (cellVal &&
                lower !== "username" &&
                lower !== "email" &&
                lower !== "employee username" &&
                lower !== "user name") {
                identifiers.push(cellVal);
            }
        });
        // Fallback: json parsing if key columns exist
        if (identifiers.length === 0) {
            const jsonRows = XLSX.utils.sheet_to_json(worksheet);
            jsonRows.forEach((row) => {
                const val = row.username || row.Username || row.email || row.Email || row.user || Object.values(row)[0];
                if (val) {
                    identifiers.push(String(val).trim());
                }
            });
        }
        const uniqueIdentifiers = Array.from(new Set(identifiers));
        let successCount = 0;
        let failedCount = 0;
        const enrolledUsers = [];
        const failedUsers = [];
        for (const rawId of uniqueIdentifiers) {
            const identifier = rawId.trim();
            if (!identifier)
                continue;
            const account = await prisma_1.default.userAccount.findFirst({
                where: {
                    OR: [
                        { username: { equals: identifier } },
                        { employee: { officialEmail: { equals: identifier } } },
                        { employee: { employeeCode: { equals: identifier } } },
                    ],
                },
                include: {
                    employee: true,
                },
            });
            if (!account) {
                failedCount++;
                failedUsers.push({
                    identifier,
                    reason: "User not found in database",
                });
                continue;
            }
            if (!account.isActive || account.employee.employmentStatus !== "ACTIVE") {
                failedCount++;
                failedUsers.push({
                    identifier,
                    reason: "User account or employment status is inactive",
                });
                continue;
            }
            const existing = await prisma_1.default.enrollment.findUnique({
                where: {
                    userId_courseId: {
                        userId: account.id,
                        courseId,
                    },
                },
            });
            if (!existing) {
                await prisma_1.default.enrollment.create({
                    data: {
                        userId: account.id,
                        courseId,
                        status: "IN_PROGRESS",
                        progress: 0,
                    },
                });
            }
            successCount++;
            enrolledUsers.push({
                userId: account.id.toString(),
                username: account.username,
                email: account.employee.officialEmail,
                name: `${account.employee.firstName} ${account.employee.lastName}`,
            });
        }
        return {
            totalProcessed: uniqueIdentifiers.length,
            successCount,
            failedCount,
            enrolledUsers,
            failedUsers,
        };
    }
    // Section operations
    async createSection(data) {
        await this.getCourseById(data.courseId);
        return course_repository_1.default.createSection(data);
    }
    async updateSection(sectionId, data) {
        return course_repository_1.default.updateSection(sectionId, data);
    }
    async deleteSection(sectionId) {
        return course_repository_1.default.deleteSection(sectionId);
    }
    // Content operations
    async createContent(data) {
        const section = await prisma_1.default.courseSection.findUnique({
            where: { id: data.sectionId },
            select: { courseId: true },
        });
        if (!section) {
            throw new AppError_1.default("Section not found", 404);
        }
        const cTypeUpper = (data.contentType || "LESSON").toUpperCase().trim();
        const isFeedback = cTypeUpper === "FEEDBACK" || cTypeUpper === "FEEDBACK_SURVEY" || cTypeUpper === "SURVEY";
        if (isFeedback) {
            const existingFb = await prisma_1.default.learningContent.findFirst({
                where: {
                    section: { courseId: section.courseId, isActive: true },
                    contentType: { in: ["FEEDBACK", "FEEDBACK_SURVEY", "SURVEY"] },
                    isActive: true,
                },
            });
            if (existingFb) {
                throw new AppError_1.default("Feedback Survey already exists for this course. Only one Feedback Survey is allowed per course.", 400);
            }
        }
        const normTitle = data.title.trim().toLowerCase();
        const existingContents = await prisma_1.default.learningContent.findMany({
            where: {
                sectionId: data.sectionId,
                contentType: data.contentType,
                isActive: true,
            },
            select: { title: true },
        });
        const duplicateCnt = existingContents.some((c) => c.title.trim().toLowerCase() === normTitle);
        if (duplicateCnt) {
            throw new AppError_1.default(`A ${data.contentType} item titled "${data.title}" already exists in this section.`, 400);
        }
        return course_repository_1.default.createContent(data);
    }
    async updateContent(contentId, data) {
        return course_repository_1.default.updateContent(contentId, data);
    }
    async deleteContent(contentId) {
        return course_repository_1.default.deleteContent(contentId);
    }
    async getCourseLearnersProgress(courseId, userContext) {
        const course = await this.getCourseById(courseId);
        if (!course) {
            throw new Error("Course not found");
        }
        if (userContext?.role === "TEACHER") {
            const teacherEmpId = userContext.employeeId ? BigInt(userContext.employeeId) : null;
            const isCreator = course.creatorId && teacherEmpId ? course.creatorId === teacherEmpId : false;
            const isAssignedTeacher = (course.teachers || []).some((t) => (t.teacherId ? BigInt(t.teacherId) === teacherEmpId : BigInt(t.teacher?.id || t.id) === teacherEmpId));
            if (!isCreator && !isAssignedTeacher) {
                throw new Error("Forbidden: You can only view analytics for courses assigned to you as a teacher.");
            }
        }
        const contents = [];
        (course.sections || []).forEach((sec) => {
            (sec.contents || []).forEach((cnt) => {
                contents.push({
                    id: cnt.id,
                    title: cnt.title,
                    contentType: cnt.contentType,
                    sectionTitle: sec.title,
                });
            });
        });
        const enrollments = await prisma_1.default.enrollment.findMany({
            where: { courseId },
            include: {
                user: {
                    include: {
                        department: true,
                        userAccount: {
                            select: { lastLogin: true },
                        },
                    },
                },
            },
            orderBy: { enrolledAt: "desc" },
        });
        const result = await Promise.all(enrollments.map(async (en) => {
            const uId = en.userId;
            const [lessonProgresses, submissions] = await Promise.all([
                prisma_1.default.userLessonProgress.findMany({
                    where: { courseId, userId: uId },
                }),
                prisma_1.default.assessmentSubmission.findMany({
                    where: { courseId, userId: uId },
                    orderBy: { submittedAt: "desc" },
                }),
            ]);
            const completedLessonsCount = lessonProgresses.filter((lp) => lp.isCompleted).length;
            const totalActiveSec = lessonProgresses.reduce((acc, curr) => acc + (curr.activeLearningSeconds || curr.watchedSeconds || 0), 0);
            const activeSec = Math.max(totalActiveSec, en.timeSpentSeconds || 0);
            const hours = Math.floor(activeSec / 3600);
            const minutes = Math.floor((activeSec % 3600) / 60);
            const seconds = activeSec % 60;
            const formattedTimeSpent = hours > 0
                ? `${hours}h ${minutes}m ${seconds}s`
                : minutes > 0
                    ? `${minutes}m ${seconds}s`
                    : `${seconds}s`;
            const lastActivityDate = lessonProgresses
                .map((lp) => lp.lastActivityAt)
                .concat([en.lastActivityAt])
                .filter(Boolean)
                .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
            return {
                employeeId: Number(en.user.id),
                employeeCode: en.user.employeeCode,
                firstName: en.user.firstName,
                lastName: en.user.lastName,
                officialEmail: en.user.officialEmail,
                designation: en.user.designation,
                departmentName: en.user.department?.departmentName || "Engineering",
                profileImage: en.user.profileImage,
                enrolledAt: en.enrolledAt,
                progress: Number(en.progress || 0),
                status: en.status || "IN_PROGRESS",
                completedAt: en.completedAt,
                timeSpentSeconds: activeSec,
                formattedTimeSpent,
                completedLessonsCount,
                totalLessonsCount: contents.length,
                lastActivityAt: lastActivityDate || en.user.userAccount?.lastLogin || en.enrolledAt,
                lessonsProgress: contents.map((cnt) => {
                    const lp = lessonProgresses.find((p) => String(p.contentId) === String(cnt.id));
                    return {
                        contentId: Number(cnt.id),
                        title: cnt.title,
                        contentType: cnt.contentType || "LESSON",
                        sectionTitle: cnt.sectionTitle || "Module",
                        isCompleted: lp ? Boolean(lp.isCompleted) : false,
                        completedAt: lp?.completedAt || undefined,
                        activeLearningSeconds: lp ? (lp.activeLearningSeconds || lp.watchedSeconds || 0) : 0,
                        lastPosition: lp?.lastPosition || 0,
                    };
                }),
                submissions: submissions.map((sub) => ({
                    id: Number(sub.id),
                    submissionType: sub.submissionType,
                    status: sub.status,
                    score: sub.score,
                    maxScore: sub.maxScore,
                    percentage: sub.percentage,
                    submittedAt: sub.submittedAt,
                    feedbackNotes: sub.feedback,
                    gradedBy: sub.gradedBy,
                })),
            };
        }));
        return result;
    }
}
exports.default = new CourseService();
