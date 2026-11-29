import { expoEvents, type ExpoEvent } from "@components/review/expo-events";

const lineupSamples = [
  [
    "entrance",
    "Pick Your Side Quest",
    "Draw a challenge card and start the expo with a mission you can finish in ten minutes.",
  ],
  [
    "Chapel",
    "The Inventor’s Warm-Up",
    "Design an impossible gadget, then pitch it to someone sitting nearby.",
  ],
  [
    "Fortress of Solitude",
    "How to Build a Bad Robot",
    "A short talk on making robots that fail in entertaining and surprisingly useful ways.",
  ],
  [
    "Board Game Village",
    "Dice on Ice",
    "Flick, roll, and stack your way through a quick tabletop obstacle course.",
  ],
  [
    "Tech Town",
    "Circuit Creature Lab",
    "Use a simple switch and a pair of LEDs to give a paper creature glowing eyes.",
  ],
  [
    "Retro Games",
    "One Credit Challenge",
    "Take turns chasing a high score with just one credit each.",
  ],
  [
    "Virtual Reality",
    "Moon Base Tour",
    "Try a short virtual tour and see what the Earth looks like from the lunar surface.",
  ],
  [
    "Exhibit Hall",
    "Tiny Trophy Showcase",
    "Compare the smallest creations from the demo tables and vote for your favorite.",
  ],
  [
    "Exhibit Hall",
    "Pocket-sized Planets",
    "Watch a tiny planet take shape on a 3D printer and compare different infill patterns.",
  ],
  [
    "Block Builder Village",
    "Bridge the Gap",
    "Build a bridge with a handful of bricks, then see how much weight it can hold.",
  ],
  [
    "AI Magic Mirror",
    "Portraits from Parallel Worlds",
    "Invent an alter ego and imagine what their portrait would look like in another universe.",
  ],
  [
    "Magic: The Gathering and Pokémon",
    "The Three-Card Challenge",
    "Draw three cards and take turns inventing a strategy from what’s in your hand.",
  ],
] as const;

const roomSamples = [
  [
    "Exhibit Hall",
    "Robots on Parade",
    "Watch palm-sized robots follow a tape course and see how they handle a surprise detour.",
  ],
  [
    "Exhibit Hall",
    "Paint a Tiny World",
    "Try dry brushing on a miniature terrain piece and see how it brings out the details.",
  ],
  [
    "Exhibit Hall",
    "The Glowing Fossil Cabinet",
    "Compare ordinary-looking rocks under white and ultraviolet light to see which ones glow.",
  ],
  [
    "Exhibit Hall",
    "Pixel Postcards",
    "Build a tiny pixel-art postcard one square at a time on a pegboard.",
  ],
  [
    "North Foyer",
    "Side Quest Swap",
    "Trade a challenge idea with another visitor before heading into the expo.",
  ],
  [
    "Other RPGs",
    "The Case of the Missing Moon",
    "Try a short mystery using a tabletop system you might not have played before.",
  ],
  [
    "Chess",
    "Checkmate in Three",
    "Pick a quick puzzle or try a five-minute game with a new opponent.",
  ],
  [
    "Dungeons & Dragons",
    "The Bakery Mimic",
    "Investigate a perfectly ordinary bakery where the pastry case keeps moving.",
  ],
  [
    "Learn to Play or DM",
    "Your First Five Minutes as a DM",
    "Practice describing a scene, running a dice roll, and giving the players a choice.",
  ],
  [
    "Cosmere or D&D",
    "A Light in the Storm",
    "Guide a group of travelers through a storm with a map, a lantern, and a few lucky rolls.",
  ],
  [
    "D&D or Star Wars RPG",
    "Cantina Courier",
    "Get a mysterious package across town before the wrong people find it.",
  ],
] as const;

export const demoLineup: ExpoEvent[] = expoEvents.map(
  ({ kind, time }, index) => {
    const [room, title, description] = lineupSamples[index] ?? [
      "Exhibit Hall",
      "The Grab Bag Demo",
      "See what happens when someone tries a new idea at the demo table.",
    ];
    return {
      id: `demo-slot-${index + 1}`,
      room,
      venue: room === "entrance" ? "South Foyer" : room,
      title,
      description,
      time,
      kind,
      hosts: [],
    };
  },
);

export const demoEvents: ExpoEvent[] = [
  ...demoLineup,
  ...roomSamples.map(
    ([room, title, description], index): ExpoEvent => ({
      id: `demo-room-${index + 1}`,
      room,
      venue: room,
      title,
      description,
      time: "TBD",
      kind: "exhibit",
      hosts: [],
    }),
  ),
];
