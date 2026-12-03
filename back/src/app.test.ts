import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import type { PrismaClient } from "../generated/prisma/client.js";
import { createApp } from "./app.js";
import { InMemoryPrisma } from "./test-utils/in-memory-prisma.js";

const testSecret = new TextEncoder().encode("test-only-secret-that-is-at-least-32-bytes");

test("health endpoint remains available", async (t) => {
  const app = createApp({} as unknown as PrismaClient, testSecret);
  const { baseUrl } = await listen(app, t);

  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("authenticated users can manage their book, chapter, and scene hierarchy", async (t) => {
  const database = new InMemoryPrisma();
  const app = createApp(database as unknown as PrismaClient, testSecret);
  const { baseUrl } = await listen(app, t);

  const unauthenticated = await fetch(`${baseUrl}/api/books`);
  assert.equal(unauthenticated.status, 401);
  assert.equal((await fetch(`${baseUrl}/api/not-a-route`)).status, 404);
  assert.equal(
    (await request(baseUrl, "/api/users/me/dashboard", {
      token: "invalid-token",
    })).status,
    401,
  );

  const registration = await request(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { email: "author@example.com", username: "Author", password: "correct horse battery" },
  });
  assert.equal(registration.status, 201);
  assert.equal(
    "passwordHash" in asRecord(registration.body.user),
    false,
  );
  const token = asString(registration.body.token);
  assert.equal(typeof token, "string");

  const login = await request(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email: "author@example.com", password: "correct horse battery" },
  });
  assert.equal(login.status, 200);
  assert.equal(
    (
      await request(baseUrl, "/api/auth/register", {
        method: "POST",
        body: {
          email: "author@example.com",
          username: "Duplicate",
          password: "correct horse battery",
        },
      })
    ).status,
    409,
  );
  assert.equal(
    (await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: { email: "author@example.com", password: "not the password" },
    })).status,
    401,
  );

  const profile = await request(baseUrl, "/api/users/me", { token });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.username, "author");
  assert.ok(asRecord(asRecord(profile.body._links).dashboard));

  const updatedProfile = await request(baseUrl, "/api/users/me", {
    method: "PATCH",
    token,
    body: { username: "writer" },
  });
  assert.equal(updatedProfile.status, 200);
  assert.equal(updatedProfile.body.username, "writer");

  const createdBook = await request(baseUrl, "/api/books", {
    method: "POST",
    token,
    body: { title: "First Book", author: "Writer" },
  });
  assert.equal(createdBook.status, 201);
  const bookId = asString(createdBook.body.id);
  assert.ok(asRecord(createdBook.body._links).self);
  assert.equal(createdBook.location, `/api/books/${bookId}`);
  assert.equal(createdBook.body.userId, database.userIdFor("author@example.com"));

  const secondBook = await request(baseUrl, "/api/books", {
    method: "POST",
    token,
    body: { title: "Winter Garden", author: "Writer" },
  });
  assert.equal(secondBook.status, 201);

  const filteredBooks = await request(baseUrl, "/api/books?q=First&limit=1", { token });
  assert.equal(filteredBooks.status, 200);
  assert.equal((filteredBooks.body.data as unknown[]).length, 1);
  assert.equal(
    asRecord((filteredBooks.body.data as unknown[])[0]).title,
    "First Book",
  );
  assert.equal(asRecord(filteredBooks.body.pagination).total, 1);
  const booksByAuthor = await request(baseUrl, "/api/books?author=Writer", { token });
  assert.equal(booksByAuthor.status, 200);
  assert.equal(asRecord(booksByAuthor.body.pagination).total, 2);

  const listedBooks = await request(baseUrl, "/api/books?limit=1", { token });
  assert.equal(listedBooks.status, 200);
  assert.equal((listedBooks.body.data as unknown[]).length, 1);
  assert.equal(asRecord(listedBooks.body.pagination).total, 2);
  assert.equal(
    asRecord(asRecord(listedBooks.body._links).next).href,
    "/api/books?limit=1&offset=1",
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}`, { token })).status,
    200,
  );

  const updatedBook = await request(baseUrl, `/api/books/${bookId}`, {
    method: "PATCH",
    token,
    body: { title: "Updated Book" },
  });
  assert.equal(updatedBook.body.title, "Updated Book");

  const createdChapter = await request(baseUrl, `/api/books/${bookId}/chapters`, {
    method: "POST",
    token,
    body: { title: "Chapter One", summary: "Chapter summary" },
  });
  assert.equal(createdChapter.status, 201);
  const chapterId = asString(createdChapter.body.id);
  assert.equal(createdChapter.location, `/api/chapters/${chapterId}`);
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}/chapters`, { token })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}`, { token })).status,
    200,
  );
  const filteredChapters = await request(
    baseUrl,
    `/api/books/${bookId}/chapters?q=Chapter`,
    { token },
  );
  assert.equal(filteredChapters.status, 200);
  assert.equal(asRecord(filteredChapters.body.pagination).total, 1);
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}`, {
      method: "PATCH",
      token,
      body: { title: "Revised Chapter" },
    })).status,
    200,
  );

  const createdScene = await request(baseUrl, `/api/chapters/${chapterId}/scenes`, {
    method: "POST",
    token,
    body: { title: "Opening Scene", content: "The story begins here." },
  });
  assert.equal(createdScene.status, 201);
  const sceneId = asString(createdScene.body.id);
  assert.equal(createdScene.location, `/api/scenes/${sceneId}`);
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}/scenes`, { token })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${sceneId}`, { token })).status,
    200,
  );
  const filteredScenes = await request(
    baseUrl,
    `/api/chapters/${chapterId}/scenes?q=Opening`,
    { token },
  );
  assert.equal(filteredScenes.status, 200);
  assert.equal(asRecord(filteredScenes.body.pagination).total, 1);
  const nestedScene = await request(
    baseUrl,
    `/api/books/${bookId}/chapters/${chapterId}/scenes/${sceneId}`,
    { token },
  );
  assert.equal(nestedScene.status, 200);
  assert.equal(asRecord(nestedScene.body._links).book !== undefined, true);
  assert.equal(
    (
      await request(
        baseUrl,
        `/api/books/${asString(secondBook.body.id)}/chapters/${chapterId}/scenes/${sceneId}`,
        { token },
      )
    ).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${sceneId}`, {
      method: "PATCH",
      token,
      body: { content: "The revised story begins here." },
    })).status,
    200,
  );

  const otherRegistration = await request(baseUrl, "/api/auth/register", {
    method: "POST",
    body: {
      email: "other@example.com",
      username: "Other",
      password: "another secure password",
    },
  });
  const otherToken = asString(otherRegistration.body.token);
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}`, { token: otherToken })).status,
    404,
  );

  const dashboard = await request(baseUrl, "/api/users/me/dashboard", { token });
  assert.equal(dashboard.status, 200);
  assert.equal(asRecord(dashboard.body.profile).id, asRecord(registration.body.user).id);
  assert.deepEqual(dashboard.body.summary, { books: 2, chapters: 1, scenes: 1 });
  assert.equal((dashboard.body.recentBooks as unknown[]).length, 2);

  assert.equal(
    (await request(baseUrl, "/api/books?limit=0", { token })).status,
    400,
  );
  assert.equal(
    (await request(baseUrl, "/api/books?q=%20", { token })).status,
    400,
  );
  assert.equal(
    (await request(baseUrl, "/api/books?sort=title", { token })).status,
    400,
  );
  assert.equal(
    (await request(baseUrl, "/api/books/not-a-real-book-id", { token })).status,
    404,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/books`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: "{invalid",
      })
    ).status,
    400,
  );
  assert.equal(
    (await request(baseUrl, "/api/books", {
      method: "POST",
      token,
      body: {},
    })).status,
    400,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}`, { token: otherToken })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${sceneId}`, { token: otherToken })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}/chapters`, {
      method: "POST",
      token: otherToken,
      body: { title: "Not Allowed", summary: "Not allowed" },
    })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}/scenes`, {
      method: "POST",
      token: otherToken,
      body: { title: "Not Allowed", content: "Not allowed" },
    })).status,
    404,
  );

  assert.equal(
    (await request(baseUrl, `/api/scenes/${sceneId}`, {
      method: "DELETE",
      token,
    })).status,
    204,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}`, {
      method: "DELETE",
      token,
    })).status,
    204,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}`, {
      method: "DELETE",
      token,
    })).status,
    204,
  );

  const otherBook = await request(baseUrl, "/api/books", {
    method: "POST",
    token: otherToken,
    body: { title: "Private Book", author: "Other" },
  });
  assert.equal(
    (await request(baseUrl, `/api/books/${asString(otherBook.body.id)}`, { token })).status,
    404,
  );

  const cascadeBook = await request(baseUrl, "/api/books", {
    method: "POST",
    token,
    body: { title: "Cascade Test", author: "Writer" },
  });
  const cascadeBookId = asString(cascadeBook.body.id);
  const cascadeChapter = await request(
    baseUrl,
    `/api/books/${cascadeBookId}/chapters`,
    {
      method: "POST",
      token,
      body: { title: "Cascade Chapter" },
    },
  );
  const cascadeChapterId = asString(cascadeChapter.body.id);
  const cascadeScene = await request(
    baseUrl,
    `/api/chapters/${cascadeChapterId}/scenes`,
    {
      method: "POST",
      token,
      body: { title: "Cascade Scene", content: "Text" },
    },
  );
  const cascadeSceneId = asString(cascadeScene.body.id);

  assert.equal(
    (await request(baseUrl, `/api/books/${cascadeBookId}`, {
      method: "DELETE",
      token,
    })).status,
    204,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${cascadeChapterId}`, { token })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${cascadeSceneId}`, { token })).status,
    404,
  );
});

async function listen(
  app: ReturnType<typeof createApp>,
  t: { after(callback: () => void | Promise<void>): void },
): Promise<{ baseUrl: string }> {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await once(server, "listening");

  const address = server.address();
  assert(address && typeof address !== "string");
  return { baseUrl: `http://127.0.0.1:${address.port}` };
}

async function request(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: Record<string, string>;
  } = {},
): Promise<{
  status: number;
  body: Record<string, unknown>;
  location: string | null;
}> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  return {
    status: response.status,
    body: response.status === 204 ? {} : await response.json() as Record<string, unknown>,
    location: response.headers.get("location"),
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") {
    throw new Error("Expected an object response.");
  }

  return value as Record<string, unknown>;
}

function asString(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Expected a string response value.");
  }

  return value;
}
