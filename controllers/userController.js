const User = require('../models/User');
const { getUploadedFileUrl } = require('../middleware/upload');

exports.toggleFollow = async (req, res) => {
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
};

exports.updateProfile = async (req, res) => {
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
};
