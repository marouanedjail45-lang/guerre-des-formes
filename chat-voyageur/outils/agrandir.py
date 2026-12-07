import sys, torch, torch.nn as nn, torch.nn.functional as F, numpy as np
from PIL import Image
class RDB(nn.Module):
    def __init__(s,nf=64,gc=32):
        super().__init__()
        s.conv1=nn.Conv2d(nf,gc,3,1,1);s.conv2=nn.Conv2d(nf+gc,gc,3,1,1);s.conv3=nn.Conv2d(nf+2*gc,gc,3,1,1)
        s.conv4=nn.Conv2d(nf+3*gc,gc,3,1,1);s.conv5=nn.Conv2d(nf+4*gc,nf,3,1,1);s.l=nn.LeakyReLU(0.2,True)
    def forward(s,x):
        x1=s.l(s.conv1(x));x2=s.l(s.conv2(torch.cat((x,x1),1)));x3=s.l(s.conv3(torch.cat((x,x1,x2),1)))
        x4=s.l(s.conv4(torch.cat((x,x1,x2,x3),1)));x5=s.conv5(torch.cat((x,x1,x2,x3,x4),1));return x5*0.2+x
class RRDB(nn.Module):
    def __init__(s,nf=64):
        super().__init__();s.rdb1=RDB(nf);s.rdb2=RDB(nf);s.rdb3=RDB(nf)
    def forward(s,x):return s.rdb3(s.rdb2(s.rdb1(x)))*0.2+x
class Net(nn.Module):
    def __init__(s,nb=6,nf=64):
        super().__init__()
        s.conv_first=nn.Conv2d(3,nf,3,1,1);s.body=nn.Sequential(*[RRDB(nf) for _ in range(nb)])
        s.conv_body=nn.Conv2d(nf,nf,3,1,1);s.conv_up1=nn.Conv2d(nf,nf,3,1,1);s.conv_up2=nn.Conv2d(nf,nf,3,1,1)
        s.conv_hr=nn.Conv2d(nf,nf,3,1,1);s.conv_last=nn.Conv2d(nf,3,3,1,1);s.l=nn.LeakyReLU(0.2,True)
    def forward(s,x):
        f=s.conv_first(x);f=f+s.conv_body(s.body(f))
        f=s.l(s.conv_up1(F.interpolate(f,scale_factor=2,mode='nearest')))
        f=s.l(s.conv_up2(F.interpolate(f,scale_factor=2,mode='nearest')))
        return s.conv_last(s.l(s.conv_hr(f)))
m=Net();sd=torch.load(sys.argv[1],map_location='cpu');sd=sd.get('params_ema',sd.get('params',sd));m.load_state_dict(sd);m.eval()
torch.set_num_threads(max(1,torch.get_num_threads()))
img=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(np.float32)/255
x=torch.from_numpy(img).permute(2,0,1)[None];_,_,H,W=x.shape;T=256;P=16
out=torch.zeros(1,3,H*4,W*4)
with torch.no_grad():
  for y in range(0,H,T):
    for x0 in range(0,W,T):
      y1,x1=max(y-P,0),max(x0-P,0);y2,x2=min(y+T+P,H),min(x0+T+P,W)
      o=m(x[:,:,y1:y2,x1:x2]).clamp(0,1)
      oy,ox=(y-y1)*4,(x0-x1)*4;h,w=min(T,H-y)*4,min(T,W-x0)*4
      out[:,:,y*4:y*4+h,x0*4:x0*4+w]=o[:,:,oy:oy+h,ox:ox+w]
Image.fromarray((out[0].permute(1,2,0).numpy()*255).round().astype(np.uint8)).save(sys.argv[3],dpi=(200,200))
print('done',sys.argv[3],W*4,H*4)
