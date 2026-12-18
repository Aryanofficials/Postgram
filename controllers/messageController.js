const User = require('../models/User');
const Message = require('../models/Message');

exports.sendMessage = async (req, res) => {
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

    const unreadSenders = await Message.distinct('sender', {
      recipient: recipient._id,
      read: false,
    });

    const io = req.app.get('io');
    const payload = {
      _id: msg._id.toString(),
      senderId: req.user._id.toString(),
      recipientId: recipient._id.toString(),
      senderName: req.user.displayName || req.user.username,
      content: msg.content,
      createdAt: msg.createdAt,
      recipientUnreadSendersCount: unreadSenders.length,
    };
    if (io) {
      io.emit('dm:new', payload);
    }

    return res.status(201).json({ success: true, message: payload });
  } catch (err) {
    console.error('Send DM error:', err);
    return res.status(500).json({ error: 'Failed to send message.' });
  }
};

exports.getUnreadCount = async (req, res) => {
  try {
    const unreadSenders = await Message.distinct('sender', {
      recipient: req.user._id,
      read: false,
    });
    return res.json({ unreadSendersCount: unreadSenders.length });
  } catch (err) {
    console.error('Unread count error:', err);
    return res.status(500).json({ error: 'Failed to fetch unread count.' });
  }
};

exports.markConversationRead = async (req, res) => {
  try {
    const senderId = req.params.userId;
    await Message.updateMany(
      { sender: senderId, recipient: req.user._id, read: false },
      { $set: { read: true } }
    );
    const unreadSenders = await Message.distinct('sender', {
      recipient: req.user._id,
      read: false,
    });
    return res.json({ success: true, unreadSendersCount: unreadSenders.length });
  } catch (err) {
    console.error('Mark read error:', err);
    return res.status(500).json({ error: 'Failed to mark messages as read.' });
  }
};
