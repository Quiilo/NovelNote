import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { ApiError, getUserId } from "../lib/api-error.js";
import { hashPassword } from "../lib/password.js";
import { parseBody, parseId } from "../lib/validation.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireRole } from "../middleware/authorize.js";

const emailSchema = z.email().trim().toLowerCase();
const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z0-9_]+$/)
  .transform((username) => username.toLowerCase());

const createAdministratorSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: z.string().min(12).max(128),
});

const administratorUserSelect = {
  id: true,
  email: true,
  username: true,
  role: true,
  createdAt: true,
} as const;

export function createAdminRouter(
  prisma: PrismaClient,
  secret: Uint8Array,
): Router {
  const router = Router();

  router.get(
    "/admin/users",
    authenticate(secret, prisma),
    requireRole("ADMIN"),
    async (_request, response) => {
      const users = await prisma.user.findMany({
        select: administratorUserSelect,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      response.json({ data: users });
    },
  );

  router.post(
    "/admin/users",
    authenticate(secret, prisma),
    requireRole("ADMIN"),
    async (request, response) => {
      const input = parseBody(createAdministratorSchema, request.body);
      const { password, ...account } = input;
      const user = await prisma.user.create({
        data: {
          ...account,
          passwordHash: await hashPassword(password),
          role: "ADMIN",
        },
        select: administratorUserSelect,
      });
      response.status(201).json(user);
    },
  );

  router.delete(
    "/admin/users/:userId",
    authenticate(secret, prisma),
    requireRole("ADMIN"),
    async (request, response) => {
      const userId = parseId(request.params.userId);
      if (userId === getUserId(response)) {
        throw new ApiError(409, "Administrators cannot delete their own account.");
      }

      await prisma.$transaction(
        async (transaction) => {
          const user = await transaction.user.findUnique({
            where: { id: userId },
            select: { id: true, role: true },
          });
          if (!user) {
            throw new ApiError(404, "User not found.");
          }

          if (user.role === "ADMIN") {
            const administratorCount = await transaction.user.count({
              where: { role: "ADMIN" },
            });
            if (administratorCount <= 1) {
              throw new ApiError(409, "The last administrator cannot be deleted.");
            }
          }

          await transaction.book.deleteMany({ where: { userId } });
          await transaction.user.deleteMany({ where: { id: userId } });
        },
        { isolationLevel: "Serializable" },
      );

      response.status(204).end();
    },
  );

  return router;
}
