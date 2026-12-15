const express = require('express');
const Post = require('../models/Post');
const User = require('../models/User');
const MogBattle = require('../models/MogBattle');
const Message = require('../models/Message');
const { requireAuth } = require('../middleware/auth');
const { upload, getUploadedFileUrl } = require('../middleware/upload');
const { adjustUserAura } = require('../utils/aura');

const router = express.Router();

// Create a new post
router.post('/posts', requireAuth, upload.single('image'), async (req, res) => {
  try {
    const { content, category, openToMog } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Post content cannot be empty.' });
    }

    const imageUrl = getUploadedFileUrl(req.file);
    const post = await Post.create({
      author: req.user._id,
      content: content.trim(),
      category: category || 'yap',
      imageUrl,
      openToMog: openToMog === 'true' || openToMog === 'on' || openToMog === true,
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('feed:newPost', { postId: post._id.toString() });
    }

    if (req.headers.accept && req.headers.accept.includes('application/json')) {
      return res.status(201).json({ success: true, post });
    }
    return res.redirect('/');
  } catch (err) {
    console.error('Create post error:', err);
    return res.status(500).json({ error: 'Failed to create post.' });
  }
});

// Delete own post (with Dirty Delete Penalty if within 10 minutes)
router.delete('/posts/:id', requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You can only delete your own posts.' });
    }

    const ageMs = Date.now() - new Date(post.createdAt).getTime();
    const isDirtyDelete = ageMs <= 10 * 60 * 1000;
    const io = req.app.get('io');

    if (post.mogBattle) {
      await MogBattle.findByIdAndDelete(post.mogBattle);
    }
    await Post.findByIdAndDelete(post._id);

    let updatedUser = null;
    if (isDirtyDelete) {
      const user = await User.findById(req.user._id);
      if (user) {
        user.dirtyDeletesCount += 1;
        await user.save();
      }
      updatedUser = await adjustUserAura({
        userId: req.user._id,
        amount: -15,
        type: 'dirty_delete',
        actorId: req.user._id,
        postId: post._id,
        note: 'Dirty Delete penalty (-15 Aura within 10 mins)',
        io,
      });
    }

    if (io) {
      io.emit('post:deleted', { postId: post._id.toString() });
    }

    return res.json({
      success: true,
      dirtyDelete: isDirtyDelete,
      auraPenalty: isDirtyDelete ? -15 : 0,
      newAuraPoints: updatedUser ? updatedUser.auraPoints : req.user.auraPoints,
    });
  } catch (err) {
    console.error('Delete post error:', err);
    return res.status(500).json({ error: 'Failed to delete post.' });
  }
});

// Clock It 🤌 (tap = +2 Aura, deep hold = +5 Aura)
router.post('/posts/:id/clock', requireAuth, async (req, res) => {
  try {
    const mode = req.body.mode === 'deep' ? 'deep' : 'tap';
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const uid = req.user._id.toString();
    const existingIdx = post.clockedBy.findIndex((e) => e.user.toString() === uid);
    let deltaAura = 0;
    let userClockMode = mode;

    if (existingIdx === -1) {
      // Fresh Clock It
      post.clockedBy.push({ user: req.user._id, mode });
      post.clockedCount += 1;
      if (mode === 'deep') {
        post.deepClockedCount += 1;
        deltaAura = 5;
      } else {
        deltaAura = 2;
      }
    } else {
      const prevMode = post.clockedBy[existingIdx].mode;
      if (prevMode === 'tap' && mode === 'deep') {
        // Upgrade tap -> deep (+3 net)
        post.clockedBy[existingIdx].mode = 'deep';
        post.deepClockedCount += 1;
        deltaAura = 3;
      } else {
        // Toggle off
        post.clockedBy.splice(existingIdx, 1);
        post.clockedCount = Math.max(0, post.clockedCount - 1);
        if (prevMode === 'deep') {
          post.deepClockedCount = Math.max(0, post.deepClockedCount - 1);
          deltaAura = -5;
        } else {
          deltaAura = -2;
        }
        userClockMode = null;
      }
    }

    post.postAuraEarned += deltaAura;
    await post.save();

    const io = req.app.get('io');
    await adjustUserAura({
      userId: post.author,
      amount: deltaAura,
      type: mode === 'deep' ? 'clock_deep' : 'clock_tap',
      actorId: req.user._id,
      postId: post._id,
      note: userClockMode ? `Clocked (${mode})` : 'Un-clocked',
      io,
    });

    const payload = {
      postId: post._id.toString(),
      clockedCount: post.clockedCount,
      deepClockedCount: post.deepClockedCount,
    };
    if (io) io.emit('post:clocked', payload);

    return res.json({ success: true, ...payload, userClockMode, deltaAura });
  } catch (err) {
    console.error('Clock It error:', err);
    return res.status(500).json({ error: 'Clock It failed.' });
  }
});

