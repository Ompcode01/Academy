import crypto from "crypto";
import { Request, Response, NextFunction } from "express";

function extractHeaderToken(req: Request): string | null {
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

function timingSafeMatch(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Authenticates server-to-server requests from SkillForge using a shared
 * service token configured in process.env.SKILLFORGE_API_TOKEN.
 * Tokens are accepted strictly via Authorization Bearer or x-api-key headers
 * (never via URL query parameters).
 */
export const authenticateSkillForge = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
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
