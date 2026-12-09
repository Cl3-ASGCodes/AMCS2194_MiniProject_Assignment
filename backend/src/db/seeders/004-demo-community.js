// Demo community & commerce history built on 002 (users) + 003 (catalogue):
// follows, subscriptions, a purchase, tips, forum categories/threads/replies,
// feed posts with likes/comments, a real DM conversation + message requests,
// moderation reports (open/reviewing/resolved), and live ads. Idempotent.
const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};

async function getUser(models, username) {
  const user = await models.User.findOne({ where: { username } });
  if (!user) throw new Error(`004-demo-community: user ${username} missing — run 002-demo-users first`);
  return user;
}

async function getContent(models, creatorId, title) {
  const content = await models.Content.findOne({ where: { creatorId, title } });
  if (!content) throw new Error(`004-demo-community: content "${title}" missing — run 003-demo-catalogue first`);
  return content;
}

async function getTier(models, creatorId, tierName) {
  const tier = await models.SubscriptionTier.findOne({ where: { creatorId, tierName } });
  if (!tier) throw new Error(`004-demo-community: tier "${tierName}" missing — run 003-demo-catalogue first`);
  return tier;
}

async function getItem(models, creatorId, itemName) {
  const item = await models.MarketplaceItem.findOne({ where: { creatorId, itemName } });
  if (!item) throw new Error(`004-demo-community: item "${itemName}" missing — run 003-demo-catalogue first`);
  return item;
}

async function getArtwork(models, creatorId, title) {
  const artwork = await models.Artwork.findOne({ where: { creatorId, title } });
  if (!artwork) throw new Error(`004-demo-community: artwork "${title}" missing — run 003-demo-catalogue first`);
  return artwork;
}

async function ensureMessage(models, sender, receiver, messageBody, sentAt) {
  const existing = await models.PersonalMessage.findOne({
    where: { senderId: sender.id, receiverId: receiver.id, messageBody },
  });
  if (!existing) {
    await models.PersonalMessage.create({
      senderId: sender.id, receiverId: receiver.id, messageBody, sentAt,
    });
  }
}

