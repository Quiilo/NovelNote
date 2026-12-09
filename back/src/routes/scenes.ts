import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId, getUserRole } from "../lib/api-error.js";
import {
  bookManageWhere,
  bookReadWhere,
  canManageBook,
} from "../lib/book-access.js";
import { withSceneLinks } from "../lib/hypermedia.js";
import { createSceneSchema } from "../lib/resource-schemas.js";
import { parseBody, parseId } from "../lib/validation.js";
import {
  authenticate,
  optionalAuthenticate,
} from "../middleware/authenticate.js";
import { requireRole } from "../middleware/authorize.js";

const updateSceneSchema = createSceneSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0)
  .transform((value) => ({
    ...(value.title === undefined ? {} : { title: value.title }),
    ...(value.content === undefined ? {} : { content: value.content }),
  }));

export function createScenesRouter(
  prisma: PrismaClient,
  secret: Uint8Array,
): Router {
  const router = Router();

  router.get(
    "/scenes/:sceneId",
    optionalAuthenticate(secret, prisma),
    async (request, response) => {
      const userRole = getUserRole(response);
      const userId =
        typeof response.locals.userId === "string"
          ? response.locals.userId
          : undefined;
      const sceneId = parseId(request.params.sceneId);
      const scene = await prisma.scene.findFirst({
        where: {
          id: sceneId,
          chapter: {
            is: {
              book: { is: bookReadWhere(userRole, userId) },
            },
          },
        },
        include: {
          chapter: {
            select: {
              bookId: true,
              book: { select: { userId: true } },
            },
          },
        },
      });

      if (!scene) {
        throw new ApiError(404, "Scene not found.");
      }

      const { chapter, ...sceneData } = scene;
      response.json(
        withSceneLinks(
          sceneData,
          chapter.bookId,
          canManageBook(userRole, userId, chapter.book.userId),
        ),
      );
    },
  );

  router.patch(
    "/scenes/:sceneId",
    authenticate(secret, prisma),
    requireRole("AUTHOR", "ADMIN"),
    async (request, response) => {
      const userId = getUserId(response);
      const userRole = getUserRole(response);
      const sceneId = parseId(request.params.sceneId);
      const input = parseBody(updateSceneSchema, request.body);
      const result = await prisma.scene.updateMany({
        where: {
          id: sceneId,
          chapter: {
            is: {
              book: { is: bookManageWhere(userRole, userId) },
            },
          },
        },
        data: input,
      });

      if (result.count === 0) {
        throw new ApiError(404, "Scene not found.");
      }

      const scene = await prisma.scene.findFirst({
        where: {
          id: sceneId,
          chapter: {
            is: {
              book: { is: bookManageWhere(userRole, userId) },
            },
          },
        },
        include: { chapter: { select: { bookId: true } } },
      });

      if (!scene) {
        throw new ApiError(404, "Scene not found.");
      }

      const { chapter, ...sceneData } = scene;
      response.json(withSceneLinks(sceneData, chapter.bookId, true));
    },
  );

  router.delete(
    "/scenes/:sceneId",
    authenticate(secret, prisma),
    requireRole("AUTHOR", "ADMIN"),
    async (request, response) => {
      const userId = getUserId(response);
      const userRole = getUserRole(response);
      const sceneId = parseId(request.params.sceneId);
      const result = await prisma.scene.deleteMany({
        where: {
          id: sceneId,
          chapter: {
            is: {
              book: { is: bookManageWhere(userRole, userId) },
            },
          },
        },
      });

      if (result.count === 0) {
        throw new ApiError(404, "Scene not found.");
      }

      response.status(204).end();
    },
  );

  router.get(
    "/books/:bookId/chapters/:chapterId/scenes/:sceneId",
    optionalAuthenticate(secret, prisma),
    async (request, response) => {
      const userRole = getUserRole(response);
      const userId =
        typeof response.locals.userId === "string"
          ? response.locals.userId
          : undefined;
      const bookId = parseId(request.params.bookId);
      const chapterId = parseId(request.params.chapterId);
      const sceneId = parseId(request.params.sceneId);
      const scene = await prisma.scene.findFirst({
        where: {
          id: sceneId,
          chapterId,
          chapter: {
            is: {
              id: chapterId,
              bookId,
              book: {
                is: {
                  id: bookId,
                  ...bookReadWhere(userRole, userId),
                },
              },
            },
          },
        },
        include: {
          chapter: {
            select: { book: { select: { userId: true } } },
          },
        },
      });

      if (!scene) {
        throw new ApiError(
          404,
          "Scene not found in the specified book and chapter.",
        );
      }

      const { chapter, ...sceneData } = scene;
      response.json(
        withSceneLinks(
          sceneData,
          bookId,
          canManageBook(userRole, userId, chapter.book.userId),
        ),
      );
    },
  );

  return router;
}
