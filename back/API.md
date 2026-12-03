# NovelNote API

The API is rooted at `/api`. Except for health checks, account registration, and
login, requests require `Authorization: Bearer <token>`. Access tokens expire
after one hour.

## Routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | API health |
| POST | `/auth/register` | Register a user and return an access token |
| POST | `/auth/login` | Sign in and return an access token |
| GET, PATCH | `/users/me` | Read or update the authenticated user's profile |
| GET | `/users/me/dashboard` | Profile, recent books, and book/chapter/scene counts |
| GET, POST | `/books` | List or create the user's books |
| GET, PATCH, DELETE | `/books/:bookId` | Read, update, or delete a book |
| GET, POST | `/books/:bookId/chapters` | List or create a chapter in a book |
| GET, PATCH, DELETE | `/chapters/:chapterId` | Read, update, or delete a chapter |
| GET, POST | `/chapters/:chapterId/scenes` | List or create a scene in a chapter |
| GET, PATCH, DELETE | `/scenes/:sceneId` | Read, update, or delete a scene |
| GET | `/books/:bookId/chapters/:chapterId/scenes/:sceneId` | Read a scene through its full book/chapter hierarchy |

This provides list, create, read, update, and delete operations for all three
domain resources, as well as a hierarchical route that verifies every parent.

## Filtering and pagination

All collection routes accept `limit` (1-100, default 50), `offset` (default 0),
and `q` (case-insensitive substring search):

- Books: `q` searches title, author, and description; `author` separately filters
  the author.
- Chapters: `q` searches title and summary.
- Scenes: `q` searches title and scene text.

Examples:

```text
GET /api/books?q=harbor&author=Mara&limit=10&offset=0
GET /api/books/book-id/chapters?q=arrival
GET /api/chapters/chapter-id/scenes?q=signal
```

Collection responses include `data`, pagination metadata (`limit`, `offset`,
`total`), and `_links` for the current, first, previous, next, and last pages
where applicable. Resource responses include `_links` for the resource and its
parent/child resources and supported update/delete actions.

## Status codes

- `200`: successful read or update.
- `201`: created; the response includes a `Location` header.
- `204`: successfully deleted, with no response body.
- `400`: invalid input, identifier, or pagination/filter parameters.
- `401`: missing, invalid, or expired token, or invalid credentials.
- `404`: missing resource or resource outside the authenticated user's scope.
- `409`: duplicate unique value or conflicting relationship.
- `413`: request body exceeds the configured limit.
- `415`: unsupported request-body encoding.
- `503`: database unavailable.

Unexpected internal failures still use `500`;

## Development sample data

After applying migrations, put a private `SEED_USER_PASSWORD` of at least 12
characters in `back\.env`, then run `npm run db:seed` from `back`. The idempotent
seed creates five demo accounts, five books, 25 chapters, and 125 scenes with
descriptive sample content. Each demo account uses the configured seed password;
the `.test` email addresses are reserved for examples, not real mailboxes.

Use the seeded account `harbor-author@example.test` to log in.
