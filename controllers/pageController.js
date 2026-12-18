const Post = require('../models/Post');
const User = require('../models/User');
const Message = require('../models/Message');
const Comment = require('../models/Comment');
const AuraTransaction = require('../models/AuraTransaction');
const { getLeaderboard } = require('../utils/aura');

function enrichPostForView(post, currentUser, commentsByPost = {}) {
  const uid = currentUser ? currentUser._id.toString() : null;
  const followingIds =
    currentUser && Array.isArray(currentUser.following)
      ? currentUser.following.map((id) => id.toString())
      : [];

  const totalCookVotes = post.letEmCookCount + post.broIsCookedCount;
  const cookPct = totalCookVotes > 0 ? Math.round((post.letEmCookCount / totalCookVotes) * 100) : 50;
  const cookedPct = totalCookVotes > 0 ? 100 - cookPct : 50;
  const isAbsolutelyCooked = totalCookVotes >= 10 && cookedPct >= 70;

  let userClockMode = null;
  if (uid && Array.isArray(post.clockedBy)) {
    const entry = post.clockedBy.find((e) => e.user.toString() === uid);
    if (entry) userClockMode = entry.mode;
  }

  let userCookSide = null;
  if (uid && Array.isArray(post.cookVotes)) {
    const entry = post.cookVotes.find((e) => e.user.toString() === uid);
    if (entry) userCookSide = entry.side;
  }

  const userBars = uid && Array.isArray(post.barsBy) ? post.barsBy.some((id) => id.toString() === uid) : false;
  const userSlaps = uid && Array.isArray(post.slapsBy) ? post.slapsBy.some((id) => id.toString() === uid) : false;

  let mogData = null;
  if (post.mogBattle) {
    const mb = post.mogBattle;
    const totalMogVotes = mb.originalVotesCount + mb.challengerVotesCount;
    const origPct = totalMogVotes > 0 ? Math.round((mb.originalVotesCount / totalMogVotes) * 100) : 50;
    const chalPct = totalMogVotes > 0 ? 100 - origPct : 50;

    let userMogVote = null;
    if (uid) {
      if (mb.originalVotes.some((id) => id.toString() === uid)) userMogVote = 'original';
      else if (mb.challengerVotes.some((id) => id.toString() === uid)) userMogVote = 'challenger';
    }

    mogData = {
      ...mb,
      totalMogVotes,
      origPct,
      chalPct,
      userMogVote,
    };
  }

  const isWithinDirtyDeleteWindow = Date.now() - new Date(post.createdAt).getTime() <= 10 * 60 * 1000;
  const isFollowingAuthor = post.author && followingIds.includes(post.author._id.toString());
  const comments = commentsByPost[post._id.toString()] || [];

  return {
    ...post,
    totalCookVotes,
    cookPct,
    cookedPct,
    isAbsolutelyCooked,
    isCertifiedBars: post.barsCount >= 25,
    isCertifiedSlaps: post.slapsCount >= 30,
    userClockMode,
    userCookSide,
    userBars,
    userSlaps,
    mogBattle: mogData,
    isWithinDirtyDeleteWindow,
    isFollowingAuthor,
    comments,
  };
}

async function fetchCommentsMap(postIds) {
  if (!postIds.length) return {};
  const allComments = await Comment.find({ post: { $in: postIds } })
    .sort({ createdAt: 1 })
    .populate('author', 'username displayName avatar')
    .lean();

  const map = {};
  for (const c of allComments) {
    const pid = c.post.toString();
    if (!map[pid]) map[pid] = [];
    map[pid].push(c);
  }
  return map;
}

exports.getFeed = async (req, res) => {
  try {
    const filter = req.query.filter || 'all';
    const query = {};
    if (filter === 'mog') query.mogBattle = { $ne: null };
    if (filter === 'bars') query.barsCount = { $gte: 25 };
    if (filter === 'slaps') query.slapsCount = { $gte: 30 };

    let posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .populate('author', 'username displayName avatar auraPoints auraTier badges dirtyDeletesCount')
      .populate({
        path: 'mogBattle',
        populate: [
          { path: 'originalUser', select: 'username displayName auraPoints auraTier badges' },
          { path: 'challengerUser', select: 'username displayName auraPoints auraTier badges' },
          { path: 'winnerUser', select: 'username displayName' },
        ],
      })
      .lean();

    const commentsMap = await fetchCommentsMap(posts.map((p) => p._id));
    posts = posts.map((p) => enrichPostForView(p, req.user || null, commentsMap));

    if (filter === 'cooked') {
      posts = posts.filter((p) => p.isAbsolutelyCooked || p.broIsCookedCount > p.letEmCookCount);
    }

    const leaderboard = await getLeaderboard(5);

    res.render('index', {
      title: 'AURA — Feed',
      posts,
      leaderboard,
      activeFilter: filter,
      activeNav: 'feed',
    });
  } catch (err) {
    console.error('Feed render error:', err);
    res.status(500).send('Failed to load AURA feed.');
  }
};

