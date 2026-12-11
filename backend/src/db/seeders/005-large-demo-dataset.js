// Large deterministic demo dataset (genzo_* users) built on 002-004 personas:
// +120 users, ~600 follows, 45 series/~450 chapters, 150 artworks, ~90 tiers,
// ~120 items, ~350 subscriptions, ~250 purchases, ~180 tips, 300 posts,
// ~900 comments, ~4000 likes, 12 forum categories/180 threads/~900 replies,
// ~40 reports, ~25 conversations/~300 messages, ~500 notifications, 8 ads.
// Distributions are power-law-ish (popular creators/posts attract most
// engagement), timestamps are backdated ~180 days, and all text comes from
// localized fragment pools (en/ms/zh/ja) — no lorem ipsum, no real PII.
// Idempotent: every row carries a deterministic natural key that is checked
// against the database before insert, so re-runs add nothing. Double-gated on
// production: requires DEMO_SEED=1 AND LARGE_SEED=1 (locally: LARGE_SEED=1).
// Cleanup: node scripts/clean-large-seed.js (deletes only genzo_* rows).
const { Op } = require('sequelize');
const password = require('../../utils/password');
const { slugify } = require('../../utils/slug');
const { GENRES } = require('../../modules/content/genres');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo1234!';

// --- Deterministic PRNG (mulberry32). No unseeded randomness anywhere. ------
const rng = (() => {
  let state = 2194 >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const chance = (p) => rng() < p;
const intBetween = (min, max) => min + Math.floor(rng() * (max - min + 1));
const daysAgoDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setSeconds(d.getSeconds() - Math.floor(rng() * 3600));
  return d;
};
const daysAgoFloat = (maxDays) => Math.floor(rng() * rng() * maxDays); // skew recent

// Popularity order: shuffled ids get weight 1/(rank+1)^1.15 (power law).
function popularityWeights(ids) {
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const weights = new Map();
  shuffled.forEach((id, rank) => weights.set(id, 1 / ((rank + 1) ** 1.15)));
  return weights;
}
function weightedPickDistinct(weightMap, count, exclude = new Set()) {
  const entries = [...weightMap.entries()].filter(([id]) => !exclude.has(id));
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  const chosen = new Set();
  let guard = 0;
  while (chosen.size < Math.min(count, entries.length) && guard < count * 40 + 40) {
    guard += 1;
    let r = rng() * total;
    for (const [id, w] of entries) {
      r -= w;
      if (r <= 0) { chosen.add(id); break; }
    }
  }
  return [...chosen];
}

// --- Localized fragment pools (en / ms / zh / ja) ----------------------------
const LANGS = ['en', 'ms', 'zh', 'ja'];
const POST_FRAGMENTS = {
  en: [
    'Chapter {n} just went live — the cliffhanger finally pays off.',
    'Work-in-progress from the studio desk today. Thoughts on the composition?',
    'Poll results are in and the lighthouse faction wins by a landslide.',
    'Re-reading the opening chapters and the foreshadowing is everywhere.',
    'New background study is up in the gallery. The harbour at dusk took nine passes.',
    'Thank you for 500 followers! Anniversary print drops this Friday.',
    'Behind the scenes: the redraw cascade that saved chapter {n}.',
    'Who else caught the tiny detail hidden in the last panel?',
    'Commission slots open for next month — two slots only.',
    'The sky-train viaduct sequence finally clicked after four redraws.',
    'Annotating the layers for supporters this weekend, process notes included.',
    'A quiet day in the studio: ink, tea, and a very patient model ship.',
    'Spoiler-free zone here, but that reveal in the ledger chapter…',
    'Character sheet update: new coat, new boots, same terrible decisions.',
    'Print proofs arrived and the colours are richer than the screen.',
    'Weekly question: which side character deserves their own arc?',
  ],
  ms: [
    'Bab {n} baru sahaja diterbitkan — akhirnya cliffhanger itu terjawab.',
    'Proses kerja dari studio hari ini. Pendapat anda tentang komposisinya?',
    'Keputusan undian sudah keluar dan kumpulan rumah api menang besar.',
    'Membaca semula bab pembuka, bayangan ceritanya memang di mana-mana.',
    'Latar baharu sudah dimuat naik ke galeri. Pelabuhan waktu senja mengambil sembilan pusingan.',
    'Terima kasih untuk 500 pengikut! Cetakan ulang tahun keluar Jumaat ini.',
    'Di sebalik tabir: lakar semula yang menyelamatkan bab {n}.',
    'Siapa lagi yang perasan butiran kecil dalam panel terakhir?',
    'Slot komisen bulan depan dibuka — hanya dua slot.',
    'Urutan jejambat kereta langit akhirnya menjadi selepas empat lakaran semula.',
    'Memberi anotasi pada lapisan untuk penyokong hujung minggu ini, termasuk nota proses.',
    'Hari yang tenang di studio: dakwat, teh, dan model kapal yang sangat sabar.',
    'Kawasan bebas spoiler, tetapi pendedahan dalam bab lejar itu…',
    'Kemas kini helaian watak: kot baharu, but baharu, keputusan yang sama buruknya.',
    'Bukti cetakan tiba dan warnanya lebih kaya daripada skrin.',
    'Soalan minggu ini: watak sampingan mana yang layak dapat arka sendiri?',
  ],
  zh: [
    '第 {n} 章刚刚更新——悬念终于揭晓了。',
    '今天工作室的草稿进度。构图方面有什么想法吗？',
    '投票结果出来了，灯塔派以压倒性优势获胜。',
    '重读开篇章节，伏笔真的是无处不在。',
    '新的背景练习已上传到画廊。黄昏的港口画了九遍才定稿。',
    '感谢 500 位粉丝！周年纪念印刷品本周五发售。',
    '幕后花絮：拯救第 {n} 章的那次重画。',
    '还有谁发现了最后一格里藏着的小细节？',
    '下个月的委托名额开放——只有两个名额。',
    '空轨高架桥的段落改了四次终于通顺了。',
    '这个周末为支持者标注图层，还附上制作笔记。',
    '工作室里安静的一天：墨水、茶，和一艘非常耐心的模型船。',
    '这里是无剧透区，但账本那章的揭晓……',
    '角色设定更新：新外套、新靴子，还是同样糟糕的决定。',
    '印刷样张到了，颜色比屏幕上更浓郁。',
    '本周问题：哪个配角最值得拥有自己的篇章？',
  ],
  ja: [
    '第{n}章が公開されました——気になる引きがついに回収されます。',
    '今日のスタジオ制作途中です。構図の感想を聞かせてください。',
    '投票結果が出て、灯台派が大差で勝ちました。',
    '冒頭章を読み直すと、伏線があちこちに仕込まれています。',
    '新しい背景習作をギャラリーに上げました。夕方の港は9回描き直しました。',
    'フォロワー500人ありがとうございます！記念プリントが金曜日に出ます。',
    '舞台裏：第{n}章を救った描き直しの連鎖。',
    '最後のコマに隠れた小さな細部に気づいた人はいますか？',
    '来月の依頼枠が空きました——2枠だけです。',
    '空鉄道のビアダクトの場面は4回の描き直しでやっと決まりました。',
    '今週末は支援者向けにレイヤー注釈と制作メモを公開します。',
    '静かなスタジオの一日：インク、お茶、そしてとても我慢強い模型船。',
    'ここはネタバレ禁止ですが、台帳の章の展開は……',
    'キャラクターシート更新：新しいコート、新しいブーツ、でも判断はいつも通り最悪です。',
    '試し刷りが届いて、色は画面より深いです。',
    '今週の質問：どの脇役に独立した物語を持たせるべきでしょう？',
  ],
};
const COMMENT_FRAGMENTS = {
  en: [
    'The timing on that reveal was perfect. Instant re-read.',
    'Caught the detail in the background — this series rewards attention.',
    'That panel composition is the best in the arc so far.',
    'Been here since chapter one and it keeps getting better.',
    'The colours in this chapter are unreal. Print when?',
    'Spoiler-safe comment: the pacing this week is masterful.',
    'I have read this three times already. The lantern scene!',
    'Supporter poll got this one exactly right.',
    'The sound-effect lettering alone deserves an award.',
    'Sharing this with everyone who will listen.',
    'That quiet final page said more than the dialogue.',
    'The redraws were worth it. This looks polished.',
  ],
  ms: [
    'Masa pendedahan itu sempurna. Terus baca semula.',
    'Perasan butiran dalam latar — siri ini memang menggembirakan orang teliti.',
    'Komposisi panel itu yang terbaik dalam arka ini setakat ini.',
    'Dari bab pertama lagi dan ia makin baik.',
    'Warna dalam bab ini luar biasa. Cetakan bila?',
    'Komen bebas spoiler: rentak minggu ini memang hebat.',
    'Saya dah baca tiga kali. Adegan tanglung itu!',
    'Undian penyokong memang tepat kali ini.',
    'Huruf kesan bunyi itu sendiri layak dapat anugerah.',
    'Saya kongsi ini dengan semua orang yang sudi dengar.',
    'Halaman akhir yang senyap itu bercerita lebih daripada dialog.',
    'Lakaran semula itu berbaloi. Hasilnya sangat kemas.',
  ],
  zh: [
    '这个揭晓的时机太完美了，立刻重读。',
    '注意到背景里的小细节——这部作品值得细看。',
    '这格的构图是目前整个篇章里最好的。',
    '从第一章追到现在，一集比一集好。',
    '这一章的色彩太惊人了，什么时候出印刷版？',
    '无剧透评论：这一周的节奏掌控得炉火纯青。',
    '已经读了三遍。那盏灯的场景！',
    '支持者投票这次选得完全正确。',
    '光是音效字的设计就值得一个奖。',
    '要分享给所有愿意听的人。',
    '最后那安静的一页比台词更有力量。',
    '重画完全值得，这次的完成度很高。',
  ],
  ja: [
    'その明かしのタイミングが完璧でした。すぐ読み直しました。',
    '背景の細部に気づきました——この作品は丁寧に読む価値があります。',
    'そのコマの構図はこの編で一番です。',
    '第1章から追っていて、回を追うごとに良くなっています。',
    'この章の色は信じられないほどです。プリントはいつですか？',
    'ネタバレなしで感想：今週のテンポは見事です。',
    'もう3回読みました。灯りの場面が！',
    '支援者投票の結果は完全に正しかったです。',
    '効果音のレタリングだけでも賞に値します。',
    '聞いてくれる人全員にシェアします。',
    '静かな最終ページが台詞より多くを語っていました。',
    '描き直しの価値がありました。仕上がりが丁寧です。',
  ],
};
const MESSAGE_FRAGMENTS = {
  en: [
    'Hi! Just finished the newest chapter — that ending got me.',
    'Thank you for reading! The next chapter is already in ink.',
    'Quick question about the supporter poll — when does voting close?',
    'Sending you the print file tonight, full resolution.',
    'Loved the background study you posted. The harbour light is perfect.',
    'Can we schedule the commission sketch call for Thursday?',
    'Your comment on the last chapter made my whole week.',
    'I will have the annotated layers ready by the weekend.',
    'Agree about the cliffhanger — team lighthouse forever.',
    'Sharing the corrected proof tomorrow morning.',
  ],
  ms: [
    'Hai! Baru habis baca bab terbaru — pengakhiran itu memang kena.',
    'Terima kasih kerana membaca! Bab seterusnya sudah di peringkat dakwat.',
    'Soalan ringkas tentang undian penyokong — bila undian ditutup?',
    'Saya hantar fail cetakan malam ini, resolusi penuh.',
    'Suka latar yang anda poskan. Cahaya pelabuhan itu sempurna.',
    'Bolehkah kita jadualkan panggilan lakaran komisen untuk Khamis?',
    'Komen anda tentang bab terakhir menceriakan minggu saya.',
    'Lapisan beranotasi akan siap menjelang hujung minggu.',
    'Setuju tentang cliffhanger — selamanya pasukan rumah api.',
    'Saya kongsi bukti pembetulan esok pagi.',
  ],
  zh: [
    '你好！刚看完最新一章——结尾太打动我了。',
    '谢谢你的阅读！下一章已经在上墨了。',
    '关于支持者投票有个小问题——什么时候截止？',
    '今晚把印刷文件发给你，全分辨率。',
    '很喜欢你发的背景练习。港口的光线太完美了。',
    '委托草稿电话可以定在周四吗？',
    '你对上一章的评论让我开心了一整周。',
    '标注图层会在周末前准备好。',
    '同意那个悬念——永远站灯塔派。',
    '明早分享修正后的样张。',
  ],
  ja: [
    'こんにちは！最新章を読み終えました——あの結末に心を奪われました。',
    '読んでいただいてありがとうございます！次の章はすでにインク入れ中です。',
    '支援者投票について質問です——投票締切はいつですか？',
    '今夜プリント用ファイルを送ります、フル解像度で。',
    '投稿された背景習作が素敵でした。港の光が完璧です。',
    '依頼スケッチの電話は木曜日にできますか？',
    '前章へのコメントで一週間幸せでした。',
    '注釈付きレイヤーは週末までに用意します。',
    'あの引きには同意です——灯台派永遠に。',
    '修正した試し刷りを明日の朝に共有します。',
  ],
};
const BIO_FRAGMENTS = {
  en: [
    'Comic artist posting process, prints, and weekly chapters.',
    'Novelist and harbour-noir enthusiast. New chapter every Friday.',
    'Weekend reader, poll voter, and print collector.',
    'Draws maps, guilds, and roads that refuse to be forgotten.',
    'Indie creator sharing studies, sketches, and studio notes.',
    'Here for the serials, the side characters, and the playlists.',
  ],
  ms: [
    'Artis komik berkongsi proses, cetakan dan bab mingguan.',
    'Penulis novel dan peminat noir pelabuhan. Bab baharu setiap Jumaat.',
    'Pembaca hujung minggu, pengundi undian, pengumpul cetakan.',
    'Melukis peta, guild dan jalan yang enggan dilupakan.',
    'Pencipta indie berkongsi kajian, lakaran dan nota studio.',
    'Di sini untuk siri, watak sampingan dan senarai main.',
  ],
  zh: [
    '连载漫画家，分享过程、印刷品和每周章节。',
    '小说作者，港口黑色题材爱好者。每周五更新新章节。',
    '周末读者，投票参与者，印刷品收藏家。',
    '画地图、公会和拒绝被遗忘的道路。',
    '独立创作者，分享习作、草图和工作室笔记。',
    '为连载、配角和播放列表而来。',
  ],
  ja: [
    '週刊漫画の制作過程やプリントを投稿しています。',
    '小説家で港ノワール好き。毎週金曜日に新章を公開。',
    '週末の読者で、投票とプリント収集が趣味です。',
    '地図とギルドと、忘れられることを拒む道を描きます。',
    'インディーズ作家で、習作やスケッチを共有しています。',
    '連載と脇役とプレイリストのためにここにいます。',
  ],
};
const CHAPTER_BODY_FRAGMENTS = {
  en: [
    'The ink was still wet when she found it, and the tide was already turning.',
    'Nobody on the coast kept a ledger like that one. That was the first lie.',
    'By low water the harbour had given up its secrets again: a crate, a gull, and a second key.',
    'She ran her thumb over the gap in the weather column and felt the room go quiet.',
    'The keeper changed his hand in the winter of the great fog, three years before she was born.',
    'Every light on the coast was recorded there — keeper, hour, fuel, weather. Every light except one.',
    '"You are not supposed to be reading that," said the harbour master, without looking up.',
    'Mina copied the missing hour into her notebook, twice, as if repetition could make it honest.',
  ],
  ms: [
    'Dakwatnya masih basah apabila dia menemuinya, dan air pasang sudah beralih.',
    'Tiada siapa di pantai menyimpan lejar sebegitu. Itu pembohongan pertama.',
    'Pada air surut pelabuhan telah menyerah rahsianya sekali lagi: sekotak, seekor camar, dan kunci kedua.',
    'Dia mengusap ruang kosong dalam lajur cuaca dan merasakan bilik itu menjadi senyap.',
    'Penjaga menukar tulisannya pada musim dingin kabus besar, tiga tahun sebelum dia lahir.',
    'Setiap lampu di pantai direkodkan di situ — penjaga, jam, bahan api, cuaca. Setiap lampu kecuali satu.',
    '"Anda tidak sepatutnya membaca itu," kata ketua pelabuhan, tanpa mengangkat kepala.',
    'Mina menyalin jam yang hilang ke dalam buku notanya, dua kali, seolah-olah pengulangan boleh menjadikannya jujur.',
  ],
  zh: [
    '她发现它时墨迹还没干，潮水已经在转了。',
    '海岸上没有人像那样记账本。那是第一个谎言。',
    '退潮时港口再次交出了秘密：一个木箱、一只海鸥，和第二把钥匙。',
    '她的拇指划过天气栏的空白处，房间一下子安静下来。',
    '守灯人在大雾那年冬天换了笔迹，那是她出生前的三年。',
    '海岸上每一盏灯都记录在册——守灯人、时刻、燃料、天气。除了一盏。',
    '“你不该读那个，”港务长头也不抬地说。',
    '米娜把缺失的那个时刻抄进笔记本，抄了两遍，好像重复就能让它诚实起来。',
  ],
  ja: [
    '彼女が見つけたとき、インクはまだ乾いておらず、潮はすでに引いていました。',
    '海岸でそんな台帳を付けている者はいませんでした。それが最初の嘘でした。',
    '潮が引くと港は再び秘密を明かしました：木箱一箱、カモメ一羽、そして二番目の鍵。',
    '彼女は天気欄の空白を親指でなぞり、部屋が静まり返るのを感じました。',
    '守人は大霧の冬に筆跡を変えました。彼女が生まれる三年前のことです。',
    '海岸の灯りはすべて記録されていました——守人、時刻、燃料、天気。ひとつを除いて。',
    '「それを読んではいけません」港務長は顔も上げずに言いました。',
    'ミーナは欠けた時刻をノートに書き写しました、二度。繰り返せば正直になるかのように。',
  ],
};
const REPORT_REASONS = {
  en: [
    'Reposted my background study without credit or permission.',
    'Comments are turning into personal attacks on other readers.',
    'The post is selling counterfeit prints in the comments.',
    'Repeatedly posting the same advertisement thread.',
    'Harassment directed at a creator in the replies.',
    'Possible stolen art being sold as original commissions.',
  ],
  ms: [
    'Menyiar semula kajian latar saya tanpa kredit atau kebenaran.',
    'Komen berubah menjadi serangan peribadi terhadap pembaca lain.',
    'Siaran itu menjual cetakan tiruan dalam komen.',
    'Berulang kali menyiarkan thread iklan yang sama.',
    'Gangguan yang ditujukan kepada pencipta dalam balasan.',
    'Kemungkinan seni curi dijual sebagai komisen asli.',
  ],
  zh: [
    '未经允许转载了我的背景习作，也没有署名。',
    '评论区变成了对其他读者的人身攻击。',
    '帖子在评论里出售盗版印刷品。',
    '反复发布同一条广告帖。',
    '回复中针对创作者的骚扰。',
    '疑似盗图冒充原创委托出售。',
  ],
  ja: [
    'クレジットも許可もなく私の背景習作を再投稿しました。',
    'コメントが他の読者への個人的な攻撃になっています。',
    '投稿のコメントで偽物のプリントを売っています。',
    '同じ広告スレッドを繰り返し投稿しています。',
    '返信の中で創作者への嫌がらせです。',
    '盗作をオリジナル依頼として販売している疑いがあります。',
  ],
};
const AD_SPECS = [
  ['ACG Creator Weekend — bundles up to 20% off', 'all readers'],
  ['Paper & Panel KL 2026 — creator alley applications open', 'creators'],
  ['Harbor-noir print drop: signed Skyline Harbor editions', 'all readers'],
  ['Starwoven Guild dice vaults back in stock', 'creators'],
  ['New reader guide: follow, subscribe, and set your language', 'all readers'],
  ['Supporter badges now show on your profile shelves', 'all readers'],
  ['Weekend reading lists from the community team', 'all readers'],
  ['Merch table: enamel pins and digital bundles restocked', 'creators'],
];
const TAG_POOL = ['harbor-noir', 'found-family', 'ongoing', 'fantasy', 'guild', 'mapwright', 'slice-of-life', 'mystery', 'romance', 'action', 'comedy', 'historical', 'horror', 'thriller', 'sci-fi', 'adventure', 'drama', 'serialized', 'weekly', 'process', 'background-study', 'character-design', 'print-drop', 'poll', 'wips', 'worldbuilding'];
const SERIES_ADJ = ['Paper', 'Silent', 'Neon', 'Velvet', 'Amber', 'Iron', 'Paper', 'Quiet', 'Crimson', 'Hollow', 'Golden', 'Frozen', 'Scarlet'];
const SERIES_NOUN = ['Harbor', 'Archive', 'Garden', 'Ledger', 'Lantern', 'Cartographer', 'Violin', 'Atlas', 'Market', 'Chronicle', 'Compass', 'Rebellion', 'Orchard', 'Signal', 'Brigade'];
const CHAPTER_TITLES = ['The First Crossing', 'A Ledger of Small Hours', 'What the Tide Keeps', 'The Lantern Room', 'A Map That Waits', 'The Toll Bell', 'Letters Never Sent', 'The Night Market', 'A Quiet Reckoning', 'The Second Key', 'Paper Boats', 'The Long Platform'];
const CATEGORY_SPECS = [
  ['Weekend Reads Club', 'Casual weekend reading stacks and recommendations.'],
  ['Process & WIP Corner', 'Work in progress, redraws, and studio notes.'],
  ['Harbor & Guild Lore', 'Spoiler-tagged lore discussion for serial worlds.'],
  ['Print & Merch Swap', 'Prints, pins, bundles, and marketplace finds.'],
  ['Newcomer Introductions', 'Say hello and pin your favourite series.'],
  ['Fanworks & Studies', 'Fan studies and credited repost discussions.'],
  ['Polls & Predictions', 'Chapter polls, theories, and gentle wagers.'],
  ['Reader Feedback', 'Overlay reader, library, and account feedback.'],
  ['Creator Business', 'Commissions, pricing, and creator tooling chat.'],
  ['Language Corner', 'Translations, terminology, and reading in four languages.'],
  ['Event Meetups', 'Conventions, zine walls, and meetups.'],
  ['Off-Topic Lounge', 'Film, games, music, and everything adjacent.'],
];
const THREAD_TOPIC = {
  en: ['your favourite cliffhanger', 'the best side character', 'print vs digital', 'the new chapter timing', 'background art details', 'reader overlay on mobile', 'commission pricing', 'the harbour-noir timeline', 'fan theories for the finale'],
  ms: ['cliffhanger kegemaran anda', 'watak sampingan terbaik', 'cetakan lawan digital', 'masa bab baharu', 'butiran seni latar', 'pembaca overlay mudah alih', 'harga komisen', 'garis masa harbor-noir', 'teori peminat untuk penamat'],
  zh: ['你最喜欢的悬念', '最好的配角', '印刷版还是电子版', '新章节的发布时间', '背景美术细节', '手机端阅读器', '委托价格', '港口黑色世界观时间线', '粉丝对结局的推测'],
  ja: ['お気に入りの引き', '最高の脇役', 'プリント版と電子版', '新章の公開タイミング', '背景美術の細部', 'モバイル版リーダー', '依頼の価格', '港ノワールの時系列', '最終話へのファン予想'],
};
const NAMES = {
  en: { first: ['Amelia', 'Noah', 'Priya', 'Daniel', 'Mei', 'Lucas', 'Sofia', 'Ethan', 'Aisha', 'Ryan', 'Grace', 'Omar', 'Lily', 'Victor', 'Nina', 'Adam'], last: ['Tan', 'Lee', 'Smith', 'Patel', 'Wong', 'Lim', 'Johnson', 'Ahmad', 'Chen', 'Kumar', 'Brown', 'Ng', 'Garcia', 'Singh', 'Ong', 'Teo'] },
  ms: { first: ['Ahmad', 'Siti', 'Nurul', 'Farhan', 'Aina', 'Hafiz', 'Farah', 'Amir', 'Nadia', 'Zulfa', 'Hana', 'Imran'], last: ['Abdullah', 'Ismail', 'Rahman', 'Yusof', 'Ali', 'Osman', 'Hassan', 'Ibrahim', 'Salleh', 'Majid'] },
  zh: { first: ['小宇', '晓彤', '子涵', '雨泽', '欣怡', '浩然', '诗琪', '子墨', '一诺', '思远'], last: ['李', '王', '张', '刘', '陈', '杨', '黄', '周', '吴', '徐'] },
  ja: { first: ['太郎', '花子', '健一', '美咲', '翔太', '凛', '蓮', '陽菜', '悠真', '結衣'], last: ['佐藤', '鈴木', '高橋', '田中', '渡辺', '伊藤', '山本', '中村', '小林', '加藤'] },
};
const COUNTRIES = { en: ['MY', 'SG', 'US', 'GB', 'AU'], ms: ['MY', 'MY', 'SG', 'ID'], zh: ['MY', 'SG', 'TW', 'HK', 'CN'], ja: ['JP', 'JP', 'MY'] };
const LANG_WEIGHTS = [['en', 0.5], ['ms', 0.7], ['zh', 0.9], ['ja', 1]];
const pickLang = () => { const r = rng(); return LANG_WEIGHTS.find(([, w]) => r < w)[0]; };
const fillN = (text) => text.replace('{n}', String(intBetween(2, 12)));
const textFrom = (pool, sentences) => Array.from({ length: sentences }, () => fillN(pick(pool))).join(' ');

// --- Bulk helpers ------------------------------------------------------------
async function insertNew(Model, rows, keyOf, existing, chunkSize = 200) {
  const fresh = [];
  for (const row of rows) {
    const key = keyOf(row);
    if (existing.has(key)) continue;
    existing.add(key);
    fresh.push(row);
  }
  for (let i = 0; i < fresh.length; i += chunkSize) {
    // eslint-disable-next-line no-await-in-loop
    await Model.bulkCreate(fresh.slice(i, i + chunkSize), { ignoreDuplicates: true, timestamps: false });
  }
  return fresh.length;
}
async function fetchKeys(Model, where, attrs, keyOf) {
  const rows = await Model.findAll({ where, attributes: attrs, order: [['id', 'ASC']], raw: true });
  return new Set(rows.map(keyOf));
}
async function getUserByName(models, username) {
  const user = await models.User.findOne({ where: { username } });
  if (!user) throw new Error(`005-large-demo-dataset: user ${username} missing — run 002-demo-users first`);
  return user;
}
const inIds = (ids) => ({ [Op.in]: ids });
function pickWeightedUser(ids, excludeId) {
  let candidate = pick(ids);
  let guard = 0;
  while (excludeId != null && String(candidate) === String(excludeId) && guard < 20) {
    candidate = pick(ids);
    guard += 1;
  }
  return candidate;
}
module.exports = async (models) => {
  if (process.env.LARGE_SEED !== '1') {
    console.log('skipping large demo dataset (set LARGE_SEED=1 to run)');
    return;
  }
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_SEED !== '1') {
    console.log('skipping large demo dataset in production (needs DEMO_SEED=1 and LARGE_SEED=1)');
    return;
  }

  const hash = await password.hash(DEMO_PASSWORD);
  const personas = {};
  for (const name of ['aria_creator', 'kenji_author', 'jordan_reader', 'mod_taylor', 'demo_admin']) {
    // eslint-disable-next-line no-await-in-loop
    personas[name] = await getUserByName(models, name);
  }

  // --- Users: 35 creators, 75 readers, 6 moderators, 2 admins (genzo_*) -----
  const userSpecs = [];
  const addSpecs = (prefix, count, kind) => {
    for (let i = 1; i <= count; i += 1) {
      const lang = pickLang();
      const names = NAMES[lang];
      userSpecs.push({
        username: `${prefix}${String(i).padStart(3, '0')}`,
        email: `${prefix}${String(i).padStart(3, '0')}@example.test`,
        displayName: lang === 'zh' || lang === 'ja'
          ? `${pick(names.last)}${pick(names.first)}`
          : `${pick(names.first)} ${pick(names.last)}`,
        bio: textFrom(BIO_FRAGMENTS[lang], intBetween(1, 2)),
        role: kind === 'admin' ? 'admin' : 'user',
        language: lang,
        country: pick(COUNTRIES[lang]),
        kind,
      });
    }
  };
  addSpecs('genzo_c', 35, 'creator');
  addSpecs('genzo_r', 75, 'reader');
  for (let i = 1; i <= 6; i += 1) {
    const lang = pickLang();
    const names = NAMES[lang];
    userSpecs.push({
      username: `genzo_m${String(i).padStart(3, '0')}`,
      email: `genzo_m${String(i).padStart(3, '0')}@example.test`,
      displayName: `${pick(names.first)} (Mod)`,
      bio: textFrom(BIO_FRAGMENTS[lang], 1),
      role: 'user', language: lang, country: pick(COUNTRIES[lang]), kind: 'moderator',
    });
  }
  addSpecs('genzo_a', 2, 'admin');

  for (const spec of userSpecs) {
    // eslint-disable-next-line no-await-in-loop
    const [user] = await models.User.findOrCreate({
      where: { username: spec.username },
      defaults: {
        email: spec.email, passwordHash: hash, displayName: spec.displayName, bio: spec.bio,
        role: spec.role, accountStatus: 'active', language: spec.language, country: spec.country,
      },
    });
    spec.id = Number(user.id);
  }
  const byKind = (kind) => userSpecs.filter((s) => s.kind === kind);
  const creators = byKind('creator');
  const readers = byKind('reader');
  const moderators = byKind('moderator');
  const admins = byKind('admin');
  const genzoIds = userSpecs.map((s) => s.id);
  const personaIds = Object.values(personas).map((p) => Number(p.id));
  const actorIds = [...genzoIds, ...personaIds];
  const langOf = new Map(userSpecs.map((s) => [s.id, s.language]));
  for (const p of Object.values(personas)) langOf.set(Number(p.id), p.language || 'en');

  const roleByName = {};
  for (const roleName of ['user', 'creator', 'moderator', 'admin', 'forum_moderator', 'forum_owner']) {
    // eslint-disable-next-line no-await-in-loop
    const [role] = await models.Role.findOrCreate({ where: { roleName } });
    roleByName[roleName] = role;
  }
  const assignRole = async (userId, roleName, extra = {}) => {
    await models.UserRole.findOrCreate({
      where: { userId, roleId: roleByName[roleName].id, scopeType: extra.scopeType || null, scopeId: extra.scopeId || null },
      defaults: { assignedBy: personas.demo_admin.id, assignedAt: daysAgoDate(intBetween(60, 170)) },
    });
  };
  for (const spec of userSpecs) {
    // eslint-disable-next-line no-await-in-loop
    await assignRole(spec.id, 'user');
    if (spec.kind === 'creator') await assignRole(spec.id, 'creator');
    if (spec.kind === 'admin') await assignRole(spec.id, 'admin');
    // First four moderators are global; the last two get scoped grants below.
    if (spec.kind === 'moderator' && Number(spec.username.slice(-3)) <= 4) await assignRole(spec.id, 'moderator');
  }

  // --- Follows (~600, power-law popularity over creators) --------------------
  const creatorWeights = popularityWeights([...creators.map((s) => s.id), personas.aria_creator.id, personas.kenji_author.id]);
  const followKeys = await fetchKeys(models.Follow, { followerId: inIds(actorIds) }, ['followerId', 'followingId'],
    (r) => `${r.followerId}:${r.followingId}`);
  const followRows = [];
  const followerPool = [...userSpecs.filter((s) => s.kind !== 'admin').map((s) => s.id),
    personas.jordan_reader.id, personas.aria_creator.id, personas.kenji_author.id, personas.mod_taylor.id];
  for (const followerId of followerPool) {
    const wanted = 1 + Math.floor((rng() ** 2.2) * 12);
    const targets = weightedPickDistinct(creatorWeights, wanted, new Set([followerId]));
    for (const followingId of targets) {
      followRows.push({ followerId, followingId, createdAt: daysAgoDate(daysAgoFloat(170)) });
    }
  }
  const followsAdded = await insertNew(models.Follow, followRows, (r) => `${r.followerId}:${r.followingId}`, followKeys);

  // --- Tiers (~90) and items (~120) ------------------------------------------
  const tierBenefit = {
    en: ['Early chapters 48h before public release, subscriber polls, and a supporter badge.', 'Annotated process posts, layered source files monthly, and your name in the credits.', 'Everything in the lower tier, plus a signed mini-print twice a year.'],
    ms: ['Bab awal 48 jam sebelum keluaran awam, undian penyokong, dan lencana penyokong.', 'Siaran proses beranotasi, fail sumber berlapis setiap bulan, dan nama anda dalam kredit.', 'Semua dalam tier bawah, tambah cetakan mini ditandatangani dua kali setahun.'],
    zh: ['提前 48 小时阅读新章节、支持者投票和支持者徽章。', '带注释的制作过程帖、每月分层源文件，以及署名致谢。', '包含下级档位全部权益，外加一年两次的签名迷你印刷品。'],
    ja: ['公開48時間前の先行章、支援者投票、支援者バッジ。', '注釈付き制作投稿、月1回のレイヤー付きソース、クレジットへの掲載。', '下位ティアの全特典に、年に2回のサイン入りミニプリントを追加。'],
  };
  const itemTemplates = {
    en: [['Signed Print', 'merchandise'], ['Custom Portrait Commission', 'commission'], ['Digital Bundle Vol. 1', 'digital'], ['Enamel Pin — Studio Edition', 'merchandise']],
    ms: [['Cetakan Ditandatangani', 'merchandise'], ['Komisen Potret Tersuai', 'commission'], ['Bundle Digital Vol. 1', 'digital'], ['Pin Enamel — Edisi Studio', 'merchandise']],
    zh: [['签名印刷品', 'merchandise'], ['定制肖像委托', 'commission'], ['数字合集 Vol. 1', 'digital'], ['搪瓷徽章 — 工作室版', 'merchandise']],
    ja: [['サイン入りプリント', 'merchandise'], ['カスタムポートレート依頼', 'commission'], ['デジタルバンドル Vol. 1', 'digital'], ['エナメルピン — スタジオ版', 'merchandise']],
  };
  const tierNamePool = {
    en: ['Supporter', 'Studio Circle', 'Inner Circle'], ms: ['Penyokong', 'Lingkaran Studio', 'Lingkaran Dalam'],
    zh: ['支持者', '工作室圈', '核心圈'], ja: ['支援者', 'スタジオサークル', 'インナーサークル'],
  };
  const tierRows = [];
  const itemRows = [];
  for (const creator of creators) {
    const lang = creator.language;
    const tierCount = intBetween(2, 3);
    for (let t = 0; t < tierCount; t += 1) {
      tierRows.push({
        creatorId: creator.id,
        tierName: `${pick(tierNamePool[lang])} ${t + 1}`,
        price: [5, 15, 30][t] + intBetween(0, 4),
        currency: 'MYR', billingCycle: t === 2 && chance(0.3) ? 'yearly' : 'monthly',
        benefits: pick(tierBenefit[lang]),
        createdAt: daysAgoDate(intBetween(90, 175)), updatedAt: daysAgoDate(intBetween(0, 90)),
      });
    }
    const itemCount = intBetween(3, 4);
    for (let i = 0; i < itemCount; i += 1) {
      const [name, itemType] = itemTemplates[lang][i % itemTemplates[lang].length];
      itemRows.push({
        creatorId: creator.id,
        itemName: `${creator.displayName} — ${name}`,
        description: textFrom(POST_FRAGMENTS[lang], 2),
        price: itemType === 'commission' ? intBetween(35, 90) : intBetween(12, 45),
        itemType,
        mediaUrl: `https://picsum.photos/seed/genzo-item-${creator.id}-${i}/600/450`,
        createdAt: daysAgoDate(intBetween(60, 170)), updatedAt: daysAgoDate(intBetween(0, 60)),
      });
    }
  }
  const tierKeys = await fetchKeys(models.SubscriptionTier, { creatorId: inIds(creators.map((s) => s.id)) },
    ['creatorId', 'tierName'], (r) => `${r.creatorId}:${r.tierName}`);
  const tiersAdded = await insertNew(models.SubscriptionTier, tierRows, (r) => `${r.creatorId}:${r.tierName}`, tierKeys);
  const itemKeys = await fetchKeys(models.MarketplaceItem, { creatorId: inIds(creators.map((s) => s.id)) },
    ['creatorId', 'itemName'], (r) => `${r.creatorId}:${r.itemName}`);
  const itemsAdded = await insertNew(models.MarketplaceItem, itemRows, (r) => `${r.creatorId}:${r.itemName}`, itemKeys);

  const tiersByCreator = new Map();
  for (const tier of await models.SubscriptionTier.findAll({
    where: { creatorId: inIds(creators.map((s) => s.id)) }, order: [['id', 'ASC']], raw: true,
  })) {
    if (!tiersByCreator.has(Number(tier.creatorId))) tiersByCreator.set(Number(tier.creatorId), []);
    tiersByCreator.get(Number(tier.creatorId)).push(tier);
  }
  const itemsByCreator = new Map();
  for (const item of await models.MarketplaceItem.findAll({
    where: { creatorId: inIds(creators.map((s) => s.id)) }, order: [['id', 'ASC']], raw: true,
  })) {
    if (!itemsByCreator.has(Number(item.creatorId))) itemsByCreator.set(Number(item.creatorId), []);
    itemsByCreator.get(Number(item.creatorId)).push(item);
  }
  // --- Contents: 45 series, ~450 chapters, pages for visual chapters ----------
  const contentSpecs = [];
  creators.forEach((creator, idx) => {
    const count = idx < 10 ? 2 : 1; // first 10 creators carry a second series -> 45
    for (let s = 0; s < count; s += 1) {
      const lang = creator.language;
      const contentType = pick(['comic', 'manga', 'novel', 'comic', 'manga']);
      contentSpecs.push({
        creatorId: creator.id, lang, contentType,
        title: `${pick(SERIES_ADJ)} ${pick(SERIES_NOUN)} ${s ? 'II' : ''}`.trim(),
        description: textFrom(POST_FRAGMENTS[lang], intBetween(2, 3)),
        coverImage: `https://picsum.photos/seed/genzo-cover-${creator.id}-${s}/480/720`,
        status: 'published',
        isMature: chance(0.12),
        createdAt: daysAgoDate(intBetween(100, 179)), updatedAt: daysAgoDate(intBetween(0, 30)),
        chapters: intBetween(8, 12),
        genres: [...new Set([pick(GENRES).name, pick(GENRES).name])],
        tags: [...new Set([pick(TAG_POOL), pick(TAG_POOL), pick(TAG_POOL)])],
      });
    }
  });
  // Title uniqueness per creator for idempotent keys.
  const seenTitles = new Set();
  for (const spec of contentSpecs) {
    let title = spec.title;
    let n = 2;
    while (seenTitles.has(`${spec.creatorId}:${title}`)) { title = `${spec.title} ${n}`; n += 1; }
    seenTitles.add(`${spec.creatorId}:${title}`);
    spec.title = title;
  }
  const existingContentKeys = await fetchKeys(models.Content, { creatorId: inIds(creators.map((s) => s.id)) },
    ['creatorId', 'title'], (r) => `${r.creatorId}:${r.title}`);
  const contentRows = contentSpecs.filter((s) => !existingContentKeys.has(`${s.creatorId}:${s.title}`));
  for (let i = 0; i < contentRows.length; i += 200) {
    // eslint-disable-next-line no-await-in-loop
    await models.Content.bulkCreate(contentRows.slice(i, i + 200), { ignoreDuplicates: true, timestamps: false });
  }
  const contents = await models.Content.findAll({
    where: { creatorId: inIds(creators.map((s) => s.id)) }, order: [['id', 'ASC']], raw: true,
  });
  const contentByKey = new Map(contents.map((c) => [`${c.creatorId}:${c.title}`, c]));
  const specByKey = new Map(contentSpecs.map((s) => [`${s.creatorId}:${s.title}`, s]));

  const chapterRows = [];
  const pageRowsByChapterTitle = new Map();
  for (const spec of contentSpecs) {
    const content = contentByKey.get(`${spec.creatorId}:${spec.title}`);
    if (!content) continue;
    for (let ch = 1; ch <= spec.chapters; ch += 1) {
      const publishedAt = new Date(content.createdAt);
      publishedAt.setDate(publishedAt.getDate() + ch * intBetween(5, 9));
      if (publishedAt > new Date()) publishedAt.setDate(new Date().getDate() - intBetween(1, 20));
      const key = `${content.id}:${ch}`;
      const visual = spec.contentType !== 'novel';
      chapterRows.push({
        _key: key, _spec: spec, _ch: ch,
        contentId: Number(content.id), chapterNumber: ch,
        title: `${pick(CHAPTER_TITLES)} ${ch}`,
        contentBody: visual ? null : textFrom(CHAPTER_BODY_FRAGMENTS[spec.lang], 3),
        mediaUrl: visual ? `https://picsum.photos/seed/genzo-ch-${content.id}-${ch}-p1/800/1200` : null,
        publishedAt,
        createdAt: publishedAt, updatedAt: publishedAt,
      });
    }
  }
  const existingChapterKeys = await fetchKeys(models.Chapter, { contentId: inIds(contents.map((c) => Number(c.id))) },
    ['contentId', 'chapterNumber'], (r) => `${r.contentId}:${r.chapterNumber}`);
  const freshChapters = chapterRows.filter((r) => !existingChapterKeys.has(r._key));
  for (let i = 0; i < freshChapters.length; i += 200) {
    const slice = freshChapters.slice(i, i + 200).map(({ _key, _spec, _ch, ...row }) => row);
    // eslint-disable-next-line no-await-in-loop
    await models.Chapter.bulkCreate(slice, { ignoreDuplicates: true, timestamps: false });
  }
  const allChapters = await models.Chapter.findAll({
    where: { contentId: inIds(contents.map((c) => Number(c.id))) }, order: [['id', 'ASC']], raw: true,
  });
  const chapterByKey = new Map(allChapters.map((c) => [`${c.contentId}:${c.chapterNumber}`, c]));
  const pageRows = [];
  for (const row of freshChapters) {
    if (row._spec.contentType === 'novel') continue;
    const chapter = chapterByKey.get(row._key);
    if (!chapter) continue;
    for (let p = 1; p <= 3; p += 1) {
      pageRows.push({
        chapterId: Number(chapter.id), pageNumber: p,
        mediaUrl: `https://picsum.photos/seed/genzo-ch-${row.contentId}-${row._ch}-p${p}/800/1200`,
      });
    }
  }
  for (let i = 0; i < pageRows.length; i += 500) {
    // eslint-disable-next-line no-await-in-loop
    await models.ChapterPage.bulkCreate(pageRows.slice(i, i + 500), { ignoreDuplicates: true, timestamps: false });
  }

  // Tags + taggings (genres and tags) for the generated contents.
  const tagBySlug = new Map();
  const ensureTagRow = async (name, type) => {
    const slug = slugify(name);
    const key = `${type}:${slug}`;
    if (!tagBySlug.has(key)) {
      // eslint-disable-next-line no-await-in-loop
      const [tag] = await models.Tag.findOrCreate({ where: { type, slug }, defaults: { name } });
      tagBySlug.set(key, Number(tag.id));
    }
    return tagBySlug.get(key);
  };
  const taggingRows = [];
  for (const spec of contentSpecs) {
    const content = contentByKey.get(`${spec.creatorId}:${spec.title}`);
    if (!content) continue;
    for (const genre of spec.genres) taggingRows.push({ tagId: await ensureTagRow(genre, 'genre'), taggableType: 'content', taggableId: Number(content.id), createdAt: daysAgoDate(intBetween(60, 170)) }); // eslint-disable-line no-await-in-loop
    for (const tagName of spec.tags) taggingRows.push({ tagId: await ensureTagRow(tagName, 'tag'), taggableType: 'content', taggableId: Number(content.id), createdAt: daysAgoDate(intBetween(60, 170)) }); // eslint-disable-line no-await-in-loop
  }
  const taggingKeys = await fetchKeys(models.Tagging, { taggableType: 'content', taggableId: inIds(contents.map((c) => Number(c.id))) },
    ['tagId', 'taggableId'], (r) => `${r.tagId}:${r.taggableId}`);
  await insertNew(models.Tagging, taggingRows, (r) => `${r.tagId}:${r.taggableId}`, taggingKeys, 500);

  // --- Artworks: 150 -----------------------------------------------------------
  const artworkRows = [];
  const artworkTitleSeen = new Set();
  for (const creator of creators) {
    const perCreator = creator.id % 5 === 0 ? 5 : 4; // 35 creators -> ~150
    for (let i = 0; i < perCreator; i += 1) {
      let title = `${pick(SERIES_ADJ)} ${pick(SERIES_NOUN)} — Study ${i + 1}`;
      let guard = 0;
      while (artworkTitleSeen.has(`${creator.id}:${title}`) && guard < 10) {
        title = `${title} ${intBetween(2, 9)}`; guard += 1;
      }
      artworkTitleSeen.add(`${creator.id}:${title}`);
      artworkRows.push({
        creatorId: creator.id, title,
        description: textFrom(POST_FRAGMENTS[creator.language], intBetween(1, 2)),
        mediaUrl: `https://picsum.photos/seed/genzo-art-${creator.id}-${i}/800/600`,
        tags: [pick(TAG_POOL), pick(TAG_POOL)].join(','),
        visibility: chance(0.82) ? 'public' : (chance(0.5) ? 'subscribers' : 'private'),
        createdAt: daysAgoDate(intBetween(10, 175)), updatedAt: daysAgoDate(intBetween(0, 90)),
      });
    }
  }
  const artworkKeys = await fetchKeys(models.Artwork, { creatorId: inIds(creators.map((s) => s.id)) },
    ['creatorId', 'title'], (r) => `${r.creatorId}:${r.title}`);
  const artworksAdded = await insertNew(models.Artwork, artworkRows, (r) => `${r.creatorId}:${r.title}`, artworkKeys);
  const artworks = await models.Artwork.findAll({
    where: { creatorId: inIds(creators.map((s) => s.id)) }, order: [['id', 'ASC']], raw: true,
  });
  const artworksByCreator = new Map();
  for (const art of artworks) {
    if (!artworksByCreator.has(Number(art.creatorId))) artworksByCreator.set(Number(art.creatorId), []);
    artworksByCreator.get(Number(art.creatorId)).push(art);
  }
  const contentsByCreator = new Map();
  for (const content of contents) {
    if (!contentsByCreator.has(Number(content.creatorId))) contentsByCreator.set(Number(content.creatorId), []);
    contentsByCreator.get(Number(content.creatorId)).push(content);
  }
  // --- Feed posts: 300 (comments ~900, likes ~4000, shares ~300) --------------
  const postAuthorWeights = popularityWeights([
    ...creators.map((s) => s.id), ...creators.map((s) => s.id),
    ...readers.map((s) => s.id), ...moderators.map((s) => s.id),
    personas.aria_creator.id, personas.kenji_author.id, personas.jordan_reader.id, personas.mod_taylor.id,
  ]);
  const postAuthorEntries = [...postAuthorWeights.entries()];
  const pickPostAuthor = () => {
    let r = rng() * postAuthorEntries.reduce((s, [, w]) => s + w, 0);
    for (const [id, w] of postAuthorEntries) { r -= w; if (r <= 0) return id; }
    return postAuthorEntries[0][0];
  };
  const postRows = [];
  const seenPostKeys = new Set();
  for (let i = 0; i < 300; i += 1) {
    const authorId = pickPostAuthor();
    const lang = langOf.get(authorId) || 'en';
    let body = textFrom(POST_FRAGMENTS[lang], intBetween(1, 3));
    let guard = 0;
    while (seenPostKeys.has(`${authorId}:${body}`) && guard < 8) {
      body = `${body} ${textFrom(COMMENT_FRAGMENTS[lang], 1)}`; guard += 1;
    }
    seenPostKeys.add(`${authorId}:${body}`);
    const creatorTiers = tiersByCreator.get(authorId) || [];
    const locked = creatorTiers.length > 0 && chance(0.1);
    const myContents = contentsByCreator.get(authorId) || [];
    const myArtworks = artworksByCreator.get(authorId) || [];
    const created = daysAgoDate(daysAgoFloat(175));
    postRows.push({
      authorId, postContent: body,
      contentId: myContents.length && chance(0.4) ? pick(myContents).id : null,
      artworkId: myArtworks.length && chance(0.3) ? pick(myArtworks).id : null,
      requiredTierId: locked ? creatorTiers[0].id : null,
      mediaUrl: chance(0.4) ? `https://picsum.photos/seed/genzo-post-${i}/800/600` : null,
      moderationStatus: chance(0.95) ? 'visible' : 'hidden',
      isPinned: chance(0.03),
      createdAt: created, updatedAt: created,
    });
  }
  const postKeysExisting = await fetchKeys(models.FeedPost, { authorId: inIds(actorIds) },
    ['authorId', 'postContent'], (r) => `${r.authorId}:${r.postContent}`);
  const postsAdded = await insertNew(models.FeedPost, postRows, (r) => `${r.authorId}:${r.postContent}`, postKeysExisting);
  const posts = await models.FeedPost.findAll({
    where: { authorId: inIds(actorIds) }, order: [['id', 'ASC']], raw: true,
  });
  const postWeights = popularityWeights(posts.map((p) => Number(p.id)));
  const everyone = [...actorIds];

  const commentRows = [];
  const commentKeysExisting = await fetchKeys(models.Comment, { userId: inIds(actorIds) },
    ['userId', 'targetType', 'targetId', 'body'], (r) => `${r.userId}:${r.targetType}:${r.targetId}:${r.body}`);
  const seenCommentKeys = new Set(commentKeysExisting);
  for (const post of posts) {
    const count = 1 + Math.floor((rng() ** 1.8) * 6);
    for (let c = 0; c < count; c += 1) {
      const userId = pickWeightedUser(everyone, Number(post.authorId));
      const body = textFrom(COMMENT_FRAGMENTS[langOf.get(userId) || 'en'], chance(0.3) ? 2 : 1);
      const key = `${userId}:feed_post:${post.id}:${body}`;
      // Draw all randomness BEFORE the dedupe skip so re-runs consume the PRNG
      // stream identically (idempotency); insertNew applies the DB dedupe.
      const created = new Date(post.createdAt);
      created.setHours(created.getHours() + intBetween(1, 72));
      if (created > new Date()) created.setDate(new Date().getDate() - intBetween(0, 2));
      if (seenCommentKeys.has(key)) continue;
      seenCommentKeys.add(key);
      commentRows.push({
        userId, targetType: 'feed_post', targetId: Number(post.id), parentId: null, body,
        createdAt: created, updatedAt: created,
      });
    }
  }
  const commentsAdded = await insertNew(models.Comment, commentRows,
    (r) => `${r.userId}:${r.targetType}:${r.targetId}:${r.body}`, commentKeysExisting);
  // Threaded replies against freshly seeded comments (second pass).
  const topComments = await models.Comment.findAll({
    where: { userId: inIds(actorIds), targetType: 'feed_post', parentId: null }, order: [['id', 'ASC']], raw: true,
  });
  const replyRows = [];
  for (const parent of topComments) {
    if (!chance(0.18)) continue;
    const userId = pickWeightedUser(everyone, Number(parent.userId));
    const created = new Date(parent.createdAt);
    created.setHours(created.getHours() + intBetween(1, 48));
    if (created > new Date()) created.setDate(new Date().getDate());
    replyRows.push({
      userId, targetType: 'feed_post', targetId: Number(parent.targetId), parentId: Number(parent.id),
      body: textFrom(COMMENT_FRAGMENTS[langOf.get(userId) || 'en'], 1),
      createdAt: created, updatedAt: created,
    });
  }
  await insertNew(models.Comment, replyRows, (r) => `${r.userId}:${r.targetType}:${r.targetId}:${r.body}`, commentKeysExisting);

  const likeRows = [];
  const likeKeys = await fetchKeys(models.Like, { userId: inIds(actorIds) },
    ['userId', 'targetType', 'targetId'], (r) => `${r.userId}:${r.targetType}:${r.targetId}`);
  for (const post of posts) {
    const popularity = postWeights.get(Number(post.id)) || 0.01;
    const count = Math.min(150, Math.round(popularity * 1500 * (0.4 + rng())));
    const likers = weightedPickDistinct(popularityWeights(everyone), count, new Set([Number(post.authorId)]));
    for (const userId of likers) {
      const created = new Date(post.createdAt);
      created.setHours(created.getHours() + intBetween(1, 240));
      if (created > new Date()) created.setDate(new Date().getDate() - intBetween(0, 1));
      likeRows.push({ userId, targetType: 'feed_post', targetId: Number(post.id), createdAt: created });
    }
  }
  for (const art of artworks) {
    const count = intBetween(0, 6);
    const likers = weightedPickDistinct(popularityWeights(everyone), count, new Set([Number(art.creatorId)]));
    for (const userId of likers) {
      likeRows.push({
        userId, targetType: 'artwork', targetId: Number(art.id),
        createdAt: daysAgoDate(daysAgoFloat(160)),
      });
    }
  }
  const likesAdded = await insertNew(models.Like, likeRows, (r) => `${r.userId}:${r.targetType}:${r.targetId}`, likeKeys);

  const shareKeys = await fetchKeys(models.Share, { userId: inIds(actorIds) },
    ['userId', 'postId'], (r) => `${r.userId}:${r.postId}`);
  const shareRows = [];
  for (let i = 0; i < 300; i += 1) {
    const userId = pick(everyone);
    const post = pick(posts);
    if (Number(post.authorId) === userId) continue;
    shareRows.push({
      userId, postId: Number(post.id),
      comment: chance(0.4) ? textFrom(COMMENT_FRAGMENTS[langOf.get(userId) || 'en'], 1).slice(0, 500) : null,
      createdAt: daysAgoDate(daysAgoFloat(170)),
    });
  }
  const sharesAdded = await insertNew(models.Share, shareRows, (r) => `${r.userId}:${r.postId}`, shareKeys);

  // --- Forum: 12 categories, 180 threads, ~900 replies -----------------------
  const categoryOwners = [
    moderators[0], moderators[1], personas.mod_taylor, personas.demo_admin,
    creators[0], creators[1], readers[0], readers[1],
    moderators[2], creators[2], admins[0], personas.aria_creator,
  ];
  const categoryRows = CATEGORY_SPECS.map(([categoryName, description], i) => ({
    categoryName, description, ownerId: Number(categoryOwners[i].id),
    createdAt: daysAgoDate(intBetween(100, 175)),
  }));
  const categoryKeys = await fetchKeys(models.ForumCategory, {}, ['categoryName'], (r) => r.categoryName);
  await insertNew(models.ForumCategory, categoryRows, (r) => r.categoryName, categoryKeys);
  const categories = await models.ForumCategory.findAll({
    where: { categoryName: inIds(CATEGORY_SPECS.map(([n]) => n)) }, order: [['id', 'ASC']], raw: true,
  });
  // Scoped grants so seeded owners/mods manage their own categories.
  for (const category of categories) {
    if (Number(category.ownerId) !== Number(personas.demo_admin.id)) {
      // eslint-disable-next-line no-await-in-loop
      await assignRole(Number(category.ownerId), 'forum_owner', { scopeType: 'forum_category', scopeId: Number(category.id) });
    }
  }
  if (categories.length >= 2 && moderators[4] && moderators[5]) {
    await assignRole(moderators[4].id, 'forum_moderator', { scopeType: 'forum_category', scopeId: Number(categories[0].id) });
    await assignRole(moderators[5].id, 'forum_moderator', { scopeType: 'forum_category', scopeId: Number(categories[1].id) });
  }

  const threadRows = [];
  const threadTitleSeen = new Set();
  for (const category of categories) {
    for (let t = 0; t < 15; t += 1) {
      const creatorId = pickWeightedUser(everyone, null);
      const lang = langOf.get(creatorId) || 'en';
      let title = `${fillN(pick(POST_FRAGMENTS[lang]).replace(/—.*$/, ''))} ${intBetween(2, 9)}`;
      let guard = 0;
      while (threadTitleSeen.has(`${category.id}:${title}`) && guard < 8) {
        title = `${title} (${intBetween(10, 99)})`; guard += 1;
      }
      threadTitleSeen.add(`${category.id}:${title}`);
      const created = daysAgoDate(daysAgoFloat(175));
      threadRows.push({
        categoryId: Number(category.id), creatorId, title,
        threadBody: `<p>${textFrom(POST_FRAGMENTS[lang], intBetween(2, 3))}</p><p>${textFrom(COMMENT_FRAGMENTS[lang], 1)}</p>`,
        moderationStatus: chance(0.96) ? 'visible' : 'hidden',
        isPinned: chance(0.04), isLocked: chance(0.03),
        createdAt: created, updatedAt: created,
      });
    }
  }
  const threadKeysExisting = await fetchKeys(models.ForumThread, { creatorId: inIds(actorIds) },
    ['categoryId', 'title'], (r) => `${r.categoryId}:${r.title}`);
  const threadsAdded = await insertNew(models.ForumThread, threadRows, (r) => `${r.categoryId}:${r.title}`, threadKeysExisting);
  const threads = await models.ForumThread.findAll({
    where: { creatorId: inIds(actorIds) }, order: [['id', 'ASC']], raw: true,
  });

  const replyRowsForum = [];
  const replyKeysExisting = await fetchKeys(models.ForumReply, { userId: inIds(actorIds) },
    ['threadId', 'userId', 'body'], (r) => `${r.threadId}:${r.userId}:${r.body}`);
  const seenReplyKeys = new Set(replyKeysExisting);
  for (const thread of threads) {
    const count = 2 + Math.floor((rng() ** 1.6) * 8);
    for (let i = 0; i < count; i += 1) {
      const userId = pickWeightedUser(everyone, Number(thread.creatorId));
      const body = textFrom(COMMENT_FRAGMENTS[langOf.get(userId) || 'en'], chance(0.25) ? 2 : 1);
      const key = `${thread.id}:${userId}:${body}`;
      // Draw before the dedupe skip (see comments pass) for idempotent re-runs.
      const created = new Date(thread.createdAt);
      created.setHours(created.getHours() + intBetween(1, 300));
      if (created > new Date()) created.setDate(new Date().getDate() - intBetween(0, 2));
      if (seenReplyKeys.has(key)) continue;
      seenReplyKeys.add(key);
      replyRowsForum.push({ threadId: Number(thread.id), userId, parentId: null, body, createdAt: created, updatedAt: created });
    }
  }
  const repliesAdded = await insertNew(models.ForumReply, replyRowsForum,
    (r) => `${r.threadId}:${r.userId}:${r.body}`, replyKeysExisting);

  const threadLikeRows = [];
  for (const thread of threads) {
    const likers = weightedPickDistinct(popularityWeights(everyone), intBetween(0, 5), new Set([Number(thread.creatorId)]));
    for (const userId of likers) threadLikeRows.push({ userId, targetType: 'forum_thread', targetId: Number(thread.id), createdAt: daysAgoDate(daysAgoFloat(160)) });
  }
  await insertNew(models.Like, threadLikeRows, (r) => `${r.userId}:${r.targetType}:${r.targetId}`, likeKeys);
  // --- Commerce: subscriptions ~350, purchases ~250, tips ~180 ----------------
  const allTiers = [...tiersByCreator.values()].flat();
  const allItems = [...itemsByCreator.values()].flat();
  const tierWeights = popularityWeights(allTiers.map((t) => Number(t.id)));
  const subKeys = await fetchKeys(models.UserSubscription, { userId: inIds(actorIds) },
    ['userId', 'tierId'], (r) => `${r.userId}:${r.tierId}`);
  const subRows = [];
  const subRunSeen = new Set(); // within-run dedupe only; DB dedupe happens in insertNew
  // Fixed candidate count (not "until 350 fresh rows") so re-runs consume the
  // PRNG stream identically and insertNew filters every already-seeded pair.
  for (let i = 0; i < 350; i += 1) {
    const userId = pick(everyone);
    const tierId = weightedPickDistinct(tierWeights, 1)[0];
    const tier = allTiers.find((t) => Number(t.id) === tierId);
    const start = daysAgoDate(intBetween(5, 170));
    const end = new Date(start);
    end.setDate(end.getDate() + 30);
    const status = chance(0.85) ? 'active' : (chance(0.6) ? 'cancelled' : 'expired');
    const endDate = chance(0.85) ? end : null;
    if (!tier || Number(tier.creatorId) === userId) continue;
    const key = `${userId}:${tierId}`;
    if (subRunSeen.has(key)) continue;
    subRunSeen.add(key);
    subRows.push({ userId, tierId, status, startDate: start, endDate });
  }
  // UserSubscription has timestamps:false in the model; no created_at column.
  await insertNew(models.UserSubscription, subRows, (r) => `${r.userId}:${r.tierId}`, subKeys);

  const purchaseRows = [];
  for (let i = 0; i < 250; i += 1) {
    const item = pick(allItems);
    const userId = pickWeightedUser(everyone, Number(item.creatorId));
    const price = Number(item.price);
    purchaseRows.push({
      userId, itemId: Number(item.id), amount: price, currency: 'MYR',
      platformFee: Math.round(price * 0.06 * 100) / 100,
      paymentStatus: chance(0.9) ? 'paid' : (chance(0.5) ? 'failed' : 'refunded'),
      externalGatewayRef: `genzo_purchase_${i}`,
      purchasedAt: daysAgoDate(daysAgoFloat(170)),
    });
  }
  const purchaseRefs = await fetchKeys(models.Purchase, { externalGatewayRef: { [Op.like]: 'genzo_purchase_%' } },
    ['externalGatewayRef'], (r) => r.externalGatewayRef);
  const purchasesAdded = await insertNew(models.Purchase, purchaseRows, (r) => r.externalGatewayRef, purchaseRefs);

  const tipRows = [];
  for (let i = 0; i < 180; i += 1) {
    const creatorId = weightedPickDistinct(creatorWeights, 1)[0];
    const fromUserId = pickWeightedUser(everyone, creatorId);
    const lang = langOf.get(fromUserId) || 'en';
    tipRows.push({
      fromUserId, toCreatorId: creatorId,
      amount: pick([3, 5, 10, 10, 15, 25, 50]),
      currency: 'MYR', platformFee: 0,
      paymentStatus: chance(0.95) ? 'paid' : 'failed',
      message: chance(0.7) ? textFrom(COMMENT_FRAGMENTS[lang], 1).slice(0, 255) : null,
      externalGatewayRef: `genzo_tip_${i}`,
      createdAt: daysAgoDate(daysAgoFloat(170)),
    });
  }
  const tipRefs = await fetchKeys(models.Tip, { externalGatewayRef: { [Op.like]: 'genzo_tip_%' } },
    ['externalGatewayRef'], (r) => r.externalGatewayRef);
  const tipsAdded = await insertNew(models.Tip, tipRows, (r) => r.externalGatewayRef, tipRefs);

  // --- Reports: ~40 -------------------------------------------------------------
  const reportTargets = [
    ...posts.map((p) => ({ targetType: 'feed_post', targetId: Number(p.id), ownerId: Number(p.authorId) })),
    ...artworks.map((a) => ({ targetType: 'artwork', targetId: Number(a.id), ownerId: Number(a.creatorId) })),
    ...contents.map((c) => ({ targetType: 'content', targetId: Number(c.id), ownerId: Number(c.creatorId) })),
    ...threads.map((t) => ({ targetType: 'forum_thread', targetId: Number(t.id), ownerId: Number(t.creatorId) })),
    ...userSpecs.map((s) => ({ targetType: 'user', targetId: s.id, ownerId: s.id })),
  ];
  const reportRows = [];
  const reportSeen = new Set();
  let reportGuard = 0;
  while (reportRows.length < 40 && reportGuard < 600) {
    reportGuard += 1;
    const target = pick(reportTargets);
    const reporterId = pickWeightedUser(everyone, target.ownerId);
    const key = `${reporterId}:${target.targetType}:${target.targetId}`;
    if (reportSeen.has(key)) continue;
    reportSeen.add(key);
    const lang = langOf.get(reporterId) || 'en';
    const status = pick(['open', 'open', 'reviewing', 'resolved', 'dismissed']);
    const created = daysAgoDate(intBetween(1, 120));
    reportRows.push({
      reporterId, reportedUserId: target.ownerId,
      targetType: target.targetType, targetId: target.targetId,
      category: pick(['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other']),
      reason: pick(REPORT_REASONS[lang]),
      status,
      reviewedBy: status === 'open' ? null : Number(personas.mod_taylor.id),
      resolutionNote: status === 'resolved' ? 'Reviewed by the moderation team; action taken where needed.' : null,
      resolvedAt: status === 'resolved' || status === 'dismissed' ? created : null,
      createdAt: created, updatedAt: created,
    });
  }
  const reportKeys = await fetchKeys(models.Report, { reporterId: inIds(actorIds) },
    ['reporterId', 'targetType', 'targetId'], (r) => `${r.reporterId}:${r.targetType}:${r.targetId}`);
  const reportsAdded = await insertNew(models.Report, reportRows,
    (r) => `${r.reporterId}:${r.targetType}:${r.targetId}`, reportKeys);

  // --- Messages: ~25 conversations / ~300 messages ------------------------------
  const pairs = [];
  const pairSeen = new Set();
  let pairGuard = 0;
  while (pairs.length < 25 && pairGuard < 800) {
    pairGuard += 1;
    const a = pick(everyone);
    const b = pick(everyone);
    if (a === b) continue;
    const key = [a, b].sort((x, y) => x - y).join(':');
    if (pairSeen.has(key)) continue;
    pairSeen.add(key);
    pairs.push([a, b]);
  }
  const messageRows = [];
  const messageKeysExisting = await fetchKeys(models.PersonalMessage,
    { [Op.or]: [{ senderId: inIds(actorIds) }, { receiverId: inIds(actorIds) }] },
    ['senderId', 'receiverId', 'messageBody'], (r) => `${r.senderId}:${r.receiverId}:${r.messageBody}`);
  const reqKeys = await fetchKeys(models.MessageRequest,
    { requesterId: inIds(actorIds) }, ['requesterId', 'recipientId'], (r) => `${r.requesterId}:${r.recipientId}`);
  const requestRows = [];
  for (const [a, b] of pairs) {
    const [first, second] = chance(0.5) ? [a, b] : [b, a];
    const count = intBetween(10, 14);
    const start = daysAgoDate(intBetween(20, 160));
    requestRows.push({
      requesterId: first, recipientId: second, status: chance(0.8) ? 'accepted' : 'pending',
      createdAt: start, updatedAt: start,
    });
    for (let i = 0; i < count; i += 1) {
      const senderId = i % 2 === 0 ? first : second;
      const receiverId = senderId === first ? second : first;
      const sentAt = new Date(start);
      sentAt.setHours(sentAt.getHours() + i * intBetween(1, 6));
      messageRows.push({
        senderId, receiverId,
        messageBody: textFrom(MESSAGE_FRAGMENTS[langOf.get(senderId) || 'en'], 1),
        sentAt,
      });
    }
  }
  const requestRowsFresh = requestRows.filter((r) => {
    const key = `${r.requesterId}:${r.recipientId}`;
    if (reqKeys.has(key)) return false;
    reqKeys.add(key);
    return true;
  });
  for (let i = 0; i < requestRowsFresh.length; i += 100) {
    // eslint-disable-next-line no-await-in-loop
    await models.MessageRequest.bulkCreate(requestRowsFresh.slice(i, i + 100), { ignoreDuplicates: true, timestamps: false });
  }
  const messagesAdded = await insertNew(models.PersonalMessage, messageRows,
    (r) => `${r.senderId}:${r.receiverId}:${r.messageBody}`, messageKeysExisting);

  // --- Notifications: ~500 -------------------------------------------------------
  const notifTypes = ['follow.new', 'like.new', 'comment.new', 'post.shared', 'report.resolved'];
  const notifRows = [];
  for (let i = 0; i < 500; i += 1) {
    const userId = pick(everyone);
    const actorId = pickWeightedUser(everyone, userId);
    const created = daysAgoDate(daysAgoFloat(170));
    notifRows.push({
      userId, type: pick(notifTypes),
      payload: { ref: `genzo_notif_${i}`, actorId },
      readAt: chance(0.7) ? daysAgoDate(intBetween(0, 30)) : null,
      createdAt: created, updatedAt: created,
    });
  }
  const existingNotifs = await models.Notification.findAll({
    where: { userId: inIds(actorIds) }, attributes: ['payload'], order: [['id', 'ASC']], raw: true,
  });
  const notifRefs = new Set(existingNotifs.map((n) => n.payload && n.payload.ref).filter(Boolean));
  const notifsAdded = await insertNew(models.Notification, notifRows, (r) => r.payload.ref, notifRefs);

  // --- Ads: 8 posts + 14 days of daily aggregates --------------------------------
  const adAdmins = [...admins.map((a) => a.id), personas.demo_admin.id];
  const adRows = AD_SPECS.map(([adTitle], i) => ({
    adminId: adAdmins[i % adAdmins.length],
    adTitle: `${adTitle} #genzo`,
    adContent: textFrom(POST_FRAGMENTS.en, 2),
    mediaUrl: `https://picsum.photos/seed/genzo-ad-${i}/800/400`,
    targetAudience: pick(['all readers', 'creators']),
    frequency: intBetween(1, 3),
    status: i === 6 ? 'paused' : 'active',
    startDate: daysAgoDate(intBetween(10, 30)),
    endDate: (() => { const d = new Date(); d.setDate(d.getDate() + intBetween(5, 40)); return d; })(),
  }));
  const adKeys = await fetchKeys(models.AdPost, {}, ['adTitle'], (r) => r.adTitle);
  await insertNew(models.AdPost, adRows, (r) => r.adTitle, adKeys);
  const ads = await models.AdPost.findAll({ where: { adTitle: { [Op.like]: '%#genzo' } }, order: [['id', 'ASC']], raw: true });
  const dailyRows = [];
  for (const ad of ads) {
    for (let d = 13; d >= 0; d -= 1) {
      const day = new Date();
      day.setDate(day.getDate() - d);
      const eventDay = day.toISOString().slice(0, 10);
      dailyRows.push({
        id: Number(ad.id), eventDay,
        impressions: intBetween(40, 900), clicks: intBetween(2, 90),
      });
    }
  }
  for (let i = 0; i < dailyRows.length; i += 200) {
    // eslint-disable-next-line no-await-in-loop
    await models.AdEventDaily.bulkCreate(dailyRows.slice(i, i + 200), {
      ignoreDuplicates: true, updateOnDuplicate: ['impressions', 'clicks'], timestamps: false,
    });
  }

  console.log('[005-large-demo-dataset] inserted:', JSON.stringify({
    users: userSpecs.length, followsAdded, tiersAdded, itemsAdded,
    contentRows: contentRows.length, chaptersFresh: freshChapters.length, pageRows: pageRows.length,
    artworksAdded, postsAdded, commentsAdded, likesAdded, sharesAdded,
    threadsAdded, repliesAdded, purchasesAdded, tipsAdded, reportsAdded,
    messagesAdded, notifsAdded, ads: ads.length, dailyAggregates: dailyRows.length,
  }));
};
