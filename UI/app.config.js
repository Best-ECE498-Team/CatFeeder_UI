module.exports = ({ config }) => {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  // Expo substitutes public variables during bundling, before runtime checks could reject a secret.
  if (key && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must contain a Supabase publishable key.");
  }
  if ((url || key) && (!key || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url ?? ""))) {
    throw new Error("Configure the hosted Supabase project URL and publishable key together.");
  }
  return config;
};
