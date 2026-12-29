import { defaultVariantColorsResolver, type VariantColorsResolver } from '@mantine/core';

type TokenSet = 'primary' | 'danger';

function tokenSetFor(color: string | undefined, primaryColor: string): TokenSet | null {
  if (!color || color === primaryColor || color === 'primary') return 'primary';
  if (color === 'danger') return 'danger';
  return null;
}

export const variantColorResolver: VariantColorsResolver = (input) => {
  const set = tokenSetFor(input.color, input.theme.primaryColor);
  if (!set) return defaultVariantColorsResolver(input);

  const v = (suffix: string) => `var(--tw-${set}${suffix})`;
  const noBorder = '1px solid transparent';

  switch (input.variant) {
    case 'filled':
      return { background: v(''), hover: v('-hover'), color: v('-on'), border: noBorder };
    case 'light':
      return { background: v('-light'), hover: v('-light-hover'), color: v('-light-text'), border: noBorder };
    case 'outline':
      return { background: 'transparent', hover: v('-light'), color: v('-light-text'), border: `1px solid ${v('')}` };
    case 'subtle':
      return { background: 'transparent', hover: v('-light'), color: v('-light-text'), border: noBorder };
    default:
      return defaultVariantColorsResolver(input);
  }
};