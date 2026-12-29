import type { CSSVariablesResolver } from '@mantine/core';

const mapped: Record<string, string> = {
  '--mantine-color-body': 'var(--tw-bg)',
  '--mantine-color-text': 'var(--tw-text)',
  '--mantine-color-bright': 'var(--tw-text)',
  '--mantine-color-dimmed': 'var(--tw-text-muted)',
  '--mantine-color-placeholder': 'var(--tw-text-muted)',
  '--mantine-color-anchor': 'var(--tw-primary)',
  '--mantine-color-default': 'var(--tw-surface)',
  '--mantine-color-default-hover': 'var(--tw-track)',
  '--mantine-color-default-color': 'var(--tw-text)',
  '--mantine-color-default-border': 'var(--tw-border)',
  '--mantine-color-error': 'var(--tw-danger)',
  '--mantine-primary-color-filled': 'var(--tw-primary)',
  '--mantine-primary-color-filled-hover': 'var(--tw-primary-hover)',
  '--mantine-primary-color-light': 'var(--tw-primary-light)',
  '--mantine-primary-color-light-hover': 'var(--tw-primary-light-hover)',
  '--mantine-primary-color-light-color': 'var(--tw-primary-light-text)',
  '--mantine-primary-color-contrast': 'var(--tw-primary-on)',
  '--mantine-color-danger-filled': 'var(--tw-danger)',
  '--mantine-color-danger-filled-hover': 'var(--tw-danger-hover)',
  '--mantine-color-danger-light': 'var(--tw-danger-light)',
  '--mantine-color-danger-light-hover': 'var(--tw-danger-light-hover)',
  '--mantine-color-danger-light-color': 'var(--tw-danger-light-text)',
  '--mantine-color-danger-text': 'var(--tw-danger)',
  // Menu items (e.g. Delete) use the palette's shade 6 directly: follow the theme too, so the red is readable in dark mode
  '--mantine-color-danger-6': 'var(--tw-danger)',
  '--mantine-color-brand-6': 'var(--tw-primary)',
  // Components with no colour set (e.g. a progress bar) use the primary palette's "filled" colour: follow the theme too
  '--mantine-color-brand-filled': 'var(--tw-primary)',
  '--mantine-color-brand-filled-hover': 'var(--tw-primary-hover)',
};

export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: mapped,
  dark: mapped,
});