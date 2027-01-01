import sys
from PIL import Image
h,n,m=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); S=Image.new('RGB',(480*m,272*n))
for i in range(n):
    for j in range(m):
        try: S.paste(Image.open(f'tests/out/cw_{h}_{i}{j}.jpg').resize((476,268)),(j*480,i*272))
        except Exception as e: print(e)
S.save('tests/out/sheet.png')
