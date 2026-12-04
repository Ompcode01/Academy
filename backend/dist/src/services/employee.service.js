"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.restoreEmployee = exports.deleteEmployee = exports.updateEmployee = exports.getEmployeeById = exports.getEmployees = exports.createEmployee = void 0;
const prisma_1 = __importDefault(require("../config/prisma"));
const createEmployee = async (data) => {
    return prisma_1.default.employee.create({
        data: {
            ...data,
            employmentStatus: "ACTIVE",
        },
        include: {
            department: true,
        },
    });
};
exports.createEmployee = createEmployee;
const getEmployees = async () => {
    return prisma_1.default.employee.findMany({
        include: {
            department: true,
            manager: true,
            assignedRoles: {
                where: { isActive: true },
                include: { role: true },
            },
        },
        orderBy: {
            id: "asc",
        },
    });
};
exports.getEmployees = getEmployees;
const getEmployeeById = async (id) => {
    return prisma_1.default.employee.findUnique({
        where: { id },
        include: {
            department: true,
            manager: true,
            assignedRoles: {
                where: { isActive: true },
                include: { role: true },
            },
        },
    });
};
exports.getEmployeeById = getEmployeeById;
const updateEmployee = async (id, data) => {
    return prisma_1.default.employee.update({
        where: { id },
        data,
    });
};
exports.updateEmployee = updateEmployee;
const deleteEmployee = async (id) => {
    // Ensure MySQL ENUM column includes DELETED option
    try {
        await prisma_1.default.$executeRawUnsafe("ALTER TABLE employees MODIFY COLUMN employmentStatus ENUM('ACTIVE', 'INACTIVE', 'RESIGNED', 'DELETED') NOT NULL DEFAULT 'ACTIVE'");
    }
    catch (err) {
        // Column already modified or alter unsupported in transaction
    }
    // Soft delete employee status via raw SQL to bypass strict Prisma client enum validation
    await prisma_1.default.$executeRawUnsafe("UPDATE employees SET employmentStatus = 'DELETED' WHERE id = ?", id);
    // Deactivate user account
    await prisma_1.default.userAccount.updateMany({
        where: { employeeId: id },
        data: { isActive: false },
    });
    return true;
};
exports.deleteEmployee = deleteEmployee;
const restoreEmployee = async (id) => {
    await prisma_1.default.$executeRawUnsafe("UPDATE employees SET employmentStatus = 'ACTIVE' WHERE id = ?", id);
    await prisma_1.default.userAccount.updateMany({
        where: { employeeId: id },
        data: { isActive: true },
    });
    return true;
};
exports.restoreEmployee = restoreEmployee;
