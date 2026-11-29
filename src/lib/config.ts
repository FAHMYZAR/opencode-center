export const OPENCODE_BASE_URL =
  process.env.OPENCODE_BASE_URL ?? 'http://127.0.0.1:4096';

export const opencodeUrl = (path: string) =>
  `${OPENCODE_BASE_URL}${path}`;
