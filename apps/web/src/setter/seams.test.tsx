// The round 3 slots render nothing until their track fills them. A track that fills one updates its line here.
// Track M's media slots are filled; their tests are in media/media.test.tsx.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterWall } from '@vekt/shared';
import { WallHeaderActions } from './admin/WallHeaderActions';
import { WallSelectionActions } from './admin/WallSelectionActions';
import { AgeChip } from './age/AgeChip';
import { RouteFields } from './ropes/RouteFields';
import { WallRopeControls } from './ropes/WallRopeControls';

const wall = { id: 'w', name: 'Wall', gymSlug: 'sst' } as SetterWall;
const climb = { id: 'c', wallId: 'w' } as SetterClimb;
const noop = () => undefined;

describe('round 3 seams', () => {
  it('render nothing yet', () => {
    const out = [
      <WallHeaderActions slug="sst" role="admin" wall={wall} set={null} refresh={noop} />,
      <WallSelectionActions slug="sst" role="admin" wall={wall} set={null} selectedIds={[]} clearSelection={noop} refresh={noop} />,
      <WallRopeControls slug="sst" role="admin" wall={wall} set={null} refresh={noop} />,
      <RouteFields slug="sst" wallId="w" climb={climb} readOnly={false} onSaved={noop} />,
      <AgeChip ageDays={null} rotationWeeks={0} where="due" />,
    ].map((el) => renderToStaticMarkup(el));
    expect(out).toEqual(out.map(() => ''));
  });
});
