"""ThreadFit 3 garment adapter. All distances in m, time in s."""
from __future__ import annotations
import copy, math, json, tempfile
from pathlib import Path
import numpy as np
from . import codec as ff, get, Material, SCHEMA


def make_swatch(material, *, gathered=False):
    """Return one DRF3 part and the original 1680 trial triangles.

    Use the exact original cotton arrays, including their float32 round-off.
    The optional gathered shape changes only the static hanging reference.
    """
    m = get(material)
    h, w = 31, 29
    part, faces = ff.curtain(h, w)
    if gathered:
        # Four shallow gathers at rest. Arc-length spacing is constant and
        # all swatches use exactly the same shape. No time-dependent warp.
        dx = .92 / (w-1)
        arc = np.array([0., .42, .58, .25, -.25, -.58, -.42, 0.])
        angle = np.tile((arc[1:] + arc[:-1]) * .5, 4)
        xx = np.r_[0., np.cumsum(dx * np.cos(angle))]
        yy = np.r_[0., np.cumsum(dx * np.sin(angle))]
        q = part['rest'].reshape(h,w,3)
        q[:,:,0] = xx - xx[-1]*.5
        q[:,:,1] = yy - .5*(yy.max()+yy.min())
        part['bind'] = part['rest'].copy()
    p = m.physics
    part['clearance'] = p.free_gap_mm * 0.001
    v = part['props']
    v[:,0] = p.rho
    v[:,1] = p.air
    v[:,2] = p.tangent
    v[:,4] *= p.return_k / 16.
    v[:,5] = p.damping
    v[:,10] = p.friction
    v[:,11] *= p.preload
    # The four independent families use the exact source packing order.
    e = part['edges'][:,2]
    n0,n1,n2 = (h-1)*w, h*(w-1), 2*(h-1)*(w-1)
    segments = np.split(e,[n0,n0+n1,n0+n1+n2])
    for dst,value,base in zip(segments,p.compliance,(.0225,.039,.12,.182)):
        dst *= value/base
    s = part['self']
    # Contact support radius accounts for the spacing of non-adjacent nodes.
    part['self'] = (.039,.017,float(np.float32(np.float32(s[2]*p.friction/.16)*.85)),.94)
    return part, faces


def make_panel(control, material, *, pin=None, reach=.25, closed=False, air_mask=1.,
               planes=None, lee=1., passes=8, clearance=None):
    """Build a regular grid ready for codec.write. 0 in pin means fixed.

    Top row first. Use 'closed' only for a tube without a repeated last column.
    'air_mask' and 'lee' are garment exposure and lee-side multipliers.
    """
    x=np.asarray(control,dtype='f')
    if x.ndim!=3 or x.shape[2]!=3 or min(x.shape[:2])<3 or not np.isfinite(x).all():
        raise ValueError('Expected a finite H x W x 3 grid with at least 3 rows and columns')
    h,w=x.shape[:2]
    m=get(material);p=m.physics
    if not math.isfinite(reach) or reach<0 or not isinstance(passes,int) or not 1<=passes<=48:
        raise ValueError('Invalid reach or solver passes')
    def as_grid(v,name,limit=None):
        a=np.broadcast_to(np.asarray(v,dtype='f'),(h,w))
        if not np.isfinite(a).all() or np.any(a<0) or (limit is not None and np.any(a>limit)):
            raise ValueError('Invalid '+name)
        return a
    if pin is not None:pin=as_grid(pin,'pin',1.)
    z=ff.panel(x.copy(),closed,pin,p.rho,p.air,reach,p.return_k,p.damping)
    z['edges'],z['rim']=ff.grid(h,w,closed,tuple(p.compliance))
    endpoints=z['edges'].view('i')[:,:2]
    if np.any(np.linalg.norm(z['rest'][endpoints[:,0]]-z['rest'][endpoints[:,1]],axis=1)<1e-7):
        raise ValueError('Degenerate control edge, check duplicate seam vertices')
    z['passes']=passes
    z['clearance']=p.free_gap_mm*.001 if clearance is None else float(clearance)
    if not math.isfinite(z['clearance']) or not 0<=z['clearance']<=.25:raise ValueError('Invalid contact clearance')
    z['props'][:,1]*=as_grid(air_mask,'air_mask').ravel()
    z['props'][:,2]=p.tangent
    z['props'][:,3]=as_grid(lee,'lee').ravel()
    z['props'][:,10]=p.friction
    z['props'][:,11]*=p.preload
    if planes is not None:
        a=np.asarray(planes,'f').reshape(-1,4)
        if len(a)!=h*w or not np.isfinite(a).all():raise ValueError('Invalid contact planes')
        z['planes']=a.copy()
    return z


