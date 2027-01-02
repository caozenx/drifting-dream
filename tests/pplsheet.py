import sys,re
from PIL import Image,ImageDraw
D='tests/out/ppl/'; L=sorted(l.split(' ')[0:2] for l in open(D+'list.txt')); m=sys.argv[1]; c=int(sys.argv[2]) if len(sys.argv)>2 else 6
L=[l for l in L if re.match(m,l[1])]; a,b=(int(x) for x in sys.argv[3].split(':')) if len(sys.argv)>3 else (0,99); L=L[a:b]
S=Image.new('RGB',(c*330,-(-len(L)//c)*330))
for i,(n,k) in enumerate(L):
    q=Image.open(D+n+'.jpg').convert('RGB'); ImageDraw.Draw(q).text((5,4),n.split('_')[0]+' '+k[:22],fill=(255,40,40)); S.paste(q,(i%c*330,i//c*330))
S.save('tests/out/sheet.png'); print(len(L),S.size)
