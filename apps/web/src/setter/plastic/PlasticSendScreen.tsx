// /setter/$gym/plastic/$date (owner only): copy the climbs the crew took on a setting day into Plastic, one wall at a
// time, so nobody enters the reset twice. Each wall shows what would go, what won't, and asks before sending. Nothing
// goes live in Plastic: the owner opens Plastic and presses Publish Set.
import { useQueryClient } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { PlasticSendMode, PlasticSendWall } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { useSetterGym } from '../api';
import { dayLabel } from '../calendar';
import { Btn, CheckRow, Rows, glassLink } from '../fields';
import { nClimbs } from '../grades';
import { Note, SetterShell } from '../SetterShell';
import { Swatch } from '../Swatch';
import { PLASTIC_KEY, refusalText, sendFailureText, sendPlasticWall, usePlasticPreview } from './apiPlastic';

const PLASTIC_URL = 'https://set.plastick.rocks/';
/** Adding to what's up is for a handful of climbs; a new set takes at most 36 in one send (the server's caps). */
const LIVE_MAX = 10;
const NEW_SET_MAX = 36;

type WallProps = { wall: PlasticSendWall; slug: string; date: string; disabled: boolean };

function SentNote({ wall }: { wall: PlasticSendWall }) {
  const s = wall.sent!;
  const zone = wall.plasticWallName ?? 'the wall';
  const dots = s.dots === s.climbs ? 'all with a dot' : `${s.dots} with a dot`;
  return (
    <div className="flex flex-col items-start gap-3 px-1" data-plastic-sent={s.finished ? 'done' : 'part'}>
      <p className="text-[15px]">
        {s.mode === 'new-set'
          ? `Sent ${nClimbs(s.climbs)} to Plastic as a new set, ${dots}. In Plastic, open ${zone} and press Publish Set.`
          : `Added ${nClimbs(s.climbs)} to what's up on ${zone} as Not set, ${dots}.`}
      </p>
      <a href={PLASTIC_URL} target="_blank" rel="noreferrer" className={glassLink}>
        Open Plastic
      </a>
    </div>
  );
}

