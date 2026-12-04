# NovelNote API

The API is rooted at `/api`. Protected requests use
`Authorization: Bearer <access-token>`. Access tokens are short-lived JWTs
(15 minutes) with the user's ID in `sub` and their role in `role`. Refresh tokens
are opaque, single-use values stored only as hashes in the database; they expire
after 30 days and are rotated when refreshed.

## Routes

| Method | Path | Purpose |
| GET | `/health` | API health |
| GET | `/public-stats` | Public book, chapter, scene, and character totals |
| POST | `/auth/register` | Register an Author and return access/refresh tokens |
| POST | `/auth/login` | Sign in and return access/refresh tokens |
| POST | `/auth/refresh` | Rotate a refresh token and issue a new access token |
| POST | `/auth/logout` | Revoke the session associated with a refresh token |
| GET, PATCH | `/users/me` | Read or update the authenticated user's profile |
| GET | `/users/me/dashboard` | Profile, recent books, and book/chapter/scene counts |
| GET, POST | `/admin/users` | Administrators list accounts or create another administrator |
| DELETE | `/admin/users/:userId` | Administrators delete an account and all of its books |
| GET, POST | `/books` | List readable books or create a book (private by default) |
| GET, PATCH, DELETE | `/books/:bookId` | Read, update, publish/unpublish, or delete a book |
| GET, POST | `/books/:bookId/chapters` | List readable chapters or create a chapter |
| GET, PATCH, DELETE | `/chapters/:chapterId` | Read, update, or delete a chapter |
| GET, POST | `/chapters/:chapterId/scenes` | List readable scenes or create a scene |
| GET, PATCH, DELETE | `/scenes/:sceneId` | Read, update, or delete a scene |
| GET | `/books/:bookId/chapters/:chapterId/scenes/:sceneId` | Read a scene through its full book/chapter hierarchy |

This provides list, create, read, update, and delete operations for all three
domain resources, as well as a hierarchical route that verifies every parent.
`GET /api/public-stats` is public and reports counts for published books,
chapters, scenes, and the total number of characters (including whitespace) in
published scene text.

## OpenAPI and Swagger UI

The OpenAPI 3.1 specification is maintained in `back/openapi.json`, served at
`/api/openapi.json`, and rendered by Swagger UI at `/api/docs`. Use the
**Authorize** button in Swagger UI to provide an access token for protected
operations.

## Roles and book visibility

There are three roles:

- `ADMIN` can manage any user's books, chapters, and scenes.
- `AUTHOR` can manage only their own content. Authors can read their private
  books and any public books.
- `READER` can read public books but cannot create or modify content.

Anonymous visitors are treated as Readers. Public registration always creates
an Author; clients cannot choose or elevate their role. Administrators can list
and remove accounts and create additional administrator accounts through the
admin-only routes. An administrator cannot delete their own account or the last
administrator. Deleting a user also removes their books, chapters, scenes, and
sessions. Existing users default to `AUTHOR` in the migration.

Books are private by default. An Author can publish or make their own book
private with `PATCH /api/books/:bookId` and `{"isPublic": true}` or
`{"isPublic": false}`. Anonymous and Reader requests can see only public books
and their chapters/scenes; private resources return `404`.

## Token lifecycle

Registration and login return `accessToken` and `refreshToken`. Keep both
private. Send the access token as a Bearer token. When it expires, send the
refresh token in `POST /api/auth/refresh`:

```json
{ "refreshToken": "<current-refresh-token>" }
```

The response contains a new access token and a rotated refresh token; the old
refresh token immediately stops working. `POST /api/auth/logout` accepts the
current refresh token in the same JSON shape and revokes that session. Revocation
also invalidates its access tokens immediately. Logging out one session does not
revoke other sessions.

There is no separate access-token deny-list table. Each JWT's `jti` claim
identifies its database session; the authentication middleware checks that
session's existence, expiration, and `revokedAt` value on each protected request.

## Filtering and paging

All collection routes accept `limit` (1-100, default 50), `offset` (default 0),
and `q` (case-insensitive substring search). Anonymous and Reader requests are
filtered to public books; Authors see their own books plus public books; Admins
see all books.
Authenticated callers can add `owner=me` to restrict the list to books they own.
Book list items also include `_count.chapters`.

- Books: `q` searches title, author, and description; `author` separately filters
  the author.
- Chapters: `q` searches title and summary.
- Scenes: `q` searches title and scene text.

Examples:

```text
GET /api/books?q=harbor&author=Mara&limit=10&offset=0
GET /api/books?owner=me
GET /api/books/book-id/chapters?q=arrival
GET /api/chapters/chapter-id/scenes?q=signal
```

Collection responses include `data`, pagination metadata (`limit`, `offset`,
`total`), and `_links` for the current, first, previous, next, and last pages
where applicable. Resource responses include `_links` for the resource and its
parent/child resources and supported update/delete actions.

## Bruno request collection

The `NovelNote` Bruno collection contains requests for all 28 API operations,
grouped into Auth, Admin, Books, Chapters, Health, Scenes, Statistics, and Users.
Select the `testing` environment and set `seedPassword` to the same value as
`SEED_USER_PASSWORD` in `back\.env`.

Sign in with `harbor-author@example.test` to populate the access and refresh
token variables. Create a book, then a chapter, then a scene; successful create
responses automatically save their IDs to the environment for the dependent
requests. Change the email and username in the Register request before using it
again, since those fields must be unique.

Run the delete requests only after the matching read and update requests. Delete
the scene, then its chapter, then its book. Run Logout last because it revokes
the refresh token currently stored in the environment.

For a fast walkthrough, select the `testing` environment and run the
`Quick-runthrough` folder. Its 29 requests cover all 28 operations and are
ordered so each operation has the IDs and authentication it needs; it creates
and removes a temporary book, chapter, scene, and administrator. Register
intentionally uses the existing seeded email, so it demonstrates the
duplicate-account response without creating another user. Keep the API and
database running; total time depends on local response speed.

## Status codes

- `200`: successful read or update.
- `201`: created; the response includes a `Location` header.
- `204`: successfully deleted, with no response body.
- `400`: invalid input, identifier, or pagination/filter parameters.
- `401`: missing, invalid, or expired token, or invalid credentials.
- `403`: authenticated user lacks the role required for the operation.
- `404`: missing resource or resource outside the authenticated user's scope.
- `409`: duplicate unique value or conflicting relationship.
- `413`: request body exceeds the configured limit.
- `415`: unsupported request-body encoding.
- `503`: database unavailable.

Unexpected internal failures still use `500`;

## Development sample data

After applying migrations, put a private `SEED_USER_PASSWORD` of at least 12
characters in `back\.env`, then run `npm run db:seed` from `back`. The seed
replaces the five demo author accounts and their works, then creates those five
accounts and one administrator, five books, 25 chapters, and 50 scenes. Four
books are public and one is private. Each seeded account uses the configured
seed password; the `.test` email addresses are reserved for examples, not real
mailboxes. Sign in as `admin@example.test` with `SEED_USER_PASSWORD` to test
administrator tools.

Use the seeded account `harbor-author@example.test` to log in. The public books
are available to anonymous visitors and Readers; the private seed book is visible
only to its author and administrators.
