"""ThreadFit profile writer. All positions in metres, Z up. Only numpy is required.
Pack order is identical to Part::read. No animation or cache frames in these files.
"""
import numpy as np
import struct
from pathlib import Path

def table(*parts):
    return np.ascontiguousarray(np.column_stack([np.ascontiguousarray(x,'<i4').view('<f4') if np.issubdtype(np.asarray(x).dtype,np.integer) else np.ascontiguousarray(x,'<f4') for x in parts]),dtype='<f4')

def sample(ids,weights):
    count=len(ids)
    idx=np.zeros((count,4),'i');w=np.zeros((count,4),'f')
    idx[:,:ids.shape[1]]=ids;w[:,:weights.shape[1]]=weights
    return table(idx,w)

def emit(a):
    rest,props,edges,rim,planes,driver,bind=[a[k] for k in 'rest props edges rim planes driver bind'.split()]
    n=len(rest)
    skin=a.get('skin')
    if skin is None:skin=sample(np.arange(n)[:,None],np.ones((n,1),'f'))
    m=len(skin)
    supports=a.get('supports',table(np.full(n,-1,'i'),np.zeros(n,'f')))
    extras=a.get('extras',np.empty((0,8),'f'))
    walls=a.get('walls',np.empty((0,6),'f'))
    inlets=a.get('inlets',np.empty((0,8),'f'))
    zones=a.get('zones',np.empty((0,4),'f'))
    slits=a.get('slits',[])
    assert len(bind)==m+len(extras) and len(props)==len(rim)==len(planes)==len(driver)==len(supports)==n
    o=bytearray(struct.pack('<12i4f',n,len(edges),m,len(extras),len(walls),len(inlets),len(slits),len(zones),a.get('parent',-1),
        a.get('passes',6),int('range' in a)+2*int('band' in a)+4*int('ribbons' in a)+8*int('corridor' in a)+16*int('tubes' in a)+32*int('spans' in a)+64*int('self' in a)+128*int('stretch' in a),a.get('id',0),a.get('limit',95.),a.get('clearance',.004),a.get('inside',1.),a.get('jet',1.)))
    def put(x,width,fmt='f'):
        x=np.asarray(x)
        assert x.size==len(x)*width,(x.shape,width)
        o.extend(np.ascontiguousarray(x,dtype='<'+fmt+'4').tobytes())
    put(rest,3);put(props,12);put(edges,3);put(rim,4,'i');put(planes,4);put(driver,1,'i')
    put(supports,2);put(bind,3);put(skin,8);put(extras,8);put(walls,6);put(inlets,8);put(zones,4)
    for front,back,outward,share,weights,widths,axis in slits:
        rows,cols=front.shape
        assert back.shape==front.shape==weights.shape and widths.shape==(rows,2)
        o.extend(struct.pack('<3i2f',rows,cols,axis,outward,share))
        put(front,cols,'i');put(back,cols,'i');put(weights,cols);put(widths,2)
    if 'range' in a:
        assert len(a['range'])==m
        put(a['range'],1)
    if 'band' in a:
        o.extend(struct.pack('<7i2f',*a['band']))
        put(a['carriers'],3)
    if 'ribbons' in a:o.extend(struct.pack('<6i2f',*a['ribbons']))
    if 'corridor' in a:
        outer,g=a['corridor']
        assert 'ribbons' in a
        o.extend(struct.pack('<2i',outer,len(g)));put(g,2,'i')
    if 'tubes' in a:
        o.extend(struct.pack('<i',len(a['tubes'])));put(a['tubes'],4,'i')
    if 'spans' in a:
        o.extend(struct.pack('<i',len(a['spans'])))
        for rows,fraction in a['spans']:
            o.extend(struct.pack('<2if',*rows.shape,fraction));put(rows,rows.shape[1],'i')
    if 'self' in a:o.extend(struct.pack('<4f',*a['self']))
    if 'stretch' in a:
        edges,cycles,percent,allowance=a['stretch']
        o.extend(struct.pack('<2i2f',len(edges),cycles,percent,allowance))
        put(edges,2,'i')
    return o

