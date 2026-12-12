// The spray wall leaderboard of one gym: sends per climber, this gym-local month or all time. Game-free: not the league.
import { z } from 'zod';
import { InkIdSchema } from './inks';

export const SPRAY_LEADERBOARD_PERIODS = ['month', 'all'] as const;
export type SprayLeaderboardPeriod = (typeof SPRAY_LEADERBOARD_PERIODS)[number];
export const SPRAY_LEADERBOARD_TOP = 50;

export const SprayLeaderboardSchema = z.strictObject({
  /** Best first: the top 50, then the viewer's own row when it ranks lower. */
  rows: z.array(
    z.strictObject({
      rank: z.number().int().min(1),
      /** Null for a hidden name (`A climber`). */
      userId: z.string().nullable(),
      name: z.string(),
      ink: InkIdSchema.nullable(),
      /** Distinct problems with a live send or flash. */
      sends: z.number().int().min(1),
      /** The highest setter grade among them; null when none is graded. */
      hardest: z.number().int().nullable(),
      you: z.boolean(),
    }),
  ),
});
export type SprayLeaderboard = z.infer<typeof SprayLeaderboardSchema>;
