const TIPS = [
  'Charge your phone outside the bedroom tonight. An alarm clock costs less than an hour of sleep.',
  'Move the app you open most off your home screen. The extra swipe gives you time to choose.',
  'Before you unlock your phone, say what you are about to do. If you cannot, put it back.',
  'Turn off notifications from anything that is not a person.',
  'Pick one meal a day with no screens at the table.',
  'Try your first 20 minutes awake without your phone. It sets the pace for the day.',
  'Waiting in a queue? Leave the phone in your pocket and look around once.',
  'A schedule beats willpower. Add one for the hour you usually lose.',
  'If you catch yourself scrolling, finish the post you are on and stop there.',
  'Put a book, a pen or a guitar where your phone usually sits.',
  'Invite a friend to a group session. It is easier to keep going together.',
  'Switch your screen to grey in the evening. Apps are less tempting without colour.',
  'Missed your goal yesterday? One day does not undo a habit. Start again today.',
  'Short sessions count. Five minutes is better than waiting for a free hour.',
] as const;

/** The same tip all day, moving on at midnight. */
export function tipFor(date: Date): string {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return TIPS[day % TIPS.length];
}
