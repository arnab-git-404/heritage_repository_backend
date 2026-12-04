import { deleteSubmissionPreservingHistory } from './historyMaintenance.js';
import { reviewAmendment, reviewSubmission } from './contentHistory.js';
import Submission from "../models/Submission.js";
import ApprovedContent from "../models/ApprovedContent.js";
import User from "../models/User.js";
import UserDetails from "../models/UserDetails.js";
import { sendMail } from "../utils/mailer.js";
import AmendmentRequest from '../models/AmendmentRequest.js';
import Role from "../models/Role.js";
import Permission from "../models/Permission.js";
import RolePermission from "../models/RolePermission.js";
import { mergeUserWithDetails, mergeUsersWithDetails, attachUserDetails } from "../utils/userDetails.js";
import ServiceError from "../utils/ServiceError.js";
import mongoose from "mongoose";
import { updateProfile } from "./auth.service.js";
import { DEFAULT_ROLE, ROLES } from "../constants/roles.js";
import { escapeHtml, escapeRegex, pageParams } from "../utils/sanitize.js";

export async function getStats() {
  const [
    totalUsers,
    pendingSubmissions,
    approvedSubmissions,
    rejectedSubmissions,
    amendmentRequests,
    totalViews,
    totalDownloads,
    recentUsers,
    recentSubmissions,
  ] = await Promise.all([
    User.countDocuments(),
    Submission.countDocuments({ status: "pending" }),
    Submission.countDocuments({ status: "approved" }),
    Submission.countDocuments({ status: "rejected" }),
    AmendmentRequest.countDocuments({ status: "pending" }),
    ApprovedContent.aggregate([
      { $group: { _id: null, total: { $sum: "$views" } } },
    ]),
    ApprovedContent.aggregate([
      { $group: { _id: null, total: { $sum: "$downloads" } } },
    ]),
    User.find().sort({ createdAt: -1 }).limit(5).select("-password").populate("role", "name"),
    Submission.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("userId", "name email"),
  ]);

  return {
    stats: {
      totalUsers,
      pendingSubmissions,
      approvedSubmissions,
      amendmentRequests,
      rejectedSubmissions,
      totalViews: totalViews[0]?.total || 0,
      totalDownloads: totalDownloads[0]?.total || 0,
    },
    recentUsers,
    recentSubmissions,
  };
}

const LIST_SORTS = ["recent", "views", "downloads"];

/** Mongo filter and sort key for the admin submission list; rejects unknown status or sort values. */
export function submissionListQuery(filters) {
  const { status = "pending", search = "", culturalDomain = "", country = "", sortBy = "recent" } = filters;
  if (!["pending", "approved", "rejected"].includes(String(status))) {
    throw new ServiceError(400, { errors: [{ msg: "Invalid status" }] });
  }
  if (!LIST_SORTS.includes(String(sortBy))) {
    throw new ServiceError(400, { errors: [{ msg: "Invalid sort" }] });
  }
  const query = { status: String(status) };
  // Query strings only: an array or object here is ignored rather than passed into the filter.
  if (typeof culturalDomain === "string" && culturalDomain) query.culturalDomain = culturalDomain;
  if (typeof country === "string" && country) query.country = country;
  if (typeof search === "string" && search) {
    const pattern = escapeRegex(search);
    query.$or = [
      { title: { $regex: pattern, $options: "i" } },
      { description: { $regex: pattern, $options: "i" } },
      { tribe: { $regex: pattern, $options: "i" } },
    ];
  }
  // Views and downloads are counted on the publication, so only approved items can rank by them.
  const rankBy = query.status === "approved" && sortBy !== "recent" ? String(sortBy) : null;
  return { query, rankBy };
}

// Ids of one page of submissions ordered by their publication's view or download counter.
async function idsRankedBy(counter, query, skip, limit) {
  const rows = await Submission.aggregate([
    { $match: query },
    { $lookup: { from: ApprovedContent.collection.name, localField: "_id", foreignField: "submissionId", as: "publication" } },
    { $addFields: { rank: { $ifNull: [{ $arrayElemAt: [`$publication.${counter}`, 0] }, 0] } } },
    { $sort: { rank: -1, createdAt: -1 } },
    { $skip: skip },
    { $limit: limit },
    { $project: { _id: 1 } },
  ]);
  return rows.map((row) => row._id);
}

