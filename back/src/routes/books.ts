import { Router } from "express";
import { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId, getUserRole } from "../lib/api-error.js";
import {
  bookManageWhere,
  bookReadWhere,
  canManageBook,
} from "../lib/book-access.js";
import {
  collectionLinks,
  withBookLinks,
  withChapterLinks,
  withSceneLinks,
} from "../lib/hypermedia.js";
import { createChapterSchema } from "../lib/resource-schemas.js";
import {
  parseBody,
  parseBookQuery,
  parseCollectionQuery,
  parseId,
} from "../lib/validation.js";
import {
  authenticate,
  optionalAuthenticate,
} from "../middleware/authenticate.js";
import { requireRole } from "../middleware/authorize.js";

const createBookSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().min(1).max(120),
    description: z.string().max(10_000).nullable().optional(),
    isPublic: z.boolean().optional(),
  })
  .transform((value) => ({
    title: value.title,
    author: value.author,
    ...(value.description === undefined ? {} : { description: value.description }),
    ...(value.isPublic === undefined ? {} : { isPublic: value.isPublic }),
  }));

const updateBookSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    author: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(10_000).nullable().optional(),
    isPublic: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0)
  .transform((value) => ({
    ...(value.title === undefined ? {} : { title: value.title }),
    ...(value.author === undefined ? {} : { author: value.author }),
    ...(value.description === undefined ? {} : { description: value.description }),
    ...(value.isPublic === undefined ? {} : { isPublic: value.isPublic }),
  }));

