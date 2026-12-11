// Demo creator catalogue: subscription tiers, marketplace items, gallery
// artworks, and library content (comics/novels with chapters and tags) for
// aria_creator and kenji_author. Real-world-flavoured titles, prices (MYR)
// and descriptions; cover/page media uses the picsum placeholder convention
// already used by seed.sql. Idempotent: safe to re-run.
const { slugify } = require('../../utils/slug');

async function getUser(models, username) {
  const user = await models.User.findOne({ where: { username } });
  if (!user) throw new Error(`003-demo-catalogue: user ${username} missing — run 002-demo-users first`);
  return user;
}

async function ensureTier(models, creator, tierName, price, benefits) {
  const [tier] = await models.SubscriptionTier.findOrCreate({
    where: { creatorId: creator.id, tierName },
    defaults: { price, currency: 'MYR', billingCycle: 'monthly', benefits },
  });
  return tier;
}

async function ensureItem(models, creator, itemName, defaults) {
  const [item] = await models.MarketplaceItem.findOrCreate({
    where: { creatorId: creator.id, itemName },
    defaults,
  });
  return item;
}

async function ensureArtwork(models, creator, title, defaults) {
  const [artwork] = await models.Artwork.findOrCreate({
    where: { creatorId: creator.id, title },
    defaults,
  });
  return artwork;
}

async function ensureTag(models, name, type = 'tag') {
  const slug = slugify(name);
  const [tag] = await models.Tag.findOrCreate({ where: { type, slug }, defaults: { name } });
  return tag;
}

async function tagContent(models, content, names, type = 'tag') {
  for (const name of names) {
    // eslint-disable-next-line no-await-in-loop
    const tag = await ensureTag(models, name, type);
    // eslint-disable-next-line no-await-in-loop
    await models.Tagging.findOrCreate({
      where: { tagId: tag.id, taggableType: 'content', taggableId: content.id },
    });
  }
}

// Re-sync a content's genre/tag set to the spec (idempotent): clears stale
// taggings left by older seeds, then attaches the spec's genres and tags.
async function syncContentTaxonomy(models, content, spec) {
  await models.Tagging.destroy({ where: { taggableType: 'content', taggableId: content.id } });
  await tagContent(models, content, spec.genres || [], 'genre');
  await tagContent(models, content, spec.tags || [], 'tag');
}

