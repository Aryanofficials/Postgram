const mongoose = require('mongoose');

const mogBattleSchema = new mongoose.Schema(
  {
    originalPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    originalUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    challengerUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    challengerContent: {
      type: String,
      required: true,
      trim: true,
      maxlength: 280,
    },
    challengerImageUrl: {
      type: String,
      required: true,
    },
    originalVotes: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    challengerVotes: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    originalVotesCount: { type: Number, default: 0 },
    challengerVotesCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['active', 'resolved'],
      default: 'active',
    },
    winner: {
      type: String,
      enum: ['original', 'challenger', 'tie', null],
      default: null,
    },
    winnerUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    auraStolen: { type: Number, default: 0 },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MogBattle', mogBattleSchema);
