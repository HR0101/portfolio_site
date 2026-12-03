import { L10N_STRINGS, type BusLocale, type L10nValue } from './l10nData';

export type { BusLocale, L10nValue };

/** Web-natural copy overrides replacing iOS-only hardware/Settings phrasing without altering L10N_STRINGS. */
const WEB_L10N_OVERRIDES: Record<string, Partial<Record<BusLocale, string>>> = {
  'manage.permissionMessage': {
    ja: '通常の通知を受け取るには、ブラウザの通知許可が必要です。',
    en: 'Browser notification permission is required to receive standard alerts.',
    'zh-Hans': '需要浏览器的通知权限才能接收常规提醒。',
  },
  'manage.openNotificationSettings': {
    ja: 'ブラウザの通知を許可する',
    en: 'Allow browser notifications',
    'zh-Hans': '允许浏览器通知',
  },
  'options.allowInSettings': {
    ja: 'ブラウザの通知を許可する',
    en: 'Allow browser notifications',
    'zh-Hans': '允许浏览器通知',
  },
  'options.liveActivityDescription': {
    ja: '画面上部のフローティング表示（Dynamic Island / ロック画面風カード）で出発までの時間を確認できます。',
    en: 'Track the countdown until departure in the floating top overlay (Dynamic Island & Lock Screen preview).',
    'zh-Hans': '可在页面顶部的悬浮视图（灵动岛 / 锁屏预览卡片）中查看距离发车的时间。',
  },
  'manage.liveActivityShowing': {
    ja: '画面上部にバスの出発時間をライブ表示しています。',
    en: 'Showing the next bus countdown in the floating Live Activity overlay.',
    'zh-Hans': '正在页面顶部的悬浮实时活动中显示发车时间。',
  },
  'settings.liveActivityDescription': {
    ja: '通常の通知と一緒に、画面上部のフローティング表示（Dynamic Island 風）へ残り時間を表示します。',
    en: 'Shows remaining time in the floating Live Activity bar alongside standard alerts.',
    'zh-Hans': '除常规提醒外，还会在页面顶部悬浮灵动岛中显示剩余时间。',
  },
  'settings.liveActivityAvailable': {
    ja: 'Web版ではこのタブを開いている間、ページ上部にフローティング表示されます。いつでも切り替えられます。',
    en: 'On the Web, the floating indicator stays active while this tab is open. You can change this at any time.',
    'zh-Hans': '网页版在保持此标签页打开期间会在顶部悬浮显示，可随时在此切换。',
  },
  'settings.legalWebsiteNotice': {
    ja: '本文はこのサイト内の別ページで開きます。',
    en: 'Opens on this website. Documents are available in Japanese.',
    'zh-Hans': '将在本网站内打开。文档以日语提供。',
  },
  'route.locationPermissionDenied': {
    ja: '現在地を使うには、ブラウザのサイト設定で位置情報のアクセスを許可してください。',
    en: 'Allow location access in your browser site settings to use your current location.',
    'zh-Hans': '请在浏览器网站设置中允许访问位置信息以使用当前位置。',
  },
  'route.openLocationSettings': {
    ja: '位置情報を再試行',
    en: 'Retry location',
    'zh-Hans': '重试获取位置',
  },
  'scheduleError.notAuthorized': {
    ja: 'ブラウザの通知が許可されていません。アドレスバーのサイト設定から通知を許可してください。',
    en: 'Browser notifications are blocked. Allow notifications for this site in your browser settings.',
    'zh-Hans': '浏览器通知未开启。请在地址栏的网站设置中允许此站点的通知权限。',
  },
};

/** Resolve localized string for the given key and format Apple-style printf placeholders. */
export function t(locale: BusLocale, key: string, ...args: Array<string | number>): string {
  const webOverride = WEB_L10N_OVERRIDES[key];
  const entry = L10N_STRINGS[key];
  const rawValue: L10nValue | undefined =
    webOverride?.[locale] ?? webOverride?.ja ?? entry?.[locale] ?? entry?.ja;
  if (!rawValue) return key;

  let template: string;
  if (typeof rawValue === 'string') {
    template = rawValue;
  } else {
    const count = Number(args[0]);
    template = count === 1 ? rawValue.one : rawValue.other;
  }

  let sequentialIndex = 0;
  return template.replace(/%(?:(\d+)\$)?(?:@|lld|d)/g, (_match, posStr: string | undefined) => {
    const argIndex = posStr ? Number(posStr) - 1 : sequentialIndex++;
    const value = args[argIndex];
    return value !== undefined && value !== null ? String(value) : '';
  });
}

/** Detect initial app language from browser navigator.language. */
export function detectBrowserLocale(): BusLocale {
  if (typeof navigator === 'undefined') return 'ja';
  const lang = (navigator.language || 'ja').toLowerCase();
  if (lang.startsWith('zh')) return 'zh-Hans';
  if (lang.startsWith('en')) return 'en';
  return 'ja';
}

export function intlLocaleFor(locale: BusLocale): string {
  switch (locale) {
    case 'en':
      return 'en-US';
    case 'zh-Hans':
      return 'zh-CN';
    case 'ja':
    default:
      return 'ja-JP';
  }
}