def write(dst,layers):
    out=bytearray()
    for a in layers:out.extend(emit(a))
    out=struct.pack('<4siii',b'DRF3',3,len(layers),16+len(out))+out
    Path(dst).write_bytes(out)

def grid(h,w,closed=False,material=(.15,.26,.8,2.6)):
    index=np.arange(h*w,dtype='i').reshape(h,w)
    parts=[]
    stretch,hoop,shear,bend=material
    for di,dj,scale in [(1,0,stretch),(0,1,hoop),(1,1,shear),(1,-1,shear),(2,0,bend),(0,2,bend)]:
        q=np.roll(index,(-di,-dj),(0,1))
        keep=np.ones(index.shape,bool)
        if di:keep[-di:]=False
        if not closed and dj<0:keep[:,:-dj]=False
        if not closed and dj>0:keep[:,-dj:]=False
        parts.append(table(index[keep],q[keep],np.full(keep.sum(),scale/57600.,'f')))
    rim=np.stack([np.roll(index,1,1),np.roll(index,-1,1),np.roll(index,1,0),np.roll(index,-1,0)],2)
    rim[0,:,2]=index[0];rim[-1,:,3]=index[-1]
    if not closed:rim[:,0,0]=index[:,0];rim[:,-1,1]=index[:,-1]
    return np.vstack(parts),rim.reshape(-1,4)

def triangles(h,w,wrap=False):
    shape=np.arange(h*w).reshape(h,w)
    a=shape[:-1];b=shape[1:]
    c=np.roll(b,-1,axis=1);d=np.roll(a,-1,axis=1)
    sl=slice(None)if wrap else slice(None,-1)
    return np.stack([a,b,c,a,c,d],axis=-1)[:,sl].reshape(-1,3).astype('i')

def panel(x,closed=False,pin=None,rho=.115,exposure=.27,reach=.28,return_k=33.,damp=5.8):
    """Accept a regular garment grid H x W x 3, row 0 above, optional wrap.
    pin is a float field [0:fixed, 1:free] in material space. Duplicate UV seams
    in a render mesh should be attached by the same transfer weights.
    """
    x=np.asarray(x,'f');h,w,t=x.shape;assert h>=3 and w>=3 and t==3
    n=h*w
    a=np.broadcast_to(np.linspace(0,1,h)[:,None],(h,w)).ravel().astype('f')
    u=np.clip(a*4,0.,1.) if pin is None else np.broadcast_to(pin,(h,w)).ravel().clip(0,1)
    def M(*values):return np.stack([np.broadcast_to(v,(n,)) for v in values],axis=1).astype('f')
    prop=M(rho,exposure,.05,1.,return_k*(1.6-.6*a),damp,u*reach,u,u,1.,.35,1.+(1.-a)*11.)
    edge,adj=grid(h,w,closed)
    ref=x.reshape(n,3)
    return dict(rest=ref,props=prop,edges=edge,rim=adj,planes=M(0.,0.,0.,1.),
        driver=np.arange(n),bind=ref,clearance=.005,passes=6)

def carriers(x,folds,period):
    """Spatial return map for a folded tube wound around the local Z axis."""
    u=x.reshape(-1,folds*period,3)[:,:,:2]
    u=u-u.mean(1,keepdims=True)
    phase=np.unwrap(np.arctan2(u[:,:,1],u[:,:,0]),axis=1)
    out=[]
    for i,angle in enumerate(phase):
        p=angle[::period]
        if p[-1]<p[0]:angle=-angle;p=-p
        if not np.all(np.diff(p)>0):raise ValueError("Return centres must follow the perimeter")
        pos=np.interp((angle-p[0])%(2*np.pi)+p[0],np.r_[p,p[0]+2*np.pi],np.arange(folds+1))
        a=np.floor(pos).astype(int)
        out.append(table(i*folds+a%folds,i*folds+(a+1)%folds,pos-a))
    return np.vstack(out)

