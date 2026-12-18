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
  const commentData = commentsByPost[post._id.toString()] || { total: 0, tree: [] };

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
    comments: commentData.tree,
    commentsCount: commentData.total,
  };
}

function formatComment(c, currentUserId) {
  const rx = c.reactions || {};
  const fire = Array.isArray(rx.fire) ? rx.fire : [];
  const skull = Array.isArray(rx.skull) ? rx.skull : [];
  const heart = Array.isArray(rx.heart) ? rx.heart : [];
  const hundred = Array.isArray(rx.hundred) ? rx.hundred : [];

  return {
    ...c,
    reactionCounts: {
      fire: fire.length,
      skull: skull.length,
      heart: heart.length,
      hundred: hundred.length,
    },
    userReactions: {
      fire: currentUserId ? fire.some((id) => id.toString() === currentUserId) : false,
      skull: currentUserId ? skull.some((id) => id.toString() === currentUserId) : false,
      heart: currentUserId ? heart.some((id) => id.toString() === currentUserId) : false,
      hundred: currentUserId ? hundred.some((id) => id.toString() === currentUserId) : false,
    },
    replies: [],
  };
}

async function fetchCommentsMap(postIds, currentUserId = null) {
  if (!postIds.length) return {};
  const allComments = await Comment.find({ post: { $in: postIds } })
    .sort({ createdAt: 1 })
    .populate('author', 'username displayName avatar')
    .lean();

  const map = {};
  const byId = {};

  for (const raw of allComments) {
    const pid = raw.post.toString();
    if (!map[pid]) map[pid] = { total: 0, tree: [] };
    map[pid].total += 1;
    const formatted = formatComment(raw, currentUserId);
    byId[raw._id.toString()] = formatted;
  }

  for (const raw of allComments) {
    const pid = raw.post.toString();
    const item = byId[raw._id.toString()];
    if (raw.parentComment && byId[raw.parentComment.toString()]) {
      byId[raw.parentComment.toString()].replies.push(item);
    } else {
      map[pid].tree.push(item);
    }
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

    const uid = req.user ? req.user._id.toString() : null;
    const commentsMap = await fetchCommentsMap(posts.map((p) => p._id), uid);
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

    const uid = req.user ? req.user._id.toString() : null;
    const commentsMap = await fetchCommentsMap(rawPosts.map((p) => p._id), uid);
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

exports.getPost = async (req, res) => {
  try {
    const rawPost = await Post.findById(req.params.id)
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

    if (!rawPost) {
      return res.status(404).render('error', {
        title: 'Post Not Found — Postgram',
        message: 'This post does not exist or was deleted.',
      });
    }

    const uid = req.user ? req.user._id.toString() : null;
    const commentsMap = await fetchCommentsMap([rawPost._id], uid);
    const post = enrichPostForView(rawPost, req.user || null, commentsMap);
    const leaderboard = await getLeaderboard(5);

    res.render('post', {
      title: `${post.author ? post.author.displayName || post.author.username : 'Post'} on Postgram`,
      post,
      leaderboard,
      activeNav: 'feed',
    });
  } catch (err) {
    console.error('Single post error:', err);
    return res.status(404).render('error', {
      title: 'Post Not Found — Postgram',
      message: 'Could not load this post.',
    });
  }
};

exports.getAbout = async (_req, res) => {
  try {
    const leaderboard = await getLeaderboard(5);
    res.render('about', {
      title: 'About — Postgram (AURA)',
      leaderboard,
      activeNav: 'about',
    });
  } catch (err) {
    console.error('About page error:', err);
    res.status(500).send('Failed to load About page.');
  }
};

exports.getContact = async (_req, res) => {
  try {
    const leaderboard = await getLeaderboard(5);
    res.render('contact', {
      title: 'Contact — Postgram (AURA)',
      leaderboard,
      activeNav: 'contact',
      sent: false,
    });
  } catch (err) {
    console.error('Contact page error:', err);
    res.status(500).send('Failed to load Contact page.');
  }
};

exports.postContact = async (req, res) => {
  try {
    const leaderboard = await getLeaderboard(5);
    res.render('contact', {
      title: 'Contact — Postgram (AURA)',
      leaderboard,
      activeNav: 'contact',
      sent: true,
    });
  } catch (err) {
    console.error('Contact submit error:', err);
    res.status(500).send('Failed to submit message.');
  }
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

exports.getSitemap = async (req, res) => {
  try {
    const baseUrl = (process.env.SITE_URL || `${req.protocol}://${req.get('host') || 'postgram-bn7q.onrender.com'}`).replace(/\/$/, '');
    const [users, posts] = await Promise.all([
      User.find({ username: { $exists: true, $ne: null } }).select('username updatedAt').lean(),
      Post.find({}).select('_id updatedAt').sort({ createdAt: -1 }).lean(),
    ]);

    const staticUrls = [
      { loc: `${baseUrl}/`, changefreq: 'always', priority: '1.0' },
      { loc: `${baseUrl}/leaderboard`, changefreq: 'hourly', priority: '0.8' },
      { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/contact`, changefreq: 'monthly', priority: '0.6' },
    ];

    const userUrls = users.map((u) => ({
      loc: `${baseUrl}/profile/${encodeURIComponent(u.username)}`,
      lastmod: u.updatedAt ? new Date(u.updatedAt).toISOString() : undefined,
      changefreq: 'daily',
      priority: '0.7',
    }));

    const postUrls = posts.map((p) => ({
      loc: `${baseUrl}/posts/${p._id.toString()}`,
      lastmod: p.updatedAt ? new Date(p.updatedAt).toISOString() : undefined,
      changefreq: 'daily',
      priority: '0.7',
    }));

    const allUrls = [...staticUrls, ...userUrls, ...postUrls];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${allUrls
      .map((u) => {
        const lastmodTag = u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : '';
        return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`;
      })
      .join('\n')}\n</urlset>`;

    res.header('Content-Type', 'application/xml');
    return res.send(xml);
  } catch (err) {
    console.error('Sitemap error:', err);
    return res.status(500).send('Failed to generate sitemap.');
  }
};
