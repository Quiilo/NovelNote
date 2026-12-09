import type { UserRole } from "../../generated/prisma/client.js";

export function bookReadWhere(role: UserRole, userId?: string) {
  if (role === "ADMIN") {
    return {};
  }

  if (role === "AUTHOR" && userId) {
    return { OR: [{ isPublic: true }, { userId }] };
  }

  return { isPublic: true };
}

export function bookManageWhere(role: UserRole, userId: string) {
  return role === "ADMIN" ? {} : { userId };
}

export function canManageBook(
  role: UserRole,
  userId: string | undefined,
  ownerId: string | null,
): boolean {
  return role === "ADMIN" || (role === "AUTHOR" && userId === ownerId);
}
