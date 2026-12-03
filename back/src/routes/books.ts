import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId } from "../lib/api-error.js";
import {
  collectionLinks,
  withBookLinks,
  withChapterLinks,
  withSceneLinks,
} from "../lib/hypermedia.js";
import { parseBody, parseBookQuery, parseCollectionQuery, parseId } from "../lib/validation.js";
import { createChapterSchema } from "../lib/resource-schemas.js";
import { authenticate } from "../middleware/authenticate.js";

const createBookSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().min(1).max(120),
    description: z.string().max(10_000).nullable().optional(),
  })
  .transform((value) => ({
    title: value.title,
    author: value.author,
    ...(value.description === undefined ? {} : { description: value.description }),
  }));

const updateBookSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    author: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(10_000).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0)
  .transform((value) => ({
    ...(value.title === undefined ? {} : { title: value.title }),
    ...(value.author === undefined ? {} : { author: value.author }),
    ...(value.description === undefined ? {} : { description: value.description }),
  }));

export function createBooksRouter(
  prisma: PrismaClient,
  secret: Uint8Array,
): Router {
  const router = Router();

  router.get("/books", authenticate(secret), async (request, response) => {
    const userId = getUserId(response);
    const { limit, offset, q, author } = parseBookQuery(request.query);
    const where = {
      userId,
      ...(author
        ? { author: { contains: author, mode: "insensitive" as const } }
        : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" as const } },
              { author: { contains: q, mode: "insensitive" as const } },
              { description: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [books, total] = await Promise.all([
      prisma.book.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: limit,
        skip: offset,
      }),
      prisma.book.count({ where }),
    ]);

    response.json({
      data: books.map(withBookLinks),
      pagination: { limit, offset, total },
      _links: collectionLinks(request.originalUrl, "/api/books", {
        limit,
        offset,
        total,
      }),
    });
  });

  router.post("/books", authenticate(secret), async (request, response) => {
    const userId = getUserId(response);
    const input = parseBody(createBookSchema, request.body);
    const book = await prisma.book.create({
      data: { ...input, userId },
    });
    const location = `/api/books/${encodeURIComponent(book.id)}`;

    response.location(location).status(201).json(withBookLinks(book));
  });

  router.get("/books/:bookId", authenticate(secret), async (request, response) => {
    const userId = getUserId(response);
    const bookId = parseId(request.params.bookId);
    const book = await prisma.book.findFirst({
      where: { id: bookId, userId },
      include: {
        chapters: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          include: { scenes: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
        },
      },
    });

    if (!book) {
      throw new ApiError(404, "Book not found.");
    }

    response.json({
      ...withBookLinks(book),
      chapters: book.chapters.map((chapter) => ({
        ...withChapterLinks(chapter),
        scenes: chapter.scenes.map((scene) => withSceneLinks(scene, book.id)),
      })),
    });
  });

  router.patch(
    "/books/:bookId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const bookId = parseId(request.params.bookId);
      const input = parseBody(updateBookSchema, request.body);
      const result = await prisma.book.updateMany({
        where: { id: bookId, userId },
        data: input,
      });

      if (result.count === 0) {
        throw new ApiError(404, "Book not found.");
      }

      const book = await prisma.book.findFirst({
        where: { id: bookId, userId },
      });

      if (!book) {
        throw new ApiError(404, "Book not found.");
      }

      response.json(withBookLinks(book));
    },
  );

  router.delete(
    "/books/:bookId",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const bookId = parseId(request.params.bookId);
      const result = await prisma.book.deleteMany({
        where: { id: bookId, userId },
      });

      if (result.count === 0) {
        throw new ApiError(404, "Book not found.");
      }

      response.status(204).end();
    },
  );

  router.get(
    "/books/:bookId/chapters",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const bookId = parseId(request.params.bookId);
      const { limit, offset, q } = parseCollectionQuery(request.query);
      const book = await prisma.book.findFirst({
        where: { id: bookId, userId },
        select: { id: true },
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
        data: chapters.map(withChapterLinks),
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
    "/books/:bookId/chapters",
    authenticate(secret),
    async (request, response) => {
      const userId = getUserId(response);
      const bookId = parseId(request.params.bookId);
      const input = parseBody(createChapterSchema, request.body);
      const book = await prisma.book.findFirst({
        where: { id: bookId, userId },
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
