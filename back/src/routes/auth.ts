import { Router } from "express";
import { SignJWT } from "jose";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId } from "../lib/api-error.js";
import { withBookLinks, withUserLinks } from "../lib/hypermedia.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { parseBody } from "../lib/validation.js";
import { authenticate } from "../middleware/authenticate.js";

const emailSchema = z.email().trim().toLowerCase();
const passwordSchema = z.string().min(12).max(128);
const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z0-9_]+$/)
  .transform((username) => username.toLowerCase());

const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

const updateProfileSchema = z
  .object({
    email: emailSchema.optional(),
    username: usernameSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0)
  .transform((value) => {
    const result: { email?: string; username?: string } = {};
    if (value.email !== undefined) result.email = value.email;
    if (value.username !== undefined) result.username = value.username;
    return result;
  });

const publicUserSelect = {
  id: true,
  email: true,
  username: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function createToken(userId: string, secret: Uint8Array): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

export function createAuthRouter(
  prisma: PrismaClient,
  secret: Uint8Array,
): Router {
  const router = Router();

  router.post("/auth/register", async (request, response) => {
    const input = parseBody(registerSchema, request.body);
    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        username: input.username,
        passwordHash,
      },
      select: publicUserSelect,
    });
    const token = await createToken(user.id, secret);

    response
      .location("/api/users/me")
      .status(201)
      .json({ user: withUserLinks(user), token });
  });

  router.post("/auth/login", async (request, response) => {
    const input = parseBody(loginSchema, request.body);
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new ApiError(401, "Invalid email or password.");
    }

    const token = await createToken(user.id, secret);
    response.json({
      user: withUserLinks({
        id: user.id,
        email: user.email,
        username: user.username,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      }),
      token,
    });
  });

  router.get("/users/me", authenticate(secret), async (_request, response) => {
    const userId = getUserId(response);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });

    if (!user) {
      throw new ApiError(404, "User not found.");
    }

    response.json(withUserLinks(user));
  });

  router.get(
    "/users/me/dashboard",
    authenticate(secret),
    async (_request, response) => {
      const userId = getUserId(response);
      const [user, bookCount, chapterCount, sceneCount, recentBooks] =
        await Promise.all([
          prisma.user.findUnique({
            where: { id: userId },
            select: publicUserSelect,
          }),
          prisma.book.count({ where: { userId } }),
          prisma.chapter.count({ where: { book: { is: { userId } } } }),
          prisma.scene.count({
            where: { chapter: { is: { book: { is: { userId } } } } },
          }),
          prisma.book.findMany({
            where: { userId },
            orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
            take: 5,
            include: { _count: { select: { chapters: true } } },
          }),
        ]);

      if (!user) {
        throw new ApiError(404, "User not found.");
      }

      response.json({
        profile: withUserLinks(user),
        summary: { books: bookCount, chapters: chapterCount, scenes: sceneCount },
        recentBooks: recentBooks.map(withBookLinks),
        _links: {
          self: { href: "/api/users/me/dashboard" },
          profile: { href: "/api/users/me" },
          books: { href: "/api/books" },
        },
      });
    },
  );

  router.patch("/users/me", authenticate(secret), async (request, response) => {
    const input = parseBody(updateProfileSchema, request.body);
    const userId = getUserId(response);
    const result = await prisma.user.updateMany({
      where: { id: userId },
      data: input,
    });

    if (result.count === 0) {
      throw new ApiError(404, "User not found.");
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });

    if (!user) {
      throw new ApiError(404, "User not found.");
    }

    response.json(withUserLinks(user));
  });

  return router;
}
