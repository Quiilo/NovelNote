import { z } from "zod";

const chapterFieldsSchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().max(10_000).nullable().optional(),
});

export const createChapterSchema = chapterFieldsSchema.transform((value) => ({
  title: value.title,
  ...(value.summary === undefined ? {} : { summary: value.summary }),
}));

export const updateChapterSchema = chapterFieldsSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0)
  .transform((value) => ({
    ...(value.title === undefined ? {} : { title: value.title }),
    ...(value.summary === undefined ? {} : { summary: value.summary }),
  }));

export const createSceneSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(800_000),
});
