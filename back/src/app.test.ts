import assert from "node:assert/strict";
import { once } from "node:events";
import { jwtVerify } from "jose";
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

test("OpenAPI specification and Swagger UI are served", async (t) => {
  const app = createApp({} as unknown as PrismaClient, testSecret);
  const { baseUrl } = await listen(app, t);

  const specification = await fetch(`${baseUrl}/api/openapi.json`);
  assert.equal(specification.status, 200);
  const document = await specification.json();
  assert.equal(document.openapi, "3.1.0");
  assert.ok(document.paths["/auth/login"]);
  assert.ok(document.paths["/admin/users"]);

  const documentation = await fetch(`${baseUrl}/api/docs/`);
  assert.equal(documentation.status, 200);
  assert.match(await documentation.text(), /swagger-ui/);
});

test("auth sessions, roles, publication, and resource access are enforced", async (t) => {
  const database = new InMemoryPrisma();
  const app = createApp(database as unknown as PrismaClient, testSecret);
  const { baseUrl } = await listen(app, t);

  const anonymousBooks = await fetch(`${baseUrl}/api/books`);
  assert.equal(anonymousBooks.status, 200);
  assert.deepEqual((await anonymousBooks.json()).data, []);
  assert.equal(
    (await request(baseUrl, "/api/books", {
      method: "POST",
      body: { title: "Guest book", author: "Guest" },
    })).status,
    401,
  );
  assert.equal((await fetch(`${baseUrl}/api/not-a-route`)).status, 404);
  assert.equal(
    (await request(baseUrl, "/api/users/me/dashboard", {
      token: "invalid-token",
    })).status,
    401,
  );

  const registration = await request(baseUrl, "/api/auth/register", {
    method: "POST",
    body: {
      email: "author@example.com",
      username: "Author",
      password: "correct horse battery",
      role: "ADMIN",
    },
  });
  assert.equal(registration.status, 201);
  assert.equal(
    "passwordHash" in asRecord(registration.body.user),
    false,
  );
  assert.equal(asRecord(registration.body.user).role, "AUTHOR");
  const registeredAccessToken = asString(registration.body.accessToken);
  const registeredClaims = await jwtVerify(registeredAccessToken, testSecret, {
    algorithms: ["HS256"],
  });
  assert.equal(
    registeredClaims.payload.sub,
    database.userIdFor("author@example.com"),
  );
  assert.equal(registeredClaims.payload.role, "AUTHOR");
  assert.ok(
    Number(registeredClaims.payload.exp) -
      Number(registeredClaims.payload.iat) <=
      15 * 60,
  );
  assert.equal(typeof registration.body.refreshToken, "string");

  const login = await request(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email: "author@example.com", password: "correct horse battery" },
  });
  assert.equal(login.status, 200);
  const initialAccessToken = asString(login.body.accessToken);
  const initialRefreshToken = asString(login.body.refreshToken);
  const rotatedTokens = await request(baseUrl, "/api/auth/refresh", {
    method: "POST",
    body: { refreshToken: initialRefreshToken },
  });
  assert.equal(rotatedTokens.status, 200);
  assert.notEqual(rotatedTokens.body.refreshToken, initialRefreshToken);
  assert.equal(
    (await request(baseUrl, "/api/auth/refresh", {
      method: "POST",
      body: { refreshToken: initialRefreshToken },
    })).status,
    401,
  );
  const firstRotationAccessToken = asString(rotatedTokens.body.accessToken);
  const refreshToken = asString(rotatedTokens.body.refreshToken);
  const secondRotation = await request(baseUrl, "/api/auth/refresh", {
    method: "POST",
    body: { refreshToken },
  });
  assert.equal(secondRotation.status, 200);
  assert.equal(
    (await request(baseUrl, "/api/auth/refresh", {
      method: "POST",
      body: { refreshToken },
    })).status,
    401,
  );
  const token = asString(secondRotation.body.accessToken);
  assert.equal(
    (await request(baseUrl, "/api/users/me", {
      token: firstRotationAccessToken,
    })).status,
    200,
  );
  assert.equal((await request(baseUrl, "/api/users/me", { token })).status, 200);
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
  assert.equal(secondBook.body.isPublic, false);
  const privateBookId = asString(secondBook.body.id);
  const privateChapter = await request(
    baseUrl,
    `/api/books/${privateBookId}/chapters`,
    {
      method: "POST",
      token,
      body: { title: "Private Chapter" },
    },
  );
  const privateChapterId = asString(privateChapter.body.id);
  const privateScene = await request(
    baseUrl,
    `/api/chapters/${privateChapterId}/scenes`,
    {
      method: "POST",
      token,
      body: { title: "Private Scene", content: "Private text." },
    },
  );
  const privateSceneId = asString(privateScene.body.id);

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
  const otherToken = asString(otherRegistration.body.accessToken);
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}`, { token: otherToken })).status,
    404,
  );

  const madePublic = await request(baseUrl, `/api/books/${bookId}`, {
    method: "PATCH",
    token,
    body: { isPublic: true },
  });
  assert.equal(madePublic.status, 200);
  assert.equal(madePublic.body.isPublic, true);
  const publicStats = await request(baseUrl, "/api/public-stats");
  assert.equal(publicStats.status, 200);
  assert.deepEqual(publicStats.body, {
    publicBooks: 1,
    publicChapters: 1,
    publicScenes: 1,
    charactersWritten: "30",
  });
  const publicListing = await request(baseUrl, "/api/books");
  assert.equal(publicListing.status, 200);
  assert.equal(
    asRecord((publicListing.body.data as unknown[])[0]).id,
    bookId,
  );
  assert.equal(asRecord(publicListing.body._links).create, undefined);
  assert.equal(
    asRecord(
      asRecord((publicListing.body.data as unknown[])[0])._links,
    ).update,
    undefined,
  );
  const publicBookDetail = await request(baseUrl, `/api/books/${bookId}`);
  assert.equal(publicBookDetail.status, 200);
  const publicChapters = publicBookDetail.body.chapters as unknown[];
  assert.equal(publicChapters.length, 1);
  const publicChapter = asRecord(publicChapters[0]);
  assert.equal(publicChapter.title, "Revised Chapter");
  assert.equal((publicChapter.scenes as unknown[]).length, 1);
  assert.equal(
    (await request(baseUrl, `/api/books/${privateBookId}`)).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${privateBookId}/chapters`)).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${privateChapterId}`)).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${privateChapterId}/scenes`)).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${privateSceneId}`)).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}/chapters`)).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${chapterId}`)).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${sceneId}`)).status,
    200,
  );
  assert.equal(
    (await request(
      baseUrl,
      `/api/books/${bookId}/chapters/${chapterId}/scenes/${sceneId}`,
    )).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}`, {
      token: otherToken,
    })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${bookId}`, {
      method: "PATCH",
      token: otherToken,
      body: { title: "Not allowed" },
    })).status,
    404,
  );

  const dashboard = await request(baseUrl, "/api/users/me/dashboard", { token });
  assert.equal(dashboard.status, 200);
  assert.equal(asRecord(dashboard.body.profile).id, asRecord(registration.body.user).id);
  assert.deepEqual(dashboard.body.summary, { books: 2, chapters: 2, scenes: 2 });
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
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${sceneId}`, { token: otherToken })).status,
    200,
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
  const otherBookId = asString(otherBook.body.id);
  assert.equal(
    (await request(baseUrl, `/api/books/${otherBookId}`, { token })).status,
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

  const publishedByOtherAuthor = await request(
    baseUrl,
    `/api/books/${otherBookId}`,
    {
      method: "PATCH",
      token: otherToken,
      body: { isPublic: true },
    },
  );
  assert.equal(publishedByOtherAuthor.status, 200);
  const otherChapter = await request(
    baseUrl,
    `/api/books/${otherBookId}/chapters`,
    {
      method: "POST",
      token: otherToken,
      body: { title: "Public Chapter" },
    },
  );
  assert.equal(otherChapter.status, 201);

  const ownedBooks = await request(baseUrl, "/api/books?owner=me", { token });
  assert.equal(ownedBooks.status, 200);
  assert.equal(asRecord(ownedBooks.body.pagination).total, 1);
  assert.ok(Array.isArray(ownedBooks.body.data));
  assert.equal(asString(asRecord(ownedBooks.body.data[0]).id), privateBookId);
  const allReadableBooks = await request(baseUrl, "/api/books", { token });
  assert.ok(Array.isArray(allReadableBooks.body.data));
  const otherPublicBook = allReadableBooks.body.data
    .map(asRecord)
    .find((book) => book.id === otherBookId);
  assert.ok(otherPublicBook);
  assert.deepEqual(otherPublicBook._count, { chapters: 1 });
  assert.equal((await request(baseUrl, "/api/books?owner=me")).status, 401);

  database.setUserRole("other@example.com", "ADMIN");
  const adminLogin = await request(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email: "other@example.com", password: "another secure password" },
  });
  const adminToken = asString(adminLogin.body.accessToken);
  assert.equal(
    (await request(baseUrl, `/api/books/${privateBookId}`, {
      token: adminToken,
    })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${privateChapterId}`, {
      method: "PATCH",
      token: adminToken,
      body: { title: "Admin revised the chapter" },
    })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${privateSceneId}`, {
      method: "PATCH",
      token: adminToken,
      body: { content: "Admin revised the scene." },
    })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${otherBookId}`, {
      method: "PATCH",
      token: adminToken,
      body: { title: "Admin updated this book" },
    })).status,
    200,
  );
  const adminDeletedBook = await request(baseUrl, "/api/books", {
    method: "POST",
    token: token,
    body: { title: "Book for admin deletion", author: "Writer" },
  });
  const adminDeletedBookId = asString(adminDeletedBook.body.id);
  assert.equal(
    (await request(baseUrl, `/api/books/${adminDeletedBookId}`, {
      method: "DELETE",
      token: adminToken,
    })).status,
    204,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${adminDeletedBookId}`, {
      token: adminToken,
    })).status,
    404,
  );

  assert.equal((await request(baseUrl, "/api/admin/users")).status, 401);
  assert.equal(
    (await request(baseUrl, "/api/admin/users", { token })).status,
    403,
  );
  const administrators = await request(baseUrl, "/api/admin/users", {
    token: adminToken,
  });
  assert.equal(administrators.status, 200);
  const administratorData = asRecord(administrators.body);
  assert.ok(Array.isArray(administratorData.data));
  assert.equal(
    administratorData.data.filter((user) => asRecord(user).role === "ADMIN").length,
    1,
  );

  const newAdministrator = await request(baseUrl, "/api/admin/users", {
    method: "POST",
    token: adminToken,
    body: {
      email: "second-admin@example.com",
      username: "second_admin",
      password: "another administrator password",
    },
  });
  assert.equal(newAdministrator.status, 201);
  assert.equal(newAdministrator.body.role, "ADMIN");
  assert.equal("passwordHash" in newAdministrator.body, false);
  const secondAdminLogin = await request(baseUrl, "/api/auth/login", {
    method: "POST",
    body: {
      email: "second-admin@example.com",
      password: "another administrator password",
    },
  });
  assert.equal(secondAdminLogin.status, 200);
  assert.equal(asRecord(secondAdminLogin.body.user).role, "ADMIN");

  const temporaryUser = await request(baseUrl, "/api/auth/register", {
    method: "POST",
    body: {
      email: "temporary-user@example.com",
      username: "temporary",
      password: "temporary account password",
    },
  });
  const temporaryToken = asString(temporaryUser.body.accessToken);
  const temporaryBook = await request(baseUrl, "/api/books", {
    method: "POST",
    token: temporaryToken,
    body: { title: "Temporary book", author: "Temporary user" },
  });
  const temporaryBookId = asString(temporaryBook.body.id);
  assert.equal(
    (await request(baseUrl, `/api/admin/users/${database.userIdFor("temporary-user@example.com")}`, {
      method: "DELETE",
      token: adminToken,
    })).status,
    204,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${temporaryBookId}`, {
      token: adminToken,
    })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, "/api/users/me", { token: temporaryToken })).status,
    401,
  );
  assert.equal(
    (await request(baseUrl, `/api/admin/users/${database.userIdFor("other@example.com")}`, {
      method: "DELETE",
      token: adminToken,
    })).status,
    409,
  );

  database.setUserRole("other@example.com", "READER");
  const readerLogin = await request(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email: "other@example.com", password: "another secure password" },
  });
  const readerToken = asString(readerLogin.body.accessToken);
  const readerRefreshToken = asString(readerLogin.body.refreshToken);
  assert.equal(
    (await request(baseUrl, "/api/users/me", { token: adminToken })).status,
    401,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${otherBookId}`, {
      token: readerToken,
    })).status,
    200,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${privateBookId}`, {
      token: readerToken,
    })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/chapters/${privateChapterId}`, {
      token: readerToken,
    })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/scenes/${privateSceneId}`, {
      token: readerToken,
    })).status,
    404,
  );
  assert.equal(
    (await request(baseUrl, `/api/books/${otherBookId}`, {
      method: "PATCH",
      token: readerToken,
      body: { title: "Reader cannot edit" },
    })).status,
    403,
  );
  assert.equal(
    (await request(baseUrl, "/api/books", {
      method: "POST",
      token: readerToken,
      body: { title: "Reader book", author: "Reader" },
    })).status,
    403,
  );

  assert.equal(
    (await request(baseUrl, "/api/auth/logout", {
      method: "POST",
      body: { refreshToken: readerRefreshToken },
    })).status,
    204,
  );
  assert.equal(
    (await request(baseUrl, "/api/books", { token: readerToken })).status,
    401,
  );
  assert.equal(
    (await request(baseUrl, "/api/auth/refresh", {
      method: "POST",
      body: { refreshToken: readerRefreshToken },
    })).status,
    401,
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
    body?: Record<string, unknown>;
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
