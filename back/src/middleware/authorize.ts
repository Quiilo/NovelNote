import type { RequestHandler } from "express";
import type { UserRole } from "../../generated/prisma/client.js";

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (_request, response, next) => {
    if (allowedRoles.some((role) => role === response.locals.userRole)) {
      next();
      return;
    }

    response.status(403).json({ error: "Insufficient permissions." });
  };
}
