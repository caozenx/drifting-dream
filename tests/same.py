# 新旧同一画面并排，第三行是放大六倍的差：python3 tests/same.py s…
import sys
from PIL import Image,ImageChops
L=sys.argv[1:]; W=640; H=400; S=Image.new('RGB',(W*len(L),H*3))
for i,s in enumerate(L):
    a,b=[Image.open(f'tests/out/ab{s}_{k}.png').convert('RGB') for k in (0,1)]; d=ImageChops.difference(a,b); h=d.convert('L').histogram(); n=sum(h); print(s,'平均差',round(sum(k*v for k,v in enumerate(h))/n,2),'差>24的%',round(100*sum(h[24:])/n,2))
    for j,q in enumerate((a,b,d.point(lambda v:min(255,v*6)))): S.paste(q.resize((W,H)),(i*W,j*H))
S.save('tests/out/sheet.png')
