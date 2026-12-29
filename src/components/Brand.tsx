/** The rising prism: one prism cut into three bars. Its colours follow the theme. */
export function Brand() {
  const shade = (strength: number) => `color-mix(in srgb, var(--tw-primary) ${strength}%, var(--tw-surface))`;
  return (
    <span className="brand">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M4 56 L21 36.2 V56 Z" fill={shade(50)} />
        <path d="M24.5 56 V32.1 L38 16.3 V56 Z" fill={shade(75)} />
        <path d="M41.5 56 V12.3 L46 7 L60 56 Z" fill={shade(100)} />
      </svg>
      Prism Capital
    </span>
  );
}
