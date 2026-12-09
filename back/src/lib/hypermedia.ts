export type ApiLink = {
  href: string;
  method?: "GET" | "POST" | "PATCH" | "DELETE";
};

export function withUserLinks<T extends { id: string }>(user: T) {
  return {
    ...user,
    _links: {
      self: { href: "/api/users/me" },
      dashboard: { href: "/api/users/me/dashboard" },
      update: { href: "/api/users/me", method: "PATCH" as const },
      books: { href: "/api/books" },
    },
  };
}

export function withBookLinks<T extends { id: string }>(
  book: T,
  canManage = true,
) {
  const self = `/api/books/${encodeURIComponent(book.id)}`;

  return {
    ...book,
    _links: {
      self: { href: self },
      collection: { href: "/api/books" },
      chapters: { href: `${self}/chapters` },
      ...(canManage
        ? {
            update: { href: self, method: "PATCH" as const },
            delete: { href: self, method: "DELETE" as const },
          }
        : {}),
    },
  };
}

export function withChapterLinks<T extends { id: string; bookId: string }>(
  chapter: T,
  canManage = true,
) {
  const self = `/api/chapters/${encodeURIComponent(chapter.id)}`;
  const book = `/api/books/${encodeURIComponent(chapter.bookId)}`;

  return {
    ...chapter,
    _links: {
      self: { href: self },
      book: { href: book },
      scenes: { href: `${self}/scenes` },
      ...(canManage
        ? {
            update: { href: self, method: "PATCH" as const },
            delete: { href: self, method: "DELETE" as const },
          }
        : {}),
    },
  };
}

export function withSceneLinks<T extends { id: string; chapterId: string }>(
  scene: T,
  bookId: string,
  canManage = true,
) {
  const self = `/api/scenes/${encodeURIComponent(scene.id)}`;
  const chapter = `/api/chapters/${encodeURIComponent(scene.chapterId)}`;
  const book = `/api/books/${encodeURIComponent(bookId)}`;

  return {
    ...scene,
    _links: {
      self: { href: self },
      chapter: { href: chapter },
      book: { href: book },
      ...(canManage
        ? {
            update: { href: self, method: "PATCH" as const },
            delete: { href: self, method: "DELETE" as const },
          }
        : {}),
    },
  };
}

export function collectionLinks(
  self: string,
  createHref: string,
  pagination: { limit: number; offset: number; total: number },
  canCreate = true,
): Record<string, ApiLink> {
  const { limit, offset, total } = pagination;
  const lastOffset = total === 0 ? 0 : Math.floor((total - 1) / limit) * limit;
  const links: Record<string, ApiLink> = {
    self: { href: self },
    first: { href: pageHref(self, 0) },
    last: { href: pageHref(self, lastOffset) },
  };

  if (canCreate) {
    links.create = { href: createHref, method: "POST" };
  }
  if (offset > 0) {
    links.previous = { href: pageHref(self, Math.max(0, offset - limit)) };
  }
  if (offset + limit < total) {
    links.next = { href: pageHref(self, offset + limit) };
  }

  return links;
}

function pageHref(self: string, offset: number): string {
  const url = new URL(self, "http://localhost");
  url.searchParams.set("offset", String(offset));
  return `${url.pathname}${url.search}`;
}
