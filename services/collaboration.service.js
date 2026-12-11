import Collaboration from '../models/Collaboration.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import ServiceError from "../utils/ServiceError.js";

export async function listContributors(input) {
  const category = String(input.filters.category || '').toLowerCase().trim();
  if (!category) throw new ServiceError(400, { errors: [{ msg: 'category is required' }] });

  const pipeline = [
    { $match: { status: 'approved', category: { $exists: true, $ne: null } } },
    { $addFields: { lc: { $toLower: '$category' } } },
    { $match: { lc: category } },
    { $group: { _id: '$userId', count: { $sum: 1 } } },
    { $match: { _id: { $ne: null } } },
    { $limit: 100 },
  ];
  const grouped = await Submission.aggregate(pipeline);
  const userIds = grouped.map(g => g._id);

  const users = await User.find({ _id: { $in: userIds } }).select('name');
  const usersMap = new Map(users.map(u => [String(u._id), u]));

  const results = userIds
    .map(id => {
      const u = usersMap.get(String(id));
      if (!u) return null;
      return { id: String(id), name: u.name, category };
    })
    .filter(Boolean);

  return results;
}

export async function createRequest(input) {
  const { recipientId, category } = input.data;
  if (String(recipientId) === String(input.userId)) {
    throw new ServiceError(400, { errors: [{ msg: 'Cannot collaborate with yourself' }] });
  }

  // Upsert to avoid duplicates per user pair
  const doc = await Collaboration.findOneAndUpdate(
    { requesterId: input.userId, recipientId },
    { $setOnInsert: { requesterId: input.userId, recipientId, category, status: 'pending' }, $set: { category } },
    { new: true, upsert: true }
  );
  return doc;
}

export async function listRequests(input) {
  const myId = input.userId;
  const items = await Collaboration.find({ $or: [{ requesterId: myId }, { recipientId: myId }] })
    .sort({ createdAt: -1 })
    .lean();

  // Attach minimal user info
  const ids = Array.from(new Set(items.flatMap(i => [String(i.requesterId), String(i.recipientId)])));
  const users = await User.find({ _id: { $in: ids } }).select('name');
  const umap = new Map(users.map(u => [String(u._id), u.name]));
  const withUsers = items.map(i => ({
    ...i,
    id: String(i._id),
    requesterName: umap.get(String(i.requesterId)) || 'Unknown',
    recipientName: umap.get(String(i.recipientId)) || 'Unknown',
  }));

  return withUsers;
}

export async function respondToRequest(input) {
  const id = input.id;
  const item = await Collaboration.findById(id);
  if (!item) throw new ServiceError(404, { errors: [{ msg: 'Not found' }] });
  if (String(item.recipientId) !== String(input.userId)) {
    throw new ServiceError(403, { errors: [{ msg: 'Only the recipient can respond' }] });
  }
  item.status = input.data.action === 'accept' ? 'accepted' : 'rejected';
  await item.save();
  return item;
}

export async function canChat(input) {
  const other = input.otherUserId;
  const my = input.userId;
  const exists = await Collaboration.exists({
    status: 'accepted',
    $or: [
      { requesterId: my, recipientId: other },
      { requesterId: other, recipientId: my },
    ],
  });
  return { allowed: Boolean(exists) };
}
