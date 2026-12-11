/**
 * Logo component wrapping the official EPNE brand assets.
 * variant="sidebar" → compact dark-background version (logo2.png)
 * variant="full"    → full horizontal brand mark (logo1.png)
 */
export default function Logo({ variant = 'sidebar' }: { variant?: 'sidebar' | 'full' }) {
  if (variant === 'full') {
    return (
      <img
        src="/logo3.png"
        alt="EPNE Hardware Corporation"
        className="h-28 w-auto object-contain select-none"
        draggable={false}
      />
    );
  }

  // sidebar variant — compact, works on dark backgrounds
  return (
    <img
      src="/logo2.png"
      alt="EPNE Hardware Corporation"
      className="h-10 w-auto object-contain select-none"
      draggable={false}
    />
  );
}