exports.getLeaderboard = async (_req, res) => {
  try {
    const leaderboard = await getLeaderboard(25);
    res.render('leaderboard', {
      title: 'Aura Leaderboard — AURA',
      leaderboard,
      activeNav: 'leaderboard',
    });
  } catch (err) {
    console.error('Leaderboard error:', err);
    res.status(500).send('Failed to load leaderboard.');
  }
};

exports.getProfile = async (req, res) => {
  try {
    const cleanUsername = req.params.username.toLowerCase().replace(/^@/, '');
    const profileUser = await User.findOne({ username: cleanUsername }).select('-passwordHash').lean();

    if (!profileUser) {
      return res.status(404).render('error', {
        title: 'User Not Found — AURA',
        message: `@${cleanUsername} doesn’t exist on AURA.`,
      });
    }

    const rawPosts = await Post.find({ author: profileUser._id })
      .sort({ createdAt: -1 })
      .populate('author', 'username displayName avatar auraPoints auraTier badges dirtyDeletesCount')
      .populate({
        path: 'mogBattle',
        populate: [
          { path: 'originalUser', select: 'username displayName auraPoints auraTier badges' },
          { path: 'challengerUser', select: 'username displayName auraPoints auraTier badges' },
          { path: 'winnerUser', select: 'username displayName' },
        ],
      })
      .lean();

    const commentsMap = await fetchCommentsMap(rawPosts.map((p) => p._id));
    const posts = rawPosts.map((p) => enrichPostForView(p, req.user || null, commentsMap));

    const isFollowing = Boolean(
      req.user &&
        Array.isArray(req.user.following) &&
        req.user.following.some((id) => id.toString() === profileUser._id.toString())
    );
    const followersCount = Array.isArray(profileUser.followers) ? profileUser.followers.length : 0;
    const followingCount = Array.isArray(profileUser.following) ? profileUser.following.length : 0;

    const transactions = await AuraTransaction.find({ user: profileUser._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const leaderboard = await getLeaderboard(5);

    res.render('profile', {
      title: `${profileUser.displayName || profileUser.username} (@${profileUser.username}) — AURA`,
      profileUser,
      posts,
      transactions,
      leaderboard,
      isFollowing,
      followersCount,
      followingCount,
      activeNav: 'profile',
    });
  } catch (err) {
    console.error('Profile error:', err);
    res.status(500).send('Failed to load profile.');
  }
};

exports.getMessages = async (req, res) => {
  try {
    const allUsers = await User.find({
      _id: { $ne: req.user._id },
      username: { $exists: true, $ne: null },
    })
      .select('username displayName avatar auraPoints auraTier')
      .sort({ auraPoints: -1 })
      .lean();

    let activePeer = null;
    if (req.params.username) {
      const target = req.params.username.toLowerCase().replace(/^@/, '');
      activePeer = allUsers.find((u) => u.username === target) || null;
    }
    if (!activePeer && allUsers.length > 0) {
      activePeer = allUsers[0];
    }

    let chatMessages = [];
    if (activePeer) {
      // Mark messages from activePeer to currentUser as read
      await Message.updateMany(
        { sender: activePeer._id, recipient: req.user._id, read: false },
        { $set: { read: true } }
      );

      chatMessages = await Message.find({
        $or: [
          { sender: req.user._id, recipient: activePeer._id },
          { sender: activePeer._id, recipient: req.user._id },
        ],
      })
        .sort({ createdAt: 1 })
        .limit(100)
        .lean();
    }

    // Recompute unread senders after marking activePeer as read
    const unreadSenders = await Message.distinct('sender', {
      recipient: req.user._id,
      read: false,
    });
    const unreadSenderSet = new Set(unreadSenders.map((id) => id.toString()));
    res.locals.unreadSendersCount = unreadSenderSet.size;

    const peersWithUnread = allUsers.map((u) => ({
      ...u,
      hasUnread: unreadSenderSet.has(u._id.toString()),
    }));

    const leaderboard = await getLeaderboard(5);

    res.render('messages', {
      title: 'Messages — AURA',
      peers: peersWithUnread,
      activePeer,
      chatMessages,
      leaderboard,
      activeNav: 'messages',
    });
  } catch (err) {
    console.error('Messages page error:', err);
    res.status(500).send('Failed to load messages.');
  }
};