export async function listSubmissions(input) {
  const { query, rankBy } = submissionListQuery(input.filters);
  const { page: pageNo, limit: perPage, skip } = pageParams(input.filters.page, input.filters.limit);

  const ids = rankBy ? await idsRankedBy(rankBy, query, skip, perPage) : null;
  const find = Submission.find(ids ? { _id: { $in: ids } } : query)
    .populate({
      path: "userId",
      select: "name email role",
      populate: { path: "role", select: "name" },
    })
    .populate("reviewedBy", "name email")
    .select("-__v");

  const [found, total] = await Promise.all([
    ids ? find : find.sort({ createdAt: -1 }).skip(skip).limit(perPage),
    Submission.countDocuments(query),
  ]);
  const ordered = ids ? ids.map((id) => found.find((s) => s._id.equals(id))).filter(Boolean) : found;

  let submissionsWithDetails = await attachUserDetails(ordered, "userId", ["avatar", "country", "tribe"]);

  if (query.status === "approved" && submissionsWithDetails.length) {
    const publications = await ApprovedContent.find({ submissionId: { $in: submissionsWithDetails.map((s) => s._id) } })
      .select("submissionId views downloads")
      .lean();
    const counters = new Map(publications.map((p) => [String(p.submissionId), p]));
    submissionsWithDetails = submissionsWithDetails.map((s) => ({
      ...s,
      views: counters.get(String(s._id))?.views || 0,
      downloads: counters.get(String(s._id))?.downloads || 0,
    }));
  }

  return {
    submissions: submissionsWithDetails,
    pagination: {
      total,
      page: pageNo,
      pages: Math.ceil(total / perPage),
      limit: perPage,
    },
  };
}

export async function getSubmission(input) {
  const submission = await Submission.findById(input.id)
    .populate({
      path: "userId",
      select: "name email role",
      populate: { path: "role", select: "name" },
    })
    .populate("reviewedBy", "name email");

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: "Submission not found" }] });
  }

  // Get approved content if exists
  let approvedContent = null;
  if (submission.status === "approved") {
    approvedContent = await ApprovedContent.findOne({
      submissionId: submission._id,
    }).populate("approvedBy", "name email");
  }

  const submissionWithDetails = await attachUserDetails(
    submission,
    "userId",
    ["avatar", "country", "state", "tribe", "village", "bio"]
  );

  return { submission: submissionWithDetails, approvedContent };
}

export async function reviewSubmissionStatus(input) {
  const { status, reason } = input.data;

  if (!["approved", "rejected"].includes(status)) {
    throw new ServiceError(400, { errors: [{ msg: "Invalid status" }] });
  }

  const submission = await Submission.findById(input.id).populate(
    "userId",
    "name email"
  );

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: "Submission not found" }] });
  }

  const reviewed = await reviewSubmission(submission._id, input.userId, status === 'approved', reason);
  const contributor = submission.userId;
  Object.assign(submission, reviewed.toObject());
  submission.userId = contributor;

  if (status === 'rejected') {
    const userEmail = submission.userId?.email;
    const userName = submission.userId?.name || "User";

    if (userEmail) {
      await sendMail({
        to: userEmail,
        subject: "Heritage Repository - Submission Rejected",
        html: `
          <h2>Submission Rejected</h2>
          <p>Dear ${escapeHtml(userName)},</p>
          <p>Unfortunately, your submission "<strong>${escapeHtml(submission.title)}</strong>" has been rejected.</p>
          ${reason ? `<p><strong>Reason:</strong> ${escapeHtml(reason)}</p>` : ""}
          <p>If you have any questions, please contact our support team.</p>
          <br>
          <p>Best regards,<br>Heritage Repository Team</p>
        `,
        text: `Dear ${userName},\n\nYour submission "${submission.title}" has been rejected.\n${reason ? `\nReason: ${reason}` : ""}\n\nBest regards,\nHeritage Repository Team`,
      });
    }

    return { message: "Submission rejected successfully", submission };
  }

  if (status === "approved") {
    const userEmail = submission.userId?.email;
    const userName = submission.userId?.name || "User";

    if (userEmail) {
      await sendMail({
        to: userEmail,
        subject: "Heritage Repository - Submission Approved",
        html: `
          <h2>Submission Approved! 🎉</h2>
          <p>Dear ${escapeHtml(userName)},</p>
          <p>Congratulations! Your submission "<strong>${escapeHtml(submission.title)}</strong>" has been approved and is now live on the Heritage Repository.</p>
          <p>Thank you for contributing to preserving cultural heritage.</p>
          <br>
          <p>Best regards,<br>Heritage Repository Team</p>
        `,
        text: `Dear ${userName},\n\nCongratulations! Your submission "${submission.title}" has been approved and is now live.\n\nThank you for your contribution!\n\nBest regards,\nHeritage Repository Team`,
      });
    }

    return { message: "Submission approved successfully", submission };
  }
}