// Spitting Bars 🎤 (+4 Aura, 25+ = Certified Bars)
router.post('/posts/:id/bars', requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const uid = req.user._id.toString();
    const idx = post.barsBy.findIndex((id) => id.toString() === uid);
    let deltaAura = 0;
    let active = false;

    if (idx === -1) {
      post.barsBy.push(req.user._id);
      post.barsCount += 1;
      deltaAura = 4;
      active = true;
    } else {
      post.barsBy.splice(idx, 1);
      post.barsCount = Math.max(0, post.barsCount - 1);
      deltaAura = -4;
      active = false;
    }

    post.postAuraEarned += deltaAura;
    await post.save();

    const isCertifiedBars = post.barsCount >= 25;
    if (isCertifiedBars) {
      await User.findByIdAndUpdate(post.author, { $addToSet: { badges: 'Certified Bars 🎤' } });
    }

    const io = req.app.get('io');
    await adjustUserAura({
      userId: post.author,
      amount: deltaAura,
      type: 'bars',
      actorId: req.user._id,
      postId: post._id,
      note: active ? 'Spitting Bars 🎤 (+4 Aura)' : 'Removed Bars',
      io,
    });

    const payload = {
      postId: post._id.toString(),
      barsCount: post.barsCount,
      isCertifiedBars,
    };
    if (io) io.emit('post:bars', payload);

    return res.json({ success: true, ...payload, userBars: active, deltaAura });
  } catch (err) {
    console.error('Bars error:', err);
    return res.status(500).json({ error: 'Spitting Bars failed.' });
  }
});

// Bussin' / Slaps 🎧 (+3 Aura, 30+ = Certified Slaps)
router.post('/posts/:id/slaps', requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const uid = req.user._id.toString();
    const idx = post.slapsBy.findIndex((id) => id.toString() === uid);
    let deltaAura = 0;
    let active = false;

    if (idx === -1) {
      post.slapsBy.push(req.user._id);
      post.slapsCount += 1;
      deltaAura = 3;
      active = true;
    } else {
      post.slapsBy.splice(idx, 1);
      post.slapsCount = Math.max(0, post.slapsCount - 1);
      deltaAura = -3;
      active = false;
    }

    post.postAuraEarned += deltaAura;
    await post.save();

    const isCertifiedSlaps = post.slapsCount >= 30;
    if (isCertifiedSlaps) {
      await User.findByIdAndUpdate(post.author, { $addToSet: { badges: 'Certified Slaps 🎧' } });
    }

    const io = req.app.get('io');
    await adjustUserAura({
      userId: post.author,
      amount: deltaAura,
      type: 'slaps',
      actorId: req.user._id,
      postId: post._id,
      note: active ? 'Bussin / Slaps 🎧 (+3 Aura)' : 'Removed Slaps',
      io,
    });

    const payload = {
      postId: post._id.toString(),
      slapsCount: post.slapsCount,
      isCertifiedSlaps,
    };
    if (io) io.emit('post:slaps', payload);

    return res.json({ success: true, ...payload, userSlaps: active, deltaAura });
  } catch (err) {
    console.error('Slaps error:', err);
    return res.status(500).json({ error: 'Slaps failed.' });
  }
});

