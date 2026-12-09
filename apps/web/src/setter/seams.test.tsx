// The round 3 slots render nothing until their track fills them. A track that fills one updates its line here.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
// Track M's media slots are filled; their tests are in media/media.test.tsx.
// Track A's two slots (admin/WallHeaderActions, admin/WallSelectionActions) are tested in admin/admin.test.tsx.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
// Track P's two slots (publishing/PublishDayButton, publishing/FixListLink) are filled; their tests are in publishing/publishing.test.tsx.
import type { SetterClimb, SetterWall } from '@vekt/shared';
import { AgeChip } from './age/AgeChip';
import { RouteFields } from './ropes/RouteFields';
import { WallRopeControls } from './ropes/WallRopeControls';

const wall = { id: 'w', name: 'Wall', gymSlug: 'sst' } as SetterWall;
const climb = { id: 'c', wallId: 'w' } as SetterClimb;
const noop = () => undefined;
// Track R's pieces read the gym's rope walls; before that read lands (and at a boulder-only gym) they render nothing.
const withQuery = (el: ReactNode) => <QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>;

describe('round 3 seams', () => {
  it('render nothing yet', () => {
    const out = [
      withQuery(<WallRopeControls slug="sst" role="admin" wall={wall} set={null} refresh={noop} />),
      withQuery(<RouteFields slug="sst" wallId="w" climb={climb} readOnly={false} onSaved={noop} />),
      <AgeChip ageDays={null} rotationWeeks={0} where="due" />,
    ].map((el) => renderToStaticMarkup(el));
    expect(out).toEqual(out.map(() => ''));
  });
});

