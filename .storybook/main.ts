import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  addons: ['./local-preset.ts'],
  framework: '@storybook/react-vite',
  stories: ['../stories/**/*.stories.@(ts|tsx)'],
};

export default config;
