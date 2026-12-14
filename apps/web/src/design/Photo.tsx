/** A halftone photo across the top of a page, fading into it (styles/tokens.css, .vekt-photo). Decoration only: no text sits on it. */
export function PhotoHeader({ photo, className }: { photo: 'hand-edge' | 'hand-sloper' | 'gym-reach'; className: string }) {
  return (
    <div aria-hidden="true" data-photo={photo} className={`vekt-photo shrink-0 ${className}`}>
      <i />
    </div>
  );
}
