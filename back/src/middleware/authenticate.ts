import type { RequestHandler } from "express";
import { jwtVerify } from "jose";
import type { PrismaClient, UserRole } from "../../generated/prisma/client.js";

export function authenticate(
  secret: Uint8Array,
  prisma: PrismaClient,
): RequestHandler {
  return createAuthenticator(secret, prisma, false);
}

export function optionalAuthenticate(
  secret: Uint8Array,
  prisma: PrismaClient,
): RequestHandler {
  return createAuthenticator(secret, prisma, true);
}

function createAuthenticator(
  secret: Uint8Array,
  prisma: PrismaClient,
  allowAnonymous: boolean,
): RequestHandler {
  return async (request, response, next) => {
    const authorization = request.get("authorization");

    if (!authorization && allowAnonymous) {
      response.locals.userRole = "READER" satisfies UserRole;
      next();
      return;
    }

    const match = authorization?.match(/^Bearer ([^\s]+)$/);

    if (!match) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }

    const token = match[1];

    if (!token) {
      response.status(401).json({ error: "Authentication required." });
      return;
    }

    let claims: { userId: string; sessionId: string; role: UserRole };

    try {
      const { payload } = await jwtVerify(token, secret, {
        algorithms: ["HS256"],
      });

      if (
        typeof payload.sub !== "string" ||
        typeof payload.jti !== "string" ||
        (payload.role !== "ADMIN" &&
          payload.role !== "AUTHOR" &&
          payload.role !== "READER")
      ) {
        response.status(401).json({ error: "Invalid or expired token." });
        return;
      }

      claims = {
        userId: payload.sub,
        sessionId: payload.jti,
        role: payload.role,
      };
    } catch {
      response.status(401).json({ error: "Invalid or expired token." });
      return;
    }

    const session = await prisma.authSession.findUnique({
      where: { id: claims.sessionId },
      include: { user: { select: { role: true } } },
    });

    if (
      !session ||
      session.userId !== claims.userId ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.user.role !== claims.role
    ) {
      response.status(401).json({ error: "Invalid or expired token." });
      return;
    }

    response.locals.userId = claims.userId;
    response.locals.userRole = session.user.role;
    response.locals.sessionId = session.id;
    next();
  };
}
