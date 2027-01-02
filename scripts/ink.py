"""启动画面的墨晕：画一张洇开的小图（三层转着、翻着用），嵌进 index.html。python3 scripts/ink.py
淡出跟着轮廓走，凹进去的地方也不会切出硬边；圆而不正，边上洇得有宽有窄。"""
import base64, io, math, random, re
from PIL import Image
N = 200

def ramp(x, xs, ys):
    for i in range(1, len(xs)):
        if x < xs[i]: k = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + (ys[i] - ys[i - 1]) * k
    return ys[-1]

def ink(seed):
    r = random.Random(seed); p = [r.uniform(0, math.tau) for _ in range(8)]; im = Image.new('RGBA', (N, N)); px = im.load(); sin = math.sin
    for j in range(N):
        for i in range(N):
            x, y = (i + .5) / N * 2 - 1, (j + .5) / N * 2 - 1; t = math.atan2(y, x)
            u = math.hypot(x, y) / (.80 * (1 + .030 * sin(2 * t + p[0]) + .009 * sin(3 * t + p[1]) + .006 * sin(5 * t + p[2])))
            w = .060 + .022 * sin(2 * t + p[3]) + .010 * sin(5 * t + p[4])
            a = ramp(u, [0, .10, .3, .55, .78, .9], [.58, .46, .32, .20, .14, .14]) + .17 * math.exp(-((u - .92) / (w * 1.3)) ** 2) * (1 + .3 * sin(t + p[5]))
            k = min(1, max(0, (u - (1 - 1.7 * w)) / (3.4 * w))); a *= 1 - k * k * k * (k * (6 * k - 15) + 10)
            c = [ramp(u, [0, .35, .85], [q, m, e]) for q, m, e in ((241, 185, 172), (232, 195, 187), (210, 207, 205))]
            if a > .004: a += (r.random() - .5) * .008
            px[i, j] = (*[round(v) for v in c], round(min(1, max(0, a)) * 255))
    b = io.BytesIO(); im.save(b, 'WEBP', quality=50, alpha_quality=100, method=6); return 'url(data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode() + ')'

A = ink(4); s = open('index.html', encoding='utf-8').read(); n = len(s)
s, k = re.subn(r'/\*ink\*/[^\n]*', lambda _: f'/*ink*/#boot .ink i{{background-image:{A}}}', s)
assert k == 1, '找不到 /*ink*/ 那一行'
open('index.html', 'w', encoding='utf-8').write(s); print('墨晕', len(A), '字节；index.html', n, '→', len(s))