export async function deleteSubmission(input) {
  const submission = await Submission.findById(input.id).populate(
    "userId",
    "name email"
  );

  if (!submission) {
    throw new ServiceError(404, { errors: [{ msg: "Submission not found" }] });
  }

  await deleteSubmissionPreservingHistory(submission._id);

  // Send deletion email
  const userEmail = submission.userId?.email;
  const userName = submission.userId?.name || "User";

  if (userEmail) {
    await sendMail({
      to: userEmail,
      subject: "Heritage Repository - Submission Deleted",
      html: `
        <h2>Submission Deleted</h2>
        <p>Dear ${escapeHtml(userName)},</p>
        <p>Your submission "<strong>${escapeHtml(submission.title)}</strong>" has been deleted from the Heritage Repository.</p>
        ${submission.rejectionReason
          ? `<p><strong>Previous rejection reason:</strong> ${escapeHtml(submission.rejectionReason)}</p>`
          : ""
        }
        <p>If you have any questions, please contact our support team.</p>
        <br>
        <p>Best regards,<br>Heritage Repository Team</p>
      `,
      text: `Dear ${userName},\n\nYour submission "${submission.title}" has been deleted.\n${submission.rejectionReason ? `\nPrevious rejection reason: ${submission.rejectionReason}` : ""}\n\nBest regards,\nHeritage Repository Team`,
    });
  }

  return { message: "Submission deleted successfully" };
}

