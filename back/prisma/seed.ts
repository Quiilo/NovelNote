import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { hashPassword } from "../src/lib/password.js";

const connectionString = process.env.DATABASE_URL;
const seedPassword = process.env.SEED_USER_PASSWORD;

if (!connectionString) {
  throw new Error("DATABASE_URL must be set before seeding.");
}
if (!seedPassword || seedPassword.length < 12) {
  throw new Error("SEED_USER_PASSWORD must be set and at least 12 characters.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

type StorySeed = {
  username: string;
  email: string;
  book: string;
  author: string;
  description: string;
  isPublic: boolean;
  chapters: Array<[string, string]>;
};

const stories: StorySeed[] = [
  {
    username: "harbor-author",
    email: "harbor-author@example.test",
    book: "The Lanterns of Grey Harbor",
    author: "Mara Vaitkus",
    description: "A harbor keeper follows a pattern of lights that should not exist.",
    isPublic: true,
    chapters: [
      ["The Unlit Beacon", "A storm leaves the old north beacon dark, although its lamp was inspected that morning."],
      ["A Message in Glass", "A sealed bottle washes ashore with a chart of the harbor drawn from memory."],
      ["The Watchman's Log", "The keeper discovers that the previous watch recorded the same impossible lights."],
      ["Across the Breakwater", "A dangerous crossing reveals a second signal beyond the outer rocks."],
      ["Before the Tide Turns", "The keeper must decide whether to warn the town before the next storm arrives."],
    ],
  },
  {
    username: "clockwork-author",
    email: "clockwork-author@example.test",
    book: "The Clockmaker's Last Hour",
    author: "Jonas Petrauskas",
    description: "An apprentice repairs a clock that seems to remember its former owners.",
    isPublic: true,
    chapters: [
      ["The Stopped Clock", "A clock delivered for repair stops at the exact hour the workshop was founded."],
      ["Inside the Case", "A hidden compartment holds a careful list of names and dates."],
      ["The Missing Gear", "The apprentice searches the city for a gear made by a forgotten craftsperson."],
      ["Midnight in the Workshop", "Every clock in the shop begins to chime while the repaired one stays silent."],
      ["A New Measure of Time", "The final repair forces the apprentice to choose what history should be preserved."],
    ],
  },
  {
    username: "cedar-author",
    email: "cedar-author@example.test",
    book: "The Red Cedar Station",
    author: "Egle Kazlauskiene",
    description: "A remote railway station receives a train omitted from every timetable.",
    isPublic: true,
    chapters: [
      ["The Unlisted Train", "A train arrives at a station that has been closed to passengers for twenty years."],
      ["The Empty Carriage", "The station agent finds a warm cup and a fresh ticket in an otherwise empty carriage."],
      ["Names on the Platform", "Old station records connect the passengers to a village erased from newer maps."],
      ["The Track Through the Woods", "A disused track leads into the cedar forest and ends at a locked signal box."],
      ["The Last Departure", "The agent must decide whether to board the final train or close the line forever."],
    ],
  },
  {
    username: "orchard-author",
    email: "orchard-author@example.test",
    book: "Letters from the Winter Orchard",
    author: "Rasa Jankute",
    description: "A family orchard reveals letters hidden beneath its oldest trees.",
    isPublic: true,
    chapters: [
      ["The Frosted Gate", "A caretaker returns home to find the orchard gate locked from the inside."],
      ["Under the Old Pear Tree", "A tin box beneath the oldest tree contains letters addressed to people still living nearby."],
      ["The Names in the Margin", "Handwritten notes in the letters point to a dispute the family never discussed."],
      ["A Thaw in the Ground", "Melting snow exposes the remains of a path leading beyond the orchard wall."],
      ["The Spring Ledger", "The caretaker brings the letters together before the first blossoms open."],
    ],
  },
  {
    username: "museum-author",
    email: "museum-author@example.test",
    book: "The Museum of Borrowed Voices",
    author: "Tomas Balciunas",
    description: "A museum archivist hears a new voice in a recording sealed for decades.",
    isPublic: false,
    chapters: [
      ["The Sealed Recording", "An archivist catalogues a recording whose label has been deliberately removed."],
      ["A Voice Without a Name", "A voice on the tape describes an event that has not yet happened."],
      ["The Archive Index", "A cross-reference leads to a collection donated under a false name."],
      ["After Closing Time", "The archive equipment plays a second recording after the building is locked."],
      ["The Listening Room", "The archivist decides whether the recording belongs to the museum or its speaker."],
    ],
  },
];

const sceneTitles = [
  "Opening",
  "Continuation",
];

async function seed(plainTextPassword: string): Promise<void> {
  const seedEmails = stories.map((story) => story.email);
  const seedBookIds = stories.map((_, index) => `seed-book-${index + 1}`);
  await prisma.$transaction(async (transaction) => {
    const seedUsers = await transaction.user.findMany({
      where: { email: { in: seedEmails } },
      select: { id: true },
    });
    const seedUserIds = seedUsers.map((user) => user.id);

    await transaction.book.deleteMany({
      where: {
        OR: [{ id: { in: seedBookIds } }, { userId: { in: seedUserIds } }],
      },
    });
    await transaction.user.deleteMany({
      where: { email: { in: seedEmails } },
    });
  });

  const passwordHash = await hashPassword(plainTextPassword);
  for (const [storyIndex, story] of stories.entries()) {
    if (!story) {
      throw new Error(`Missing seed story at index ${storyIndex}.`);
    }

    const userId = `seed-user-${storyIndex + 1}`;
    const bookId = `seed-book-${storyIndex + 1}`;
    const user = await prisma.user.upsert({
      where: { email: story.email },
      create: {
        id: userId,
        email: story.email,
        username: story.username,
        passwordHash,
      },
      update: {
        username: story.username,
        passwordHash,
      },
    });

    await prisma.book.upsert({
      where: { id: bookId },
      create: {
        id: bookId,
        title: story.book,
        author: story.author,
        description: story.description,
        isPublic: story.isPublic,
        userId: user.id,
      },
      update: {
        title: story.book,
        author: story.author,
        description: story.description,
        isPublic: story.isPublic,
        userId: user.id,
      },
    });

    for (const [chapterIndex, chapter] of story.chapters.entries()) {
      if (!chapter) {
        throw new Error(`Missing chapter ${chapterIndex + 1} for "${story.book}".`);
      }

      const [title, summary] = chapter;
      const chapterId = `seed-chapter-${storyIndex + 1}-${chapterIndex + 1}`;
      await prisma.chapter.upsert({
        where: { id: chapterId },
        create: { id: chapterId, title, summary, bookId },
        update: { title, summary, bookId },
      });

      for (const [sceneIndex, sceneTitle] of sceneTitles.entries()) {
        if (!sceneTitle) {
          throw new Error(`Missing scene title at index ${sceneIndex}.`);
        }

        const sceneId =
          `seed-scene-${storyIndex + 1}-${chapterIndex + 1}-${sceneIndex + 1}`;
        const content = sceneIndex === 0
          ? summary
          : "The first answer only opened another question. The details refused to fit " +
            "an ordinary explanation, and the next clue was already waiting.";

        await prisma.scene.upsert({
          where: { id: sceneId },
          create: {
            id: sceneId,
            title: sceneTitle,
            content,
            chapterId,
          },
          update: { title: sceneTitle, content, chapterId },
        });
      }
    }
  }

  console.info("Seeded 5 users, 4 public books, 25 chapters, and 50 scenes.");
}

seed(seedPassword)
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
