# Simple drawings of Windows steps for the installation guide (drawn, not photographed).
from PIL import Image, ImageDraw, ImageFont
import os
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'images/')
def font(s,b=False):
    for p in(['/usr/share/fonts/truetype/noto/NotoSans-%s.ttf'%('Bold' if b else 'Regular'),'/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else '')]):
        if os.path.exists(p): return ImageFont.truetype(p,s)
    return ImageFont.load_default(s)
def base(t,bg,fg='#111'):
    im=Image.new('RGB',(760,430),'#d9dee2'); d=ImageDraw.Draw(im); d.rounded_rectangle((50,30,710,400),10,fill=bg); d.text((74,48),t,font=font(20,True),fill=fg); d.text((50,405),'Illustration. The real window may look slightly different.',font=font(13),fill='#4b555c'); return im,d
def btn(d,x,y,w,t,hot=False,fill='#e6e6e6',fg='#111'):
    d.rounded_rectangle((x,y,x+w,y+38),4,fill=fill,outline='#999'); d.text((x+w/2,y+19),t,font=font(16),fill=fg,anchor='mm')
    if hot: d.rounded_rectangle((x-7,y-7,x+w+7,y+45),8,outline='#e8a33d',width=4)
im,d=base('Windows protected your PC','#0f5ba7','#fff'); d.multiline_text((74,96),'Microsoft Defender SmartScreen prevented an\nunrecognised app from starting.',font=font(17),fill='#fff',spacing=8); d.text((74,166),'More info',font=font(17,True),fill='#fff'); d.line((74,190,154,190),fill='#fff',width=2); d.rounded_rectangle((64,156,166,198),8,outline='#ffc861',width=4); d.text((184,166),'1. Click this first',font=font(17),fill='#ffc861'); d.text((74,290),'2. Then this button appears',font=font(17),fill='#ffc861'); btn(d,370,330,150,'Run anyway',True,'#fff'); btn(d,540,330,140,"Don't run",False,'#0f5ba7','#fff'); im.save(O+'install-warning.png')
im,d=base('Habit Tracker 2027 Setup','#f7f7f7'); d.text((74,90),'Choose Components',font=font(17,True),fill='#111')
for y,t,g in((130,'Habit Tracker 2027 (required)','#aaa'),(166,'Desktop shortcut','#2b6cb0')):
    d.rectangle((90,y,110,y+20),fill=g); d.line((94,y+10,99,y+15,107,y+5),fill='#fff',width=3); d.text((122,y-2),t,font=font(17),fill='#111')
d.rounded_rectangle((80,157,300,195),8,outline='#e8a33d',width=4); d.text((316,166),'Keep this ticked for a desktop icon',font=font(16),fill='#8a5a00'); btn(d,430,340,120,'Next >',True); btn(d,570,340,120,'Cancel'); im.save(O+'install-options.png')
im,d=base('Habit Tracker 2027 Uninstall','#f7f7f7'); d.text((74,90),'Your records',font=font(17,True),fill='#111'); d.multiline_text((74,122),'Removing the program does not remove your records.\nThey stay on this computer.',font=font(16),fill='#222',spacing=7); d.rectangle((78,202,98,222),fill='#fff',outline='#555'); d.text((110,199),'Also delete all my records, settings and backups',font=font(16),fill='#111'); d.rounded_rectangle((66,190,520,234),8,outline='#e8a33d',width=4); d.text((74,246),'Leave this empty to keep your records.',font=font(16),fill='#8a5a00'); btn(d,430,340,120,'Uninstall'); btn(d,570,340,120,'Cancel'); im.save(O+'uninstall-records.png')