export async function listUsers(input) {
  const { page = 1, limit = 20, search = "", role = "" } = input.filters;

  const query = {};
  if (search) {
    const pattern = escapeRegex(search);
    const orConditions = [
      { name: { $regex: pattern, $options: "i" } },
      { email: { $regex: pattern, $options: "i" } },
    ];
    const tribeMatches = await UserDetails.find({
      tribe: { $regex: pattern, $options: "i" },
    }).select("user");
    if (tribeMatches.length) {
      orConditions.push({ _id: { $in: tribeMatches.map((d) => d.user) } });
    }
    query.$or = orConditions;
  }
  if (role) {
    const roleDoc = await Role.findOne({ name: String(role) }).select("_id");
    query.role = roleDoc ? roleDoc._id : null;
  }

  const { page: pageNo, limit: perPage, skip } = pageParams(page, limit);

  const [users, total] = await Promise.all([
    User.find(query)
      .select("-password")
      .populate("role", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(perPage),
    User.countDocuments(query),
  ]);

  const usersWithDetails = await mergeUsersWithDetails(users);

  return {
    users: usersWithDetails,
    pagination: {
      total,
      page: pageNo,
      pages: Math.ceil(total / perPage),
      limit: perPage,
    },
  };
}

export async function getUser(input) {
  const user = await User.findById(input.id).select("-password").populate("role", "name");

  if (!user) {
    throw new ServiceError(404, { errors: [{ msg: "User not found" }] });
  }

  // Get user's submissions
  const [submissions, totalCount, approvedCount, pendingCount, rejectedCount, details] =
    await Promise.all([
      Submission.find({ userId: user._id })
        .sort({ createdAt: -1 })
        .limit(10)
        .select("title status culturalDomain createdAt"),
      Submission.countDocuments({ userId: user._id }),
      Submission.countDocuments({ userId: user._id, status: "approved" }),
      Submission.countDocuments({ userId: user._id, status: "pending" }),
      Submission.countDocuments({ userId: user._id, status: "rejected" }),
      UserDetails.findOne({ user: user._id }),
    ]);

  return {
    user: mergeUserWithDetails(user, details),
    stats: {
      totalSubmissions: totalCount,
      approved: approvedCount,
      pending: pendingCount,
      rejected: rejectedCount,
    },
    recentSubmissions: submissions,
  };
}

// Roles an administrator can give a new account here; Admin and SuperAdmin are granted separately.
export const ASSIGNABLE_ROLES = [ROLES.VIEWER, ROLES.CONTRIBUTOR, ROLES.RESEARCHER, ROLES.CUSTODIAN];

/** Creates an account for someone else, with a starting password the administrator passes on. */
export async function createUser(input, models = { User, UserDetails, Role }) {
  const name = String(input.data.name).trim();
  const email = String(input.data.email).trim().toLowerCase();
  const roleName = input.data.role || DEFAULT_ROLE;
  if (!ASSIGNABLE_ROLES.includes(roleName)) throw new ServiceError(400, { errors: [{ msg: "Choose a valid role" }] });

  if (await models.User.findOne({ email })) {
    throw new ServiceError(409, { errors: [{ msg: "An account with this email already exists" }] });
  }
  const role = await models.Role.findOne({ name: roleName });
  if (!role) throw new ServiceError(500, { errors: [{ msg: "Roles are not set up. Run npm run seed:rbac." }] });

  const user = new models.User({ name, email, password: input.data.password, role: role._id });
  await user.save();
  try {
    await models.UserDetails.create({ user: user._id });
  } catch (error) {
    await models.User.findByIdAndDelete(user._id);
    throw error;
  }
  return { message: "User created", user: { _id: user._id, name, email, role: roleName, createdAt: user.createdAt } };
}

/** An administrator's edit of another user's profile. Email and role are not changed here. */
export async function updateUser(input) {
  if (!mongoose.isValidObjectId(input.id)) throw new ServiceError(404, { errors: [{ msg: "User not found" }] });
  const { name, bio, countryId, stateRegionId, tribeId, villageId } = input.data;
  return updateProfile({ userId: input.id, data: { name, bio, countryId, stateRegionId, tribeId, villageId } });
}

export async function updateUserRole(input) {
  const { role } = input.data;
  if (input.actorId && String(input.actorId) === String(input.id)) {
    throw new ServiceError(400, { errors: [{ msg: "You cannot change your own role" }] });
  }

  const roleDoc = await Role.findOne({ name: String(role) });
  if (!roleDoc) {
    throw new ServiceError(400, { errors: [{ msg: "Invalid role" }] });
  }

  const user = await User.findByIdAndUpdate(
    input.id,
    { role: roleDoc._id },
    { new: true, runValidators: true, select: "-password" }
  ).populate("role", "name");

  if (!user) {
    throw new ServiceError(404, { errors: [{ msg: "User not found" }] });
  }

  const details = await UserDetails.findOne({ user: user._id });

  return {
    message: "User role updated successfully",
    user: mergeUserWithDetails(user, details),
  };
}

export async function deleteUser(input) {
  if (input.actorId && String(input.actorId) === String(input.id)) {
    throw new ServiceError(400, { errors: [{ msg: "You cannot delete your own account here" }] });
  }
  const user = await User.findById(input.id);

  if (!user) {
    throw new ServiceError(404, { errors: [{ msg: "User not found" }] });
  }

  // Delete all user's submissions
  const submissions = await Submission.find({ userId: user._id });

  for (const submission of submissions) {
    await deleteSubmissionPreservingHistory(submission._id);
  }

  await UserDetails.findOneAndDelete({ user: user._id });
  await User.findByIdAndDelete(user._id);

  return { message: "User and associated data deleted successfully" };
}

export async function listPermissions() {
  const permissions = await Permission.find().sort({ name: 1 });
  return { permissions };
}

export async function listRoles() {
  const [roles, mappings, userCounts] = await Promise.all([
    Role.find().sort({ name: 1 }),
    RolePermission.find().populate("permission", "name description"),
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
  ]);

  const permissionsByRole = new Map();
  for (const mapping of mappings) {
    if (!mapping.permission) continue;
    const key = mapping.role.toString();
    if (!permissionsByRole.has(key)) permissionsByRole.set(key, []);
    permissionsByRole.get(key).push({
      _id: mapping.permission._id,
      name: mapping.permission.name,
      description: mapping.permission.description,
    });
  }

  const userCountByRole = new Map(
    userCounts.filter((c) => c._id).map((c) => [c._id.toString(), c.count])
  );

  const rolesWithPermissions = roles.map((role) => ({
    _id: role._id,
    name: role.name,
    description: role.description,
    permissions: permissionsByRole.get(role._id.toString()) || [],
    userCount: userCountByRole.get(role._id.toString()) || 0,
  }));

  return { roles: rolesWithPermissions };
}

export async function createRole(input) {
  const { name, description } = input.data;
  if (!name || !name.trim()) {
    throw new ServiceError(400, { errors: [{ msg: "Role name is required" }] });
  }

  const role = await Role.create({ name: name.trim(), description });
  return { role: { ...role.toObject(), permissions: [], userCount: 0 } };
}

export async function updateRolePermissions(input) {
  const { permissionIds } = input.data;
  if (!Array.isArray(permissionIds)) {
    throw new ServiceError(400, { errors: [{ msg: "permissionIds must be an array" }] });
  }

  const role = await Role.findById(input.id);
  if (!role) {
    throw new ServiceError(404, { errors: [{ msg: "Role not found" }] });
  }

  const validPermissions = await Permission.find({ _id: { $in: permissionIds } }).select("_id");
  const validIds = validPermissions.map((p) => p._id);

  await RolePermission.deleteMany({ role: role._id });
  if (validIds.length) {
    await RolePermission.insertMany(
      validIds.map((permissionId) => ({ role: role._id, permission: permissionId })),
      { ordered: false }
    );
  }

  const mappings = await RolePermission.find({ role: role._id }).populate("permission", "name description");

  return {
    role: {
      _id: role._id,
      name: role.name,
      description: role.description,
      permissions: mappings
        .filter((m) => m.permission)
        .map((m) => ({ _id: m.permission._id, name: m.permission.name, description: m.permission.description })),
    },
  };
}

export async function deleteRole(input) {
  const role = await Role.findById(input.id);
  if (!role) {
    throw new ServiceError(404, { errors: [{ msg: "Role not found" }] });
  }

  const usersWithRole = await User.countDocuments({ role: role._id });
  if (usersWithRole > 0) {
    throw new ServiceError(400, {
      errors: [{ msg: `Cannot delete role - ${usersWithRole} user(s) still have it` }],
    });
  }

  await RolePermission.deleteMany({ role: role._id });
  await Role.findByIdAndDelete(role._id);

  return { message: "Role deleted successfully" };
}

export async function listAmendments(input) {
  const { status = 'pending', page = 1, limit = 20 } = input.filters;

  const query = { status: String(status) };
  const { page: pageNo, limit: perPage, skip } = pageParams(page, limit);

  const [amendments, total] = await Promise.all([
    AmendmentRequest.find(query)
      .populate('userId', 'name email')
      .populate('submissionId', 'title status')
      .populate('approvedContentId', 'title currentVersion')
      .populate('reviewedBy', 'name email')
      .sort({ requestedAt: -1 })
      .skip(skip)
      .limit(perPage),
    AmendmentRequest.countDocuments(query)
  ]);

  const amendmentsWithDetails = await attachUserDetails(
    amendments,
    'userId',
    ['avatar', 'country', 'tribe']
  );

  return {
    amendments: amendmentsWithDetails,
    pagination: {
      total,
      page: pageNo,
      pages: Math.ceil(total / perPage),
      limit: perPage
    }
  };
}

export async function getAmendment(input) {
  const amendment = await AmendmentRequest.findById(input.id)
    .populate({
      path: 'userId',
      select: 'name email role',
      populate: { path: 'role', select: 'name' }
    })
    .populate('submissionId')
    .populate('approvedContentId')
    .populate('reviewedBy', 'name email');

  if (!amendment) {
    throw new ServiceError(404, { errors: [{ msg: 'Amendment not found' }] });
  }

  const amendmentWithDetails = await attachUserDetails(
    amendment,
    'userId',
    ['avatar', 'country', 'tribe', 'village']
  );

  // Prepare side-by-side comparison
  const comparison = {
    current: {
      version: `v${amendment.previousVersionNumber}`,
      label: 'Current Approved Version',
      data: amendment.currentApprovedSnapshot
    },
    proposed: {
      version: `v${amendment.versionNumber}`,
      label: 'Proposed Changes',
      data: amendment.proposedChanges
    },
    changes: amendment.changedFields.map(change => ({
      field: change.fieldName,
      type: change.changeType,
      before: change.oldValue,
      after: change.newValue
    })),
    summary: amendment.changesSummary
  };

  return {
    amendment: amendmentWithDetails,
    comparison
  };
}

export async function reviewAmendmentStatus(input) {
  const { approved, reviewNotes } = input.data;

  const amendment = await AmendmentRequest.findById(input.id)
    .populate('userId', 'name email')
    .populate('submissionId')
    .populate('approvedContentId');

  if (!amendment) {
    throw new ServiceError(404, { errors: [{ msg: 'Amendment not found' }] });
  }

  const userEmail = amendment.userId?.email;
  const userName = amendment.userId?.name || 'User';
  const submission = amendment.submissionId;

  if (typeof approved !== 'boolean') throw new ServiceError(400, { errors: [{ msg: 'approved must be a boolean' }] });
  const reviewed = await reviewAmendment(amendment._id, input.userId, approved, reviewNotes);
  Object.assign(amendment, reviewed.toObject());

  if (approved) {
    // Send approval email
    if (userEmail) {
      await sendMail({
        to: userEmail,
        subject: `Amendment Approved - v${amendment.versionNumber}`,
        html: `
          <h2>Amendment Approved! 🎉</h2>
          <p>Dear ${escapeHtml(userName)},</p>
          <p>Your amendment request has been approved and is now live as <strong>Version ${amendment.versionNumber}</strong>.</p>
          <p><strong>Changes:</strong> ${escapeHtml(amendment.changesSummary)}</p>
          ${reviewNotes ? `<p><strong>Admin notes:</strong> ${escapeHtml(reviewNotes)}</p>` : ''}
          <p>Your content is now updated with the new changes.</p>
          <br>
          <p>Best regards,<br>Heritage Repository Team</p>
        `,
        text: `Amendment approved - v${amendment.versionNumber}\n\nChanges: ${amendment.changesSummary}`
      });
    }

    return {
      message: `Amendment approved - Now v${amendment.versionNumber}`,
      amendment,
      newVersion: amendment.versionNumber
    };

  } else {
    // ❌ REJECT AMENDMENT
    console.log(`❌ Rejecting amendment - Staying at v${amendment.previousVersionNumber}`);

    // Rejected proposal media remains available in revision history.

    // Send rejection email
    if (userEmail) {
      await sendMail({
        to: userEmail,
        subject: 'Amendment Rejected',
        html: `
          <h2>Amendment Rejected</h2>
          <p>Dear ${escapeHtml(userName)},</p>
          <p>Unfortunately, your amendment request for <strong>Version ${amendment.versionNumber}</strong> was not approved.</p>
          <p><strong>Your proposed changes:</strong> ${escapeHtml(amendment.changesSummary)}</p>
          ${reviewNotes ? `<p><strong>Reason:</strong> ${escapeHtml(reviewNotes)}</p>` : ''}
          <p>Your content remains at <strong>Version ${amendment.previousVersionNumber}</strong>.</p>
          <p>You can submit a new amendment request with the necessary corrections.</p>
          <br>
          <p>Best regards,<br>Heritage Repository Team</p>
        `,
        text: `Amendment rejected - Staying at v${amendment.previousVersionNumber}\n\nReason: ${reviewNotes}`
      });
    }

    return {
      message: 'Amendment rejected - Original version preserved',
      amendment,
      currentVersion: amendment.previousVersionNumber
    };
  }
}