// Dual-Mode "Cooked" Tug-of-War (Let 'Em Cook +5 Aura vs Bro is Cooked -5 Aura)
router.post('/posts/:id/cook', requireAuth, async (req, res) => {
  try {
    const side = req.body.side === 'cooked' ? 'cooked' : 'cook';
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const uid = req.user._id.toString();
    const idx = post.cookVotes.findIndex((v) => v.user.toString() === uid);
    let deltaAura = 0;
    let userCookSide = side;

    if (idx === -1) {
      post.cookVotes.push({ user: req.user._id, side });
      if (side === 'cook') {
        post.letEmCookCount += 1;
        deltaAura = 5;
      } else {
        post.broIsCookedCount += 1;
        deltaAura = -5;
      }
    } else {
      const prevSide = post.cookVotes[idx].side;
      if (prevSide === side) {
        // Toggle off
        post.cookVotes.splice(idx, 1);
        if (side === 'cook') {
          post.letEmCookCount = Math.max(0, post.letEmCookCount - 1);
          deltaAura = -5;
        } else {
          post.broIsCookedCount = Math.max(0, post.broIsCookedCount - 1);
          deltaAura = 5;
        }
        userCookSide = null;
      } else {
        // Switch side
        post.cookVotes[idx].side = side;
        if (side === 'cook') {
          post.broIsCookedCount = Math.max(0, post.broIsCookedCount - 1);
          post.letEmCookCount += 1;
          deltaAura = 10;
        } else {
          post.letEmCookCount = Math.max(0, post.letEmCookCount - 1);
          post.broIsCookedCount += 1;
          deltaAura = -10;
        }
      }
    }

    post.postAuraEarned += deltaAura;
    await post.save();

    const total = post.letEmCookCount + post.broIsCookedCount;
    const cookPct = total > 0 ? Math.round((post.letEmCookCount / total) * 100) : 50;
    const cookedPct = total > 0 ? 100 - cookPct : 50;
    const isAbsolutelyCooked = total >= 10 && cookedPct >= 70;

    const io = req.app.get('io');
    await adjustUserAura({
      userId: post.author,
      amount: deltaAura,
      type: side === 'cook' ? 'let_em_cook' : 'bro_is_cooked',
      actorId: req.user._id,
      postId: post._id,
      note: userCookSide ? `Cook meter: ${side}` : 'Cook vote removed',
      io,
    });

    const payload = {
      postId: post._id.toString(),
      letEmCookCount: post.letEmCookCount,
      broIsCookedCount: post.broIsCookedCount,
      totalCookVotes: total,
      cookPct,
      cookedPct,
      isAbsolutelyCooked,
    };
    if (io) io.emit('post:cookUpdated', payload);

    return res.json({ success: true, ...payload, userCookSide, deltaAura });
  } catch (err) {
    console.error('Cook meter error:', err);
    return res.status(500).json({ error: 'Cook meter vote failed.' });
  }
});

// Mog This Post 🗿 (create a head-to-head Mog Battle)
router.post('/posts/:id/mog', requireAuth, upload.single('challengerImage'), async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    if (!post.openToMog) {
      return res.status(400).json({ error: 'This post is not open to Mog Battles.' });
    }
    if (post.mogBattle) {
      return res.status(400).json({ error: 'This post already has an active Mog Battle.' });
    }
    if (post.author.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot Mog your own post!' });
    }

    const challengerImageUrl = getUploadedFileUrl(req.file);
    if (!challengerImageUrl) {
      return res.status(400).json({ error: 'Upload a counter-image to Mog this post.' });
    }

    const challengerContent = (req.body.challengerContent || '').trim() || 'Respectfully, I clear 🗿';

    const mog = await MogBattle.create({
      originalPost: post._id,
      originalUser: post.author,
      challengerUser: req.user._id,
      challengerContent,
      challengerImageUrl,
    });

    post.mogBattle = mog._id;
    await post.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('mog:created', { postId: post._id.toString(), mogId: mog._id.toString() });
    }

    return res.status(201).json({ success: true, mog });
  } catch (err) {
    console.error('Mog creation error:', err);
    return res.status(500).json({ error: 'Failed to launch Mog Battle.' });
  }
});

