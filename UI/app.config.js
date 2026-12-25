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
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim();
  if (projectId) {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(projectId)) {
      throw new Error("EXPO_PUBLIC_EAS_PROJECT_ID must contain a project UUID.");
    }
    return { ...config, extra: { ...config.extra, eas: { ...config.extra?.eas, projectId } } };
  }
  return config;
};