function WallSend({ wall, slug, date, disabled }: WallProps) {
  const qc = useQueryClient();
  const zone = wall.plasticWallName ?? 'the wall';
  const n = wall.climbs.length;
  const [mode, setMode] = useState<PlasticSendMode>(wall.sent?.mode ?? 'new-set');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const unfinished = wall.sent !== null && !wall.sent.finished;
  // Stopped for good: a new set that didn't match the list, or any add to what's up that didn't finish. Checked in
  // Plastic by hand; the server won't send this wall again.
  const mismatch = unfinished && wall.sent!.stopped === 'mismatch';
  const liveStopped = unfinished && wall.sent!.mode === 'live';
  const tooMany = !unfinished && mode === 'new-set' && n > NEW_SET_MAX;

  const send = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await sendPlasticWall(slug, date, wall.vektWallId, { mode, planKey: wall.planKey });
      if (r.stopped === 'mismatch') setProblem('Plastic made the new set, but its climbs didn’t match this list, so no dots were written. Check the set in Plastic.');
    } catch (e) {
      setProblem(sendFailureText(e));
    }
    setAsking(false);
    setBusy(false);
    await qc.invalidateQueries({ queryKey: PLASTIC_KEY(slug, date) });
  };

  return (
    <section className="flex flex-col gap-3 px-4 py-4 lg:px-0" aria-label={wall.wallName} data-plastic-wall={wall.vektWallId}>
      <header className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-[17px] font-semibold">{wall.wallName}</h2>
        <span className="text-[13px] text-fg-muted">{wall.plasticWallName ? `Plastic: ${wall.plasticWallName}` : 'Not in Plastic'}</span>
      </header>

      {wall.refused ? (
        <p className="px-1 text-[15px] text-fg-muted">Can’t be sent: {wall.refused}.</p>
      ) : n === 0 ? (
        <p className="px-1 text-[15px] text-fg-muted">Nothing taken on this wall yet.</p>
      ) : (
        <Rows name={`What goes to ${zone}`}>
          {wall.climbs.map((c, i) => (
            <div key={i} className="vekt-glass-row grid min-h-[50px] grid-cols-[auto_3rem_1fr_auto] items-center gap-3 px-4">
              <Swatch color={c.hex ? { name: c.colour, hex: c.hex, hex2: c.hex2 } : undefined} />
              <span className="text-[15px] font-semibold tabular-nums">{c.grade}</span>
              <span className="truncate text-[15px]">{c.colour}</span>
              <span className="text-[13px] text-fg-muted">{c.dot ? 'with its dot' : 'place the dot in Plastic'}</span>
            </div>
          ))}
        </Rows>
      )}

      {wall.skipped.length > 0 && (
        <details className="group px-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-0.5 text-[15px] text-fg-muted">
            {nClimbs(wall.skipped.length)} won’t be sent
            <RemixIcon name="arrowRightS" className="size-5 transition-transform group-open:rotate-90" />
          </summary>
          <ul className="flex flex-col gap-1 pb-2 text-[14px] text-fg-muted">
            {wall.skipped.map((s, i) => (
              <li key={i}>
                {s.text}: {s.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {wall.sent?.finished ? (
        <SentNote wall={wall} />
      ) : mismatch ? (
        <div className="flex flex-col items-start gap-3 px-1" data-plastic-sent="mismatch">
          <p className="text-[15px]">Plastic made the new set on {zone}, but its climbs didn’t match this list, so no dots were written. Check that set in Plastic by hand; this wall can’t be sent again from here.</p>
          <a href={PLASTIC_URL} target="_blank" rel="noreferrer" className={glassLink}>
            Open Plastic
          </a>
        </div>
      ) : liveStopped ? (
        <p className="px-1 text-[15px]" data-plastic-sent="live-stopped">
          The add to what’s up on {zone} stopped part way: {nClimbs(wall.sent!.climbs)} in Plastic, {wall.sent!.dots} with a dot. Check {zone} in Plastic by hand; this wall can’t be sent again from here.
        </p>
      ) : (
        n > 0 &&
        !wall.refused && (
          <>
            {unfinished ? (
              <p className="px-1 text-[15px]">
                {wall.sent!.plasticWallSetId
                  ? `The last send stopped part way: the set is in Plastic, ${wall.sent!.dots} of ${nClimbs(wall.sent!.climbs)} with a dot. Finishing writes only what’s missing.`
                  : 'The last send stopped before Plastic confirmed the new set. Finishing looks for it in Plastic first, so nothing is made twice. If it asks you to wait, try again in 2 minutes.'}
              </p>
            ) : (
              <Rows name="How to send">
                <CheckRow
                  title="New set, after a full strip"
                  sub={`Publish Set in Plastic then replaces everything on ${zone}.`}
                  checked={mode === 'new-set'}
                  onTap={() => setMode('new-set')}
                  data="plastic-mode-new-set"
                />
                <CheckRow
                  title="Add to what’s up now"
                  sub={n > LIVE_MAX ? `Only for up to ${LIVE_MAX} climbs.` : 'Added as Not set beside the climbs already there.'}
                  checked={mode === 'live'}
                  onTap={() => setMode('live')}
                  disabled={n > LIVE_MAX}
                  data="plastic-mode-live"
                />
              </Rows>
            )}
            {tooMany ? (
              <p className="px-1 text-[15px]">
                One send makes at most {NEW_SET_MAX} climbs, and this wall has {n}. Enter this reset in Plastic by hand.
              </p>
            ) : asking ? (
              <div className="flex flex-col gap-3 px-1" role="group" aria-label="Confirm send">
                <p className="text-[15px] font-semibold">
                  {unfinished ? `Finish sending to Plastic’s ${zone}?` : mode === 'new-set' ? `Make a new set of ${nClimbs(n)} on Plastic’s ${zone}?` : `Add ${nClimbs(n)} to what’s up on Plastic’s ${zone}?`}
                </p>
                <div className="flex gap-3">
                  <Btn kind="fill" disabled={busy} onClick={() => void send()} data-plastic-confirm>
                    {busy ? 'Sending…' : 'Yes, send'}
                  </Btn>
                  <Btn disabled={busy} onClick={() => setAsking(false)}>
                    Cancel
                  </Btn>
                </div>
              </div>
            ) : (
              <div className="px-1">
                <Btn kind="fill" disabled={disabled} onClick={() => setAsking(true)} data-plastic-send>
                  {unfinished ? 'Finish sending' : `Send ${nClimbs(n)}`}
                </Btn>
              </div>
            )}
          </>
        )
      )}
      {problem && (
        <p className="px-1 text-[15px] text-ink-vermilion-text" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}

/** The owner comes here from the plan board's menu, so back goes to that board (`?board=1`), not the setting day. */
export const plasticBack = (slug: string, date: string) => ({ to: `/setter/${slug}/day/${date}`, search: { board: '1' }, label: 'Back to the board' });

export function PlasticSendScreen() {
  const { gym: slug, date } = useParams({ strict: false }) as { gym: string; date: string };
  const gym = useSetterGym(slug);
  const preview = usePlasticPreview(slug, date);
  const title = 'Send to Plastic';
  const back = plasticBack(slug, date);
  if (gym.isPending || preview.isPending) return <SetterShell title={title} back={back}><Note>Reading Plastic…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (!preview.data) {
    return (
      <SetterShell gym={shell} title={title} back={back}>
        <Note>{refusalText(preview.error)}</Note>
      </SetterShell>
    );
  }
  const p = preview.data;
  const off = !p.enabled ? 'Plastic isn’t connected on the server.' : !p.runByVekt ? 'Sending is off while Plastic runs this gym.' : null;
  return (
    <SetterShell gym={shell} title={title} back={back}>
      <p className="px-4 pt-3 text-[15px] text-fg-muted lg:px-8">
        {dayLabel(date, 'weekday')} · The climbs your crew took go into Plastic as Not set. Nothing goes live until you press Publish Set in Plastic.
      </p>
      {off && (
        <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">
          {off}
        </p>
      )}
      {p.walls.length === 0 ? (
        <p className="px-4 py-6 text-[15px] lg:px-8">No planned walls on this day.</p>
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-8 lg:px-8">
          {p.walls.map((w) => (
            <WallSend key={w.vektWallId} wall={w} slug={slug} date={date} disabled={off !== null} />
          ))}
        </div>
      )}
    </SetterShell>
  );
}