def apply_layer(part, target, *, source, amount=1., families=None):
    """Relative transfer from a known recipe, preserving local tailoring.

    'source' is the calibration used in the current layer. Protect all custom
    seams by default. For a regular grid, supply an integer edge family array
    (0 warp / 1 weft / 2 shear / 3 bend / -1 protected) to scale compliance.
    """
    a,b=get(source).physics,get(target).physics
    if not math.isfinite(amount) or not 0<=amount<=1:raise ValueError('amount must be in [0,1]')
    out=copy.deepcopy(part)
    v=out['props']
    if v.ndim!=2 or v.shape[1]!=12:raise ValueError('Expected DRF3 props')
    def factor(x,y):return (y/x)**amount
    for column,key in [(0,'gsm'),(1,'air'),(2,'tangent'),(4,'return_k'),(5,'damping'),(10,'friction'),(11,'preload')]:
        v[:,column]*=factor(getattr(a,key),getattr(b,key))
    if families is not None:
        u=np.asarray(families)
        if u.shape!=(len(out['edges']),) or u.dtype.kind not in 'iu' or np.any((u< -1)|(u>3)):
            raise ValueError('Supply a family code -1..3 for every edge')
        e=out['edges'][:,2]
        for j,(x,y) in enumerate(zip(a.compliance,b.compliance)):
            e[u==j]*=factor(x,y)
    if 'self'in out:
        s=list(out['self']);s[2]=min(2.,s[2]*factor(a.friction,b.friction));out['self']=tuple(s)
    if not np.isfinite(v).all() or not np.isfinite(out['edges'][:,2]).all():
        raise ValueError('Invalid material or source data')
    return out


def grid_families(h,w,closed=False):
    """Only for unmodified grids created by ff.grid, in its original order."""
    return np.repeat(np.arange(4,dtype='i'),[(h-1)*w,h*(w-int(not closed)),
        2*(h-1)*(w-int(not closed)),(h-2)*w+h*(w-2*int(not closed))])


def retarget(profile, destination, *, part, source, target, amount=1., families=None):
    """Write a new DRF3 profile. Original surface mapping and mesh stay valid."""
    path,dst=Path(profile),Path(destination)
    if dst.exists():raise FileExistsError(dst)
    layers=ff.read(path)
    if isinstance(part,str):
        meta=json.loads(path.with_suffix('.json').read_text('utf-8-sig'))
        names=[p['name'] for p in meta['parts']]
        if names.count(part)!=1:raise ValueError('Unknown or ambiguous cloth part '+part)
        part=names.index(part)
    if not isinstance(part,int) or not 0<=part<len(layers):raise IndexError(part)
    layers[part]=apply_layer(layers[part],target,source=source,amount=amount,families=families)
    dst.parent.mkdir(parents=True,exist_ok=True)
    ff.write(dst,layers)
    return dst


