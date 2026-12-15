const mongoose = require('mongoose');

const clockedEntrySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    mode: { type: String, enum: ['tap', 'deep'], required: true },
  },
  { _id: false }
);

const cookVoteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    side: { type: String, enum: ['cook', 'cooked'], required: true },
  },
  { _id: false }
);

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    imageUrl: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      enum: ['yap', 'fit-check', 'music', 'setup', 'hot-take'],
      default: 'yap',
    },
    openToMog: {
      type: Boolean,
      default: false,
    },
    mogBattle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MogBattle',
      default: null,
    },
    // Clock It 🤌
    clockedCount: { type: Number, default: 0 },
    deepClockedCount: { type: Number, default: 0 },
    clockedBy: { type: [clockedEntrySchema], default: [] },

    // Spitting Bars 🎤 (+4 Aura, 25+ = Certified Bars)
    barsCount: { type: Number, default: 0 },
    barsBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },

    // Bussin' / Slaps 🎧 (+3 Aura, 30+ = Certified Slaps)
    slapsCount: { type: Number, default: 0 },
    slapsBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },

    // Dual-Mode Cooked Tug-of-War
    letEmCookCount: { type: Number, default: 0 },
    broIsCookedCount: { type: Number, default: 0 },
    cookVotes: { type: [cookVoteSchema], default: [] },

    // Net Aura earned by this post (used for Mog Battle 10% steal)
    postAuraEarned: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Post', postSchema);
