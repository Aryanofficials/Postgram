const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Post = require('../models/Post');
const MogBattle = require('../models/MogBattle');
const Comment = require('../models/Comment');

async function seedDatabaseIfEmpty() {
  // Remove Kaizen & Nova's posts (and any MogBattles/Comments attached to them)
  const hiddenAuthors = await User.find({ username: { $in: ['kaizen', 'novavibes'] } }).select('_id');
  if (hiddenAuthors.length > 0) {
    const hiddenIds = hiddenAuthors.map((u) => u._id);
    const postsToRemove = await Post.find({ author: { $in: hiddenIds } }).select('_id mogBattle');
    if (postsToRemove.length > 0) {
      const postIds = postsToRemove.map((p) => p._id);
      const mogIds = postsToRemove.map((p) => p.mogBattle).filter(Boolean);
      await Comment.deleteMany({ post: { $in: postIds } });
      if (mogIds.length > 0) await MogBattle.deleteMany({ _id: { $in: mogIds } });
      await Post.deleteMany({ _id: { $in: postIds } });
    }
  }

  // Migrate any legacy .svg seeded post images to real .jpg photos
  const legacyPosts = await Post.find({ imageUrl: /^\/images\/posts\/post-\d+\.svg$/ }).select('_id imageUrl');
  for (const lp of legacyPosts) {
    lp.imageUrl = lp.imageUrl.replace(/\.svg$/, '.jpg');
    await lp.save();
  }

  // Deduplicate posts with identical content or multiple seeded posts from the same account
  const allPosts = await Post.find({}).sort({ createdAt: -1 }).select('_id author content mogBattle');
  const seenContent = new Set();
  const seenAuthors = new Set();
  const dupPostIds = [];
  const dupMogIds = [];

  for (const p of allPosts) {
    const normContent = (p.content || '').trim().toLowerCase();
    const authorKey = p.author ? p.author.toString() : '';
    if (seenContent.has(normContent) || (authorKey && seenAuthors.has(authorKey))) {
      dupPostIds.push(p._id);
      if (p.mogBattle) dupMogIds.push(p.mogBattle);
    } else {
      seenContent.add(normContent);
      if (authorKey) seenAuthors.add(authorKey);
    }
  }

  if (dupPostIds.length > 0) {
    await Comment.deleteMany({ post: { $in: dupPostIds } });
    if (dupMogIds.length > 0) await MogBattle.deleteMany({ _id: { $in: dupMogIds } });
    await Post.deleteMany({ _id: { $in: dupPostIds } });
  }

  const existingPosts = await Post.countDocuments();
  if (existingPosts >= 12) {
    return;
  }

  console.log('🌱 Seeding AURA with unique posts (1 per account, real photos, no Kaizen/Nova posts)...');

  const passwordHash = await bcrypt.hash('aura1234', 10);

  const usersData = [
    {
      username: 'kaizen',
      displayName: 'Kaizen 🗿',
      passwordHash,
      bio: 'Demo account for testing AURA.',
      auraPoints: 2340,
      badges: ['Mogger 🗿', 'Certified Bars 🎤'],
      isDemo: true,
    },
    {
      username: 'rizzler_dev',
      displayName: 'Zay (Locked In)',
      passwordHash,
      bio: 'Shipping code at 2AM. Do not disturb unless it slaps.',
      auraPoints: 620,
      badges: [],
    },
    {
      username: 'npc_larry',
      displayName: 'Larry',
      passwordHash,
      bio: 'Wait why am I negative aura 😭',
      auraPoints: -35,
      dirtyDeletesCount: 2,
      badges: [],
    },
    {
      username: 'mia_archive',
      displayName: 'Mia Archive',
      passwordHash,
      bio: '35mm film, thrift bins, and iced oat matcha.',
      auraPoints: 890,
      badges: ['Certified Slaps 🎧'],
    },
    {
      username: 'devon_kicks',
      displayName: 'Devon',
      passwordHash,
      bio: 'Gorpcore, Salomon XT-6, and 5AM push days.',
      auraPoints: 510,
      badges: [],
    },
    {
      username: 'sora_frames',
      displayName: 'Sora',
      passwordHash,
      bio: 'Tokyo street photography & rainy cafe study sessions.',
      auraPoints: 1450,
      badges: ['Certified Bars 🎤'],
    },
    {
      username: 'kairo_beats',
      displayName: 'Kairo',
      passwordHash,
      bio: 'Producer & audio nerd. Lossless FLAC only.',
      auraPoints: 775,
      badges: [],
    },
    {
      username: 'chloe_eats',
      displayName: 'Chloe',
      passwordHash,
      bio: 'Rating hidden ramen spots & aesthetic cafes.',
      auraPoints: 940,
      badges: ['Certified Slaps 🎧'],
    },
    {
      username: 'tariq_fits',
      displayName: 'Tariq',
      passwordHash,
      bio: 'Vintage outerwear & wide-leg silhouettes.',
      auraPoints: 1020,
      badges: [],
    },
    {
      username: 'elena_reads',
      displayName: 'Elena',
      passwordHash,
      bio: 'Espresso, deep work, and good books.',
      auraPoints: 680,
      badges: [],
    },
    {
      username: 'mateo_jdm',
      displayName: 'Mateo',
      passwordHash,
      bio: 'Midnight car meets & golden hour drives.',
      auraPoints: 530,
      badges: [],
    },
    {
      username: 'hana_studio',
      displayName: 'Hana',
      passwordHash,
      bio: 'Minimalist interiors, plants & warm lighting.',
      auraPoints: 810,
      badges: [],
    },
  ];

  const usersByUsername = {};
  for (const u of usersData) {
    let user = await User.findOne({ username: u.username });
    if (!user) {
      user = await User.create(u);
    }
    usersByUsername[u.username] = user;
  }

  const {
    rizzler_dev: zay,
    npc_larry: larry,
    mia_archive: mia,
    devon_kicks: devon,
    sora_frames: sora,
    kairo_beats: kairo,
    chloe_eats: chloe,
    tariq_fits: tariq,
    elena_reads: elena,
    mateo_jdm: mateo,
    hana_studio: hana,
  } = usersByUsername;

  const buildReactions = (reactors, { deepCount = 2, bars = 3, slaps = 4, cook = 4, cooked = 1 } = {}) => {
    const clockedBy = reactors.map((u, idx) => ({
      user: u._id,
      mode: idx < deepCount ? 'deep' : 'tap',
    }));
    const barsBy = reactors.slice(0, Math.min(bars, reactors.length)).map((u) => u._id);
    const slapsBy = reactors.slice(0, Math.min(slaps, reactors.length)).map((u) => u._id);
    const cookVotes = [];
    reactors.forEach((u, idx) => {
      if (idx < cook) cookVotes.push({ user: u._id, side: 'cook' });
      else if (idx < cook + cooked) cookVotes.push({ user: u._id, side: 'cooked' });
    });
    return { clockedBy, barsBy, slapsBy, cookVotes };
  };

  // 1 unique post per account (11 distinct accounts)
  const postsCatalog = [
    {
      author: zay,
      content: 'Finally finished the ultrawide + custom 65% mechanical keyboard desk setup. Warm lightbar hits different at midnight.',
      imageUrl: '/images/posts/post-5.jpg',
      category: 'setup',
      openToMog: true,
      createMog: {
        challenger: kairo,
        challengerContent: 'Dual studio monitors + open-back planar cans on the desk clears your lightbar setup 🎹',
        challengerImageUrl: '/images/posts/post-18.jpg',
        originalVotes: [zay._id, chloe._id, devon._id, sora._id],
        challengerVotes: [kairo._id, mia._id, tariq._id],
        originalVotesCount: 16,
        challengerVotesCount: 12,
      },
      clockedCount: 21,
      deepClockedCount: 8,
      barsCount: 6,
      slapsCount: 22,
      letEmCookCount: 17,
      broIsCookedCount: 1,
      postAuraEarned: 195,
      ...buildReactions([kairo, mia, sora, chloe], { deepCount: 3, bars: 2, slaps: 4, cook: 4, cooked: 0 }),
    },
    {
      author: chloe,
      content: 'Found a hidden 14-hour spicy tonkotsu ramen spot downtown. The soft-boiled egg alone deserves 500 Aura.',
      imageUrl: '/images/posts/post-7.jpg',
      category: 'yap',
      clockedCount: 24,
      deepClockedCount: 9,
      barsCount: 4,
      slapsCount: 29,
      letEmCookCount: 22,
      broIsCookedCount: 0,
      postAuraEarned: 215,
      ...buildReactions([zay, mia, devon, sora, kairo], { deepCount: 3, bars: 1, slaps: 5, cook: 5, cooked: 0 }),
    },
    {
      author: tariq,
      content: 'Thrifted cropped jacket + layered streetwear fit for the gallery opening. Tell me this doesn’t clear.',
      imageUrl: '/images/posts/post-3.jpg',
      category: 'fit-check',
      openToMog: true,
      createMog: {
        challenger: devon,
        challengerContent: 'Respect the jacket, but Salomon XT-6s + technical gorpcore clears effortlessly 🗿',
        challengerImageUrl: '/images/posts/post-11.jpg',
        originalVotes: [tariq._id, mia._id, hana._id],
        challengerVotes: [devon._id, zay._id, sora._id, kairo._id],
        originalVotesCount: 11,
        challengerVotesCount: 14,
      },
      clockedCount: 19,
      deepClockedCount: 6,
      barsCount: 7,
      slapsCount: 18,
      letEmCookCount: 12,
      broIsCookedCount: 3,
      postAuraEarned: 140,
      ...buildReactions([zay, mia, devon, chloe], { deepCount: 2, bars: 2, slaps: 4, cook: 3, cooked: 1 }),
    },
    {
      author: larry,
      content: 'Hot take: AI-generated lo-fi beats are honestly better than real producers and iced matcha tastes like wet grass.',
      imageUrl: '/images/posts/post-4.jpg',
      category: 'yap',
      clockedCount: 4,
      deepClockedCount: 0,
      barsCount: 1,
      slapsCount: 0,
      letEmCookCount: 2,
      broIsCookedCount: 12,
      postAuraEarned: -45,
      ...buildReactions([zay, mia, devon, sora, kairo, chloe], { deepCount: 0, bars: 0, slaps: 0, cook: 1, cooked: 5 }),
    },
    {
      author: mia,
      content: 'Pulled a vintage jacket at the thrift bins today for $18. Peak weekend luck.',
      imageUrl: '/images/posts/post-10.jpg',
      category: 'fit-check',
      openToMog: true,
      clockedCount: 23,
      deepClockedCount: 8,
      barsCount: 7,
      slapsCount: 24,
      letEmCookCount: 19,
      broIsCookedCount: 1,
      postAuraEarned: 175,
      ...buildReactions([tariq, devon, sora, chloe], { deepCount: 3, bars: 2, slaps: 4, cook: 4, cooked: 0 }),
    },
    {
      author: sora,
      content: 'Shibuya rain reflections after a 1AM convenience store run. Tokyo genuinely feels like another planet.',
      imageUrl: '/images/posts/post-20.jpg',
      category: 'yap',
      clockedCount: 29,
      deepClockedCount: 12,
      barsCount: 24,
      slapsCount: 31,
      letEmCookCount: 25,
      broIsCookedCount: 0,
      postAuraEarned: 280,
      ...buildReactions([zay, mia, devon, kairo, chloe, tariq], { deepCount: 4, bars: 5, slaps: 6, cook: 6, cooked: 0 }),
    },
    {
      author: devon,
      content: 'Salomon XT-6s are undefeated for walking 15k steps in the city and still looking put together.',
      imageUrl: '/images/posts/post-11.jpg',
      category: 'fit-check',
      openToMog: true,
      clockedCount: 14,
      deepClockedCount: 4,
      barsCount: 5,
      slapsCount: 19,
      letEmCookCount: 13,
      broIsCookedCount: 4,
      postAuraEarned: 115,
      ...buildReactions([tariq, mia, sora], { deepCount: 1, bars: 1, slaps: 3, cook: 2, cooked: 1 }),
    },
    {
      author: kairo,
      content: 'Once you switch to open-back planar magnetic headphones + lossless vinyl, Bluetooth earbuds feel like a crime.',
      imageUrl: '/images/posts/post-2.jpg',
      category: 'music',
      openToMog: true,
      clockedCount: 18,
      deepClockedCount: 7,
      barsCount: 11,
      slapsCount: 23,
      letEmCookCount: 16,
      broIsCookedCount: 2,
      postAuraEarned: 155,
      ...buildReactions([zay, sora, chloe], { deepCount: 2, bars: 2, slaps: 3, cook: 3, cooked: 0 }),
    },
    {
      author: elena,
      content: 'Rainy window seat, oat latte, and 3 hours of uninterrupted deep work. Romanticize your weekdays.',
      imageUrl: '/images/posts/post-12.jpg',
      category: 'yap',
      clockedCount: 18,
      deepClockedCount: 5,
      barsCount: 15,
      slapsCount: 17,
      letEmCookCount: 16,
      broIsCookedCount: 1,
      postAuraEarned: 160,
      ...buildReactions([mia, zay, kairo, hana], { deepCount: 2, bars: 3, slaps: 3, cook: 4, cooked: 0 }),
    },
    {
      author: mateo,
      content: 'Midnight car meet in the upper parking deck. Clean builds and city lights never go out of style.',
      imageUrl: '/images/posts/post-19.jpg',
      category: 'yap',
      clockedCount: 13,
      deepClockedCount: 4,
      barsCount: 5,
      slapsCount: 17,
      letEmCookCount: 11,
      broIsCookedCount: 3,
      postAuraEarned: 105,
      ...buildReactions([devon, kairo, zay], { deepCount: 1, bars: 1, slaps: 3, cook: 2, cooked: 1 }),
    },
    {
      author: hana,
      content: 'Finally got the monstera corner and warm lighting looking like a real minimalist apartment.',
      imageUrl: '/images/posts/post-15.jpg',
      category: 'setup',
      openToMog: true,
      clockedCount: 16,
      deepClockedCount: 5,
      barsCount: 4,
      slapsCount: 21,
      letEmCookCount: 15,
      broIsCookedCount: 1,
      postAuraEarned: 135,
      ...buildReactions([elena, sora, zay], { deepCount: 2, bars: 1, slaps: 3, cook: 3, cooked: 0 }),
    },
  ];

  const createdPosts = [];
  for (let i = 0; i < postsCatalog.length; i++) {
    const item = postsCatalog[i];
    if (seenAuthors.has(item.author._id.toString())) continue;

    const post = await Post.create({
      author: item.author._id,
      content: item.content,
      imageUrl: item.imageUrl,
      category: item.category,
      openToMog: Boolean(item.openToMog),
      clockedCount: item.clockedCount,
      deepClockedCount: item.deepClockedCount,
      barsCount: item.barsCount,
      slapsCount: item.slapsCount,
      letEmCookCount: item.letEmCookCount,
      broIsCookedCount: item.broIsCookedCount,
      postAuraEarned: item.postAuraEarned,
      clockedBy: item.clockedBy,
      barsBy: item.barsBy,
      slapsBy: item.slapsBy,
      cookVotes: item.cookVotes,
      createdAt: new Date(Date.now() - i * 45 * 60 * 1000),
    });

    if (item.createMog) {
      const mog = await MogBattle.create({
        originalPost: post._id,
        originalUser: item.author._id,
        challengerUser: item.createMog.challenger._id,
        challengerContent: item.createMog.challengerContent,
        challengerImageUrl: item.createMog.challengerImageUrl,
        originalVotes: item.createMog.originalVotes,
        challengerVotes: item.createMog.challengerVotes,
        originalVotesCount: item.createMog.originalVotesCount,
        challengerVotesCount: item.createMog.challengerVotesCount,
        status: 'active',
      });
      post.mogBattle = mog._id;
      await post.save();
    }

    createdPosts.push(post);
  }

  if (createdPosts.length >= 4) {
    const c1 = await Comment.create({
      post: createdPosts[1]._id,
      author: mia._id,
      content: 'Drop the location immediately, that broth looks unreal 🔥',
      reactions: { fire: [chloe._id, sora._id], skull: [], heart: [chloe._id], hundred: [zay._id] },
    });
    await Comment.create({
      post: createdPosts[1]._id,
      author: chloe._id,
      parentComment: c1._id,
      content: 'Sent you the pin in DMs!',
      reactions: { fire: [mia._id], skull: [], heart: [mia._id], hundred: [] },
    });

    const c2 = await Comment.create({
      post: createdPosts[3]._id,
      author: chloe._id,
      content: 'Calling iced matcha wet grass is crazy work bro 💀',
      reactions: { fire: [], skull: [zay._id, mia._id, sora._id], heart: [], hundred: [devon._id] },
    });
    await Comment.create({
      post: createdPosts[3]._id,
      author: larry._id,
      parentComment: c2._id,
      content: 'I stand by my statement 😭',
      reactions: { fire: [], skull: [chloe._id, mia._id], heart: [], hundred: [] },
    });
  }

  console.log(`✅ Seeded ${createdPosts.length} unique posts (1 per account, real photos).`);
}

module.exports = seedDatabaseIfEmpty;
