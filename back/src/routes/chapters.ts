import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId } from "../lib/api-error.js";
import {
  collectionLinks,
  withChapterLinks,
  withSceneLinks,
} from "../lib/hypermedia.js";
import {
  createChapterSchema,
  createSceneSchema,
  updateChapterSchema,
} from "../lib/resource-schemas.js";
import { parseBody, parseCollectionQuery, parseId } from "../lib/validation.js";
import { authenticate } from "../middleware/authenticate.js";

export function createChaptersRouter(
  prisma: PrismaClient,
  secret: Uint8Array,
): Router {
  const router = Router();

  router.get(
    "/chapters/:chapterId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const chapterId = parseId(request.params.chapterId);
      const chapter = await prisma.chapter.findFirst({
        where: { id: chapterId, book: { is: { userId } } },
        include: { scenes: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
      });

      if (!chapter) {
        throw new ApiError(404, "Chapter not found.");
      }

      response.json({
        ...withChapterLinks(chapter),
        scenes: chapter.scenes.map((scene) =>
          withSceneLinks(scene, chapter.bookId),
        ),
      });
    },
  );

  router.patch(
    "/chapters/:chapterId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const chapterId = parseId(request.params.chapterId);
      const input = parseBody(updateChapterSchema, request.body);
      const result = await prisma.chapter.updateMany({
        where: { id: chapterId, book: { is: { userId } } },
        data: input,
      });

      if (result.count === 0) {
        throw new ApiError(404, "Chapter not found.");
      }

      const chapter = await prisma.chapter.findFirst({
        where: { id: chapterId, book: { is: { userId } } },
      });

      if (!chapter) {
        throw new ApiError(404, "Chapter not found.");
      }

      response.json(withChapterLinks(chapter));
    },
  );

  router.delete(
    "/chapters/:chapterId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const chapterId = parseId(request.params.chapterId);
      const result = await prisma.chapter.deleteMany({
        where: { id: chapterId, book: { is: { userId } } },
      });

      if (result.count === 0) {
        throw new ApiError(404, "Chapter not found.");
      }

      response.status(204).end();
    },
  );

  router.get(
    "/chapters/:chapterId/scenes",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const chapterId = parseId(request.params.chapterId);
      const { limit, offset, q } = parseCollectionQuery(request.query);
      const chapter = await prisma.chapter.findFirst({
        where: { id: chapterId, book: { is: { userId } } },
        select: { id: true, bookId: true },
      });

      if (!chapter) {
        throw new ApiError(404, "Chapter not found.");
      }

      const where = {
        chapterId,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" as const } },
                { content: { contains: q, mode: "insensitive" as const } },
              ],
            }
          : {}),
      };
      const [scenes, total] = await Promise.all([
        prisma.scene.findMany({
          where,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: limit,
          skip: offset,
        }),
        prisma.scene.count({ where }),
      ]);
      const path = `/api/chapters/${encodeURIComponent(chapterId)}/scenes`;

      response.json({
        data: scenes.map((scene) => withSceneLinks(scene, chapter.bookId)),
        pagination: { limit, offset, total },
        _links: collectionLinks(request.originalUrl, path, {
          limit,
          offset,
          total,
        }),
      });
    },
  );

  router.post(
    "/chapters/:chapterId/scenes",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const chapterId = parseId(request.params.chapterId);
      const input = parseBody(createSceneSchema, request.body);
      const chapter = await prisma.chapter.findFirst({
        where: { id: chapterId, book: { is: { userId } } },
        select: { id: true, bookId: true },
      });

      if (!chapter) {
        throw new ApiError(404, "Chapter not found.");
      }

      const scene = await prisma.scene.create({
        data: { ...input, chapterId },
      });
      const location = `/api/scenes/${encodeURIComponent(scene.id)}`;

      response
        .location(location)
        .status(201)
        .json(withSceneLinks(scene, chapter.bookId));
    },
  );

  return router;
}