def curtain(h=31,w=29):
    u,v=np.meshgrid(np.linspace(-.46,.46,w),np.linspace(1.45,.43,h))
    x=np.stack([u,.0*u,v],2)
    # Control by wind, gravity/rest tension and external contacts. No driven keys.
    a=panel(x,reach=1.4,exposure=.29,return_k=16.)
    a['props'][:,10]=.16
    a['props'][:,11]=np.repeat(np.linspace(h,1.,h),w)
    a['passes']=10
    a['edges'][:,2]*=np.where(a['edges'][:,2]*57600<2,.15,.07)
    pitch=min(.92/(w-1),1.02/(h-1))
    a['self']=(pitch*29*28/920,.014,.13,.87)
    return a,triangles(h,w)
if __name__=='__main__':
    a,_=curtain()
    dest=Path(__file__).parent/'data';dest.mkdir(exist_ok=True)
    write(dest/'Curtain.bytes',[a])

class _Scan:
    def __init__(self,path,magic):
        self.b=memoryview(Path(path).read_bytes());self.pos=0
        if self.unpack("4s")[0]!=magic:raise ValueError(f"Expected {magic.decode()}")
    def unpack(self,fmt):
        n=struct.calcsize('<'+fmt)
        if self.pos+n>len(self.b):raise ValueError('Truncated header')
        t=struct.unpack_from('<'+fmt,self.b,self.pos);self.pos+=n
        return t
    def array(self,n,dim=1,fmt='<f4'):
        if n<0 or dim<1 or self.pos+n*dim*np.dtype(fmt).itemsize>len(self.b):
            raise ValueError('Invalid array extent')
        a=np.frombuffer(self.b,fmt,n*dim,self.pos).copy()
        self.pos+=a.nbytes
        return a.reshape(n,dim)if dim>1 else a
    def check(self):
        if self.pos!=len(self.b):raise ValueError('Unexpected trailing content')

def read(path):
    """Editable copy of a trusted DRF3 file. Mixed int/float tables are bit
    packed. Use .view('<i4') when editing index columns, never .astype(int).
    write(file, read(file)) preserves the exact binary layout.
    """
    s=_Scan(path,b'DRF3')
    version,count,size=s.unpack('3i')
    if version!=3 or not 0<count<=16 or size!=len(s.b):raise ValueError('Invalid DRF3')
    take=s.array
    def ids(n,d=1):return take(n,d,'<i4')
    out=[]
    for _ in range(count):
        (n,e,m,x,w,v,h,z,parent,passes,flags,key,limit,clearance,inside,jet)=s.unpack('12i4f')
        if flags&~255:raise ValueError('Unsupported feature flags')
        a=dict(id=key,parent=parent,passes=passes,limit=limit,clearance=clearance,inside=inside,jet=jet)
        a.update(rest=take(n,3),props=take(n,12),edges=take(e,3),rim=ids(n,4),planes=take(n,4),
                 driver=ids(n),supports=take(n,2),bind=take(m+x,3),skin=take(m,8),extras=take(x,8),
                 walls=take(w,6),inlets=take(v,8),zones=take(z,4),slits=[])
        for j in range(h):
            rows,cols,axis,sign,weight=s.unpack('3i2f')
            a['slits'].append((ids(rows,cols),ids(rows,cols),sign,weight,take(rows,cols),take(rows,2),axis))
        if flags&1:a['range']=take(m)
        if flags&2:
            band=a['band']=s.unpack('7i2f')
            a['carriers']=take(band[1]*band[2]*band[3],3)
        if flags&4:a['ribbons']=s.unpack('6i2f')
        if flags&8:
            layer,lips=s.unpack('2i')
            a['corridor']=(layer,ids(lips,2))
        if flags&16:a['tubes']=ids(s.unpack('i')[0],4)
        if flags&32:
            a['spans']=[]
            for i in range(s.unpack('i')[0]):
                r,c,f=s.unpack('2if')
                a['spans'].append((ids(r,c),f))
        if flags&64:a['self']=s.unpack('4f')
        if flags&128:
            count2,cycles,pct,allowance=s.unpack('2i2f')
            a['stretch']=(ids(count2,2),cycles,pct,allowance)
        out.append(a)
    s.check()
    return out

