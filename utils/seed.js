const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Post = require('../models/Post');
const MogBattle = require('../models/MogBattle');

async function seedDatabaseIfEmpty() {
  const existingPosts = await Post.countDocuments();
  if (existingPosts > 0) {
    return;
  }

  console.log('🌱 Empty database detected — seeding AURA with Gen-Z starter data...');

  const passwordHash = await bcrypt.hash('aura1234', 10);

  const usersData = [
    {
      username: 'kaizen',
      displayName: 'Kaizen 🗿',
      passwordHash,
      bio: 'Final Boss energy only. Archiving fits & farming Aura.',
      auraPoints: 2340,
      badges: ['Mogger 🗿', 'Certified Bars 🎤'],
      isDemo: true,
    },
    {
      username: 'novavibes',
      displayName: 'Nova ✨',
      passwordHash,
      bio: 'Main Character arc in progress. Late night playlist curator.',
      auraPoints: 1180,
      badges: ['Certified Slaps 🎧'],
      isDemo: false,
    },
    {
      username: 'rizzler_dev',
      displayName: 'Zay (Locked In)',
      passwordHash,
      bio: 'Shipping code at 2AM. Do not disturb unless it slaps.',
      auraPoints: 420,
      badges: [],
      isDemo: false,
    },
    {
      username: 'npc_larry',
      displayName: 'Larry',
      passwordHash,
      bio: 'Wait why am I negative aura 😭',
      auraPoints: -35,
      dirtyDeletesCount: 2,
      badges: [],
      isDemo: false,
    },
  ];

  const createdUsers = [];
  for (const u of usersData) {
    let user = await User.findOne({ username: u.username });
    if (!user) {
      user = await User.create(u);
    }
    createdUsers.push(user);
  }

  const [kaizen, nova, zay, larry] = createdUsers;

  // 1. Near-threshold "Spitting Bars" post (at 24 bars — 1 away from Certified Bars 🎤)
  await Post.create({
    author: kaizen._id,
    content:
      'Stop taking advice from people who fold the second the algorithm dips. Consistency is literally a cheat code when everyone else has a 4-second attention span.',
    category: 'hot-take',
    clockedCount: 18,
    deepClockedCount: 6,
    barsCount: 24,
    slapsCount: 7,
    letEmCookCount: 14,
    broIsCookedCount: 2,
    postAuraEarned: 210,
  });

  // 2. Near-threshold "Bussin / Slaps" image post (at 29 slaps — 1 away from Certified Slaps!)
  await Post.create({
    author: nova._id,
    content:
      'Built the cleanest 3AM UK Garage + Synthwave rotation for late night drives. Zero skips, pure dopamine.',
    imageUrl: '/images/slaps-vinyl.svg',
    category: 'music',
    openToMog: true,
    clockedCount: 22,
    deepClockedCount: 9,
    barsCount: 8,
    slapsCount: 29,
    letEmCookCount: 19,
    broIsCookedCount: 1,
    postAuraEarned: 265,
  });

  // 3. Active Mog Battle post (Original vs Challenger)
  const mogOriginalPost = await Post.create({
    author: zay._id,
    content:
      'Thrifted cropped boxy jacket + raw selvedge denim for the gallery opening. Tell me this doesn’t clear.',
    imageUrl: '/images/fit-check-1.svg',
    category: 'fit-check',
    openToMog: true,
    clockedCount: 15,
    deepClockedCount: 4,
    barsCount: 5,
    slapsCount: 16,
    letEmCookCount: 9,
    broIsCookedCount: 3,
    postAuraEarned: 140,
  });

  const mogBattle = await MogBattle.create({
    originalPost: mogOriginalPost._id,
    originalUser: zay._id,
    challengerUser: kaizen._id,
    challengerContent:
      'Respect the denim, but Gore-Tex shell + XT-6s in the rain clears effortlessly 🗿',
    challengerImageUrl: '/images/fit-check-2.svg',
    originalVotesCount: 11,
    challengerVotesCount: 14,
    status: 'active',
  });

  mogOriginalPost.mogBattle = mogBattle._id;
  await mogOriginalPost.save();

  // 4. A post on the verge of being "Cooked" (ratio test)
  await Post.create({
    author: larry._id,
    content:
      'Hot take: AI-generated lo-fi beats are honestly better than real producers and iced matcha tastes like wet grass.',
    category: 'yap',
    clockedCount: 3,
    deepClockedCount: 0,
    barsCount: 1,
    slapsCount: 0,
    letEmCookCount: 2,
    broIsCookedCount: 11,
    postAuraEarned: -45,
  });

  console.log('✅ Seeded 4 Gen-Z users, 4 posts, and 1 active Mog Battle.');
}

module.exports = seedDatabaseIfEmpty;
