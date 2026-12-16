// The owner's Send to Plastic page: what one press would put in Plastic for each wall of a setting day, and what it did.
import { z } from 'zod';

export const PlasticSendModeSchema = z.enum(['new-set', 'live']);
export type PlasticSendMode = z.infer<typeof PlasticSendModeSchema>;

export const PlasticSendWallSchema = z.object({
  vektWallId: z.string(),
  wallName: z.string(),
  plasticWallName: z.string().nullable(),
  liveWallSetId: z.string().nullable(), // the wall's live Plastic set now; a send is refused when it moved
  setName: z.string(), // "Dec 15 Set"
  planKey: z.string(), // what a send would write now; a send from an older look at this wall is refused
  refused: z.string().nullable(), // why this wall can't be sent at all
  // along the wall; colour is Plastic's name, hex/hex2 the VEKT colour's paint
  climbs: z.array(z.object({ colour: z.string(), hex: z.string().nullable(), hex2: z.string().nullable(), grade: z.string(), dot: z.boolean() })),
  skipped: z.array(z.object({ text: z.string(), reason: z.string() })), // taken climbs, and the bank, that won't be sent
  sent: z
    .object({
      mode: PlasticSendModeSchema,
      plasticWallSetId: z.string().nullable(),
      climbs: z.number(),
      dots: z.number(),
      finished: z.boolean(),
      stopped: z.enum(['mismatch', 'live']).nullable(), // stopped for good: check Plastic by hand
    })
    .nullable(),
});
export type PlasticSendWall = z.infer<typeof PlasticSendWallSchema>;

export const PlasticDayPreviewSchema = z.object({
  date: z.string(),
  enabled: z.boolean(), // the Plastic sign-in is set up on the server
  runByVekt: z.boolean(), // sends are only allowed while VEKT runs the gym, so Plastic's copy can't flow back as duplicates
  walls: z.array(PlasticSendWallSchema), // the day's sets, planned or published in VEKT that day, wall order
});
export type PlasticDayPreview = z.infer<typeof PlasticDayPreviewSchema>;

export const PlasticSendBodySchema = z.object({ mode: PlasticSendModeSchema, planKey: z.string() });
export type PlasticSendBody = z.infer<typeof PlasticSendBodySchema>;

export const PlasticSendResultSchema = z.object({ wall: PlasticSendWallSchema, log: z.array(z.string()), stopped: z.string().nullable() });
export type PlasticSendResult = z.infer<typeof PlasticSendResultSchema>;
