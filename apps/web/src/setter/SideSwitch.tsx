// The switch between the climber map and the setter tools, top left on both sides (owner, 2026-12-16: "if you're a
// registered setter, there should just be a button on the front page ... in the top left corner, and for everyone else it
// shouldn't exist"). It replaces digging for the Setter tools row in Settings, which stays as a second way in.
import { useNavigate } from '@tanstack/react-router';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { useGym } from '../gym/GymContext';
import { useSetterMe } from './api';

const pill = 'h-11 gap-1.5 pr-4 pl-3 text-[15px] font-semibold text-fg';

/** On the climber map: "Setter", only for setter staff or owners at the gym the map shows. Mount it signed in only. */
export function SetterSwitch() {
  const { slug } = useGym();
  const setter = useSetterMe();
  const navigate = useNavigate();
  if (!setter.data?.gyms.some((g) => g.slug === slug)) return null;
  return (
    <GlassButton
      shape="capsule"
      data-side-switch="setter"
      aria-label="Setter tools"
      onClick={() => void navigate({ to: '/setter/$gym', params: { gym: slug } })}
      className={pill}
    >
      <RemixIcon name="hammer" className="size-5" />
      Setter
    </GlassButton>
  );
}

/** On the setter side: "Climber", back to the climber map. */
export function ClimberSwitch() {
  const navigate = useNavigate();
  return (
    <GlassButton shape="capsule" data-side-switch="climber" aria-label="Climber map" onClick={() => void navigate({ to: '/' })} className={pill}>
      <RemixIcon name="map" className="size-5" />
      Climber
    </GlassButton>
  );
}
