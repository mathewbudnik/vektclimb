// The You route with the map-first switch on (router.tsx picks it): the view in a plain page. A sheet over the map
// mounts YouView directly later.
import { Frame } from '../design/Frame';
import { YouView } from '../you/YouView';

export function YouScreen() {
  return (
    <Frame title="You">
      <div className="absolute inset-0 overflow-y-auto">
        <div className="mx-auto max-w-[560px]">
          <YouView />
        </div>
      </div>
    </Frame>
  );
}
