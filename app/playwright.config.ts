import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './tests', timeout: 60000, workers: 1, reporter: [['list']],
  use: { baseURL: 'http://localhost:3100', viewport: { width: 390, height: 844 }, locale: 'en-GB', timezoneId: 'Europe/London', launchOptions: { executablePath: '/usr/bin/google-chrome', args: ['--lang=en-GB'], env: { ...process.env, LANG: 'en_GB.UTF-8', LANGUAGE: 'en_GB' } } } });
