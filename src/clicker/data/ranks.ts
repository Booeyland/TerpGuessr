/** Progression ranks, by all-time offerings. */
export const RANKS: { name: string; at: number }[] = [
  { name: "Prospective Student", at: 0 },
  { name: "Freshman", at: 1e3 },
  { name: "Sophomore", at: 1e5 },
  { name: "Junior", at: 1e6 },
  { name: "Senior", at: 1e8 },
  { name: "Graduate Student", at: 1e10 },
  { name: "Teaching Assistant", at: 1e11 },
  { name: "Professor", at: 1e12 },
  { name: "Department Chair", at: 1e14 },
  { name: "Distinguished Alumni", at: 1e16 },
  { name: "University Trustee", at: 1e18 },
  { name: "Campus Legend", at: 1e21 },
  { name: "Supreme Terrapin", at: 1e25 },
  { name: "Testudo Incarnate", at: 1e30 },
];

/** Stylized, fictional interpretations. Unlocked by rank index. */
export const BACKGROUNDS: { id: string; name: string; rank: number }[] = [
  { id: "mall", name: "The Mall", rank: 0 },
  { id: "plaza", name: "Library Plaza", rank: 2 },
  { id: "union", name: "Student Union", rank: 3 },
  { id: "route1", name: "Route 1", rank: 4 },
  { id: "row", name: "Fraternity Row", rank: 5 },
  { id: "stadium", name: "The Stadium", rank: 7 },
  { id: "arena", name: "The Arena", rank: 8 },
  { id: "temple", name: "Testudo Temple", rank: 10 },
  { id: "space", name: "Outer Space", rank: 11 },
  { id: "turtleverse", name: "The Turtleverse", rank: 12 },
];
