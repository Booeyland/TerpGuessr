import type { BuffEffect, GeneratorGroup } from "../types";

/**
 * Random campus events. These are fictional game events and never reflect
 * real university news. `duration` is in seconds; `instant` grants that many
 * seconds of current production immediately.
 */
export interface EventDef extends BuffEffect {
  id: string;
  name: string;
  description: string;
  effect: string;
  duration: number;
  weight: number;
  instant?: number;
  minRank?: number;
}

const students: GeneratorGroup = "students";

export const EVENTS: EventDef[] = [
  {
    id: "finals",
    name: "Finals Week",
    description: "The libraries are full and everyone needs luck.",
    effect: "All production +300%",
    duration: 60,
    production: 4,
    weight: 6,
  },
  {
    id: "snow",
    name: "Snow Day",
    description: "Classes cancelled. Everyone is outside rubbing the nose.",
    effect: "Clicking power ×2",
    duration: 120,
    click: 2,
    weight: 9,
  },
  {
    id: "duke",
    name: "Maryland Beats Duke",
    description: "A fictional, thrilling, last-second win.",
    effect: "All production ×3",
    duration: 45,
    production: 3,
    weight: 4,
  },
  {
    id: "tshirt",
    name: "Free T-Shirt Giveaway",
    description: "A line forms. Nobody knows what it's for.",
    effect: "Student production ×3",
    duration: 90,
    group: students,
    genMult: 3,
    weight: 8,
  },
  {
    id: "construction",
    name: "Campus Construction",
    description: "A new detour has appeared. Then another.",
    effect: "Campus building production −50%",
    duration: 45,
    group: "campus",
    genMult: 0.5,
    weight: 5,
  },
  {
    id: "victory",
    name: "Terrapin Victory",
    description: "The whole campus celebrates with a tribute.",
    effect: "Instant bonus: 10 minutes of production",
    duration: 8,
    instant: 600,
    weight: 5,
  },
  {
    id: "homecoming",
    name: "Homecoming Weekend",
    description: "Alumni return with nostalgia and offerings.",
    effect: "Institution production ×4",
    duration: 90,
    group: "institutions",
    genMult: 4,
    weight: 5,
    minRank: 3,
  },
  {
    id: "registration",
    name: "Registration Day",
    description: "Freshmen everywhere, schedules nowhere.",
    effect: "Lost Freshman production ×10",
    duration: 90,
    gen: "freshman",
    genMult: 10,
    weight: 6,
  },
  {
    id: "tickets",
    name: "Parking Ticket Frenzy",
    description: "Every curb is suddenly a no-parking zone.",
    effect: "DOTS production ×7",
    duration: 60,
    gen: "dots",
    genMult: 7,
    weight: 4,
    minRank: 5,
  },
  {
    id: "thanksgiving",
    name: "Thanksgiving Break",
    description: "Campus empties out for a few days.",
    effect: "Student production −50%",
    duration: 45,
    group: students,
    genMult: 0.5,
    weight: 4,
  },
  {
    id: "launch",
    name: "Fictional Rocket Launch",
    description: "The Terrapin Space Program clears the tower.",
    effect: "Cosmic production ×5",
    duration: 60,
    group: "cosmic",
    genMult: 5,
    weight: 4,
    minRank: 8,
  },
  {
    id: "day-of-giving",
    name: "Day of Giving",
    description: "A pretend fundraising day, entirely for the turtle.",
    effect: "All production ×2",
    duration: 90,
    production: 2,
    weight: 5,
  },
  {
    id: "career-fair",
    name: "Career Fair",
    description: "Recruiters everywhere. Résumés flying. Offerings networking.",
    effect: "Institution production ×3",
    duration: 75,
    group: "institutions",
    genMult: 3,
    weight: 5,
    minRank: 4,
  },
  {
    id: "open-house",
    name: "Campus Open House",
    description: "A fictional festival day: tours, tents, and turtle selfies.",
    effect: "All production ×2, clicking ×2",
    duration: 90,
    production: 2,
    click: 2,
    weight: 5,
  },
  {
    id: "power-flicker",
    name: "Campus Power Flicker",
    description: "The lights blink. Machines sputter. Hands still work.",
    effect: "Production −50%, clicking ×5",
    duration: 45,
    production: 0.5,
    click: 5,
    weight: 3,
    minRank: 2,
  },
  {
    id: "eclipse",
    name: "Turtle Eclipse",
    description: "The moon lines up with the statue's nose. Probably.",
    effect: "Instant bonus: 15 minutes of production",
    duration: 8,
    instant: 900,
    weight: 2,
    minRank: 6,
  },
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
/** Seconds between random events (before multipliers). */
export const EVENT_INTERVAL: [number, number] = [240, 480];

export interface GoldenRewardDef {
  id: string;
  label: string;
  weight: number;
}
export const GOLDEN_REWARDS: GoldenRewardDef[] = [
  { id: "frenzy", label: "Turtle Frenzy: ×7 production for 60s", weight: 40 },
  { id: "lucky", label: "Lucky Shell: instant offerings", weight: 30 },
  { id: "click", label: "Bronze Fingers: ×50 clicking for 15s", weight: 14 },
  { id: "gen", label: "Rally: one generator ×10 for 45s", weight: 8 },
  {
    id: "discount",
    label: "Bookstore Sale: 25% off everything for 60s",
    weight: 5,
  },
  { id: "collectible", label: "Rare find: a collectible", weight: 3 },
];
/** Seconds between Golden Testudos and how long one stays (before upgrades). */
export const GOLDEN_INTERVAL: [number, number] = [150, 330];
export const GOLDEN_LIFETIME = 13;
