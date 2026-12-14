// Settings for the app's online parts (gift links, from M14). The project's address and its
// publishable ("anon public") key are meant to be in the web page: they only allow what the database rules
// (supabase/gift-links.sql) allow. Never put the secret key (sb_secret_… or service_role) here.
// Empty: gift links are off and gifts are sent as files.
export const CLOUD = {
  url: 'https://zthdqoqixrmdzfigqlei.supabase.co',
  anonKey: 'sb_publishable_gCfmOcfaa3j5AHgc1P69BQ_F6t93aXi', // the publishable (public) key
};