// Vote in a Mog Battle
router.post('/mog/:id/vote', requireAuth, async (req, res) => {
  try {
    const side = req.body.side === 'challenger' ? 'challenger' : 'original';
    const mog = await MogBattle.findById(req.params.id);
    if (!mog) return res.status(404).json({ error: 'Mog Battle not found.' });
    if (mog.status === 'resolved') {
      return res.status(400).json({ error: 'This Mog Battle has already ended.' });
    }

    const uid = req.user._id.toString();
    const inOrig = mog.originalVotes.findIndex((id) => id.toString() === uid);
    const inChal = mog.challengerVotes.findIndex((id) => id.toString() === uid);
    let userMogVote = side;

    if (side === 'original') {
      if (inChal !== -1) {
        mog.challengerVotes.splice(inChal, 1);
        mog.challengerVotesCount = Math.max(0, mog.challengerVotesCount - 1);
      }
      if (inOrig !== -1) {
        mog.originalVotes.splice(inOrig, 1);
        mog.originalVotesCount = Math.max(0, mog.originalVotesCount - 1);
        userMogVote = null;
      } else {
        mog.originalVotes.push(req.user._id);
        mog.originalVotesCount += 1;
      }
    } else {
      if (inOrig !== -1) {
        mog.originalVotes.splice(inOrig, 1);
        mog.originalVotesCount = Math.max(0, mog.originalVotesCount - 1);
      }
      if (inChal !== -1) {
        mog.challengerVotes.splice(inChal, 1);
        mog.challengerVotesCount = Math.max(0, mog.challengerVotesCount - 1);
        userMogVote = null;
      } else {
        mog.challengerVotes.push(req.user._id);
        mog.challengerVotesCount += 1;
      }
    }

    await mog.save();

    const total = mog.originalVotesCount + mog.challengerVotesCount;
    const origPct = total > 0 ? Math.round((mog.originalVotesCount / total) * 100) : 50;
    const chalPct = total > 0 ? 100 - origPct : 50;

    const io = req.app.get('io');
    const payload = {
      mogId: mog._id.toString(),
      originalVotesCount: mog.originalVotesCount,
      challengerVotesCount: mog.challengerVotesCount,
      totalMogVotes: total,
      origPct,
      chalPct,
    };
    if (io) io.emit('mog:voted', payload);

    return res.json({ success: true, ...payload, userMogVote });
  } catch (err) {
    console.error('Mog vote error:', err);
    return res.status(500).json({ error: 'Mog vote failed.' });
  }
});

// Resolve Mog Battle ("Simulate 24h End")
router.post('/mog/:id/resolve', requireAuth, async (req, res) => {
  try {
    const mog = await MogBattle.findById(req.params.id);
    if (!mog) return res.status(404).json({ error: 'Mog Battle not found.' });
    if (mog.status === 'resolved') {
      return res.json({ success: true, mog, alreadyResolved: true });
    }

    const post = await Post.findById(mog.originalPost);
    const io = req.app.get('io');

    let winner = 'tie';
    let winnerUserId = null;
    let loserUserId = null;
    let auraStolen = 0;

    if (mog.originalVotesCount > mog.challengerVotesCount) {
      winner = 'original';
      winnerUserId = mog.originalUser;
      loserUserId = mog.challengerUser;
    } else if (mog.challengerVotesCount > mog.originalVotesCount) {
      winner = 'challenger';
      winnerUserId = mog.challengerUser;
      loserUserId = mog.originalUser;
    }

    if (winner !== 'tie' && winnerUserId && loserUserId) {
      const basePostAura = post ? Math.max(50, post.postAuraEarned) : 100;
      auraStolen = Math.max(5, Math.round(basePostAura * 0.1));

      await adjustUserAura({
        userId: winnerUserId,
        amount: auraStolen,
        type: 'mog_steal',
        actorId: req.user._id,
        mogBattleId: mog._id,
        postId: mog.originalPost,
        note: `Won Mog Battle (+${auraStolen} stolen Aura)`,
        io,
      });

      await adjustUserAura({
        userId: loserUserId,
        amount: -auraStolen,
        type: 'mog_loss',
        actorId: req.user._id,
        mogBattleId: mog._id,
        postId: mog.originalPost,
        note: `Got Mogged (-${auraStolen} Aura stolen)`,
        io,
      });

      await User.findByIdAndUpdate(winnerUserId, { $addToSet: { badges: 'Mogger 🗿' } });
    }

    mog.status = 'resolved';
    mog.winner = winner;
    mog.winnerUser = winnerUserId;
    mog.auraStolen = auraStolen;
    mog.resolvedAt = new Date();
    await mog.save();

    const populated = await MogBattle.findById(mog._id)
      .populate('winnerUser', 'username displayName')
      .lean();

    const payload = {
      mogId: mog._id.toString(),
      status: 'resolved',
      winner,
      winnerName: populated.winnerUser ? populated.winnerUser.displayName : 'Tie',
      winnerUsername: populated.winnerUser ? populated.winnerUser.username : null,
      auraStolen,
    };
    if (io) io.emit('mog:resolved', payload);

    return res.json({ success: true, ...payload });
  } catch (err) {
    console.error('Mog resolve error:', err);
    return res.status(500).json({ error: 'Failed to resolve Mog Battle.' });
  }
});

