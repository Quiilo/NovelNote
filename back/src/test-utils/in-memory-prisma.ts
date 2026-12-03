type ModelName = "user" | "book" | "chapter" | "scene";
type Row = Record<string, unknown>;
type Arguments = {
  where?: unknown;
  data?: unknown;
  select?: unknown;
  include?: unknown;
  orderBy?: unknown;
  take?: number;
  skip?: number;
};
type Delegate = {
  create(args: Arguments): Promise<Row>;
  findUnique(args: Arguments): Promise<Row | null>;
  findFirst(args: Arguments): Promise<Row | null>;
  findMany(args: Arguments): Promise<Row[]>;
  count(args: Arguments): Promise<number>;
  updateMany(args: Arguments): Promise<{ count: number }>;
  deleteMany(args: Arguments): Promise<{ count: number }>;
};

function object(value: unknown): Row {
  return typeof value === "object" && value !== null
    ? value as Row
    : {};
}

export class InMemoryPrisma {
  private readonly rows: Record<ModelName, Row[]> = {
    user: [],
    book: [],
    chapter: [],
    scene: [],
  };

  private nextId = 1;
  readonly user = this.delegate("user");
  readonly book = this.delegate("book");
  readonly chapter = this.delegate("chapter");
  readonly scene = this.delegate("scene");

  userIdFor(email: string): string | undefined {
    return this.rows.user.find((user) => user.email === email)?.id as string | undefined;
  }

  private delegate(model: ModelName): Delegate {
    return {
      create: async (args) => {
        const data = object(args.data);
        const now = new Date();
        const row: Row = {
          ...data,
          id: `test-${this.nextId++}`,
          createdAt: now,
          updatedAt: now,
          ...(model === "book" && data.description === undefined
            ? { description: null }
            : {}),
        };

        if (
          model === "user" &&
          this.rows.user.some(
            (user) => user.email === row.email || user.username === row.username,
          )
        ) {
          throw { code: "P2002" };
        }

        this.rows[model].push(row);
        return this.project(this.expand(model, row, args.include), args.select);
      },
      findUnique: async (args) => {
        const row = this.rows[model].find((candidate) =>
          this.matches(model, candidate, object(args.where)),
        );
        return row
          ? this.project(this.expand(model, row, args.include), args.select)
          : null;
      },
      findFirst: async (args) => {
        const row = this.rows[model].find((candidate) =>
          this.matches(model, candidate, object(args.where)),
        );
        return row
          ? this.project(this.expand(model, row, args.include), args.select)
          : null;
      },
      findMany: async (args) => {
        const matches = this.rows[model].filter((candidate) =>
          this.matches(model, candidate, object(args.where)),
        );
        const orderBy = Array.isArray(args.orderBy)
          ? args.orderBy.map(object)
          : [object(args.orderBy)];

        matches.sort((a, b) => {
          for (const order of orderBy) {
            const field = Object.keys(order)[0];
            if (!field) continue;

            const direction = order[field] === "desc" ? -1 : 1;
            const left = a[field];
            const right = b[field];
            const comparison =
              left instanceof Date && right instanceof Date
                ? left.getTime() - right.getTime()
                : String(left).localeCompare(String(right));
            if (comparison !== 0) return comparison * direction;
          }
          return 0;
        });

        return matches
          .slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? matches.length))
          .map((row) =>
            this.project(this.expand(model, row, args.include), args.select),
          );
      },
      count: async (args) =>
        this.rows[model].filter((row) =>
          this.matches(model, row, object(args.where)),
        ).length,
      updateMany: async (args) => {
        const data = object(args.data);
        let count = 0;

        for (const row of this.rows[model]) {
          if (this.matches(model, row, object(args.where))) {
            Object.assign(row, data, { updatedAt: new Date() });
            count += 1;
          }
        }

        return { count };
      },
      deleteMany: async (args) => {
        const removed = this.rows[model].filter((row) =>
          this.matches(model, row, object(args.where)),
        );
        this.rows[model] = this.rows[model].filter(
          (row) => !this.matches(model, row, object(args.where)),
        );

        if (model === "book") {
          for (const book of removed) {
            await this.scene.deleteMany({
              where: { chapter: { is: { book: { is: { id: book.id } } } } },
            });
            await this.chapter.deleteMany({ where: { bookId: book.id } });
          }
        } else if (model === "chapter") {
          for (const chapter of removed) {
            await this.scene.deleteMany({ where: { chapterId: chapter.id } });
          }
        }

        return { count: removed.length };
      },
    };
  }

  private project(row: Row, select: unknown): Row {
    const selection = object(select);
    if (Object.keys(selection).length === 0) {
      return row;
    }

    return Object.fromEntries(
      Object.entries(selection)
        .filter(([, enabled]) => enabled === true)
        .map(([key]) => [key, row[key]]),
    );
  }

  private expand(model: ModelName, row: Row, include: unknown): Row {
    const result = { ...row };
    const relations = object(include);

    if (model === "book" && relations.chapters) {
      result.chapters = this.rows.chapter
        .filter((chapter) => chapter.bookId === row.id)
        .map((chapter) => this.expand("chapter", chapter, object(relations.chapters).include));
    }

    if (model === "chapter" && relations.scenes) {
      result.scenes = this.rows.scene.filter((scene) => scene.chapterId === row.id);
    }

    if (model === "scene" && relations.chapter) {
      const chapter = this.rows.chapter.find(
        (candidate) => candidate.id === row.chapterId,
      );
      if (chapter) {
        result.chapter = this.project(chapter, object(relations.chapter).select);
      }
    }

    if (model === "book" && relations._count) {
      result._count = {
        chapters: this.rows.chapter.filter((chapter) => chapter.bookId === row.id)
          .length,
      };
    }

    return result;
  }

  private matches(model: ModelName, row: Row, where: Row): boolean {
    if (Array.isArray(where.OR) && !where.OR.some((clause) =>
      this.matches(model, row, object(clause)),
    )) {
      return false;
    }

    for (const field of [
      "id",
      "email",
      "username",
      "userId",
      "bookId",
      "chapterId",
      "title",
      "author",
      "description",
      "summary",
      "content",
    ]) {
      const filter = where[field];
      if (filter === undefined) continue;

      if (typeof filter === "object" && filter !== null) {
        const condition = object(filter);
        if (typeof condition.contains === "string") {
          const value = String(row[field] ?? "");
          const insensitive = condition.mode === "insensitive";
          if (
            (insensitive ? value.toLowerCase() : value).includes(
              insensitive
                ? condition.contains.toLowerCase()
                : condition.contains,
            ) === false
          ) {
            return false;
          }
        }
      } else if (row[field] !== filter) {
        return false;
      }
    }

    if (where.book !== undefined) {
      const clause = object(object(where.book).is ?? where.book);
      const book = this.rows.book.find((candidate) => candidate.id === row.bookId);
      if (!book || !this.matches("book", book, clause)) {
        return false;
      }
    }

    if (where.chapter !== undefined) {
      const clause = object(object(where.chapter).is ?? where.chapter);
      const chapter = this.rows.chapter.find(
        (candidate) => candidate.id === row.chapterId,
      );
      if (!chapter || !this.matches("chapter", chapter, clause)) {
        return false;
      }
    }

    if (model === "scene" && where.chapterId !== undefined) {
      return row.chapterId === where.chapterId;
    }

    return true;
  }
}
