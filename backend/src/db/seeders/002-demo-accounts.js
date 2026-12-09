// Demo accounts with enough linked data (tiers, items, library content with
// chapters, follows, a subscription and a report) to exercise the app end to
// end without manual setup. Idempotent: safe to re-run.
//
// Run:  node src/db/seeders/index.js        (dev/test databases only)
// Password: DEMO_PASSWORD env var, default "Demo1234!" for every account.
//
//   aria_creator   creator   aria.creator@example.com
//   jordan_reader  reader    jordan.reader@example.com
//   mod_taylor     moderator mod.taylor@example.com
//   demo_admin     admin     demo.admin@example.com
const password = require('../../utils/password');
const { slugify } = require('../../utils/slug');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo1234!';

const USERS = [
  {
    username: 'aria_creator', email: 'aria.creator@example.com', displayName: 'Aria Vance',
    bio: 'Comic artist and novelist. New chapters every Friday — harbor-noir stories about found families and sky trains.',
    role: 'user', roles: ['creator', 'user'], language: 'en', country: 'MY',
  },
  {
    username: 'jordan_reader', email: 'jordan.reader@example.com', displayName: 'Jordan Lee',
    bio: 'Weekend reader of comics and serialized novels. Follows Aria and cheers every chapter drop.',
    role: 'user', roles: ['user'], language: 'en', country: 'MY',
  },
  {
    username: 'mod_taylor', email: 'mod.taylor@example.com', displayName: 'Taylor (Mod)',
    bio: 'Community moderator. Keeps reports moving and the library tidy.',
    role: 'user', roles: ['moderator', 'user'], language: 'en', country: 'MY',
  },
  {
    username: 'demo_admin', email: 'demo.admin@example.com', displayName: 'Demo Admin',
    bio: 'Administrator demo account for moderation, ads and user management.',
    role: 'admin', roles: ['admin', 'user'], language: 'en', country: 'MY',
  },
];

async function ensureUser(models, spec, passwordHash) {
  const [user] = await models.User.findOrCreate({
    where: { username: spec.username },
    defaults: {
      email: spec.email, passwordHash, displayName: spec.displayName, bio: spec.bio,
      role: spec.role, accountStatus: 'active', language: spec.language, country: spec.country,
    },
  });
  // Keep the demo login working if the row already existed with a stale hash.
  const needsFix = !user.passwordHash || user.accountStatus !== 'active';
  if (needsFix) await user.update({ passwordHash, accountStatus: 'active' });
  return user;
}

async function ensureRole(models, user, roleName, assignedBy) {
  const [role] = await models.Role.findOrCreate({ where: { roleName } });
  const existing = await models.UserRole.findOne({
    where: { userId: user.id, roleId: role.id, revokedAt: null },
  });
  if (!existing) {
    await models.UserRole.create({ userId: user.id, roleId: role.id, assignedBy, assignedAt: new Date() });
  }
  return role;
}

async function ensureTag(models, name) {
  const slug = slugify(name);
  const [tag] = await models.Tag.findOrCreate({ where: { slug }, defaults: { name, type: 'tag' } });
  return tag;
}

async function tagContent(models, content, tagNames) {
  for (const name of tagNames) {
    // eslint-disable-next-line no-await-in-loop
    const tag = await ensureTag(models, name);
    // eslint-disable-next-line no-await-in-loop
    await models.Tagging.findOrCreate({
      where: { tagId: tag.id, taggableType: 'content', taggableId: content.id },
    });
  }
}

async function ensureContent(models, creator, spec) {
  let content = await models.Content.findOne({ where: { creatorId: creator.id, title: spec.title } });
  if (!content) {
    content = await models.Content.create({
      creatorId: creator.id, title: spec.title, description: spec.description,
      contentType: spec.contentType, coverImage: spec.coverImage, status: 'published',
    });
  }
  await tagContent(models, content, spec.tags);
  for (const chapterSpec of spec.chapters) {
    // eslint-disable-next-line no-await-in-loop
    let chapter = await models.Chapter.findOne({
      where: { contentId: content.id, chapterNumber: chapterSpec.chapterNumber },
    });
    if (!chapter) {
      // eslint-disable-next-line no-await-in-loop
      chapter = await models.Chapter.create({
        contentId: content.id, chapterNumber: chapterSpec.chapterNumber, title: chapterSpec.title,
        contentBody: chapterSpec.contentBody || null, mediaUrl: chapterSpec.mediaUrl || null,
        publishedAt: new Date(),
      });
    }
    for (const [index, mediaUrl] of (chapterSpec.pages || []).entries()) {
      // eslint-disable-next-line no-await-in-loop
      await models.ChapterPage.findOrCreate({
        where: { chapterId: chapter.id, pageNumber: index + 1 },
        defaults: { mediaUrl },
      });
    }
  }
  return content;
}