// Follow / Unfollow a user
router.post('/users/:id/follow', requireAuth, async (req, res) => {
  try {
    const targetId = req.params.id;
    if (targetId === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const [currentUser, targetUser] = await Promise.all([
      User.findById(req.user._id),
      User.findById(targetId),
    ]);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const alreadyFollowing = currentUser.following.some((id) => id.toString() === targetId);
    let isFollowing = false;

    if (alreadyFollowing) {
      currentUser.following = currentUser.following.filter((id) => id.toString() !== targetId);
      targetUser.followers = targetUser.followers.filter((id) => id.toString() !== currentUser._id.toString());
      isFollowing = false;
    } else {
      currentUser.following.push(targetUser._id);
      targetUser.followers.push(currentUser._id);
      isFollowing = true;
    }

    await Promise.all([currentUser.save(), targetUser.save()]);

    return res.json({
      success: true,
      isFollowing,
      targetUserId: targetUser._id.toString(),
      followersCount: targetUser.followers.length,
      followingCount: currentUser.following.length,
    });
  } catch (err) {
    console.error('Follow toggle error:', err);
    return res.status(500).json({ error: 'Failed to update follow status.' });
  }
});

// Send a Direct Message
router.post('/messages/:userId', requireAuth, async (req, res) => {
  try {
    const recipientId = req.params.userId;
    const content = (req.body.content || '').trim();
    if (!content) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const recipient = await User.findById(recipientId).select('username displayName');
    if (!recipient) {
      return res.status(404).json({ error: 'Recipient not found.' });
    }

    const msg = await Message.create({
      sender: req.user._id,
      recipient: recipient._id,
      content,
    });

    const io = req.app.get('io');
    const payload = {
      _id: msg._id.toString(),
      senderId: req.user._id.toString(),
      recipientId: recipient._id.toString(),
      senderName: req.user.displayName || req.user.username,
      content: msg.content,
      createdAt: msg.createdAt,
    };
    if (io) {
      io.emit('dm:new', payload);
    }

    return res.status(201).json({ success: true, message: payload });
  } catch (err) {
    console.error('Send DM error:', err);
    return res.status(500).json({ error: 'Failed to send message.' });
  }
});

// Update own profile picture (avatar), displayName, and caption (bio)
router.post('/profile', requireAuth, upload.single('avatar'), async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    if (typeof req.body.displayName === 'string' && req.body.displayName.trim()) {
      user.displayName = req.body.displayName.trim().slice(0, 40);
    }
    if (typeof req.body.bio === 'string') {
      user.bio = req.body.bio.trim().slice(0, 160);
    }
    if (req.file) {
      user.avatar = getUploadedFileUrl(req.file);
    }

    await user.save();

    if (req.headers.accept && req.headers.accept.includes('application/json')) {
      return res.json({
        success: true,
        user: {
          username: user.username,
          displayName: user.displayName,
          bio: user.bio,
          avatar: user.avatar,
        },
      });
    }
    return res.redirect(`/profile/${user.username}`);
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

module.exports = router;
