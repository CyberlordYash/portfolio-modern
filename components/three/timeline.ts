/* Hero scroll beats shared by Hero.tsx (DOM) and Tribar3D (canvas).
   Kept free of three.js so the hero's main bundle doesn't pull it in. */

/** The agent types "Where the work happened." over this span of hero progress. */
export const WRITE = [0.78, 0.9];

/** The line it writes, split where the heading breaks. */
export const WRITE_LINES = ["Where the", "work happened."] as const;
