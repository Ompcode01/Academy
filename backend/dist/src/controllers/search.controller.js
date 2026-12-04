"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalSearch = void 0;
const search_service_1 = __importDefault(require("../services/search.service"));
const globalSearch = async (req, res) => {
    try {
        const queryStr = req.query.q || "";
        const category = req.query.category || "all";
        const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
        const userContext = req.user
            ? {
                role: req.user.role || "GUEST",
                employeeId: req.user.employeeId ? BigInt(req.user.employeeId) : undefined,
                departmentId: req.user.departmentId ? BigInt(req.user.departmentId) : undefined,
            }
            : undefined;
        const results = await search_service_1.default.globalSearch({
            q: queryStr,
            category,
            limit,
        }, userContext);
        res.status(200).json({
            success: true,
            data: results,
            userRole: userContext?.role || "GUEST",
            allowedCategories: results.allowedCategories,
        });
    }
    catch (error) {
        console.error("Global search controller error:", error);
        res.status(500).json({
            success: false,
            message: error.message || "An error occurred while executing global search",
        });
    }
};
exports.globalSearch = globalSearch;
