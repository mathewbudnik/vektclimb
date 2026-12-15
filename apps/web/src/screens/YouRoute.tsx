// The You route with the map-first switch on (router.tsx picks it): the view in a plain page. A sheet over the map
// mounts YouView directly later, driving `page` with local state. Here the page is the `?page=progress` search param,
// so browser and Android Back step from Progress to You instead of leaving.
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useRef } from 'react';
import { Frame } from '../design/Frame';
import { YouView, type YouPage } from '../you/YouView';

export function YouScreen() {
  const { page } = useSearch({ strict: false }) as { page?: YouPage };
  const navigate = useNavigate();
  const router = useRouter();
  // Back is one history step only when this visit pushed Progress; a link straight to Progress goes to You instead.
  const pushed = useRef(false);
  const onPage = (next: YouPage) => {
    if (next === 'progress') {
      pushed.current = true;
      void navigate({ to: '/profile', search: { page: 'progress' } });
    } else if (pushed.current) {
      pushed.current = false;
      router.history.back();
    } else void navigate({ to: '/profile', search: {}, replace: true });
  };
  return (
    <Frame title="You">
      <div className="absolute inset-0 overflow-y-auto">
        <div className="mx-auto max-w-[560px]">
          <YouView page={page === 'progress' ? 'progress' : 'you'} onPage={onPage} />
        </div>
      </div>
    </Frame>
  );
}