async function ensureContent(models, creator, spec) {
  let content = await models.Content.findOne({ where: { creatorId: creator.id, title: spec.title } });
  if (!content) {
    content = await models.Content.create({
      creatorId: creator.id, title: spec.title, description: spec.description,
      contentType: spec.contentType, coverImage: spec.coverImage, status: 'published',
    });
  }
  await syncContentTaxonomy(models, content, spec);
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
    console.log('skipping demo catalogue in production (set DEMO_SEED=1 to force)');
    return;
  }

  const aria = await getUser(models, 'aria_creator');
  const kenji = await getUser(models, 'kenji_author');

  // --- Subscription tiers -------------------------------------------------
  await ensureTier(models, aria, 'Supporter', 5.00,
    'Early chapters every Friday (48h before public release), subscriber-only polls, and a supporter badge on your profile.');
  await ensureTier(models, aria, 'Keel Club', 15.00,
    'Everything in Supporter, plus annotated process posts, layered source files each month, and your name in the Skyline Harbor credits.');
  await ensureTier(models, kenji, 'Guild Initiate', 12.00,
    'New Starwoven Guild chapters every Tuesday as they release in Japan, plus the monthly guild newsletter and a member badge.');
  await ensureTier(models, kenji, 'Grandmaster Sage', 40.00,
    'Everything in Guild Initiate, plus signed mini-shikishi twice a year, Discord reading-room access, and your name on the guild toll ledger in the credits.');

  // --- Marketplace items --------------------------------------------------
  await ensureItem(models, aria, 'Harbor Skyline — Signed Print', {
    price: 25.00, itemType: 'merchandise',
    description: 'A5 signed print of the Skyline Harbor cover art on matte 300gsm stock. Numbered edition of 200. Ships from Penang within two weeks; tracked postage included in Malaysia.',
    mediaUrl: 'https://picsum.photos/seed/demo-skyline/600/450',
  });
  await ensureItem(models, aria, 'Custom Harbor Portrait', {
    price: 60.00, itemType: 'commission',
    description: 'A custom portrait in the Skyline Harbor style — your character or photo reference, drawn by Aria. Delivered as a full-resolution PNG (4000×4000) with commercial-use terms available on request. Two slots per month.',
    mediaUrl: 'https://picsum.photos/seed/demo-portrait/600/450',
  });
  await ensureItem(models, aria, 'Skyline Harbor Vol. 1 — Digital Bundle', {
    price: 18.00, itemType: 'digital',
    description: 'Instant download bundle: chapters 1–12 as PDF + CBZ, the 24-page bonus omake, and the annotated cover gallery. DRM-free; yours to keep offline.',
    mediaUrl: 'https://picsum.photos/seed/demo-bundle/600/450',
  });
  await ensureItem(models, aria, 'Mina Vell Enamel Pin — Lighthouse Edition', {
    price: 22.00, itemType: 'merchandise',
    description: '40mm hard-enamel pin of Mina and the Skyline Harbor lighthouse, black nickel plating with a rubber clutch back. Designed for jackets, tote bags, and convention lanyards.',
    mediaUrl: 'https://picsum.photos/seed/demo-pin/600/450',
  });
  await ensureItem(models, kenji, 'Starwoven Guild — Handmade Dice Vault', {
    price: 45.00, itemType: 'merchandise',
    description: 'Hand-turned walnut dice vault with magnetic lid, bundled with a 7-piece resin set in guild-weave colours. Each vault is made to order in the studio; please allow 7–10 days before shipping.',
    mediaUrl: 'https://picsum.photos/seed/demo-dicevault/600/450',
  });
  await ensureItem(models, kenji, 'Custom Fantasy Character Sketch', {
    price: 35.00, itemType: 'commission',
    description: 'Full-body character sketch in Kenji’s Starwoven style — your OC, D&D character, or a favourite from the Guild. Includes one revision round and a print-ready PNG.',
    mediaUrl: 'https://picsum.photos/seed/demo-sketch/600/450',
  });
  await ensureItem(models, kenji, 'Chronicles of the Starwoven Guild Vol. 1 — Digital', {
    price: 15.00, itemType: 'digital',
    description: 'Digital manga volume 1: chapters 1–9, the colour fold-out poster, and a 12-page bonus chapter that never ran online. PDF + CBZ, DRM-free.',
    mediaUrl: 'https://picsum.photos/seed/demo-guildvol1/600/450',
  });

  // --- Gallery artworks ---------------------------------------------------
  await ensureArtwork(models, aria, 'Harbor at Dusk — study', {
    description: 'Colour study for the Skyline Harbor poster — sodium lamps against the incoming storm.',
    mediaUrl: 'https://picsum.photos/seed/demo-dusk/800/600',
    tags: 'harbor,noir,study', visibility: 'public',
  });
  await ensureArtwork(models, aria, 'Skyline Harbor — Cover Key Art v3', {
    description: 'Final cover key art for volume 1: Mina on the lighthouse gantry with the last sky train below.',
    mediaUrl: 'https://picsum.photos/seed/demo-coverkey/800/1000',
    tags: 'harbor,noir,cover,key-art', visibility: 'public',
  });
  await ensureArtwork(models, aria, 'Neon Market District — Background Study', {
    description: 'Background study for the night-market arc — signage, steam, and far too many noodle stalls.',
    mediaUrl: 'https://picsum.photos/seed/demo-market/800/600',
    tags: 'background,neon,district', visibility: 'public',
  });
  await ensureArtwork(models, aria, 'Mina Vell — Character Sheet', {
    description: 'Updated character sheet for Mina: courier leathers, lighthouse keeper’s coat, and expressions for the upcoming arc. Subscribers get the layered source file.',
    mediaUrl: 'https://picsum.photos/seed/demo-mina/800/1000',
    tags: 'character-sheet,mina,original-character', visibility: 'subscribers',
  });
  await ensureArtwork(models, kenji, 'Starwoven Guild Hall — Establishing Shot', {
    description: 'The guild hall at dawn, from chapter 3’s establishing spread. Toll bells, toll ledger, and one very patient gatekeeper.',
    mediaUrl: 'https://picsum.photos/seed/demo-guildhall/800/600',
    tags: 'fantasy,guild-hall,background', visibility: 'public',
  });
  await ensureArtwork(models, kenji, 'Aiko the Mapwright — Character Design', {
    description: 'Character design sheet for Aiko: mapwright’s satchel, brass compass-astrolabe, and ink-stained sleeves.',
    mediaUrl: 'https://picsum.photos/seed/demo-aiko/800/1000',
    tags: 'character-design,aiko,fantasy', visibility: 'public',
  });

  // --- Library: Aria --------------------------------------------------------
  await ensureContent(models, aria, {
    title: 'Skyline Harbor',
    description: 'When the sky trains stop, harbor smuggler Mina Vell inherits a lighthouse, a debt, and a crew that refuses to let either go. A harbor-noir comic about found family, smuggled cargo, and the last train into port.',
    contentType: 'comic',
    coverImage: 'https://picsum.photos/seed/demo-skyline/480/720',
    genres: ['Mystery', 'Drama'],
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
      {
        chapterNumber: 3, title: 'The Ledger and the Lantern',
        pages: ['https://picsum.photos/seed/demo-sh5/800/1200', 'https://picsum.photos/seed/demo-sh6/800/1200'],
      },
    ],
  });
  await ensureContent(models, aria, {
    title: 'The Lighthouse Ledger',
    description: 'A serialized novel companion to Skyline Harbor: every light on the coast is logged, and someone has been falsifying the ledger for years. New chapter the first Sunday of each month.',
    contentType: 'novel',
    coverImage: 'https://picsum.photos/seed/demo-ledger/480/720',
    genres: ['Mystery', 'Drama'],
    tags: ['harbor-noir', 'serialized'],
    chapters: [
      {
        chapterNumber: 1, title: 'Chapter One — The Ledger',
        contentBody: 'The ledger arrived the way bad weather does: slowly, then all at once.\n\nMina Vell found it under the lighthouse door at dawn, wrapped in oilcloth, its pages smelling of salt and lamp oil. Every light on the coast was recorded there — keeper, hour, fuel, weather. Every light except one.\n\nShe turned to the last entry. The ink was still wet.',
      },
      {
        chapterNumber: 2, title: 'Chapter Two — Low Water',
        contentBody: 'By low water the harbor had given up its secrets again: a crate, a gull, and a second key.\n\n"You are not supposed to be reading that," said the harbor master, without looking up from his tea. "Nobody is supposed to be reading that. That is rather the point of a ledger nobody reads."',
      },
      {
        chapterNumber: 3, title: 'Chapter Three — The Keeper’s Hand',
        contentBody: 'The handwriting changed in the winter of the great fog, three years before Mina was born.\n\nIt was the same hand — careful, upright, patient — but the keeper had started leaving spaces. A missing hour here. A blank weather column there. As if the coast had begun to lie in its sleep, and the ledger was lying with it.\n\nMina ran her thumb over the gap on the night of the wreck. Whatever had happened out there, somebody had decided the record should not know.',
      },
    ],
  });

  // --- Library: Kenji -------------------------------------------------------
  await ensureContent(models, kenji, {
    title: 'Chronicles of the Starwoven Guild',
    description: 'In a country stitched together by toll roads, the Starwoven Guild keeps the maps — and decides which roads are remembered. Apprentice mapwright Aiko must redraw a road that rewrites itself every midnight, before the guild forgets it exists. A weekly fantasy manga.',
    contentType: 'manga',
    coverImage: 'https://picsum.photos/seed/demo-starwoven/480/720',
    genres: ['Fantasy', 'Adventure'],
    tags: ['guild', 'ongoing'],
    chapters: [
      {
        chapterNumber: 1, title: 'The Apprentice’s First Knot',
        pages: ['https://picsum.photos/seed/demo-sw1/800/1200', 'https://picsum.photos/seed/demo-sw2/800/1200'],
      },
      {
        chapterNumber: 2, title: 'A Map That Rewrites Itself',
        pages: ['https://picsum.photos/seed/demo-sw3/800/1200', 'https://picsum.photos/seed/demo-sw4/800/1200'],
      },
      {
        chapterNumber: 3, title: 'The Guildmaster’s Toll',
        pages: ['https://picsum.photos/seed/demo-sw5/800/1200', 'https://picsum.photos/seed/demo-sw6/800/1200'],
      },
    ],
  });
};