module.exports = async (models) => {
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_SEED !== '1') {
    console.log('skipping demo community data in production (set DEMO_SEED=1 to force)');
    return;
  }

  const aria = await getUser(models, 'aria_creator');
  const kenji = await getUser(models, 'kenji_author');
  const jordan = await getUser(models, 'jordan_reader');
  const taylor = await getUser(models, 'mod_taylor');
  const admin = await getUser(models, 'demo_admin');

  const skyline = await getContent(models, aria.id, 'Skyline Harbor');
  const ledger = await getContent(models, aria.id, 'The Lighthouse Ledger');
  const starwoven = await getContent(models, kenji.id, 'Chronicles of the Starwoven Guild');
  const supporterTier = await getTier(models, aria.id, 'Supporter');
  const initiateTier = await getTier(models, kenji.id, 'Guild Initiate');
  const signedPrint = await getItem(models, aria.id, 'Harbor Skyline — Signed Print');
  const guildHallArt = await getArtwork(models, kenji.id, 'Starwoven Guild Hall — Establishing Shot');

  // --- Social graph ---------------------------------------------------------
  const follows = [
    [jordan, aria], [jordan, kenji],
    [aria, jordan], [aria, kenji],
    [kenji, aria], [kenji, jordan],
  ];
  for (const [follower, following] of follows) {
    // eslint-disable-next-line no-await-in-loop
    await models.Follow.findOrCreate({ where: { followerId: follower.id, followingId: following.id } });
  }

  // --- Subscriptions, purchase, tips ---------------------------------------
  await models.UserSubscription.findOrCreate({
    where: { userId: jordan.id, tierId: supporterTier.id },
    defaults: { status: 'active', startDate: daysFromNow(-24) },
  });
  await models.UserSubscription.findOrCreate({
    where: { userId: jordan.id, tierId: initiateTier.id },
    defaults: { status: 'active', startDate: daysFromNow(-9) },
  });
  await models.UserSubscription.findOrCreate({
    where: { userId: aria.id, tierId: initiateTier.id },
    defaults: { status: 'active', startDate: daysFromNow(-3) },
  });
  await models.Purchase.findOrCreate({
    where: { externalGatewayRef: 'demo_seed_purchase_jordan_print' },
    defaults: {
      userId: jordan.id, itemId: signedPrint.id, amount: signedPrint.price,
      currency: 'MYR', platformFee: 1.50, paymentStatus: 'paid', purchasedAt: daysFromNow(-2),
    },
  });
  await models.Tip.findOrCreate({
    where: { externalGatewayRef: 'demo_seed_tip_jordan_aria' },
    defaults: {
      fromUserId: jordan.id, toCreatorId: aria.id, amount: 10.00, currency: 'MYR',
      platformFee: 0, paymentStatus: 'paid',
      message: 'Chapter 2 wrecked me — keep going, Mina deserves a break.',
    },
  });
  await models.Tip.findOrCreate({
    where: { externalGatewayRef: 'demo_seed_tip_jordan_kenji' },
    defaults: {
      fromUserId: jordan.id, toCreatorId: kenji.id, amount: 5.00, currency: 'MYR',
      platformFee: 0, paymentStatus: 'paid',
      message: 'For the dice vault fund — the guild hall spread was gorgeous.',
    },
  });

  // --- Forum ---------------------------------------------------------------
  const categorySpecs = [
    ['Announcements', 'Official platform and creator announcements from the ACG team.', taylor],
    ['Creator Corner', 'Behind-the-scenes process posts, WIPs, and creator Q&A.', aria],
    ['General Discussion', 'What you are reading, watching, and making this week.', taylor],
    ['Feedback & Support', 'Bug reports, reader-overlay feedback, and account help.', admin],
  ];
  const categories = {};
  for (const [categoryName, description, owner] of categorySpecs) {
    // eslint-disable-next-line no-await-in-loop
    const [category] = await models.ForumCategory.findOrCreate({
      where: { categoryName },
      defaults: { description, ownerId: owner.id },
    });
    categories[categoryName] = category;
  }

  async function ensureThread(categoryName, creator, title, threadBody, isPinned = false) {
    const [thread] = await models.ForumThread.findOrCreate({
      where: { categoryId: categories[categoryName].id, title },
      defaults: { creatorId: creator.id, threadBody, isPinned },
    });
    return thread;
  }

  async function ensureReply(thread, user, body, parentId = null) {
    const [reply] = await models.ForumReply.findOrCreate({
      where: { threadId: thread.id, userId: user.id, body },
      defaults: { parentId },
    });
    return reply;
  }

  const welcomeThread = await ensureThread('Announcements', taylor,
    'Welcome to ACG Hub — start here',
    'Welcome! New here? Introduce yourself, pin your favourite comic or novel, and check the Creator Corner for behind-the-scenes posts. Please keep spoilers behind chapter tags — mods will gently move untagged spoilers, no hard feelings.', true);
  await ensureReply(welcomeThread, aria,
    'Hi everyone! Aria here — Skyline Harbor updates every Friday. Happy to answer questions about the harbour-noir worldbuilding in Creator Corner.');
  await ensureReply(welcomeThread, kenji,
    'Kenji here (Starwoven Guild, Tuesdays). Glad to be on the same shelf as everyone — the road networks of this site are already friendlier than my guild’s.');

  const processThread = await ensureThread('Creator Corner', aria,
    'Skyline Harbor ch.3 pencils are done — process thread',
    'Chapter 3 pencils are finally done. The lantern-room two-page spread took four redraws; the harbour master’s face in the last panel changed three times before it stopped looking smug. Inks this week, colours next. Ask me anything about how the sky-train viaducts are drawn!');
  const processReply = await ensureReply(processThread, jordan,
    'The lantern room in ch.2 was already stunning — I cannot wait to see the two-page version. Are the viaducts drawn from photo reference?');
  await ensureReply(processThread, aria,
    'The viaducts are built from a little photo kit of Penang’s waterfront plus a lot of invented rivets. The lantern room is pure invention, sadly — no real lighthouse has that view.', processReply.id);
  await ensureReply(processThread, kenji,
    'Four redraws is rookie numbers. My guild hall establishing shot took nine. Looking forward to the inked version!');

  const weekendThread = await ensureThread('General Discussion', jordan,
    'What are you reading this weekend?',
    'Finishing The Lighthouse Ledger ch.2 tonight, then Starwoven Guild ch.3 for the toll-road payoff. What is on everyone else’s stack? Bonus points for a hidden gem nobody has mentioned yet.');
  await ensureReply(weekendThread, aria,
    'Behind the scenes I am re-reading old ledger entries for continuity — ch.3 of the novel is where the handwriting mystery starts to crack open.');
  await ensureReply(weekendThread, taylor,
    'Reminder from your friendly mod: please tag spoilers by chapter in this thread. Weekend reading is sacred, but so is everyone’s first read.');

  const feedbackThread = await ensureThread('Feedback & Support', kenji,
    'Reader overlay on mobile is genuinely pleasant now',
    'Testing the overlay reader on my phone: chapter navigation, wrapping controls, and the full-screen layout all work in portrait. One nit — the novel text could use a touch more line height on small screens, but it is close.');
  await ensureReply(feedbackThread, taylor,
    'Thanks for the detailed report! Logging the line-height nit for the next reader polish pass. Portrait full-screen was priority one, so this is great to hear.');

  // --- Feed posts, likes, comments -----------------------------------------
  async function ensureFeedPost(author, postContent, defaults = {}) {
    const [post] = await models.FeedPost.findOrCreate({
      where: { authorId: author.id, postContent },
      defaults,
    });
    return post;
  }

  const skylinePost = await ensureFeedPost(aria,
    'Skyline Harbor chapter 3 is live — “The Ledger and the Lantern”. Mina finally confronts the harbour master. Supporters voted on the cliffhanger panel; results inside. Link in the comments!',
    { contentId: skyline.id, mediaUrl: 'https://picsum.photos/seed/demo-sh5/800/600' });
  const ledgerPost = await ensureFeedPost(aria,
    'Lighthouse Ledger ch.3 is up on the site: “The Keeper’s Hand”. Three years of missing hours, one falsified coast. Novel readers — what is your theory on the gap in the weather column?',
    { contentId: ledger.id });
  const starwovenPost = await ensureFeedPost(kenji,
    'Starwoven Guild ch.3 “The Guildmaster’s Toll” just dropped. Aiko meets the gatekeeper who remembers every road he has ever forgotten. The guild hall spread is up in the gallery too.',
    { contentId: starwoven.id, artworkId: guildHallArt.id, mediaUrl: 'https://picsum.photos/seed/demo-sw5/800/600' });
  const jordanPost = await ensureFeedPost(jordan,
    'Weekend reading stack: Lighthouse Ledger ch.2 (that second key!!) and Starwoven Guild ch.3. Subscribed to both creators and I regret nothing. What are you all reading?');
  await ensureFeedPost(taylor,
    'Community reminder: tag your spoilers by chapter, credit other artists when you repost studies, and report first — mods handle the rest. Thank you for keeping ACG Hub welcoming.',
    { isPinned: true });

  const likes = [
    [jordan, 'feed_post', skylinePost.id], [kenji, 'feed_post', skylinePost.id],
    [jordan, 'feed_post', ledgerPost.id], [aria, 'feed_post', starwovenPost.id],
    [jordan, 'artwork', guildHallArt.id], [taylor, 'forum_thread', welcomeThread.id],
    [aria, 'forum_thread', processThread.id],
  ];
  for (const [user, targetType, targetId] of likes) {
    // eslint-disable-next-line no-await-in-loop
    await models.Like.findOrCreate({ where: { userId: user.id, targetType, targetId } });
  }

  async function ensureComment(user, targetType, targetId, body) {
    const [comment] = await models.Comment.findOrCreate({
      where: { userId: user.id, targetType, targetId, body },
      defaults: {},
    });
    return comment;
  }

  await ensureComment(jordan, 'feed_post', skylinePost.id,
    'That last panel! The lantern light flickers exactly twice. Instant re-read.');
  await ensureComment(kenji, 'feed_post', skylinePost.id,
    'The viaduct perspective in ch.3 is the best in the series so far.');
  await ensureComment(aria, 'feed_post', starwovenPost.id,
    'The guild hall at dawn is gorgeous, Kenji. Toll bells morning light supremacy.');
  await ensureComment(taylor, 'feed_post', jordanPost.id,
    'Strong weekend stack. Spoiler tags appreciated for anyone still catching up!');

  const chapter1 = await models.Chapter.findOne({
    where: { contentId: skyline.id, chapterNumber: 1 },
  });
  if (chapter1) {
    await ensureComment(jordan, 'chapter', chapter1.id,
      'From Jordan (subscriber): the sky-train arrival spread still stops me every time — best opening page on the site.');
  }

  // --- Messages --------------------------------------------------------------
  await ensureMessage(models, jordan, aria,
    'Hi Aria! Just finished Skyline Harbor chapter 2 — the lighthouse reveal in the last panel got me.', daysFromNow(-2));
  await ensureMessage(models, aria, jordan,
    'Thank you! Mina’s next choice in ch.3 is the one I have been waiting to draw all arc.', daysFromNow(-2));
  await ensureMessage(models, jordan, aria,
    'I subscribed to Supporter so I can vote in the next poll. Team lighthouse, always.', daysFromNow(-1));
  await ensureMessage(models, aria, jordan,
    'You are the best — the poll goes live Friday right after the chapter drops.', daysFromNow(-1));

  await models.MessageRequest.findOrCreate({
    where: { requesterId: aria.id, recipientId: jordan.id },
    defaults: { status: 'accepted' },
  });
  await models.MessageRequest.findOrCreate({
    where: { requesterId: kenji.id, recipientId: jordan.id },
    defaults: { status: 'pending' },
  });
  await models.MessageRequest.findOrCreate({
    where: { requesterId: jordan.id, recipientId: taylor.id },
    defaults: { status: 'pending' },
  });

  // --- Reports (open / reviewing / resolved) --------------------------------
  await models.Report.findOrCreate({
    where: { reporterId: jordan.id, targetType: 'content', targetId: skyline.id, category: 'other' },
    defaults: {
      reason: 'Demo report: cover image is a placeholder and should be replaced before launch.',
      status: 'open',
    },
  });
  await models.Report.findOrCreate({
    where: { reporterId: kenji.id, targetType: 'feed_post', targetId: jordanPost.id, category: 'other' },
    defaults: {
      reason: 'Demo report: weekend reading post discusses a chapter-2 reveal without a spoiler tag.',
      status: 'reviewing', reviewedBy: taylor.id,
    },
  });
  await models.Report.findOrCreate({
    where: { reporterId: aria.id, targetType: 'artwork', targetId: guildHallArt.id, category: 'copyright' },
    defaults: {
      reason: 'Demo report: guild hall study initially reposted my harbour background study without credit; attribution has since been discussed and added.',
      status: 'resolved', reviewedBy: taylor.id,
      resolutionNote: 'Creators discussed it directly and attribution was added. Resolved with no removal.',
      resolvedAt: daysFromNow(-1),
    },
  });

  // --- Ads -------------------------------------------------------------------
  await models.AdPost.findOrCreate({
    where: { adTitle: 'ACG Hub Creator Weekend — digital bundles up to 20% off' },
    defaults: {
      adminId: admin.id,
      adContent: 'This weekend only: creator digital bundles (Skyline Harbor Vol. 1, Starwoven Guild Vol. 1) discounted in the marketplace. Support the artists directly — no middleman fees on bundles.',
      mediaUrl: 'https://picsum.photos/seed/demo-creatorweekend/800/400',
      targetAudience: 'all readers', frequency: 3, status: 'active',
      startDate: daysFromNow(-1), endDate: daysFromNow(6),
    },
  });
  await models.AdPost.findOrCreate({
    where: { adTitle: 'Paper & Panel KL 2026 — creator alley applications open' },
    defaults: {
      adminId: admin.id,
      adContent: 'Paper & Panel KL returns this December. Creator alley tables, live drawing stage, and the ACG Hub zine wall. Applications close end of month.',
      mediaUrl: 'https://picsum.photos/seed/demo-paperpanel/800/400',
      targetAudience: 'creators', frequency: 2, status: 'active',
      startDate: daysFromNow(-3), endDate: daysFromNow(27),
    },
  });
};
