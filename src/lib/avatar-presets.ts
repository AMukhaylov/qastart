export type AvatarPreset = {
  id: string;
  label: string;
  imageUrl: string;
};

const avatarNames = [
  "indigo-smile",
  "mint-bob",
  "sky-wave",
  "rose-curly",
  "amber-short",
  "violet-bob",
  "teal-wave",
  "lime-curly",
  "blue-short",
  "peach-wave",
  "cyan-bob",
  "purple-curly",
  "green-short",
  "red-wave",
  "slate-bob",
  "yellow-curly",
  "pink-short",
  "aqua-wave",
  "lavender-bob",
  "orange-curly",
] as const;

export const AVATAR_PRESETS: AvatarPreset[] = avatarNames.map((id, index) => ({
  id,
  label: `Аватар ${index + 1}`,
  imageUrl: `/avatars/students/${id}.png`,
}));

export function getAvatarPresetById(id: string) {
  return AVATAR_PRESETS.find((preset) => preset.id === id) ?? null;
}
