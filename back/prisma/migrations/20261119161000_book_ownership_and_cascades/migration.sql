-- Preserve existing books without assigning them to a guessed account.
ALTER TABLE "Book" ADD COLUMN "userId" TEXT;

CREATE INDEX "Book_userId_idx" ON "Book"("userId");

ALTER TABLE "Book"
ADD CONSTRAINT "Book_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Chapter" DROP CONSTRAINT "Chapter_bookId_fkey";
ALTER TABLE "Chapter"
ADD CONSTRAINT "Chapter_bookId_fkey"
FOREIGN KEY ("bookId") REFERENCES "Book"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Scene" DROP CONSTRAINT "Scene_chapterId_fkey";
ALTER TABLE "Scene"
ADD CONSTRAINT "Scene_chapterId_fkey"
FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve existing chapter text as a summary; scene content is the story text.
ALTER TABLE "Chapter" RENAME COLUMN "content" TO "summary";
ALTER TABLE "Chapter" ALTER COLUMN "summary" DROP NOT NULL;

CREATE INDEX "Chapter_bookId_idx" ON "Chapter"("bookId");
CREATE INDEX "Scene_chapterId_idx" ON "Scene"("chapterId");
