"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const prisma_1 = __importDefault(require("../../config/prisma"));
const prismaSerializer_1 = require("../../utils/prismaSerializer");
class CertificateService {
    async getTemplateByCourseId(courseId) {
        const template = await prisma_1.default.certificateTemplate.findUnique({
            where: { courseId },
        });
        if (!template) {
            // Return default template
            return {
                templateId: "classic",
                templateName: "Classic Ornamental Border",
                logoUrl: null,
                headerTitle: "CERTIFICATE",
                headerSubtitle: "OF ACHIEVEMENT",
                certifyText: "This is to certify that",
                completionText: "has successfully completed and passed the course",
                signatoryName: "Richard Wilson",
                signatoryTitle: "Authorized Director",
                signatureUrl: null,
                customDate: null,
                borderStyle: "GOLD_DOUBLE_ORNATE",
                primaryColor: "#d97706",
                enableCertificate: true,
                passingThreshold: 70,
            };
        }
        const serialized = (0, prismaSerializer_1.serializeBigInt)(template);
        const templateId = template.enableCertificate === false || template.templateName === "none"
            ? "none"
            : (template.templateName === "modern" ||
                template.templateName === "Modern Wave & Ribbon" ||
                template.borderStyle === "MODERN"
                ? "modern"
                : "classic");
        return {
            ...serialized,
            templateId,
        };
    }
    async upsertTemplateForCourse(courseId, data) {
        const existing = await prisma_1.default.certificateTemplate.findUnique({
            where: { courseId },
        });
        const isEnabled = data.enableCertificate !== false && data.templateId !== "none";
        const templateId = !isEnabled || data.templateId === "none" ? "none" : (data.templateId || (data.templateName === "modern" ? "modern" : "classic"));
        const templateName = templateId === "none" ? "none" : (templateId === "modern" ? "modern" : "classic");
        const borderStyle = templateId === "none" ? "NONE" : (templateId === "modern" ? "MODERN" : "CLASSIC");
        if (existing) {
            const updated = await prisma_1.default.certificateTemplate.update({
                where: { courseId },
                data: {
                    templateName: templateName,
                    borderStyle: borderStyle,
                    logoUrl: data.logoUrl !== undefined ? data.logoUrl : existing.logoUrl,
                    headerTitle: data.headerTitle ?? existing.headerTitle,
                    headerSubtitle: data.headerSubtitle ?? existing.headerSubtitle,
                    certifyText: data.certifyText ?? existing.certifyText,
                    completionText: data.completionText ?? existing.completionText,
                    signatoryName: data.signatoryName ?? existing.signatoryName,
                    signatoryTitle: data.signatoryTitle ?? existing.signatoryTitle,
                    signatureUrl: data.signatureUrl !== undefined ? data.signatureUrl : existing.signatureUrl,
                    customDate: data.customDate !== undefined ? data.customDate : existing.customDate,
                    primaryColor: data.primaryColor ?? existing.primaryColor,
                    enableCertificate: data.enableCertificate ?? existing.enableCertificate,
                    passingThreshold: data.passingThreshold ?? existing.passingThreshold,
                },
            });
            return { ...(0, prismaSerializer_1.serializeBigInt)(updated), templateId };
        }
        else {
            const created = await prisma_1.default.certificateTemplate.create({
                data: {
                    courseId,
                    templateName: templateName,
                    borderStyle: borderStyle,
                    logoUrl: data.logoUrl || null,
                    headerTitle: data.headerTitle || "CERTIFICATE",
                    headerSubtitle: data.headerSubtitle || "OF ACHIEVEMENT",
                    certifyText: data.certifyText || "This is to certify that",
                    completionText: data.completionText || "has successfully completed and passed the course",
                    signatoryName: data.signatoryName || "Richard Wilson",
                    signatoryTitle: data.signatoryTitle || "Authorized Director",
                    signatureUrl: data.signatureUrl || null,
                    customDate: data.customDate || null,
                    primaryColor: data.primaryColor || "#d97706",
                    enableCertificate: data.enableCertificate ?? true,
                    passingThreshold: data.passingThreshold ?? 70,
                },
            });
            return { ...(0, prismaSerializer_1.serializeBigInt)(created), templateId };
        }
    }
    async issueCertificate(userId, courseId, recipientName, courseTitle) {
        const existing = await prisma_1.default.issuedCertificate.findFirst({
            where: { userId, courseId },
        });
        if (existing) {
            return (0, prismaSerializer_1.serializeBigInt)(existing);
        }
        const template = await this.getTemplateByCourseId(courseId);
        const certificateCode = `HARB-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        const issued = await prisma_1.default.issuedCertificate.create({
            data: {
                certificateCode,
                userId,
                courseId,
                recipientName,
                courseTitle,
                templateSnapshot: JSON.stringify(template),
            },
        });
        return (0, prismaSerializer_1.serializeBigInt)(issued);
    }
    async getUserCertificates(userId) {
        const certificates = await prisma_1.default.issuedCertificate.findMany({
            where: {
                userId,
            },
            orderBy: { issuedAt: "desc" },
        });
        return (0, prismaSerializer_1.serializeBigInt)(certificates);
    }
    async getCertificatesForUser(userContext) {
        const { role, employeeId } = userContext;
        if (role === "GUEST") {
            return [];
        }
        let whereClause = {};
        if (role === "SUPER_ADMIN" || role === "ADMIN") {
            // Admin and Super Admin show all learner certificates
        }
        else {
            // Learner and Teacher show only their own certificates
            if (!employeeId)
                return [];
            whereClause.userId = employeeId;
        }
        const rawCerts = await prisma_1.default.issuedCertificate.findMany({
            where: whereClause,
            orderBy: { issuedAt: "desc" },
        });
        const userIds = Array.from(new Set(rawCerts.map((c) => c.userId)));
        const courseIds = Array.from(new Set(rawCerts.map((c) => c.courseId)));
        const [employees, courses] = await Promise.all([
            prisma_1.default.employee.findMany({
                where: { id: { in: userIds } },
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    employeeCode: true,
                    officialEmail: true,
                    department: { select: { id: true, departmentName: true } },
                },
            }),
            prisma_1.default.course.findMany({
                where: { id: { in: courseIds } },
                select: {
                    id: true,
                    title: true,
                    department: { select: { id: true, departmentName: true } },
                },
            }),
        ]);
        const empMap = new Map(employees.map((e) => [e.id.toString(), e]));
        const courseMap = new Map(courses.map((c) => [c.id.toString(), c]));
        const certificates = rawCerts.map((cert) => {
            const emp = empMap.get(cert.userId.toString());
            const crs = courseMap.get(cert.courseId.toString());
            return {
                ...cert,
                departmentName: emp?.department?.departmentName || "General",
                user: emp || {
                    id: cert.userId,
                    firstName: cert.recipientName.split(" ")[0] || "Learner",
                    lastName: cert.recipientName.split(" ").slice(1).join(" ") || "",
                    employeeCode: "EMP-NA",
                    officialEmail: "",
                    department: null,
                },
                course: crs || {
                    id: cert.courseId,
                    title: cert.courseTitle,
                    department: null,
                },
            };
        });
        return (0, prismaSerializer_1.serializeBigInt)(certificates);
    }
    async getAllCertificates() {
        const certificates = await prisma_1.default.issuedCertificate.findMany({
            orderBy: { issuedAt: "desc" },
        });
        const userIds = Array.from(new Set(certificates.map((c) => c.userId)));
        const users = await prisma_1.default.employee.findMany({
            where: { id: { in: userIds } },
            select: {
                id: true,
                department: { select: { departmentName: true } },
            },
        });
        const userDeptMap = new Map();
        users.forEach((u) => {
            userDeptMap.set(String(u.id), u.department?.departmentName || "General");
        });
        const certsWithDept = certificates.map((c) => ({
            ...c,
            departmentName: userDeptMap.get(String(c.userId)) || "General",
        }));
        return (0, prismaSerializer_1.serializeBigInt)(certsWithDept);
    }
    async verifyCertificate(code) {
        const certificate = await prisma_1.default.issuedCertificate.findUnique({
            where: { certificateCode: code },
        });
        if (!certificate)
            return null;
        const user = await prisma_1.default.employee.findUnique({
            where: { id: certificate.userId },
            select: { department: { select: { departmentName: true } } },
        });
        return (0, prismaSerializer_1.serializeBigInt)({
            ...certificate,
            departmentName: user?.department?.departmentName || "General",
        });
    }
}
exports.default = new CertificateService();
