import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { SignJWT } from "jose";
import { z } from "zod";
import type { PrismaClient, UserRole } from "../../generated/prisma/client.js";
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

const refreshSchema = z.object({
  refreshToken: z.string().min(1).max(256),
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
  role: true,
  createdAt: true,
  updatedAt: true,
} as const;

const accessTokenLifetime = "15m";
const refreshTokenLifetimeMs = 30 * 24 * 60 * 60 * 1000;

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function createAccessToken(
  userId: string,
  role: UserRole,
  sessionId: string,
  secret: Uint8Array,
): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(accessTokenLifetime)
    .sign(secret);
}

async function createSessionTokens(
  prisma: PrismaClient,
  user: { id: string; role: UserRole },
  secret: Uint8Array,
): Promise<{ accessToken: string; refreshToken: string }> {
  const refreshToken = randomBytes(32).toString("base64url");
  const session = await prisma.authSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + refreshTokenLifetimeMs),
    },
  });

  return {
    accessToken: await createAccessToken(user.id, user.role, session.id, secret),
    refreshToken,
  };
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
    const tokens = await createSessionTokens(prisma, user, secret);

    response
      .location("/api/users/me")
      .status(201)
      .json({ user: withUserLinks(user), ...tokens });
  });

  router.post("/auth/login", async (request, response) => {
    const input = parseBody(loginSchema, request.body);
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new ApiError(401, "Invalid email or password.");
    }

    const tokens = await createSessionTokens(prisma, user, secret);
    response.json({
      user: withUserLinks({
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      }),
      ...tokens,
    });
  });

  router.post("/auth/refresh", async (request, response) => {
    const { refreshToken } = parseBody(refreshSchema, request.body);
    const oldHash = hashRefreshToken(refreshToken);
    const now = new Date();
    const session = await prisma.authSession.findUnique({
      where: { refreshTokenHash: oldHash },
      include: { user: { select: { id: true, role: true } } },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      throw new ApiError(401, "Invalid or expired refresh token.");
    }

    const nextRefreshToken = randomBytes(32).toString("base64url");
    const rotated = await prisma.authSession.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: oldHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { refreshTokenHash: hashRefreshToken(nextRefreshToken) },
    });

    if (rotated.count !== 1) {
      throw new ApiError(401, "Invalid or expired refresh token.");
    }

    response.json({
      accessToken: await createAccessToken(
        session.user.id,
        session.user.role,
        session.id,
        secret,
      ),
      refreshToken: nextRefreshToken,
    });
  });

  router.post("/auth/logout", async (request, response) => {
    const { refreshToken } = parseBody(refreshSchema, request.body);
    await prisma.authSession.updateMany({
      where: {
        refreshTokenHash: hashRefreshToken(refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    response.status(204).end();
  });

  router.get(
    "/users/me",
    authenticate(secret, prisma),
    async (_request, response) => {
      const userId = getUserId(response);
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: publicUserSelect,
      });

      if (!user) {
        throw new ApiError(404, "User not found.");
      }

      response.json(withUserLinks(user));
    },
  );

  router.get(
    "/users/me/dashboard",
    authenticate(secret, prisma),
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
        recentBooks: recentBooks.map((book) => withBookLinks(book)),
        _links: {
          self: { href: "/api/users/me/dashboard" },
          profile: { href: "/api/users/me" },
          books: { href: "/api/books" },
        },
      });
    },
  );

  router.patch(
    "/users/me",
    authenticate(secret, prisma),
    async (request, response) => {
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
    },
  );

  return router;
}
