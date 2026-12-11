import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import moduleResources from './modules';

// Keep these language codes in step with the backend (src/locales/*.json). Machine-written: have a native speaker review.
const resources = {
  en: { translation: {
    appName: 'ACG Platform', loading: 'Loading…', save: 'Save', saved: 'Saved', skip: 'Skip', delete: 'Delete', language: 'Language',
    email: 'Email', password: 'Password', username: 'Username',
    nav: { home: 'Home', profile: 'Profile', settings: 'Settings', login: 'Sign in', register: 'Sign up', logout: 'Sign out', logoutAll: 'Sign out all devices', gallery: 'Gallery', library: 'Library', messages: 'Messages', creatorContent: 'Content Hub' },
    auth: {
      loginTitle: 'Sign in', identifier: 'Email or username', loginBtn: 'Sign in', registerTitle: 'Create an account', registerBtn: 'Sign up',
      forgot: 'Forgot password?', forgotTitle: 'Reset your password', sendLink: 'Send reset link', linkSent: 'If that email exists, a link is on its way.',
      resetTitle: 'Choose a new password', newPassword: 'New password', resetBtn: 'Set password', resetDone: 'Password updated. You can sign in now.',
      verifying: 'Verifying your email…', verified: 'Email verified. Welcome!', verifyFailed: 'This link is invalid or has expired.',
      noAccount: 'No account yet?', haveAccount: 'Already have an account?',
      verifyBanner: 'Please verify your email to unlock posting.', resend: 'Resend email', resent: 'Verification email sent.',
      usernameRequired: 'Username is required.', usernameInvalid: 'Username must be 3–30 characters: letters, numbers, or underscores only.', usernameReserved: 'That username is reserved. Please choose another.',
      emailRequired: 'Email is required.', emailInvalid: 'Please enter a valid email address.',
      passwordRequired: 'Password is required.', passwordShort: 'Password must be at least 8 characters.', passwordTooLong: 'Password must be 128 characters or fewer.',
      fixRegistrationErrors: 'Please complete the highlighted fields to create your account.',
    },
    profile: {
      title: 'Your profile', displayName: 'Display name', bio: 'Bio', avatar: 'Avatar', uploading: 'Uploading…', role: 'Role',
      editProfile: 'Edit profile', editTitle: 'Edit profile',
      settingsTitle: 'Settings', country: 'Country', countryPlaceholder: 'Select a country', countryHelp: 'Stored as a two-letter ISO code.', birthDate: 'Birth date', tutorial: 'Hide the quick tour',
      dangerTitle: 'Delete account', dangerText: 'Your account is closed immediately and your data is erased after the retention period.',
      confirmPassword: 'Confirm with your password', deleteBtn: 'Delete my account', notFound: 'User not found',
      violationTitle: 'Policy violation notice', violationText: 'You have {{count}} confirmed violations ({{recent}} in the last 90 days).', violationAction: 'Latest: {{category}} — {{action}}.',
    },
    tutorial: { text: 'Welcome! Upload art, read comics, follow creators, and join the forum. You can skip this tour any time.' },
    notifications: {
      title: 'Notifications', empty: 'Nothing yet', markRead: 'Mark all read',
      type: { violation: { confirmed: 'Violation confirmed' }, report: { resolved: 'Report result' }, post: { moderated: 'Post moderated' } },
      violationFallback: 'You have {{count}} confirmed violations. Action: {{actionTaken}}.',
    },
    home: { intro: 'Backend modules available in this build', ready: 'ready', planned: 'planned' },
  } },
  ms: { translation: {
    appName: 'Platform ACG', loading: 'Memuatkan…', save: 'Simpan', saved: 'Disimpan', skip: 'Langkau', delete: 'Padam', language: 'Bahasa',
    email: 'E-mel', password: 'Kata laluan', username: 'Nama pengguna',
    nav: { home: 'Utama', profile: 'Profil', settings: 'Tetapan', login: 'Log masuk', register: 'Daftar', logout: 'Log keluar', logoutAll: 'Log keluar semua peranti', gallery: 'Galeri', library: 'Perpustakaan', messages: 'Mesej', creatorContent: 'Hab Kandungan' },
    auth: {
      loginTitle: 'Log masuk', identifier: 'E-mel atau nama pengguna', loginBtn: 'Log masuk', registerTitle: 'Cipta akaun', registerBtn: 'Daftar',
      forgot: 'Lupa kata laluan?', forgotTitle: 'Tetapkan semula kata laluan', sendLink: 'Hantar pautan', linkSent: 'Jika e-mel itu wujud, pautan sedang dihantar.',
      resetTitle: 'Pilih kata laluan baharu', newPassword: 'Kata laluan baharu', resetBtn: 'Tetapkan', resetDone: 'Kata laluan dikemas kini. Anda boleh log masuk.',
      verifying: 'Mengesahkan e-mel anda…', verified: 'E-mel disahkan. Selamat datang!', verifyFailed: 'Pautan ini tidak sah atau telah tamat tempoh.',
      noAccount: 'Belum ada akaun?', haveAccount: 'Sudah ada akaun?',
      verifyBanner: 'Sila sahkan e-mel anda untuk membuka kunci siaran.', resend: 'Hantar semula', resent: 'E-mel pengesahan dihantar.',
      usernameRequired: 'Nama pengguna diperlukan.', usernameInvalid: 'Nama pengguna mesti 3–30 aksara: huruf, nombor, atau garis bawah sahaja.', usernameReserved: 'Nama pengguna itu dikhaskan. Sila pilih yang lain.',
      emailRequired: 'E-mel diperlukan.', emailInvalid: 'Sila masukkan alamat e-mel yang sah.',
      passwordRequired: 'Kata laluan diperlukan.', passwordShort: 'Kata laluan mesti sekurang-kurangnya 8 aksara.', passwordTooLong: 'Kata laluan mesti 128 aksara atau kurang.',
      fixRegistrationErrors: 'Sila lengkapkan medan yang diserlahkan untuk mencipta akaun anda.',
    },
    profile: {
      title: 'Profil anda', displayName: 'Nama paparan', bio: 'Bio', avatar: 'Avatar', uploading: 'Memuat naik…', role: 'Peranan',
      editProfile: 'Edit profil', editTitle: 'Edit profil',
      settingsTitle: 'Tetapan', country: 'Negara', countryPlaceholder: 'Pilih negara', countryHelp: 'Disimpan sebagai kod ISO dua huruf.', birthDate: 'Tarikh lahir', tutorial: 'Sembunyikan lawatan ringkas',
      dangerTitle: 'Padam akaun', dangerText: 'Akaun anda ditutup serta-merta dan data dipadam selepas tempoh pengekalan.',
      confirmPassword: 'Sahkan dengan kata laluan', deleteBtn: 'Padam akaun saya', notFound: 'Pengguna tidak dijumpai',
      violationTitle: 'Notis pelanggaran dasar', violationText: 'Anda mempunyai {{count}} pelanggaran disahkan ({{recent}} dalam 90 hari terakhir).', violationAction: 'Terkini: {{category}} — {{action}}.',
    },
    tutorial: { text: 'Selamat datang! Muat naik seni, baca komik, ikuti pencipta dan sertai forum. Anda boleh langkau lawatan ini bila-bila masa.' },
    notifications: {
      title: 'Pemberitahuan', empty: 'Belum ada', markRead: 'Tandakan semua dibaca',
      type: { violation: { confirmed: 'Pelanggaran disahkan' }, report: { resolved: 'Hasil laporan' }, post: { moderated: 'Siaran disederhanakan' } },
      violationFallback: 'Anda mempunyai {{count}} pelanggaran disahkan. Tindakan: {{actionTaken}}.',
    },
    home: { intro: 'Modul bahagian belakang dalam binaan ini', ready: 'sedia', planned: 'dirancang' },
  } },
  zh: { translation: {
    appName: 'ACG 平台', loading: '加载中…', save: '保存', saved: '已保存', skip: '跳过', delete: '删除', language: '语言',
    email: '邮箱', password: '密码', username: '用户名',
    nav: { home: '首页', profile: '个人资料', settings: '设置', login: '登录', register: '注册', logout: '退出', logoutAll: '退出所有设备', gallery: '画廊', library: '图书馆', messages: '消息', creatorContent: '内容中心' },
    auth: {
      loginTitle: '登录', identifier: '邮箱或用户名', loginBtn: '登录', registerTitle: '创建账号', registerBtn: '注册',
      forgot: '忘记密码？', forgotTitle: '重置密码', sendLink: '发送重置链接', linkSent: '如果该邮箱存在，链接已发送。',
      resetTitle: '设置新密码', newPassword: '新密码', resetBtn: '设置密码', resetDone: '密码已更新，现在可以登录。',
      verifying: '正在验证邮箱…', verified: '邮箱已验证，欢迎！', verifyFailed: '链接无效或已过期。',
      noAccount: '还没有账号？', haveAccount: '已有账号？',
      verifyBanner: '请验证邮箱以解锁发布功能。', resend: '重新发送', resent: '验证邮件已发送。',
      usernameRequired: '用户名为必填项。', usernameInvalid: '用户名必须为 3–30 个字符：仅限字母、数字或下划线。', usernameReserved: '该用户名为保留名称。请选择其他用户名。',
      emailRequired: '邮箱为必填项。', emailInvalid: '请输入有效的邮箱地址。',
      passwordRequired: '密码为必填项。', passwordShort: '密码至少需要 8 个字符。', passwordTooLong: '密码不能超过 128 个字符。',
      fixRegistrationErrors: '请完善高亮显示的字段以创建账号。',
    },
    profile: {
      title: '你的资料', displayName: '显示名称', bio: '简介', avatar: '头像', uploading: '上传中…', role: '角色',
      editProfile: '编辑资料', editTitle: '编辑资料',
      settingsTitle: '设置', country: '国家', countryPlaceholder: '选择国家', countryHelp: '以两位 ISO 代码保存。', birthDate: '出生日期', tutorial: '隐藏新手引导',
      dangerTitle: '删除账号', dangerText: '账号将立即关闭，数据会在保留期结束后清除。',
      confirmPassword: '输入密码确认', deleteBtn: '删除我的账号', notFound: '未找到用户',
      violationTitle: '违规通知', violationText: '你有 {{count}} 项已确认违规（近 90 天内 {{recent}} 项）。', violationAction: '最近：{{category}} — {{action}}。',
    },
    tutorial: { text: '欢迎！你可以上传作品、阅读漫画、关注创作者并加入论坛。随时可以跳过本引导。' },
    notifications: {
      title: '通知', empty: '暂无通知', markRead: '全部标为已读',
      type: { violation: { confirmed: '违规已确认' }, report: { resolved: '举报结果' }, post: { moderated: '动态已处理' } },
      violationFallback: '你有 {{count}} 项已确认违规。处理措施：{{actionTaken}}。',
    },
    home: { intro: '当前版本可用的后端模块', ready: '可用', planned: '计划中' },
  } },
  ja: { translation: {
    appName: 'ACG プラットフォーム', loading: '読み込み中…', save: '保存', saved: '保存しました', skip: 'スキップ', delete: '削除', language: '言語',
    email: 'メール', password: 'パスワード', username: 'ユーザー名',
    nav: { home: 'ホーム', profile: 'プロフィール', settings: '設定', login: 'ログイン', register: '新規登録', logout: 'ログアウト', logoutAll: 'すべてのデバイスからログアウト', gallery: 'ギャラリー', library: 'ライブラリ', messages: 'メッセージ', creatorContent: 'コンテンツハブ' },
    auth: {
      loginTitle: 'ログイン', identifier: 'メールまたはユーザー名', loginBtn: 'ログイン', registerTitle: 'アカウント作成', registerBtn: '登録',
      forgot: 'パスワードをお忘れですか？', forgotTitle: 'パスワードの再設定', sendLink: '再設定リンクを送信', linkSent: 'そのメールが存在する場合、リンクを送信しました。',
      resetTitle: '新しいパスワード', newPassword: '新しいパスワード', resetBtn: '設定する', resetDone: 'パスワードを更新しました。ログインできます。',
      verifying: 'メールを確認しています…', verified: 'メールを確認しました。ようこそ！', verifyFailed: 'このリンクは無効か、期限切れです。',
      noAccount: 'アカウントをお持ちでないですか？', haveAccount: 'すでにアカウントをお持ちですか？',
      verifyBanner: '投稿を有効にするにはメールを確認してください。', resend: '再送信', resent: '確認メールを送信しました。',
      usernameRequired: 'ユーザー名は必須です。', usernameInvalid: 'ユーザー名は3〜30文字で、英字・数字・アンダースコアのみ使用できます。', usernameReserved: 'そのユーザー名は予約されています。別の名前を選んでください。',
      emailRequired: 'メールアドレスは必須です。', emailInvalid: '有効なメールアドレスを入力してください。',
      passwordRequired: 'パスワードは必須です。', passwordShort: 'パスワードは8文字以上必要です。', passwordTooLong: 'パスワードは128文字以下にしてください。',
      fixRegistrationErrors: 'アカウントを作成するには、強調表示された項目を入力してください。',
    },
    profile: {
      title: 'プロフィール', displayName: '表示名', bio: '自己紹介', avatar: 'アイコン', uploading: 'アップロード中…', role: '役割',
      editProfile: 'プロフィールを編集', editTitle: 'プロフィールを編集',
      settingsTitle: '設定', country: '国', countryPlaceholder: '国を選択', countryHelp: '2文字のISOコードで保存されます。', birthDate: '生年月日', tutorial: 'ツアーを非表示',
      dangerTitle: 'アカウント削除', dangerText: 'アカウントはすぐに閉鎖され、保持期間の後にデータが削除されます。',
      confirmPassword: 'パスワードで確認', deleteBtn: 'アカウントを削除', notFound: 'ユーザーが見つかりません',
      violationTitle: '規約違反のお知らせ', violationText: '確認済みの違反が {{count}} 件あります（過去90日間は {{recent}} 件）。', violationAction: '最新: {{category}} — {{action}}。',
    },
    tutorial: { text: 'ようこそ！作品の投稿、漫画の閲覧、クリエイターのフォロー、フォーラムへの参加ができます。このツアーはいつでもスキップできます。' },
    notifications: {
      title: '通知', empty: 'まだありません', markRead: 'すべて既読にする',
      type: { violation: { confirmed: '違反を確認しました' }, report: { resolved: '通報の結果' }, post: { moderated: '投稿を処理しました' } },
      violationFallback: '確認済みの違反が {{count}} 件あります。対応: {{actionTaken}}。',
    },
    home: { intro: 'このビルドで利用できるバックエンドモジュール', ready: '利用可能', planned: '予定' },
  } },
};

Object.entries(moduleResources).forEach(([lang, translations]) => {
  resources[lang].translation = { ...resources[lang].translation, ...translations };
});

const guess = (navigator.language || 'en').slice(0, 2);
const applyLanguage = (language) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
};
i18n.use(initReactI18next).init({
  resources,
  lng: localStorage.getItem('acg_lang') || (resources[guess] ? guess : 'en'),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});
i18n.on('languageChanged', (l) => {
  localStorage.setItem('acg_lang', l);
  applyLanguage(l);
});
applyLanguage(i18n.language);

export const LANGUAGES = [['en', 'English'], ['ms', 'Bahasa Melayu'], ['zh', '中文'], ['ja', '日本語']];
export default i18n;
