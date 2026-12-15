const mongoose = require('mongoose');

function computeAuraTier(points) {
  if (points < 0) return 'Cooked NPC 💀';
  if (points < 500) return 'Side Character';
  if (points < 2000) return 'Main Character ✨';
  return 'Final Boss 🗿';
}

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 2,
      maxlength: 24,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    avatar: {
      type: String,
      default: '',
    },
    bio: {
      type: String,
      default: 'Just farming Aura on AURA.',
      maxlength: 160,
    },
    auraPoints: {
      type: Number,
      default: 100,
    },
    auraTier: {
      type: String,
      default: 'Side Character',
    },
    dirtyDeletesCount: {
      type: Number,
      default: 0,
    },
    followers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    following: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    badges: {
      type: [String],
      default: [],
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

userSchema.pre('save', function (next) {
  this.auraTier = computeAuraTier(this.auraPoints);
  next();
});

userSchema.statics.computeAuraTier = computeAuraTier;

module.exports = mongoose.model('User', userSchema);
