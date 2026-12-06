// Filled in by vite.config.ts when the site is built (see githubAvatar there).
declare const __AVATAR__: string | null;

// The address of your GitHub profile picture, saved with the site, or null when it
// couldn't be downloaded (only possible on your computer; the deploy stops instead).
export const avatarUrl: string | null = __AVATAR__;
