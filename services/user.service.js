import * as auth from "./auth.service.js";

export const getUserProfile = async userId => (await auth.getProfile({ userId })).user;
export const updateUserProfile = async (userId, data) => (await auth.updateProfile({ userId, data })).user;
export const deleteUserProfile = userId => auth.deleteProfile({ userId });
export const uploadAvatar = (userId, file) => auth.uploadAvatar({ userId, file });
