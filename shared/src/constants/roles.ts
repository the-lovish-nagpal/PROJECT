export const USER_ROLES = ['customer', 'merchant', 'support', 'admin'] as const;

export type UserRole = (typeof USER_ROLES)[number];
