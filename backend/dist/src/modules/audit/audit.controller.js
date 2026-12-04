"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuditLogs = void 0;
const audit_service_1 = __importDefault(require("./audit.service"));
const getAuditLogs = async (req, res) => {
    try {
        const { username, departmentName, type, search, page, limit, dateFrom, dateTo, startDate, endDate } = req.query;
        const effectiveDateFrom = (dateFrom || startDate);
        const effectiveDateTo = (dateTo || endDate);
        const result = await audit_service_1.default.getAuditLogs({
            username: username,
            departmentName: departmentName,
            type: type,
            search: search,
            dateFrom: effectiveDateFrom,
            dateTo: effectiveDateTo,
            page: page ? Number(page) : 1,
            limit: limit ? Number(limit) : 20,
        });
        res.json({ success: true, ...result });
    }
    catch (error) {
        console.error("Audit log retrieval error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.getAuditLogs = getAuditLogs;
