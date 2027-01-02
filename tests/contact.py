import sys,glob
from PIL import Image,ImageDraw
F=sorted(f for p in sys.argv[2:] for f in glob.glob(f'tests/out/nine/{p}.png')); c=int(sys.argv[1]); w=1900//c
I=[Image.open(f).convert('RGB') for f in F]; h=int(w*.625); S=Image.new('RGB',(w*c,h*(-(-len(I)//c))))
for i,m in enumerate(I):
    m.thumbnail((w-4,h-4)); S.paste(m,(i%c*w,i//c*h)); ImageDraw.Draw(S).text((i%c*w+6,i//c*h+4),F[i].split('/')[-1][:-4],fill=(255,60,60))
S.save('tests/out/sheet.png')
