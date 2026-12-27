/**
 * The server that holds accounts, groups and the leaderboard. To run your own, apply
 * supabase/migrations to a Supabase project and set these two variables.
 * The publishable key is meant to ship inside the app. Never put a secret key here.
 */
export const SERVER_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://fuzftjfpidcbctaurfze.supabase.co';
export const SERVER_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_QDmXxuMeazoUzWNFvFQFaA_cJCGexbW';
