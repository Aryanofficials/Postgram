const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    post: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment',
      default: null,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    reactions: {
      fire: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
      skull: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
      heart: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
      hundred: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Comment', commentSchema);
