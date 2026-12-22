// Setter round 3, track B: the setter inbox and setter push. A notice is written in the same batch as the event that
// causes it, for each setter the event concerns, never for the one who acted.
import { z } from 'zod';

/** What a notice is about. Push can be switched off per kind; the inbox always gets every one. */
export const NOTICE_KINDS = ['warning', 'assigned', 'released', 'task', 'live', 'plan', 'refused', 'edited', 'unpublished'] as const;
export const NoticeKindSchema = z.enum(NOTICE_KINDS);
export type NoticeKind = z.infer<typeof NoticeKindSchema>;

/** The push settings sheet's wording for each kind. */
export const NOTICE_KIND_LABELS: Record<NoticeKind, string> = {
  warning: 'A warning that names your climb',
  assigned: 'A stretch given to you',
  released: 'A stretch or slot of yours released',
  task: 'A task given to you',
  live: 'A wall you’re on goes live',
  plan: 'A wall you’re on is replanned or dropped',
  refused: 'A publish held up by your climbs',
  edited: 'Someone else edits a climb of yours',
  unpublished: 'A climb of yours wasn’t published',
};

export const SetterNoticeSchema = z.object({
  id: z.string(),
  kind: NoticeKindSchema,
  text: z.string(),
  /** An app path: the board at a wall, a wall, or the tasks screen. */
  link: z.string(),
  createdAt: z.number(),
  read: z.boolean(),
});
export type SetterNotice = z.infer<typeof SetterNoticeSchema>;

export const SetterNoticesSchema = z.object({ notices: z.array(SetterNoticeSchema), unread: z.number().int().nonnegative() });
export type SetterNotices = z.infer<typeof SetterNoticesSchema>;

export const UnreadSchema = z.object({ unread: z.number().int().nonnegative() });

/** No ids marks every notice read. */
export const MarkReadSchema = z.object({ ids: z.array(z.string()).max(200).optional() });

export const SetterPushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export const SetterNativeTokenSchema = z.object({ token: z.string().regex(/^[0-9a-fA-F]{32,200}$/) });
/** `allNative`: with no token (the phone lost it, or can't register again), drops every phone of this account. */
export const SetterPushOffSchema = z.object({ endpoint: z.string().max(2000).optional(), token: z.string().max(200).optional(), allNative: z.literal(true).optional() });

/** The settings sheet: which kinds are off, how many of your devices get pushes, and the server's web push key. */
export const SetterPushSettingsSchema = z.object({
  off: z.array(NoticeKindSchema),
  devices: z.number().int().nonnegative(),
  webKey: z.string().nullable(),
});
export type SetterPushSettings = z.infer<typeof SetterPushSettingsSchema>;
export const SetterPushPrefsSchema = z.object({ off: z.array(NoticeKindSchema) });
