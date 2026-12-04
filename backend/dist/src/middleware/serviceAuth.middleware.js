"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticateSkillForge = void 0;
const crypto_1 = __importDefault(require("crypto"));
function extractHeaderToken(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === "string") {
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (match && match[1].trim()) {
            return match[1].trim();
        }
    }
    const apiKeyHeader = req.headers["x-api-key"];
    if (typeof apiKeyHeader === "string" && apiKeyHeader.trim()) {
        return apiKeyHeader.trim();
    }
    return null;
}
function timingSafeMatch(provided, expected) {
    const providedBuf = Buffer.from(provided, "utf8");
    const expectedBuf = Buffer.from(expected, "utf8");
    if (providedBuf.length !== expectedBuf.length) {
        return false;
    }
    return crypto_1.default.timingSafeEqual(providedBuf, expectedBuf);
}
/**
 * Authenticates server-to-server requests from SkillForge using a shared
 * service token configured in process.env.SKILLFORGE_API_TOKEN.
 * Tokens are accepted strictly via Authorization Bearer or x-api-key headers
 * (never via URL query parameters).
 */
const authenticateSkillForge = (req, res, next) => {
    const configuredToken = process.env.SKILLFORGE_API_TOKEN?.trim();
    if (!configuredToken) {
        res.status(503).json({
            success: false,
            message: "SkillForge integration is not configured on this server.",
            errorCode: "INTEGRATION_NOT_CONFIGURED",
        });
        return;
    }
    const providedToken = extractHeaderToken(req);
    if (!providedToken || !timingSafeMatch(providedToken, configuredToken)) {
        res.status(401).json({
            success: false,
            message: "Unauthorized: invalid or missing service token.",
            errorCode: "UNAUTHORIZED",
        });
        return;
    }
    next();
};
exports.authenticateSkillForge = authenticateSkillForge;