export function createBooksRouter(
  prisma: PrismaClient,
  secret: Uint8Array,
): Router {
  const router = Router();

  router.get("/public-stats", async (_request, response) => {
    const publicBookWhere = { isPublic: true };
    const [
      publicBooks,
      publicChapters,
      publicScenes,
      characterTotals,
    ] = await Promise.all([
      prisma.book.count({ where: publicBookWhere }),
      prisma.chapter.count({ where: { book: { is: publicBookWhere } } }),
      prisma.scene.count({
        where: { chapter: { is: { book: { is: publicBookWhere } } } },
      }),
      prisma.$queryRaw<Array<{ charactersWritten: string }>>`
        SELECT COALESCE(SUM(char_length(scene."content")), 0)::text AS "charactersWritten"
        FROM "Scene" AS scene
        INNER JOIN "Chapter" AS chapter ON chapter."id" = scene."chapterId"
        INNER JOIN "Book" AS book ON book."id" = chapter."bookId"
        WHERE book."isPublic" = true
      `,
    ]);

    response.json({
      publicBooks,
      publicChapters,
      publicScenes,
      charactersWritten: characterTotals[0]?.charactersWritten ?? "0",
    });
  });

  router.get(
    "/books",
    optionalAuthenticate(secret, prisma),
    async (request, response) => {
      const userRole = getUserRole(response);
      const userId =
        typeof response.locals.userId === "string"
          ? response.locals.userId
          : undefined;
      const { limit, offset, q, author, owner } = parseBookQuery(request.query);
      if (owner === "me" && !userId) {
        throw new ApiError(401, "Authentication required.");
      }
      const ownerFilter =
        owner === "me" && userId ? { userId } : undefined;
      const where: Prisma.BookWhereInput = {
        AND: [
          bookReadWhere(userRole, userId),
          ...(ownerFilter ? [ownerFilter] : []),
          ...(author
            ? [{ author: { contains: author, mode: "insensitive" as const } }]
            : []),
          ...(q
            ? [
                {
                  OR: [
                    { title: { contains: q, mode: "insensitive" as const } },
                    { author: { contains: q, mode: "insensitive" as const } },
                    {
                      description: {
                        contains: q,
                        mode: "insensitive" as const,
                      },
                    },
                  ],
                },
              ]
            : []),
        ],
      };
      const [books, total] = await Promise.all([
        prisma.book.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
          take: limit,
          skip: offset,
          include: { _count: { select: { chapters: true } } },
        }),
        prisma.book.count({ where }),
      ]);

      response.json({
        data: books.map((book) =>
          withBookLinks(book, canManageBook(userRole, userId, book.userId)),
        ),
        pagination: { limit, offset, total },
        _links: collectionLinks(
          request.originalUrl,
          "/api/books",
          { limit, offset, total },
          userRole === "AUTHOR" || userRole === "ADMIN",
        ),
      });
    },
  );

  router.post(
    "/books",
    authenticate(secret, prisma),
    requireRole("AUTHOR", "ADMIN"),
    async (request, response) => {
      const userId = getUserId(response);
      const input = parseBody(createBookSchema, request.body);
      const book = await prisma.book.create({
        data: { ...input, userId },
      });
      const location = `/api/books/${encodeURIComponent(book.id)}`;

      response.location(location).status(201).json(withBookLinks(book));
    },
  );

  router.get(
    "/books/:bookId",
    optionalAuthenticate(secret, prisma),
    async (request, response) => {
      const userRole = getUserRole(response);
      const userId =
        typeof response.locals.userId === "string"
          ? response.locals.userId
          : undefined;
      const bookId = parseId(request.params.bookId);
      const book = await prisma.book.findFirst({
        where: { id: bookId, ...bookReadWhere(userRole, userId) },
        include: {
          chapters: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            include: {
              scenes: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
            },
          },
        },
      });

      if (!book) {
        throw new ApiError(404, "Book not found.");
      }

      const canManage = canManageBook(userRole, userId, book.userId);
      response.json({
        ...withBookLinks(book, canManage),
        chapters: book.chapters.map((chapter) => ({
          ...withChapterLinks(chapter, canManage),
          scenes: chapter.scenes.map((scene) =>
            withSceneLinks(scene, book.id, canManage),
          ),
        })),
      });
    },
  );

  router.patch(
    "/books/:bookId",
    authenticate(secret, prisma),
    requireRole("AUTHOR", "ADMIN"),
    async (request, response) => {
      const userId = getUserId(response);
      const userRole = getUserRole(response);
      const bookId = parseId(request.params.bookId);
      const input = parseBody(updateBookSchema, request.body);
      const result = await prisma.book.updateMany({
        where: { id: bookId, ...bookManageWhere(userRole, userId) },
        data: input,
      });

      if (result.count === 0) {
        throw new ApiError(404, "Book not found.");
      }

      const book = await prisma.book.findFirst({
        where: { id: bookId, ...bookManageWhere(userRole, userId) },
      });

      if (!book) {
        throw new ApiError(404, "Book not found.");
      }

      response.json(withBookLinks(book, true));
    },
  );

  router.delete(
    "/books/:bookId",
    authenticate(secret, prisma),
    requireRole("AUTHOR", "ADMIN"),
    async (request, response) => {
      const userId = getUserId(response);
      const userRole = getUserRole(response);
      const bookId = parseId(request.params.bookId);
      const result = await prisma.book.deleteMany({
        where: { id: bookId, ...bookManageWhere(userRole, userId) },
      });

      if (result.count === 0) {
        throw new ApiError(404, "Book not found.");
      }

      response.status(204).end();
    },
  );

  router.get(
    "/books/:bookId/chapters",
    optionalAuthenticate(secret, prisma),
    async (request, response) => {
      const userRole = getUserRole(response);
      const userId =
        typeof response.locals.userId === "string"
          ? response.locals.userId
          : undefined;
      const bookId = parseId(request.params.bookId);
      const { limit, offset, q } = parseCollectionQuery(request.query);
      const book = await prisma.book.findFirst({
        where: { id: bookId, ...bookReadWhere(userRole, userId) },
        select: { id: true, userId: true },
      });

      if (!book) {
        throw new ApiError(404, "Book not found.");
      }

      const where = {
        bookId,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" as const } },
                { summary: { contains: q, mode: "insensitive" as const } },
              ],
            }
          : {}),
      };
      const [chapters, total] = await Promise.all([
        prisma.chapter.findMany({
          where,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: limit,
          skip: offset,
        }),
        prisma.chapter.count({ where }),
      ]);
      const path = `/api/books/${encodeURIComponent(bookId)}/chapters`;

      response.json({
        data: chapters.map((chapter) =>
          withChapterLinks(
            chapter,
            canManageBook(userRole, userId, book.userId),
          ),
        ),
        pagination: { limit, offset, total },
        _links: collectionLinks(request.originalUrl, path, {
          limit,
          offset,
          total,
        }, canManageBook(userRole, userId, book.userId)),
      });
    },
  );

  router.post(
    "/books/:bookId/chapters",
    authenticate(secret, prisma),
    requireRole("AUTHOR", "ADMIN"),
    async (request, response) => {
      const userId = getUserId(response);
      const userRole = getUserRole(response);
      const bookId = parseId(request.params.bookId);
      const input = parseBody(createChapterSchema, request.body);
      const book = await prisma.book.findFirst({
        where: { id: bookId, ...bookManageWhere(userRole, userId) },
        select: { id: true },
      });

      if (!book) {
        throw new ApiError(404, "Book not found.");
      }

      const chapter = await prisma.chapter.create({
        data: { ...input, bookId },
      });
      const location = `/api/chapters/${encodeURIComponent(chapter.id)}`;

      response.location(location).status(201).json(withChapterLinks(chapter));
    },
  );

  return router;
}
