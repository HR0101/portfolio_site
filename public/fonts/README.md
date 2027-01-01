The site itself uses only system fonts: San Francisco for Latin text, SF Mono for code and terminal replicas, and Hiragino Sans for Japanese (see `--font-sans` and `--font-mono` in src/app/globals.css). Apple's fonts must not be bundled, so other platforms fall back to Segoe UI, Yu Gothic, Noto Sans JP or Meiryo.

The only bundled font is the handwritten Yomogi subset used for the memo replica on /apps/quickmemo (src/app/apps/quickmemo/yomogi-demo.woff2). Its license is yomogi-OFL.txt, and the steps to rebuild it are at the top of demo-data.ts in the same folder.
