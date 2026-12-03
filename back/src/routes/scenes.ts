import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId } from "../lib/api-error.js";
import { withSceneLinks } from "../lib/hypermedia.js";
import { createSceneSchema } from "../lib/resource-schemas.js";
import { parseBody, parseId } from "../lib/validation.js";
import { authenticate } from "../middleware/authenticate.js";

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
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const sceneId = parseId(request.params.sceneId);
      const scene = await prisma.scene.findFirst({
        where: {
          id: sceneId,
          chapter: { is: { book: { is: { userId } } } },
        },
        include: { chapter: { select: { bookId: true } } },
      });

      if (!scene) {
        throw new ApiError(404, "Scene not found.");
      }

      const { chapter, ...sceneData } = scene;
      response.json(withSceneLinks(sceneData, chapter.bookId));
    },
  );

  router.patch(
    "/scenes/:sceneId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const sceneId = parseId(request.params.sceneId);
      const input = parseBody(updateSceneSchema, request.body);
      const result = await prisma.scene.updateMany({
        where: {
          id: sceneId,
          chapter: { is: { book: { is: { userId } } } },
        },
        data: input,
      });

      if (result.count === 0) {
        throw new ApiError(404, "Scene not found.");
      }

      const scene = await prisma.scene.findFirst({
        where: {
          id: sceneId,
          chapter: { is: { book: { is: { userId } } } },
        },
        include: { chapter: { select: { bookId: true } } },
      });

      if (!scene) {
        throw new ApiError(404, "Scene not found.");
      }

      const { chapter, ...sceneData } = scene;
      response.json(withSceneLinks(sceneData, chapter.bookId));
    },
  );

  router.delete(
    "/scenes/:sceneId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const sceneId = parseId(request.params.sceneId);
      const result = await prisma.scene.deleteMany({
        where: {
          id: sceneId,
          chapter: { is: { book: { is: { userId } } } },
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
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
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
              book: { is: { id: bookId, userId } },
            },
          },
        },
      });

      if (!scene) {
        throw new ApiError(
          404,
          "Scene not found in the specified book and chapter.",
        );
      }

      response.json(withSceneLinks(scene, bookId));
    },
  );

  return router;
}
