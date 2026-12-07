import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Keep these language codes in step with the backend (src/locales/*.json). Machine-written: have a native speaker review.
const resources = {
  en: { translation: {
    appName: 'ACG Platform', loading: 'Loading…', save: 'Save', saved: 'Saved', skip: 'Skip', delete: 'Delete', language: 'Language',
    email: 'Email', password: 'Password', username: 'Username',
    nav: { home: 'Home', profile: 'Profile', settings: 'Settings', reports: 'Reports', login: 'Sign in', register: 'Sign up', logout: 'Sign out' },
    auth: {
      loginTitle: 'Sign in', identifier: 'Email or username', loginBtn: 'Sign in', registerTitle: 'Create an account', registerBtn: 'Sign up',
      forgot: 'Forgot password?', forgotTitle: 'Reset your password', sendLink: 'Send reset link', linkSent: 'If that email exists, a link is on its way.',
      resetTitle: 'Choose a new password', newPassword: 'New password', resetBtn: 'Set password', resetDone: 'Password updated. You can sign in now.',
      verifying: 'Verifying your email…', verified: 'Email verified. Welcome!', verifyFailed: 'This link is invalid or has expired.',
      noAccount: 'No account yet?', haveAccount: 'Already have an account?',
      verifyBanner: 'Please verify your email to unlock posting.', resend: 'Resend email', resent: 'Verification email sent.',
    },
    profile: {
      title: 'Your profile', displayName: 'Display name', bio: 'Bio', avatar: 'Avatar', uploading: 'Uploading…', role: 'Role',
      settingsTitle: 'Settings', country: 'Country (2 letters)', birthDate: 'Birth date', tutorial: 'Hide the quick tour',
      dangerTitle: 'Delete account', dangerText: 'Your account is closed immediately and your data is erased after the retention period.',
      confirmPassword: 'Confirm with your password', deleteBtn: 'Delete my account', notFound: 'User not found',
    },
    landingPage: { title: 'Default landing page', home: 'Home', profile: 'My profile', settings: 'Settings', reports: 'Reports', help: 'This page opens automatically after you sign in.' },
    reports: {
      title: 'Report content or a user', intro: 'Report inappropriate content, cyberbullying or copyright concerns for moderator review.',
      targetType: 'What are you reporting?', targetId: 'Target ID', category: 'Reason category', reason: 'Details', submit: 'Submit report',
      submitted: 'Your report was submitted.', updated: 'Report updated.', deleted: 'Report deleted.', actionDone: 'Moderation action completed.',
      queue: 'Moderation queue', myReports: 'My reports', filterStatus: 'Filter by status', allStatuses: 'All statuses', empty: 'No reports found.',
      target: 'Target', resolution: 'Resolution', startReview: 'Start review', resolve: 'Resolve', dismiss: 'Dismiss', takedown: 'Take down', warning: 'Issue warning', suspend: 'Suspend account',
      statuses: { open: 'Open', reviewing: 'Reviewing', resolved: 'Resolved', dismissed: 'Dismissed' },
      categories: { inappropriate: 'Inappropriate content', cyberbullying: 'Cyberbullying', copyright: 'Copyright infringement', other: 'Other' },
      targets: { content: 'Comic / novel', artwork: 'Artwork', feed_post: 'Feed post', forum_thread: 'Forum thread', user: 'User account' },
      confirm: { takedown: 'Take down the reported content?', warning: 'Send a warning to the reported user?', suspend: 'Suspend the reported user account?', delete: 'Delete this report?' },
    },
    tutorial: { text: 'Welcome! Upload art, read comics, follow creators, and join the forum. You can skip this tour any time.' },
    notifications: { title: 'Notifications', empty: 'Nothing yet', markRead: 'Mark all read' },
    home: { intro: 'Backend modules available in this build', ready: 'ready', planned: 'planned' },
  } },
  ms: { translation: {
    appName: 'Platform ACG', loading: 'Memuatkan…', save: 'Simpan', saved: 'Disimpan', skip: 'Langkau', delete: 'Padam', language: 'Bahasa',
    email: 'E-mel', password: 'Kata laluan', username: 'Nama pengguna',
    nav: { home: 'Utama', profile: 'Profil', settings: 'Tetapan', reports: 'Laporan', login: 'Log masuk', register: 'Daftar', logout: 'Log keluar' },
    auth: {
      loginTitle: 'Log masuk', identifier: 'E-mel atau nama pengguna', loginBtn: 'Log masuk', registerTitle: 'Cipta akaun', registerBtn: 'Daftar',
      forgot: 'Lupa kata laluan?', forgotTitle: 'Tetapkan semula kata laluan', sendLink: 'Hantar pautan', linkSent: 'Jika e-mel itu wujud, pautan sedang dihantar.',
      resetTitle: 'Pilih kata laluan baharu', newPassword: 'Kata laluan baharu', resetBtn: 'Tetapkan', resetDone: 'Kata laluan dikemas kini. Anda boleh log masuk.',
      verifying: 'Mengesahkan e-mel anda…', verified: 'E-mel disahkan. Selamat datang!', verifyFailed: 'Pautan ini tidak sah atau telah tamat tempoh.',
      noAccount: 'Belum ada akaun?', haveAccount: 'Sudah ada akaun?',
      verifyBanner: 'Sila sahkan e-mel anda untuk membuka kunci siaran.', resend: 'Hantar semula', resent: 'E-mel pengesahan dihantar.',
    },
    profile: {
      title: 'Profil anda', displayName: 'Nama paparan', bio: 'Bio', avatar: 'Avatar', uploading: 'Memuat naik…', role: 'Peranan',
      settingsTitle: 'Tetapan', country: 'Negara (2 huruf)', birthDate: 'Tarikh lahir', tutorial: 'Sembunyikan lawatan ringkas',
      dangerTitle: 'Padam akaun', dangerText: 'Akaun anda ditutup serta-merta dan data dipadam selepas tempoh pengekalan.',
      confirmPassword: 'Sahkan dengan kata laluan', deleteBtn: 'Padam akaun saya', notFound: 'Pengguna tidak dijumpai',
    },
    landingPage: { title: 'Halaman utama lalai', home: 'Utama', profile: 'Profil saya', settings: 'Tetapan', reports: 'Laporan', help: 'Halaman ini akan dibuka secara automatik selepas anda log masuk.' },
    reports: {
      title: 'Laporkan kandungan atau pengguna', intro: 'Laporkan kandungan tidak sesuai, buli siber atau isu hak cipta untuk semakan moderator.',
      targetType: 'Apakah yang ingin dilaporkan?', targetId: 'ID sasaran', category: 'Kategori sebab', reason: 'Butiran', submit: 'Hantar laporan',
      submitted: 'Laporan anda telah dihantar.', updated: 'Laporan dikemas kini.', deleted: 'Laporan dipadam.', actionDone: 'Tindakan moderasi selesai.',
      queue: 'Senarai moderasi', myReports: 'Laporan saya', filterStatus: 'Tapis mengikut status', allStatuses: 'Semua status', empty: 'Tiada laporan.',
      target: 'Sasaran', resolution: 'Penyelesaian', startReview: 'Mula semakan', resolve: 'Selesaikan', dismiss: 'Tolak', takedown: 'Turunkan kandungan', warning: 'Beri amaran', suspend: 'Gantung akaun',
      statuses: { open: 'Terbuka', reviewing: 'Dalam semakan', resolved: 'Selesai', dismissed: 'Ditolak' },
      categories: { inappropriate: 'Kandungan tidak sesuai', cyberbullying: 'Buli siber', copyright: 'Pelanggaran hak cipta', other: 'Lain-lain' },
      targets: { content: 'Komik / novel', artwork: 'Karya seni', feed_post: 'Siaran suapan', forum_thread: 'Topik forum', user: 'Akaun pengguna' },
      confirm: { takedown: 'Turunkan kandungan yang dilaporkan?', warning: 'Hantar amaran kepada pengguna tersebut?', suspend: 'Gantung akaun pengguna tersebut?', delete: 'Padam laporan ini?' },
    },
    tutorial: { text: 'Selamat datang! Muat naik seni, baca komik, ikuti pencipta dan sertai forum. Anda boleh langkau lawatan ini bila-bila masa.' },
    notifications: { title: 'Pemberitahuan', empty: 'Belum ada', markRead: 'Tandakan semua dibaca' },
    home: { intro: 'Modul bahagian belakang dalam binaan ini', ready: 'sedia', planned: 'dirancang' },
  } },
  zh: { translation: {
    appName: 'ACG 平台', loading: '加载中…', save: '保存', saved: '已保存', skip: '跳过', delete: '删除', language: '语言',
    email: '邮箱', password: '密码', username: '用户名',
    nav: { home: '首页', profile: '个人资料', settings: '设置', reports: '举报', login: '登录', register: '注册', logout: '退出' },
    auth: {
      loginTitle: '登录', identifier: '邮箱或用户名', loginBtn: '登录', registerTitle: '创建账号', registerBtn: '注册',
      forgot: '忘记密码？', forgotTitle: '重置密码', sendLink: '发送重置链接', linkSent: '如果该邮箱存在，链接已发送。',
      resetTitle: '设置新密码', newPassword: '新密码', resetBtn: '设置密码', resetDone: '密码已更新，现在可以登录。',
      verifying: '正在验证邮箱…', verified: '邮箱已验证，欢迎！', verifyFailed: '链接无效或已过期。',
      noAccount: '还没有账号？', haveAccount: '已有账号？',
      verifyBanner: '请验证邮箱以解锁发布功能。', resend: '重新发送', resent: '验证邮件已发送。',
    },
    profile: {
      title: '你的资料', displayName: '显示名称', bio: '简介', avatar: '头像', uploading: '上传中…', role: '角色',
      settingsTitle: '设置', country: '国家（2 个字母）', birthDate: '出生日期', tutorial: '隐藏新手引导',
      dangerTitle: '删除账号', dangerText: '账号将立即关闭，数据会在保留期结束后清除。',
      confirmPassword: '输入密码确认', deleteBtn: '删除我的账号', notFound: '未找到用户',
    },
    landingPage: { title: '默认首页', home: '首页', profile: '我的资料', settings: '设置', reports: '举报', help: '登录后会自动打开此页面。' },
    reports: {
      title: '举报内容或用户', intro: '举报不当内容、网络霸凌或版权问题，交由版主审核。',
      targetType: '要举报什么？', targetId: '目标 ID', category: '举报类别', reason: '详细说明', submit: '提交举报',
      submitted: '举报已提交。', updated: '举报已更新。', deleted: '举报已删除。', actionDone: '审核处理已完成。',
      queue: '审核队列', myReports: '我的举报', filterStatus: '按状态筛选', allStatuses: '所有状态', empty: '没有举报记录。',
      target: '举报目标', resolution: '处理结果', startReview: '开始审核', resolve: '标记已解决', dismiss: '驳回', takedown: '下架内容', warning: '发出警告', suspend: '暂停账号',
      statuses: { open: '待处理', reviewing: '审核中', resolved: '已解决', dismissed: '已驳回' },
      categories: { inappropriate: '不当内容', cyberbullying: '网络霸凌', copyright: '侵犯版权', other: '其他' },
      targets: { content: '漫画 / 小说', artwork: '艺术作品', feed_post: '动态贴文', forum_thread: '论坛主题', user: '用户账号' },
      confirm: { takedown: '确定要下架被举报的内容吗？', warning: '确定向该用户发出警告吗？', suspend: '确定暂停该用户账号吗？', delete: '确定删除这条举报吗？' },
    },
    tutorial: { text: '欢迎！你可以上传作品、阅读漫画、关注创作者并加入论坛。随时可以跳过本引导。' },
    notifications: { title: '通知', empty: '暂无通知', markRead: '全部标为已读' },
    home: { intro: '当前版本可用的后端模块', ready: '可用', planned: '计划中' },
  } },
  ja: { translation: {
    appName: 'ACG プラットフォーム', loading: '読み込み中…', save: '保存', saved: '保存しました', skip: 'スキップ', delete: '削除', language: '言語',
    email: 'メール', password: 'パスワード', username: 'ユーザー名',
    nav: { home: 'ホーム', profile: 'プロフィール', settings: '設定', reports: '報告', login: 'ログイン', register: '新規登録', logout: 'ログアウト' },
    auth: {
      loginTitle: 'ログイン', identifier: 'メールまたはユーザー名', loginBtn: 'ログイン', registerTitle: 'アカウント作成', registerBtn: '登録',
      forgot: 'パスワードをお忘れですか？', forgotTitle: 'パスワードの再設定', sendLink: '再設定リンクを送信', linkSent: 'そのメールが存在する場合、リンクを送信しました。',
      resetTitle: '新しいパスワード', newPassword: '新しいパスワード', resetBtn: '設定する', resetDone: 'パスワードを更新しました。ログインできます。',
      verifying: 'メールを確認しています…', verified: 'メールを確認しました。ようこそ！', verifyFailed: 'このリンクは無効か、期限切れです。',
      noAccount: 'アカウントをお持ちでないですか？', haveAccount: 'すでにアカウントをお持ちですか？',
      verifyBanner: '投稿を有効にするにはメールを確認してください。', resend: '再送信', resent: '確認メールを送信しました。',
    },
    profile: {
      title: 'プロフィール', displayName: '表示名', bio: '自己紹介', avatar: 'アイコン', uploading: 'アップロード中…', role: '役割',
      settingsTitle: '設定', country: '国（2文字）', birthDate: '生年月日', tutorial: 'ツアーを非表示',
      dangerTitle: 'アカウント削除', dangerText: 'アカウントはすぐに閉鎖され、保持期間の後にデータが削除されます。',
      confirmPassword: 'パスワードで確認', deleteBtn: 'アカウントを削除', notFound: 'ユーザーが見つかりません',
    },
    landingPage: { title: 'デフォルトの開始ページ', home: 'ホーム', profile: 'プロフィール', settings: '設定', reports: '報告', help: 'ログイン後、このページが自動的に開きます。' },
    reports: {
      title: 'コンテンツまたはユーザーを報告', intro: '不適切なコンテンツ、ネットいじめ、著作権に関する問題をモデレーターに報告します。',
      targetType: '報告する対象', targetId: '対象 ID', category: '報告カテゴリ', reason: '詳細', submit: '報告を送信',
      submitted: '報告を送信しました。', updated: '報告を更新しました。', deleted: '報告を削除しました。', actionDone: 'モデレーション操作が完了しました。',
      queue: 'モデレーションキュー', myReports: '自分の報告', filterStatus: 'ステータスで絞り込む', allStatuses: 'すべてのステータス', empty: '報告はありません。',
      target: '対象', resolution: '対応結果', startReview: '確認を開始', resolve: '解決', dismiss: '却下', takedown: 'コンテンツを削除', warning: '警告を送信', suspend: 'アカウント停止',
      statuses: { open: '未対応', reviewing: '確認中', resolved: '解決済み', dismissed: '却下' },
      categories: { inappropriate: '不適切なコンテンツ', cyberbullying: 'ネットいじめ', copyright: '著作権侵害', other: 'その他' },
      targets: { content: 'コミック / 小説', artwork: '作品', feed_post: 'フィード投稿', forum_thread: 'フォーラムスレッド', user: 'ユーザーアカウント' },
      confirm: { takedown: '報告されたコンテンツを削除しますか？', warning: 'このユーザーに警告を送信しますか？', suspend: 'このユーザーのアカウントを停止しますか？', delete: 'この報告を削除しますか？' },
    },
    tutorial: { text: 'ようこそ！作品の投稿、漫画の閲覧、クリエイターのフォロー、フォーラムへの参加ができます。このツアーはいつでもスキップできます。' },
    notifications: { title: '通知', empty: 'まだありません', markRead: 'すべて既読にする' },
    home: { intro: 'このビルドで利用できるバックエンドモジュール', ready: '利用可能', planned: '予定' },
  } },
};

const guess = (navigator.language || 'en').slice(0, 2);
i18n.use(initReactI18next).init({
  resources,
  lng: localStorage.getItem('acg_lang') || (resources[guess] ? guess : 'en'),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});
i18n.on('languageChanged', (l) => localStorage.setItem('acg_lang', l));

export const LANGUAGES = [['en', 'English'], ['ms', 'Bahasa Melayu'], ['zh', '中文'], ['ja', '日本語']];
export default i18n;
