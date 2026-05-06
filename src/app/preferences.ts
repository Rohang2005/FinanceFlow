export type LanguageCode = 'en' | 'es' | 'fr' | 'de';

export type UserPreferences = {
  language: LanguageCode;
  darkMode: boolean;
  emailNotifications: boolean;
  budgetAlerts: boolean;
  goalMilestones: boolean;
  weeklySummary: boolean;
};

export const LANGUAGE_OPTIONS: { value: LanguageCode; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
];

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  language: 'en',
  darkMode: true,
  emailNotifications: true,
  budgetAlerts: true,
  goalMilestones: true,
  weeklySummary: false,
};

export function normalizeUserPreferences(
  value: Partial<UserPreferences> | null | undefined,
): UserPreferences {
  return {
    language:
      value?.language === 'es' || value?.language === 'fr' || value?.language === 'de'
        ? value.language
        : DEFAULT_USER_PREFERENCES.language,
    darkMode: value?.darkMode ?? DEFAULT_USER_PREFERENCES.darkMode,
    emailNotifications:
      value?.emailNotifications ?? DEFAULT_USER_PREFERENCES.emailNotifications,
    budgetAlerts: value?.budgetAlerts ?? DEFAULT_USER_PREFERENCES.budgetAlerts,
    goalMilestones: value?.goalMilestones ?? DEFAULT_USER_PREFERENCES.goalMilestones,
    weeklySummary: value?.weeklySummary ?? DEFAULT_USER_PREFERENCES.weeklySummary,
  };
}