module.exports = async (models) => {
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_SEED !== '1') {
    console.log('skipping demo accounts in production (set DEMO_SEED=1 to force)');
    return;
  }

  const hash = await password.hash(DEMO_PASSWORD);
  const byUsername = {};
  for (const spec of USERS) {
    // eslint-disable-next-line no-await-in-loop
    byUsername[spec.username] = await ensureUser(models, spec, hash);
  }
  const aria = byUsername.aria_creator;
  const jordan = byUsername.jordan_reader;
  const taylor = byUsername.mod_taylor;

  for (const spec of USERS) {
    for (const roleName of spec.roles) {
      // eslint-disable-next-line no-await-in-loop
      await ensureRole(models, byUsername[spec.username], roleName, byUsername.demo_admin.id);
    }
  }

  // Creator catalogue: two tiers, two marketplace items, one artwork.
  const [supporter] = await models.SubscriptionTier.findOrCreate({
    where: { creatorId: aria.id, tierName: 'Supporter' },
    defaults: {
      price: 5.00, currency: 'MYR', billingCycle: 'monthly',
      benefits: 'Early chapters every Friday, subscriber-only polls and a supporter badge.',
    },
  });
  await models.SubscriptionTier.findOrCreate({
    where: { creatorId: aria.id, tierName: 'Keel Club' },
    defaults: {
      price: 15.00, currency: 'MYR', billingCycle: 'monthly',
      benefits: 'Everything in Supporter, plus annotated process posts and your name in the credits.',
    },
  });
  await models.MarketplaceItem.findOrCreate({
    where: { creatorId: aria.id, itemName: 'Harbor Skyline — Signed Print' },
    defaults: {
      price: 25.00, itemType: 'commission',
      description: 'A5 signed print of the Skyline Harbor cover art. Ships within two weeks.',
      mediaUrl: 'https://picsum.photos/seed/demo-skyline/600/450',
    },
  });
  await models.MarketplaceItem.findOrCreate({
    where: { creatorId: aria.id, itemName: 'Custom Harbor Portrait' },
    defaults: {
      price: 60.00, itemType: 'commission',
      description: 'A custom portrait in the Skyline Harbor style, delivered as a full-resolution PNG.',
      mediaUrl: 'https://picsum.photos/seed/demo-portrait/600/450',
    },
  });
  await models.Artwork.findOrCreate({
    where: { creatorId: aria.id, title: 'Harbor at Dusk — study' },
    defaults: {
      description: 'Colour study for the Skyline Harbor poster.',
      mediaUrl: 'https://picsum.photos/seed/demo-dusk/800/600',
      tags: 'harbor,noir,study', visibility: 'public',
    },
  });

  // Library: a comic (image pages) and a novel (text chapters), both tagged.
  await ensureContent(models, aria, {
    title: 'Skyline Harbor',
    description: 'When the sky trains stop, harbor smuggler Mina Vell inherits a lighthouse, a debt, and a crew that refuses to let either go. A harbor-noir comic about found family.',
    contentType: 'comic',
    coverImage: 'https://picsum.photos/seed/demo-skyline/480/720',
    tags: ['harbor-noir', 'found-family', 'ongoing'],
    chapters: [
      {
        chapterNumber: 1, title: 'The Last Train In',
        pages: ['https://picsum.photos/seed/demo-sh1/800/1200', 'https://picsum.photos/seed/demo-sh2/800/1200'],
      },
      {
        chapterNumber: 2, title: 'What the Tide Keeps',
        pages: ['https://picsum.photos/seed/demo-sh3/800/1200', 'https://picsum.photos/seed/demo-sh4/800/1200'],
      },
    ],
  });
  await ensureContent(models, aria, {
    title: 'The Lighthouse Ledger',
    description: 'A serialized novel companion to Skyline Harbor: every light on the coast is logged, and someone has been falsifying the ledger for years.',
    contentType: 'novel',
    coverImage: 'https://picsum.photos/seed/demo-ledger/480/720',
    tags: ['harbor-noir', 'mystery', 'serialized'],
    chapters: [
      {
        chapterNumber: 1, title: 'Chapter One — The Ledger',
        contentBody: 'The ledger arrived the way bad weather does: slowly, then all at once.\n\nMina Vell found it under the lighthouse door at dawn, wrapped in oilcloth, its pages smelling of salt and lamp oil. Every light on the coast was recorded there — keeper, hour, fuel, weather. Every light except one.\n\nShe turned to the last entry. The ink was still wet.',
      },
      {
        chapterNumber: 2, title: 'Chapter Two — Low Water',
        contentBody: 'By low water the harbor had given up its secrets again: a crate, a gull, and a second key.\n\n"You are not supposed to be reading that," said the harbor master, without looking up from his tea. "Nobody is supposed to be reading that. That is rather the point of a ledger nobody reads."',
      },
    ],
  });

  // Social graph + subscription + one open report for the moderation queue.
  await models.Follow.findOrCreate({ where: { followerId: jordan.id, followingId: aria.id } });
  await models.Follow.findOrCreate({ where: { followerId: aria.id, followingId: jordan.id } });
  await models.UserSubscription.findOrCreate({
    where: { userId: jordan.id, tierId: supporter.id },
    defaults: { status: 'active' },
  });
  const [comic] = await models.Content.findOrCreate({
    where: { creatorId: aria.id, title: 'Skyline Harbor' },
    defaults: { description: '', contentType: 'comic', status: 'published' },
  });
  await models.Report.findOrCreate({
    where: { reporterId: jordan.id, targetType: 'content', targetId: comic.id, category: 'other' },
    defaults: {
      reason: 'Demo report: cover image is a placeholder and should be replaced before launch.',
      status: 'open',
    },
  });
  void taylor;
};
