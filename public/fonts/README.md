The homepage serves Latin variable WOFF2 files from @fontsource-variable/space-grotesk and @fontsource-variable/geist-mono 5.3.1. The Japanese heading face is a subset of Zen Kaku Gothic New Bold 1.002 from https://github.com/google/fonts/tree/main/ofl/zenkakugothicnew. The OFL notices are included alongside the fonts.

Regenerate the Japanese subset with FontTools when changing headings. Missing glyphs fall back to the system Japanese font.

The source font has no `palt` feature and no kana kerning, so kana such as 「く」「リ」 leave wide gaps in large headings. The script below keeps only the characters used in headings and adds a `palt` feature that trims the side bearings of the kana to at most 84 units (kanji are untouched). `font-feature-settings: 'palt' 1` in globals.css turns it on. Run it with `python3 make-zen.py ZenKakuGothicNew-Bold.ttf zen-headings.woff2 84`.

```python
import sys
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
src, out, target = sys.argv[1], sys.argv[2], int(sys.argv[3])
TEXT = 'つくったアプリサービス自己紹介プロフィール使っている技術お問い合わせ作品を見る最近の制作記録技術と，使った場面情報系の学生開発組込み・電子工作ゲーム'
font = TTFont(src)
o = Options(); o.flavor = 'woff2'; s = Subsetter(o); s.populate(text=TEXT); s.subset(font)
cmap, glyf, hmtx = font.getBestCmap(), font['glyf'], font['hmtx']
rules = []
for ch in sorted(set(TEXT)):
    if not (0x3041 <= ord(ch) <= 0x30FC) or ch == '・': continue
    name = cmap[ord(ch)]; g = glyf[name]; adv, lsb = hmtx[name]; rsb = adv - g.xMax
    left, right = max(0, g.xMin - target), rsb - min(max(rsb, 32), target)  # 右の余白は 32 を下回らせない（「プ」の半濁点）
    if left or right: rules.append(f'  pos {name} <{-left} 0 {-(left + right)} 0>;')
addOpenTypeFeaturesFromString(font, 'languagesystem DFLT dflt;\nfeature palt {\n' + '\n'.join(rules) + '\n} palt;', tables={'GPOS'})
font.flavor = 'woff2'; font.save(out); print(target, len(rules), '字')
```

The QuickMemo page also uses a small subset of Yomogi, stored next to the page as src/app/apps/quickmemo/yomogi-demo.woff2. Its OFL notice is yomogi-OFL.txt in this folder, and the subset command is in demo-data.ts.
