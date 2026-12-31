# Draws the app icon: a lit lamp-dot in a ring of days. Run: python3 build/icon.py
from PIL import Image, ImageDraw, ImageFilter
import math, os
S=1024; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
d.rounded_rectangle((24,24,S-24,S-24),radius=220,fill=(16,22,28,255))
glow=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(glow).ellipse((302,302,722,722),fill=(240,171,63,210))
mask=Image.new('L',(S,S),0); ImageDraw.Draw(mask).rounded_rectangle((24,24,S-24,S-24),radius=220,fill=255)
g=glow.filter(ImageFilter.GaussianBlur(80)); g.putalpha(Image.composite(g.getchannel('A'),Image.new('L',(S,S),0),mask)); im=Image.alpha_composite(im,g); d=ImageDraw.Draw(im)
d.ellipse((352,352,672,672),fill=(243,178,72,255))
d.line([(436,518),(494,576),(596,460)],fill=(20,17,10,255),width=46,joint='curve')
for x,y in((436,518),(596,460)): d.ellipse((x-23,y-23,x+23,y+23),fill=(20,17,10,255))
for i in range(12):
    a=math.radians(i*30-90); x=512+338*math.cos(a); y=512+338*math.sin(a); r=43
    d.ellipse((x-r,y-r,x+r,y+r),fill=(243,178,72,255) if i<9 else (70,82,92,255))
here=os.path.dirname(os.path.abspath(__file__)); 
im.resize((512,512),Image.LANCZOS).save(here+'/icon.png'); im.resize((256,256),Image.LANCZOS).save(here+'/../public/icon.png')
im.save(here+'/icon.ico',sizes=[(s,s) for s in(16,24,32,48,64,128,256)])
