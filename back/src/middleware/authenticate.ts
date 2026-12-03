import type { RequestHandler } from "express";
import { jwtVerify } from "jose";

export function authenticate(secret: Uint8Array): RequestHandler {
  return async (request, response, next) => {
    const authorization = request.get("authorization");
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

    try {
      const { payload } = await jwtVerify(token, secret, {
        algorithms: ["HS256"],
      });

      if (typeof payload.sub !== "string") {
        response.status(401).json({ error: "Invalid or expired token." });
        return;
      }

      response.locals.userId = payload.sub;
      next();
    } catch {
      response.status(401).json({ error: "Invalid or expired token." });
    }
  };
}