def compile_panel(src, material, directory, *, name='Cloth', closed=False, reach=.25, contacts=False):
    """Write a new .bytes + .mesh.bytes + .material.json from an NPZ or a dict.
    Keep topology, UV maps, custom exposure, air inlets and apparel collision data.
    """
    from .codec import table, sample_grid, triangles
    if isinstance(src,(str,Path)):
        with np.load(src,allow_pickle=False) as f:src=dict(f)
    fabric=get(material)
    if not name or Path(name).name!=name or name in {'.','..'}:
        raise ValueError('Use a file stem for name')
    folder=Path(directory)
    dst,geo,info=[folder/(name+suffix)for suffix in ('.bytes','.mesh.bytes','.material.json')]
    if any(t.exists() for t in (dst,geo,info)):raise FileExistsError('Use an unused output name')
    x=np.asarray(src['control'],'f')
    g=make_panel(x,fabric,closed=closed,pin=src.get('pin'),reach=reach,
                 air_mask=src.get('air_mask',1.),lee=src.get('lee',1.),planes=src.get('planes'),
                 clearance=src.get('clearance'))
    h,w,_=x.shape
    if 'exposure'in src and 'air_mask' in src:raise ValueError('Specify an absolute exposure or an air_mask, not both')
    for key,c in [('exposure',1),('lee',3),('cover',9)]:
        if key in src:
            z=np.broadcast_to(np.asarray(src[key],'f'),(h,w)).ravel()
            if not np.isfinite(z).all() or (key=='cover'and np.any(np.abs(z)!=1))or (key!='cover' and z.min()<0):raise ValueError('Invalid '+key)
            g['props'][:,c]=z
    if 'inlets'in src:
        # Numeric input, in contrast with the raw DRF3 integer bit patterns.
        ports=np.asarray(src['inlets'],'d')
        if closed or 'planes'not in src:raise ValueError('Air inlets require a placket and explicit contact planes')
        if ports.ndim!=2 or ports.shape[1]!=8 or not 2<=len(ports)<=h*w or not np.isfinite(ports).all():raise ValueError('Expected at least two 8-component placket bands')
        ids=ports[:,:5].astype('i')
        if not np.array_equal(ids,ports[:,:5]) or ports[:,5:].min()<0:raise ValueError('Invalid band indices or coefficients')
        for plus,minus,dp,dm,n in ids:
            if plus==minus or n<2 or n>w or dp==0 or dm==0:raise ValueError('Each band needs two distinct edges and at least two points per side')
            k=np.arange(n,dtype='i8')
            row=np.r_[plus+dp*k,minus+dm*k]
            if row.min()<0 or row.max()>=h*w or len(np.unique(row))<len(row) or np.any(np.linalg.norm(g['planes'][row,:3],axis=1)<.9):
                raise ValueError('Band columns must be separate and have outward contact normals')
        g['inlets']=table(ids,ports[:,5:].astype('f'))
        for key in ['jet','inside']:
            g[key]=float(np.asarray(src.get(key,1.)).item())
            if not np.isfinite(g[key])or not 0<=g[key]<=6:raise ValueError('Invalid coefficient '+key)
    if 'bind' in src:
        if not 'uv' in src or not 'triangles' in src:raise ValueError('Dense surfaces require uv and triangles')
        b=np.asarray(src['bind'],'f').reshape(-1,3)
        uv=np.asarray(src['uv'],'f').reshape(-1,2)
        if len(uv)!=len(b) or not (np.isfinite(b).all()and np.isfinite(uv).all()):raise ValueError('Invalid panel coordinates')
        if np.any(uv<0) or np.any(uv>1):raise ValueError('Normalize panel coordinates to [0,1]')
        g.update(bind=b,skin=sample_grid((h,w),uv,wrap=closed))
        if 'driver' in src:g['driver']=np.asarray(src['driver'],'i').reshape(-1)
        else:
            # Select the closest display vertex in material space. Only the
            # change in its posed position will be transferred to each control.
            g['driver']=np.empty(h*w,dtype='i')
            for i in range(h*w):
                u,v=i%w/(w if closed else w-1),i//w/(h-1)
                dx=np.abs(uv[:,0]-u)
                if closed:dx=np.minimum(dx,1.-dx)
                g['driver'][i]=(dx**2+(uv[:,1]-v)**2).argmin()
    if contacts:
        # Only for uniform panels. A point proxy with a large numerical
        # spacing cannot represent layers already in close proximity.
        d1=np.linalg.norm(np.diff(x,axis=0),axis=2);d2=np.linalg.norm(np.diff(x,axis=1),axis=2)
        lengths=np.hstack((d1.ravel(),d2.ravel()))
        if min(lengths)<=.001 or max(lengths)>min(lengths)*1.65:raise ValueError('Resample the grid before using particle contacts')
        g['self']=(.88*min(lengths),.014,min(2.,.13*fabric.physics.friction/.16),.87)
    face=src['triangles'] if 'triangles'in src else triangles(h,w,closed)
    face=np.asarray(face,'i')
    if face.ndim!=2 or face.shape[1]!=3 or not len(face) or face.min()<0 or face.max()>=len(g['bind']):raise ValueError('Invalid triangle list')
    if g['driver'].shape!=(h*w,) or g['driver'].min()<0 or g['driver'].max()>=len(g['bind']):raise ValueError('Invalid drivers')
    if not np.isfinite(g['props']).all():raise ValueError('Non-finite material')

    rgb=bytes.fromhex(fabric.surface.color[1:])
    mesh=[dict(group=1,part=0,n=len(g['bind']),tri=face,color=src.get('color',[*rgb,0]),uv=src.get('texture_uv',[0,0]))]
    recipe={'schema':SCHEMA,'materials':[fabric.as_dict()],'name':name,'reach_m':float(reach),
            'closed':bool(closed),'clearance_m':float(g['clearance']),'custom_exposure':'exposure' in src}
    folder.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        plain,shape,meta=[Path(tmp)/p.name for p in (dst,geo,info)]
        ff.write_mesh(shape,mesh)
        ff.write(plain,[g])
        meta.write_text(json.dumps(recipe,ensure_ascii=False,indent=2),'utf8')
        if len(ff.read(plain)[0]['bind'])!=ff.read_mesh(shape)[0]['n']:
            raise ValueError('Rendering and simulation vertex counts differ')
        for current,out in zip((plain,shape,meta),(dst,geo,info)):
            with out.open('xb') as fp:fp.write(current.read_bytes())
    return dst,geo,info
