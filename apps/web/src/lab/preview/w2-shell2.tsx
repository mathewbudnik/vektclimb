// Preview of the spray log flow for the wave-2 shell stills: /lab/preview/w2-shell2 (add ?mapfirst=1 or ?mapfirst=0).
// It is the real spray SendBar; its tick opens the real log sheet, with the shared Today / Yesterday / date picker
// (log/LogWhenPicker.tsx). The problem is made up; a capture script answers the API.
import type { SprayProblem } from '@vekt/shared';
import { SendBar } from '../../spray/SprayLogPanel';

const DAY = 86_400_000;
const PROBLEM = {
  id: 'preview-problem',
  version: 0,
  name: 'Crimp line',
  grade: 5,
  footRule: { key: 'marked', text: null },
  description: null,
  tags: [],
  status: 'published',
  createdAt: 1,
  updatedAt: 1,
  publishedAt: Date.now() - 9 * DAY,
  wall: { id: 'preview-wall', name: '40° wall', angleDeg: 40 },
  gym: { slug: 'sst', name: 'Silver Street' },
  photo: { id: 'preview-photo', width: 1200, height: 1600, version: 1, current: true, replacedAt: null },
  setter: { userId: 'u9', name: 'Sam' },
  own: false,
  canEdit: false,
  canEditHolds: false,
  canDelete: false,
  canHide: false,
  hidden: false,
  benchmark: false,
  holds: [],
} as unknown as SprayProblem;

export default function W2Shell2Preview() {
  return (
    <div data-w2-shell2-preview className="fixed inset-0 flex flex-col justify-end bg-[#121214] pb-[max(20px,env(safe-area-inset-bottom))] text-[#F2F2F3]">
      <SendBar problem={PROBLEM} social={undefined} pending={[]} />
    </div>
  );
}
