import { z } from "zod";
import { ApiError } from "./api-error.js";

export const idSchema = z.string().min(1);

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const collectionQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(120).optional(),
}).strict();

const bookQuerySchema = collectionQuerySchema.extend({
  author: z.string().trim().min(1).max(120).optional(),
  owner: z.enum(["me"]).optional(),
}).strict();

export function parseBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
): z.output<T> {
  return schema.parse(body);
}

export function parseId(value: unknown): string {
  return idSchema.parse(value);
}

export function parsePagination(query: unknown): z.output<typeof paginationSchema> {
  const result = paginationSchema.safeParse(query);

  if (!result.success) {
    throw new ApiError(400, "Invalid pagination parameters.");
  }

  return result.data;
}

export function parseCollectionQuery(
  query: unknown,
): z.output<typeof collectionQuerySchema> {
  const result = collectionQuerySchema.safeParse(query);

  if (!result.success) {
    throw new ApiError(400, "Invalid collection query parameters.");
  }

  return result.data;
}

export function parseBookQuery(query: unknown): z.output<typeof bookQuerySchema> {
  const result = bookQuerySchema.safeParse(query);

  if (!result.success) {
    throw new ApiError(400, "Invalid book query parameters.");
  }

  return result.data;
}
