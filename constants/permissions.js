// Canonical permission names. Stored as Permission documents (via scripts/seed-rbac.js)
// and referenced here so route code never hardcodes a raw string.
export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard:view',
  ACTIVITY_LOG_VIEW: 'activity_log:view',
  SETTINGS_VIEW: 'settings:view',
  SETTINGS_MANAGE: 'settings:manage',

  SUBMISSION_VIEW_ANY: 'submission:view_any',
  SUBMISSION_APPROVE: 'submission:approve',
  SUBMISSION_DELETE_ANY: 'submission:delete_any',

  AMENDMENT_VIEW_ANY: 'amendment:view_any',
  AMENDMENT_REVIEW: 'amendment:review',

  USER_VIEW_ANY: 'user:view_any',
  USER_CREATE: 'user:create',
  USER_UPDATE_ANY: 'user:update_any',
  USER_UPDATE_ROLE: 'user:update_role',
  USER_DELETE_ANY: 'user:delete_any',

  ROLE_MANAGE: 'role:manage',
};

export const PERMISSION_DESCRIPTIONS = {
  [PERMISSIONS.DASHBOARD_VIEW]: 'View admin dashboard statistics',
  [PERMISSIONS.ACTIVITY_LOG_VIEW]: 'View API activity logs',
  [PERMISSIONS.SETTINGS_VIEW]: 'View application configuration without secrets',
  [PERMISSIONS.SETTINGS_MANAGE]: 'Update application configuration and test SMTP',
  [PERMISSIONS.SUBMISSION_VIEW_ANY]: "View any user's submissions",
  [PERMISSIONS.SUBMISSION_APPROVE]: 'Approve, reject, or roll back submissions',
  [PERMISSIONS.SUBMISSION_DELETE_ANY]: 'Delete any submission',
  [PERMISSIONS.AMENDMENT_VIEW_ANY]: 'View any amendment request',
  [PERMISSIONS.AMENDMENT_REVIEW]: 'Approve or reject amendment requests',
  [PERMISSIONS.USER_VIEW_ANY]: 'View any user account',
  [PERMISSIONS.USER_CREATE]: 'Create user accounts',
  [PERMISSIONS.USER_UPDATE_ANY]: "Edit any user's name, location and bio",
  [PERMISSIONS.USER_UPDATE_ROLE]: "Change a user's role",
  [PERMISSIONS.USER_DELETE_ANY]: 'Delete any user account',
  [PERMISSIONS.ROLE_MANAGE]: 'Create roles and change which permissions a role grants',
};
