// An address VEKT doesn't have (and the owner's pages, for anyone else): a plain page with a glass Back and a way to the map.
import { GlassLink, PlainPage } from '../settings/PlainPage';

export function NotFoundPage() {
  return (
    <PlainPage title="Not found">
      <p className="type-body max-w-[34ch]">This address isn’t part of VEKT.</p>
      <GlassLink to="/">Open the map</GlassLink>
    </PlainPage>
  );
}
