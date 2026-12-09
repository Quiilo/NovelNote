import type { UserRole } from "../../generated/prisma/client.js";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getUserId(response: {
  locals: Record<string, unknown>;
}): string {
  const { userId } = response.locals;

  if (typeof userId !== "string") {
    throw new ApiError(401, "Authentication required.");
  }

  return userId;
}

export function getUserRole(response: {
  locals: Record<string, unknown>;
}): UserRole {
  const { userRole } = response.locals;

  if (
    userRole !== "ADMIN" &&
    userRole !== "AUTHOR" &&
    userRole !== "READER"
  ) {
    throw new ApiError(401, "Authentication required.");
  }

  return userRole;
}
