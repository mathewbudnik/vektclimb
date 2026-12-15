// Preview of the social sheets (map-first FeedSheet and ProjectsSheet) for stills: /lab/preview/social.
// `?s=feed` (default) or `?s=projects`, `&list=<id>` to open Projects on one list. The data is the app's own API (a
// capture script mocks it, empty or full). Under the sheet, the map still the capture script serves at
// /__preview-map.jpg; without one, the plain dark page.
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { FeedSheet } from '../../mapfirst/sheets/FeedSheet';
import { ProjectsSheet } from '../../mapfirst/sheets/ProjectsSheet';

export default function SocialPreview() {
  const params = new URLSearchParams(window.location.search);
  const which = params.get('s') === 'projects' ? 'projects' : 'feed';
  const list = params.get('list') ?? undefined;
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  return (
    <div data-social-preview={which} data-preview-closed={!open || undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      <div data-preview-backdrop aria-hidden="true" className="absolute inset-0 bg-cover bg-top" style={{ backgroundImage: 'url(/__preview-map.jpg)' }} />
      <AnimatePresence>{open && (which === 'projects' ? <ProjectsSheet key="projects" list={list} onClose={close} /> : <FeedSheet key="feed" onClose={close} />)}</AnimatePresence>
    </div>
  );
}
