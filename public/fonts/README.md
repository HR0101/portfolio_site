The homepage serves Latin variable WOFF2 files from @fontsource-variable/space-grotesk and @fontsource-variable/geist-mono 5.3.1. The Japanese heading face is a subset of @fontsource/zen-kaku-gothic-new 5.3.2. The OFL notices are included alongside the fonts.

Regenerate the Japanese subset with FontTools when changing headings. Missing glyphs fall back to the system Japanese font.

    pyftsubset zen-kaku-gothic-new-japanese-700-normal.woff2 --text="つくったアプリサービス自己紹介プロフィール使っている技術お問い合わせ作品を見る最近の制作記録技術と，使った場面情報系の学生開発組込み・電子工作ゲーム" --flavor=woff2 --output-file=zen-headings.woff2

The QuickMemo page also uses a small subset of Yomogi, stored next to the page as src/app/apps/quickmemo/yomogi-demo.woff2. Its OFL notice is yomogi-OFL.txt in this folder, and the subset command is in demo-data.ts.
