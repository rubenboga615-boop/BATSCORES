"""Takes the brand mark off the shoe picture and puts his own wings there. Writes ref/shoe_clean.png."""
import cv2, numpy as np
a=cv2.imread('ref/details.png'); s=a.astype(float); m=np.zeros(a.shape[:2],np.uint8)
P=np.array([(558,234),(580,253),(610,273),(642,285),(668,285),(680,276),(684,256),(692,257),(712,274),(720,292),(717,310),(706,321),(690,322),(660,315),(634,306),(618,296),(598,282),(576,264),(556,250)],np.int32)
cv2.fillPoly(m,[P],255); f=cv2.GaussianBlur(cv2.dilate(m,np.ones((5,5),np.uint8)),(0,0),1.6)[...,None]/255.
c=np.median(a[262:300,728:752].reshape(-1,3),0); y=np.mgrid[:a.shape[0],:a.shape[1]][0]; base=c*(1-0.10*np.clip((y-240)/80,0,1))[...,None]+np.random.default_rng(1).normal(0,1.5,a.shape[:2])[...,None]; s=s*(1-f)+base*f
l=np.clip((a[108:160,196:264].astype(float).mean(-1)-95)/70,0,1); l=np.clip(cv2.resize(l,None,fx=1.05,fy=1.05,interpolation=cv2.INTER_CUBIC),0,1)[...,None]; h,w=l.shape[:2]
s[258:258+h,648:648+w]=s[258:258+h,648:648+w]*(1-l)+np.array([48,42,42.])*l; cv2.imwrite('ref/shoe_clean.png',np.clip(s,0,255).astype(np.uint8))
