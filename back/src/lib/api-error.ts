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
