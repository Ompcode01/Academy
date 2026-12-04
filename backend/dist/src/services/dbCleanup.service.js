"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.autoCleanupDatabaseDuplicates = autoCleanupDatabaseDuplicates;
const prisma_1 = __importDefault(require("../config/prisma"));
async function autoCleanupDatabaseDuplicates() {
    try {
        console.log("🧹 Running automated database duplicate cleanup...");
        // 1. Soft-delete duplicate sections (same courseId & title) keeping the latest ID
        const duplicateSections = await prisma_1.default.$queryRaw `
      SELECT courseId, LOWER(TRIM(title)) as title, MAX(id) as maxId
      FROM course_sections
      WHERE isActive = 1
      GROUP BY courseId, LOWER(TRIM(title))
      HAVING COUNT(*) > 1
    `;
        for (const dup of duplicateSections) {
            const courseId = BigInt(dup.courseId);
            const titleLower = String(dup.title).toLowerCase().trim();
            const maxId = BigInt(dup.maxId);
            const allMatching = await prisma_1.default.courseSection.findMany({
                where: { courseId, isActive: true },
                select: { id: true, title: true },
            });
            const idsToDeactivate = allMatching
                .filter((s) => (s.title || "").toLowerCase().trim() === titleLower && s.id !== maxId)
                .map((s) => s.id);
            if (idsToDeactivate.length > 0) {
                await prisma_1.default.learningContent.updateMany({
                    where: { sectionId: { in: idsToDeactivate } },
                    data: { isActive: false },
                });
                await prisma_1.default.courseSection.updateMany({
                    where: { id: { in: idsToDeactivate } },
                    data: { isActive: false },
                });
            }
        }
        // 2. Soft-delete duplicate learning contents (same sectionId, title & contentType) keeping latest ID
        const duplicateContents = await prisma_1.default.$queryRaw `
      SELECT sectionId, LOWER(TRIM(title)) as title, UPPER(TRIM(contentType)) as contentType, MAX(id) as maxId
      FROM learning_contents
      WHERE isActive = 1
      GROUP BY sectionId, LOWER(TRIM(title)), UPPER(TRIM(contentType))
      HAVING COUNT(*) > 1
    `;
        for (const dup of duplicateContents) {
            const sectionId = BigInt(dup.sectionId);
            const titleLower = String(dup.title).toLowerCase().trim();
            const cTypeUpper = String(dup.contentType).toUpperCase().trim();
            const maxId = BigInt(dup.maxId);
            const allMatching = await prisma_1.default.learningContent.findMany({
                where: { sectionId, isActive: true },
                select: { id: true, title: true, contentType: true },
            });
            const idsToDeactivate = allMatching
                .filter((c) => (c.title || "").toLowerCase().trim() === titleLower &&
                (c.contentType || "").toUpperCase().trim() === cTypeUpper &&
                c.id !== maxId)
                .map((c) => c.id);
            if (idsToDeactivate.length > 0) {
                await prisma_1.default.learningContent.updateMany({
                    where: { id: { in: idsToDeactivate } },
                    data: { isActive: false },
                });
            }
        }
        // 3. Keep ONLY 1 Feedback section per course
        const allCourses = await prisma_1.default.course.findMany({
            where: { isActive: true },
            select: {
                id: true,
                sections: {
                    where: { isActive: true },
                    orderBy: { id: "desc" },
                    select: { id: true, title: true, contents: { where: { isActive: true } } },
                },
            },
        });
        for (const crs of allCourses) {
            const fbSections = crs.sections.filter((sec) => {
                const titleLower = (sec.title || "").toLowerCase().trim();
                return (titleLower.includes("course feedback") ||
                    titleLower.includes("end-of-course feedback") ||
                    titleLower.includes("feedback & evaluation") ||
                    sec.contents.some((c) => (c.contentType || "").toUpperCase().includes("FEEDBACK")));
            });
            if (fbSections.length > 1) {
                const olderFbSecIds = fbSections.slice(1).map((s) => s.id);
                await prisma_1.default.learningContent.updateMany({
                    where: { sectionId: { in: olderFbSecIds } },
                    data: { isActive: false },
                });
                await prisma_1.default.courseSection.updateMany({
                    where: { id: { in: olderFbSecIds } },
                    data: { isActive: false },
                });
            }
        }
        console.log("✅ Database duplicate cleanup completed successfully.");
    }
    catch (err) {
        console.error("Warning: Database duplicate cleanup encountered error:", err);
    }
}
