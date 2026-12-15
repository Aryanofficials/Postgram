const User = require('../models/User');
const AuraTransaction = require('../models/AuraTransaction');

async function getLeaderboard(limit = 5) {
  return User.find({ username: { $exists: true, $ne: null } })
    .sort({ auraPoints: -1, createdAt: 1 })
    .limit(limit)
    .select('username displayName avatar auraPoints auraTier dirtyDeletesCount badges')
    .lean();
}

async function adjustUserAura({
  userId,
  amount,
  type,
  actorId = null,
  postId = null,
  mogBattleId = null,
  note = '',
  io = null,
}) {
  if (!userId || amount === 0) {
    return User.findById(userId).select('-passwordHash');
  }

  const user = await User.findById(userId);
  if (!user) return null;

  user.auraPoints += amount;
  await user.save(); // pre-save hook recalculates auraTier

  await AuraTransaction.create({
    user: user._id,
    actor: actorId,
    post: postId,
    mogBattle: mogBattleId,
    amount,
    type,
    note,
  });

  if (io) {
    io.emit('aura:userUpdated', {
      userId: user._id.toString(),
      username: user.username,
      auraPoints: user.auraPoints,
      auraTier: user.auraTier,
      delta: amount,
    });
    const leaderboard = await getLeaderboard(5);
    io.emit('leaderboard:update', leaderboard);
  }

  return user;
}

module.exports = {
  adjustUserAura,
  getLeaderboard,
};
