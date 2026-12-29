'use client';

import { MantineProvider } from '@mantine/core';
import { cssVariablesResolver } from './css-variables-resolver';
import { theme } from './theme';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MantineProvider theme={theme} defaultColorScheme="auto" cssVariablesResolver={cssVariablesResolver}>
      {children}
    </MantineProvider>
  );
}