// Which Supabase project the app talks to (gift links, Together). Tests swap it with setCloud.
import { CLOUD } from './config.js';

let settings = { ...CLOUD };

export const cloud = () => settings;

// For tests: use another server (or none)
export function setCloud(next) {
  settings = { ...next };
}

export const cloudReady = () => Boolean(settings.url && settings.anonKey);
