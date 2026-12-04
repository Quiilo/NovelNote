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

type SceneSeed = {
  title: string;
  content: string;
};

type StorySeed = {
  username: string;
  email: string;
  book: string;
  author: string;
  description: string;
  isPublic: boolean;
  chapters: Array<[string, string]>;
  longFormScenes?: SceneSeed[][];
};

const harborLongFormScenes: SceneSeed[][] = [
  [
    {
      title: "The Keeper's Rounds",
      content: [
        "Mara reached the north beacon before the rain. The path climbed above the harbor in a narrow ribbon of slate, slick with mist and bordered by grass bent flat from the wind. Below, Grey Harbor looked almost peaceful: roofs tucked close together, fishing boats rocking at their moorings, and the long dark line of the breakwater holding back the open sea. She had made this walk every evening for eleven years. She knew which stones shifted underfoot and where the path dipped around the old ash tree. Tonight, the harbor seemed to be holding its breath.",
        "The beacon door stood locked, just as she had left it after the morning inspection. Mara turned the key and pushed. The lantern room smelled of cold metal and salt. She checked the oil, the wick, the polished lens, then climbed the narrow stairs to the gallery. Everything was in order. From there she could see the harbor mouth and the black teeth of the outer rocks. A low bank of cloud covered the horizon, but no rain had reached the water yet.",
        "She lit the lamp at dusk. Its familiar glow crossed the harbor in a slow, steady sweep. One turn, two, three. On the fourth, a second light answered from beyond the rocks: a pale green point, appearing where no vessel could safely travel. Mara lowered the lantern shutter and counted. The green light vanished. She raised the shutter again. It returned, exactly between the fourth and fifth sweep.",
        "She wrote down the time and the direction, though the pencil kept catching in the damp paper. The entry looked absurd beside the ordinary notes about wind and visibility. Mara nearly tore out the page, then remembered how often Elias had warned her not to trust a clean logbook. At midnight she made another round. The green light was gone, but the lens turned with a faint unevenness she had never noticed before, as if the beacon were listening for an answer."
      ].join("\n\n"),
    },
    {
      title: "The Light That Answered",
      content: [
        "Mara fetched the brass telescope from its hook and braced it against the gallery rail. The green light wavered in the rain-thinned distance. It was too high for a boat and too steady for a lantern carried by hand. She searched for a mast, a sail, the blunt silhouette of a buoy. There was nothing, only the restless sea and that small point of color. When the beam from the beacon passed over it, the green light disappeared. When the beam moved on, it returned.",
        "She went downstairs and checked the logbook. The previous keeper, Elias Venn, had written in a careful hand about fog, wreckage, and a summer when the lens cracked in a heatwave. On the last page, beside the date of his retirement, he had drawn four short lines and one long one. Mara had assumed they were a note about the lamp mechanism. Under the drawing he had written: Do not answer the fifth light.",
        "A knock sounded from the outer door. Mara closed the book and reached for the lantern hook. Nobody came up the headland after dark unless there was an emergency. She opened the door to find Tomas Vale, the harbor pilot, soaked through and breathing hard. He had seen the green light from the quay. Before either of them could speak, the beacon made its next sweep—and the light beyond the rocks flashed twice.",
        "Tomas stepped inside, leaving a dark trail across the threshold. He said the harbor bell had rung by itself, though the rope was tied off in the watch house. Mara asked whether anyone else had seen the flash. He named two fishermen and a woman closing the bakery, all of whom had described the same color. Then the lamp swept the water again. This time the light held steady, and for one brief moment Mara thought she saw a shape standing behind it."
      ].join("\n\n"),
    },
  ],
  [
    {
      title: "A Bottle in the Surf",
      content: [
        "By morning the storm had pushed a line of wreckwood against the western shore. Mara and Tomas searched the tideline while the town remained shuttered against the weather. They found a broken oar, a child’s red mitten, and a bottle wedged between two stones. Its glass was clouded with salt, but a strip of paper inside had stayed dry. Mara eased out the cork with her knife. The paper held a map of Grey Harbor, drawn in blue ink, with the old north beacon marked by a black circle.",
        "The map showed the harbor as it had been before the breakwater was built. A dotted line ran from the beacon to a small cove beyond the outer rocks, then stopped at a blank patch of water. At the bottom, someone had written the date: twelve years earlier, the winter Mara first took the keeper’s post. The handwriting looked familiar, though she could not say why. Tomas suggested the paper had drifted from a boat caught in the storm. Mara pointed to the dry fold inside the bottle. It had been sealed carefully, not hurriedly thrown overboard.",
        "They carried it to the keeper’s cottage. As Mara spread the map beside the logbook, the four short lines and one long line matched the route on the paper. A mark had been added beside the blank water: a tiny green star. Outside, gulls wheeled over the roofs. Far below, someone on the quay rang the warning bell, though the sea had begun to calm.",
        "Mara traced the dotted route without touching the ink. It curved around the safest channel, then bent sharply toward the rocks. No pilot would choose that course, not even in clear weather. Tomas found a faint impression on the paper’s reverse: a set of numbers pressed into the fibers by a page that had once lain above it. They copied them into the logbook. When Mara looked up, the bottle was rolling gently across the table, although the cottage floor was level."
      ].join("\n\n"),
    },
    {
      title: "The Map Beneath the Map",
      content: [
        "Tomas held the paper against the window while Mara tilted it toward the weak daylight. A second drawing emerged beneath the first, almost invisible until the fibers darkened. It showed a narrow channel through the rocks, one that should have been impassable even at low tide. The channel ended at a little crescent of land absent from every harbor chart. Beside it stood a symbol like a lantern with its flame turned sideways.",
        "Mara recognized the symbol from the brass plate inside the beacon lamp. It was an old maker’s mark, stamped there before the harbor authority replaced the rest of the equipment. Elias had once told her the beacon was built from parts salvaged from a ship that never appeared in the records. She had taken it for one of his stories. Now she wondered why he had spent so much time checking the lamp after midnight, long after his official watch ended.",
        "They visited the harbor archive before the doors opened to the public. The clerk brought out a box of charts and a ledger of coastal repairs. On a brittle page, Mara found the name of the ship: the Asterion, lost in a storm that had never been entered in the town’s books. Its last known position was the same blank patch of water. The ledger ended mid-sentence. A line of ink trailed down the page as if the writer had been interrupted.",
        "The archive clerk insisted no such vessel had ever been registered, but she kept glancing at the ledger as if it might contradict her. Tomas asked for the repair records from that winter. One page had been cut from the binding with a sharp blade; the remaining edge was still clean. Under the desk, Mara noticed a narrow drawer that had been nailed shut. The clerk went pale when Tomas touched it. She said the archive had flooded years ago, yet the wood around the drawer was dry and dustless."
      ].join("\n\n"),
    },
  ],
  [
    {
      title: "The Last Watchman's Notes",
      content: [
        "Mara returned to the lighthouse alone. The key to Elias’s old desk had been hanging on the same nail for years, overlooked because the desk had always been empty. Inside, she found a bundle of letters tied with fishing twine and a small notebook wrapped in oilcloth. The first pages were ordinary watch notes: wind direction, visibility, the hour the lamp was lit. Then, in the margin, Elias had begun recording the green flashes.",
        "He had seen them for months before she arrived. Each time, the light appeared farther inside the harbor, though no boat could have crossed the outer rocks. The notes ended with a description of a voice heard through the lamp’s speaking tube. It had called Elias by the name his mother used when he was a child. Mara read the sentence twice. At the bottom of the page he had added: The sea keeps what the town forgets.",
        "The letters were addressed to people who had died long before Mara was born. One was addressed to her mother, whose family had lived in Grey Harbor for generations. She opened it carefully. The letter contained no greeting, only a list of dates and a request: if the fifth light returned, let someone from the keeper’s family see the map. Mara felt the room shift around her. Her mother had never mentioned the beacon, and had never allowed Mara to visit the headland as a child.",
        "A folded photograph slipped from the notebook. It showed Elias standing beside a younger woman on the breakwater, both of them looking toward the sea instead of the camera. The woman wore the silver clasp Mara had seen in her mother’s jewelry box. On the back, in Elias’s hand, was a date and a single word: promised. Mara searched the desk for another clue, but found only a clean rectangle in the dust where something small had been kept for a long time."
      ].join("\n\n"),
    },
    {
      title: "The Name in the Log",
      content: [
        "That afternoon Mara went to the old house on Fisher Street where her mother now lived. She brought the map and the letter, but her mother recognized the handwriting before she read a word. For a long time, she stood at the kitchen window with her hands folded over the paper. At last she said that Mara’s grandfather had been aboard the Asterion when it vanished. The family had been told he drowned. No body was ever found, and the harbor records had been altered to remove his name.",
        "The green light, her mother said, was not a warning from the ship. It was a signal from those who had gone missing with it. The beacon’s old lens had been made to answer, but the keepers were meant to leave it dark whenever the signal appeared. Elias had broken that rule. The lights had followed him for years, growing brighter each season. When he retired, he had hoped the watch would pass to someone who could learn why the ship had returned.",
        "Mara placed the bottle map between them. Her mother touched the green star with one finger. She had waited until Mara was old enough to choose what to do with the truth. That evening the storm clouds gathered again, and the warning bell began to move in the wind. Mara understood that she would have to go beyond the breakwater before the light came back.",
        "Her mother finally explained the silver clasp. It had belonged to Mara’s grandmother, who had promised to keep the missing crew’s names alive if the town refused to do so. Elias had helped her hide the old chart, then spent the rest of his life watching for the signal. The family had never been trying to summon the ship; they had been waiting for a keeper brave enough to learn why it returned. Mara folded the map along its original creases and put it in her coat."
      ].join("\n\n"),
    },
  ],
  [
    {
      title: "The Channel Between Rocks",
      content: [
        "Tomas took the pilot boat out just before the tide turned. Mara brought the map, the old notebook, and a lamp with its glass shield removed. The sea was quieter than it had been the night before, but the outer rocks still lifted and vanished under the swells. They followed the dotted line by compass, keeping the north beacon behind them. At first the channel seemed impossible. Then a green glimmer appeared beneath the water, marking a gap between two black shoulders of stone.",
        "They waited for the next swell and steered through. The boat scraped once, hard enough to make Tomas swear, then slid into sheltered water. The cove beyond was no more than a strip of shingle beneath a cliff. Rusted iron rings had been fixed into the rock. A length of chain ran from them down into the tide, disappearing under the dark surface. On the cliff face, carved letters had survived the weather: ASTERION.",
        "Mara held the uncovered lamp toward the cove. Its flame leaned sideways, though there was no wind. From below the water came a faint tapping, slow and deliberate, like someone knocking on a door. Tomas reached for the oars. Mara asked him to wait. The tapping stopped. A green point appeared beneath the surface, then another, tracing a line toward the open sea.",
        "The boat drifted toward the chain. Tomas caught it with the boat hook, and the metal came up cold and clean, without a trace of rust. A small brass tag hung from the last link. Its stamped letters matched the maker’s mark inside the beacon. Mara understood that the chain had not been placed to hold a wreck in the cove; it marked a boundary. She let the tag fall back into the water. Somewhere below them, a bell rang once."
      ].join("\n\n"),
    },
    {
      title: "What the Water Kept",
      content: [
        "The tide withdrew from the cove in a long, whispering pull. Where water had covered the stones, it left a narrow stair cut into the cliff. They climbed with the lamp between them. The steps ended at a chamber no larger than a small room, its walls slick with salt. Names had been carved into the stone, dozens of them, including the name from Mara’s mother’s letter. Beneath the names lay a brass plate stamped with the sideways flame.",
        "A voice came through the rock—not loud, but close enough to make Mara turn. It spoke her grandfather’s name and then her own. She thought of the logbook, of the warnings written by a man who had stood alone in the beacon for years. The voice did not ask to be rescued. It asked to be remembered. Tomas found a folded sheet in a niche, protected from the water by a waxed wrapping. It was the missing page from the harbor ledger.",
        "When they returned to the boat, the green lights were gone. The tide had begun to rise, covering the carved names one by one. Mara carried the ledger page back to town. For the first time, the ship’s loss would be recorded honestly, with every passenger named. The beacon was still waiting above the harbor, and the final signal had not yet come.",
        "The recovered page listed the crew and passengers in a narrow column, but the last line had been left blank. Mara ran her finger over the indentation where a name should have been. She knew whose name belonged there, though she had never heard it spoken aloud. Tomas read the list over her shoulder and promised to testify at the harbor council. As they crossed the water toward town, the beacon flashed once in daylight. Neither of them mistook it for a reflection."
      ].join("\n\n"),
    },
  ],
  [
    {
      title: "The Fifth Light",
      content: [
        "The harbor gathered at the foot of the headland when the storm returned. Mara had told them what she found in the cove and read every name from the ledger aloud. Some people recognized a family name; others stood silent, staring toward the water. Her mother was there, holding the old bottle map. Tomas waited by the path with the pilot boat ready. Nobody asked Mara to go alone, but nobody tried to stop her either.",
        "Inside the beacon, she opened the shutters and let the lamp turn. The first four sweeps crossed the water as they always had. On the fifth, the green light appeared beyond the outer rocks, brighter than before. Mara remembered Elias’s warning: Do not answer the fifth light. She also remembered what her mother had said. The ship was not calling for a way home. It was calling for its dead to be named.",
        "She turned the lamp away from the sea and opened the old speaking tube. One by one, she read the names into it. The wind carried her voice down the cliff and across the harbor. With each name, the green light softened. When she spoke her grandfather’s, the lamp gave a small shudder, and a second beam rose from the water—not a flash, but a steady gold line, like a path seen through fog.",
        "At the foot of the hill, the crowd began repeating the names after her. Some voices trembled; others grew stronger as they recognized relatives in the list. The storm pressed rain against the glass, yet nobody left. Mara reached the blank line and paused. Her mother called up the name they had kept in their family for three generations. Mara said it into the speaking tube. The green light widened, then folded inward like a door closing gently."
      ].join("\n\n"),
    },
    {
      title: "A Harbor at Dawn",
      content: [
        "The storm passed before dawn. From the gallery, Mara watched the sea settle into long, even swells. The strange light did not return. Below, the town moved slowly into the morning: doors opened, chimneys began to smoke, and the warning bell fell still. Tomas brought the pilot boat back to its mooring. Her mother waited at the foot of the stairs with two cups of tea and no questions.",
        "The harbor authority restored the missing names to its records. They placed the ledger page in the archive beside the chart of the Asterion’s last route. Mara added Elias’s notebook to the collection too, including the warning he had left for the next keeper. She did not know whether the light would ever appear again. The old beacon had been built to outlast certainty, and the sea had never promised to explain itself.",
        "That evening she made her rounds as usual. The lens turned, the lamp swept the water, and the harbor answered with its ordinary scattered lights. At the end of the watch, Mara opened the logbook and wrote a new entry: names restored, weather clearing, no signal beyond the rocks. Then, beneath it, she added one more line for whoever would follow her: Keep the light steady. Keep the record true.",
        "Before leaving, she checked the old brass plate. The sideways flame was still there, but beside it the metal had warmed as if someone had held a hand against it. Mara closed the lantern room and listened to the wind moving over the headland. Below, the town’s windows glowed one by one. The harbor was no longer silent, though the sea kept its own counsel. In the morning, she would begin a new logbook and leave the first page open for anyone with a name to add."
      ].join("\n\n"),
    },
  ],
];

