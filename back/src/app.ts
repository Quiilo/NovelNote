import express from "express";
import type { ErrorRequestHandler } from "express";
import swaggerUi from "swagger-ui-express";
import { z } from "zod";
import type { PrismaClient } from "../generated/prisma/client.js";
import openApiDocument from "../openapi.json" with { type: "json" };
import { ApiError } from "./lib/api-error.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAuthRouter } from "./routes/auth.js";
import { createBooksRouter } from "./routes/books.js";
import { createChaptersRouter } from "./routes/chapters.js";
import { createScenesRouter } from "./routes/scenes.js";

export function createApp(
  prisma: PrismaClient,
  jwtSecret: Uint8Array,
): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/openapi.json", (_request, response) => {
    response.json(openApiDocument);
  });
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.get("/api/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  app.use("/api", createAuthRouter(prisma, jwtSecret));
  app.use("/api", createAdminRouter(prisma, jwtSecret));
  app.use("/api", createBooksRouter(prisma, jwtSecret));
  app.use("/api", createChaptersRouter(prisma, jwtSecret));
  app.use("/api", createScenesRouter(prisma, jwtSecret));

  app.use((_request, response) => {
    response.status(404).json({ error: "Not found" });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof z.ZodError) {
      response.status(400).json({
        error: "Invalid request.",
        details: error.issues.map(({ path, message }) => ({
          path: path.join("."),
          message,
        })),
      });
      return;
    }

    if (error instanceof ApiError) {
      response.status(error.status).json({ error: error.message });
      return;
    }

    if (hasErrorCode(error, "P2002")) {
      response.status(409).json({ error: "A record with those details already exists." });
      return;
    }

    if (hasErrorCode(error, "P2003")) {
      response.status(409).json({ error: "The requested change conflicts with related records." });
      return;
    }

    if (hasErrorCode(error, "P2034")) {
      response.status(409).json({ error: "The request conflicted with another update. Please retry." });
      return;
    }

    const bodyErrorStatus = getBodyErrorStatus(error);
    if (bodyErrorStatus !== undefined) {
      response.status(bodyErrorStatus).json({
        error:
          bodyErrorStatus === 413
            ? "Request body is too large."
            : "Request body is invalid.",
      });
      return;
    }

    if (
      isErrorCodeIn(error, [
        "P1000",
        "P1001",
        "P1002",
        "P1003",
        "P1008",
        "P1010",
        "P1013",
        "P1017",
        "P2021",
        "P2022",
        "P2024",
        "ECONNREFUSED",
        "ECONNRESET",
        "ETIMEDOUT",
        "ENOTFOUND",
      ])
    ) {
      response.status(503).json({ error: "The database is temporarily unavailable." });
      return;
    }

    if (isErrorCodeIn(error, ["P2000", "P2005", "P2006", "P2023"])) {
      response.status(400).json({ error: "The request contains invalid data." });
      return;
    }

    if (hasErrorCode(error, "P2025")) {
      response.status(404).json({ error: "The requested resource was not found." });
      return;
    }

    console.error("Unhandled API error.", error);
    response.status(500).json({ error: "Internal server error." });
  };

  app.use(errorHandler);

  return app;
}

function hasErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

function isErrorCodeIn(error: unknown, codes: string[]): boolean {
  return codes.some((code) => hasErrorCode(error, code));
}

function getBodyErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("type" in error)) {
    return undefined;
  }

  if (error.type === "entity.too.large") return 413;
  if (error.type === "entity.parse.failed") return 400;
  if (error.type === "encoding.unsupported") return 415;
  if (error.type === "request.aborted") return 400;
  return undefined;
}
