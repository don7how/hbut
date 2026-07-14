# -*- coding: utf-8 -*-
"""从 taro-icons 的全量 MaterialCommunityIcons 生成按需子集 scss。
产出: taro_mini/src/styles/mdi-subset.scss (字体子集 base64 + 仅用到的类)
"""
import base64, io, re, sys

ROOT = r"D:\hbut-grades\taro_mini"
FULL_SCSS = ROOT + r"\node_modules\taro-icons\scss\MaterialCommunityIcons.scss"
DATA_SCSS = ROOT + r"\node_modules\taro-icons\scss\data\MaterialCommunityIcons.scss"
OUT = ROOT + r"\src\styles\mdi-subset.scss"

USED = """
alert account account-group-outline account-outline bike book-open-variant bookmark-outline bug
calendar-blank-outline calendar-range chevron-left chevron-right clipboard-text-outline clock-outline
close comment-quote compass door-open eye-off-outline eye-outline finance gesture-swipe-horizontal
leaf lightbulb-outline map-marker map-marker-outline menu moped navigation plus-circle-outline
podium refresh settings shield-check star-outline
weather-cloudy weather-cloudy-alert weather-fog weather-hail weather-hazy weather-lightning-rainy
weather-night weather-night-partly-cloudy weather-partly-cloudy weather-pouring weather-rainy
weather-snowy weather-snowy-heavy weather-snowy-rainy weather-sunny weather-sunny-alert weather-windy
""".split()

full = open(FULL_SCSS, encoding="utf-8").read()

# 1. 收集用到的 .mdi-xxx::before{content:"\Fxxxx"} 与 codepoint
rules, points, missing = [], [], []
for name in USED:
    m = re.search(r"\.mdi-%s::before\{content:\"\\\\?\\([0-9A-Fa-f]+)\"\}" % re.escape(name), full)
    if not m:
        m = re.search(r"\.mdi-%s::before\{content:\"\\([0-9A-Fa-f]+)\"\}" % re.escape(name), full)
    if not m:
        missing.append(name)
        continue
    cp = m.group(1)
    rules.append('.mdi-%s::before { content: "\\%s"; }' % (name, cp))
    points.append(int(cp, 16))

if missing:
    print("MISSING ICONS:", missing)
    sys.exit(1)

# 2. 解出 woff 并子集化
data = open(DATA_SCSS, encoding="utf-8").read()
b64 = re.search(r"base64,([A-Za-z0-9+/=]+)", data).group(1)
woff = base64.b64decode(b64)

from fontTools import subset
from fontTools.ttLib import TTFont

font = TTFont(io.BytesIO(woff))
opts = subset.Options()
opts.flavor = "woff"
opts.drop_tables += ["FFTM"]
ss = subset.Subsetter(options=opts)
ss.populate(unicodes=points)
ss.subset(font)
buf = io.BytesIO()
font.save(buf)
sub_b64 = base64.b64encode(buf.getvalue()).decode()

# 3. 生成 scss（.mdi 基类样式与上游一致）
header = (
    "/* Material Design Icons 子集（自动生成勿手改，来源 scripts/gen-mdi-subset.py）\n"
    " * 上游: taro-icons scss/MaterialCommunityIcons.scss (MDI v4.9.95, License: MIT/OFL)\n"
    " * 新增图标: 把 name 加进脚本 USED 列表后重新生成。%d icons, woff %.1f KB */\n"
) % (len(points), len(buf.getvalue()) / 1024)

scss = header + (
    "@font-face {\n"
    '  font-family: "Material Design Icons";\n'
    "  src: url('data:font/woff;base64,%s') format('woff');\n"
    "  font-weight: normal;\n"
    "  font-style: normal;\n"
    "}\n\n"
    ".mdi::before,\n.mdi-set {\n"
    '  display: inline-block;\n'
    '  /* stylelint-disable-next-line font-family-no-missing-generic-family-keyword */\n'
    '  font: normal normal normal 24px/1 "Material Design Icons";\n'
    "  font-size: inherit;\n"
    "  text-rendering: auto;\n"
    "  line-height: inherit;\n"
    "  -webkit-font-smoothing: antialiased;\n"
    "  -moz-osx-font-smoothing: grayscale;\n"
    "}\n\n"
) % sub_b64 + "\n".join(sorted(rules)) + "\n"

import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, "w", encoding="utf-8", newline="\n").write(scss)
print("OK: %d icons, woff %d bytes -> %s" % (len(points), len(buf.getvalue()), OUT))