def read_mesh(path):
    """Read a rendering mesh. Its triangle indices already include UV seam copies."""
    s=_Scan(path,b'MSH1')
    count,size=s.unpack('2i')
    if not 0<count<=32 or size!=len(s.b):raise ValueError('Invalid MSH1')
    patches=[]
    for _ in range(count):
        group,part,n,c,indices=s.unpack('5i')
        a=dict(group=group,part=part,n=n)
        if part<0:a['fixed']=s.array(n,3)
        a.update(tri=s.array(indices//3,3,'<i4'),split=s.array(c,1,'<i4'),
                 color=s.array(n+c,4,'u1'),uv=s.array(n+c,2))
        patches.append(a)
    s.check()
    return patches

def write_mesh(path,patches):
    """MSH1. part references a DRF3 layer. Set part=-1 and fixed for rigid objects.
    Split vertices reuse the position and normal of the specified original vertex.
    """
    if not 1<=len(patches)<=32:raise ValueError('Provide 1 to 32 patches')
    blob=bytearray()
    for p in patches:
        part=int(p['part']);n=int(p['n']);group=int(p.get('group',part))
        tri=np.ascontiguousarray(p['tri'],dtype='<i4').reshape(-1,3)
        copy=np.ascontiguousarray(p.get('split',[]),dtype='<i4').ravel()
        total=n+len(copy)
        if n<1 or len(copy)>2*n or len(copy) and (min(copy)<0 or max(copy)>=n):raise ValueError('UV split index')
        if not len(tri) or tri.min()<0 or tri.max()>=total:raise ValueError('Triangle index')
        if not 0<=group<=31 or not -1<=part<16:raise ValueError('Group or layer')
        blob.extend(struct.pack('<5i',group,part,n,len(copy),tri.size))
        if part<0:blob.extend(np.ascontiguousarray(p['fixed'],dtype='<f4').reshape(n,3).tobytes())
        blob.extend(tri.tobytes());blob.extend(copy.tobytes())
        for key,default,dtype,dim in [('color',[235,214,192,255],'u1',4),('uv',[-1.,-1.],'<f4',2)]:
            data=np.broadcast_to(p.get(key,default),(total,dim))
            blob.extend(np.ascontiguousarray(data,dtype=dtype).tobytes())
    Path(path).write_bytes(struct.pack('<4s2i',b'MSH1',len(patches),12+len(blob))+blob)

def sample_grid(shape,uv,wrap=False,pin=1.):
    """Map arbitrary dense vertices into a regular control panel via authored
    panel coordinates (u,v). These coordinates must follow the pattern, not
    necessarily the painted UV atlas. v=0 is the first row.
    """
    h,w=shape;uv=np.asarray(uv)
    x=(uv[:,0]%1.)*w if wrap else np.clip(uv[:,0],0,1)*(w-1)
    y=np.clip(uv[:,1],0,1)*(h-1)
    i=np.minimum(x.astype(int),w-1 if wrap else w-2)
    j=np.minimum(y.astype(int),h-2)
    du,dv=x-i,y-j;a=j*w+i;b=j*w+(i+1)%w
    weight=np.column_stack(((1-du)*(1-dv),du*(1-dv),(1-du)*dv,du*dv))
    return sample(np.column_stack((a,b,a+w,b+w)),weight*np.broadcast_to(pin,len(x))[:,None])