const stories: StorySeed[] = [
  {
    username: "harbor-author",
    email: "harbor-author@example.test",
    book: "The Lanterns of Grey Harbor",
    author: "Mara Vaicaite",
    description: "A harbor keeper follows a pattern of lights that should not exist.",
    isPublic: true,
    longFormScenes: harborLongFormScenes,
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

const administratorSeed = {
  id: "seed-admin-1",
  email: "admin@example.test",
  username: "novelnote-admin",
};

async function seed(plainTextPassword: string): Promise<void> {
  const seedEmails = [...stories.map((story) => story.email), administratorSeed.email];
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

      const chapterScenes = story.longFormScenes?.[chapterIndex] ??
        sceneTitles.map((sceneTitle, sceneIndex) => ({
          title: sceneTitle,
          content: sceneIndex === 0
            ? summary
            : "The first answer only opened another question. The details refused to fit " +
              "an ordinary explanation, and the next clue was already waiting.",
        }));

      for (const [sceneIndex, scene] of chapterScenes.entries()) {
        if (!scene.title || !scene.content.trim()) {
          throw new Error(`Missing title or content for scene ${sceneIndex + 1} in "${title}".`);
        }

        const sceneId =
          `seed-scene-${storyIndex + 1}-${chapterIndex + 1}-${sceneIndex + 1}`;

        await prisma.scene.upsert({
          where: { id: sceneId },
          create: {
            id: sceneId,
            title: scene.title,
            content: scene.content,
            chapterId,
          },
          update: { title: scene.title, content: scene.content, chapterId },
        });
      }
    }
  }

  await prisma.user.upsert({
    where: { email: administratorSeed.email },
    create: {
      ...administratorSeed,
      passwordHash,
      role: "ADMIN",
    },
    update: {
      username: administratorSeed.username,
      passwordHash,
      role: "ADMIN",
    },
  });

  console.info("Seeded 6 users (including 1 administrator), 4 public books, 25 chapters, and 50 scenes.");
}

seed(seedPassword)
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
