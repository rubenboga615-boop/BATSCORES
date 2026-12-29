// Ordered one-way final pass across independent garment sources.
// All meshes share one coordinate frame in metres. No asynchronous ownership.
namespace tfpair {
struct Contact {
    int parent,index;
    float gap,search;
};
struct Panel : Layer {
    bool received=false,parent=false;
    vector<Contact> sources;
    void configure(int n,float travel,const float*mobility,const int*weld){
        init(0,n);
        for(int i=0;i<n;i++){
            int k=weld?weld[i]:i;
            budget[i]=(mobility?mobility[i]:1.f)*travel;rep[i]=k;
        }
    }
    bool submit(const float*positions,const float*directions){
        if(!directions&&!sources.empty())return false;
        for(int i=0;i<no;i++){
            Pt p=read(positions,i);
            if(!valid(p))return false;
            out[i]=base[i]=p;depth[i]=0;
            if(!sources.empty()){
                Pt d=read(directions,i);
                if(!valid(d)||dot(d,d)<1.e-16f)return false;
                dir[i]=unit(d);
            }
        }
        if(!sources.empty())for(int i=0;i<no;i++)if(i!=rep[i]){
            if(dot(dir[i],dir[rep[i]])<.9999f)return false;
            dir[i]=dir[rep[i]];
        }
        received=true;return true;
    }
    // A single refit per corrected layer suffices for all of its children.
    void apply(Panel*all,FitContactStats*log,FitLayersStats&sum,int steps,int smooth,float slope){
        if(!sources.empty()){
            bool changedOnly=false;
            for(int it=0;it<=steps;it++){
                next=depth;
                bool changed=false;
                int degenerate=0;
                for(const Contact&link:sources){
                    FitSurfaceStats scan={};
                    bool move=inspect(all[link.parent].tree,link.gap,link.search,scan,changedOnly);
                    changed=changed||move;
                    auto&r=log[link.index];
                    if(!it){
                        r.before=scan.edge+scan.point;
                        r.demand=scan.maxDemand;
                        r.edge=scan.edge;
                    }
                    degenerate=max(degenerate,scan.degenerate);
                    r.passes=it+1;
                    r.after=scan.edge+scan.point;r.remaining=scan.maxDemand;
                    r.blocked=scan.blocked;r.limited=scan.limited;
                }
                if(!changed||it==steps){
                    sum.degenerate+=degenerate;
                    break;
                }
                changedOnly=degenerate==0;
                advance(slope,smooth);
            }
            for(int i=0;i<no;i++)if(depth[rep[i]]>0.f){
                sum.moved++;sum.maxPush=max(sum.maxPush,depth[rep[i]]);
            }
        }
        if(parent){
            FitSurfaceStats scan={};
            tree.update(out,b,scan);
            sum.degenerate+=scan.degenerate;
        }
    }
};
}
struct FitLayers {
    enum Phase {CONFIG,READY,OPEN,DONE,INVALID_STATE};
    Phase phase=CONFIG;
    int last=-1,ready=0,passes=0,smooth=0;
    float slope=0;
    FitLayersStats total={};
    tfpair::vector<tfpair::Panel>panels;
    tfpair::vector<FitContactStats>reports;
    int finish(int through){
        for(int i=ready;i<through;i++)if(!panels[i].received)return -5;
        try{
            for(;ready<through;ready++)
                panels[ready].apply(panels.data(),reports.data(),total,passes,smooth,slope);
            return 0;
        }catch(...){phase=INVALID_STATE;return -4;}
    }
    bool valid(int i)const{return unsigned(i)<panels.size();}
};
extern "C" FIT_PAIR FitLayers*fit_layers_open(int count){
    if(count<2||count>128)return nullptr;
    FitLayers*g=nullptr;
    try{g=new FitLayers;g->panels.resize(count);return g;}
    catch(...){delete g;return nullptr;}
}
extern "C" FIT_PAIR void fit_layers_close(FitLayers*g){delete g;}
extern "C" FIT_PAIR int fit_layers_panel(FitLayers*g,int id,int n,const int*f,int nf,
    float limit,const float*m,const int*w){
    if(!g||!g->valid(id)||n<1||n>2000000)return -1;
    if(g->phase!=FitLayers::CONFIG||g->panels[id].no)return -5;
    if(!(limit>=0.f&&limit<=1.f))return -2;
    for(int i=0;i<n;i++){
        if(m&&!(m[i]>=0&&m[i]<=1.f))return -3;
        if(w&&(unsigned(w[i])>=unsigned(n)||w[w[i]]!=w[i]||
            (m&&std::abs(m[w[i]]-m[i])>1.e-6f)))return -3;
    }
    try{
        tfpair::Panel p{};
        if(!p.readFaces(f,nf,n,p.b))return -3;
        p.configure(n,limit,m,w);
        g->panels[id]=std::move(p);return 0;
    }catch(...){return -4;}
}
extern "C" FIT_PAIR int fit_layers_contact(FitLayers*g,int i,int j,float gap,float search){
    if(!g||!g->valid(i)||!g->valid(j)||i>=j)return -1;
    auto&a=g->panels[i];auto&b=g->panels[j];
    if(!a.no||!b.no||g->phase!=FitLayers::CONFIG)return -5;
    if(!(gap>=0.f&&gap<=.25f&&search>0.f&&search<=1.f))return -2;
    for(auto&link:b.sources)if(link.parent==i)return -5;
    try{
        FitContactStats info={};info.inner=i;info.outer=j;
        int index=int(g->reports.size());
        g->reports.reserve(index+1);
        b.sources.push_back({i,index,gap,search});
        g->reports.push_back(info);a.parent=true;
        return 0;
    }catch(...){return -4;}
}
extern "C" FIT_PAIR int fit_layers_reset(FitLayers*g){
    if(!g)return -1;
    if(g->phase!=FitLayers::CONFIG)g->phase=FitLayers::READY;
    g->last=-1;return 0;
}
extern "C" FIT_PAIR int fit_layers_begin(FitLayers*g,int frame,int passes,int smooth,float slope){
    if(passes<1||passes>8||smooth<0||smooth>32||!(slope>=0&&slope<=10.f))return -2;
    if(!g||frame<0)return -1;
    if(g->phase==FitLayers::OPEN||g->last>=frame||g->reports.empty())return -5;
    for(auto&p:g->panels){
        if(!p.no||(!(p.parent)&&p.sources.empty()))return -5;
    }
    for(auto&p:g->panels)p.received=false;
    g->ready=0;g->passes=passes;g->smooth=smooth;g->slope=slope;
    g->total=FitLayersStats{};g->total.pairs=int(g->reports.size());
    g->last=frame;g->phase=FitLayers::OPEN;
    return 0;
}
extern "C" FIT_PAIR int fit_layers_put(FitLayers*g,int id,int tick,const float*x,int n,const float*d){
    if(!g||!g->valid(id)||!x||n!=g->panels[id].no)return -1;
    if(g->phase!=FitLayers::OPEN||g->last!=tick||g->panels[id].received)return -5;
    return g->panels[id].submit(x,d)?0:-3;
}
// Sample from the current *corrected* support. Query the triangle under
// the predicted tangential position, not a stale corresponding vertex.
// The contact half-space is expressed relative to the current control guide.
extern "C" FIT_PAIR int fit_layers_planes(FitLayers*g,int id,int tick,const float*base,int n,
    const float*dirs,const float*offset,float reach,float pad,float*out){
    using namespace tfpair;
    if(!g||!g->valid(id)||!base||!dirs||!out||n<1||n>2000000)return -1;
    if(!(reach>0.f&&reach<=3.f&&pad>=0.f&&pad<=.1f))return -2;
    auto&p=g->panels[id];
    if(g->phase!=FitLayers::OPEN||tick!=g->last||p.received||p.sources.empty())return -5;
    if(int rc=g->finish(id))return rc;
    for(int i=0;i<n;i++){
        Pt origin=read(base,i),d=read(dirs,i),w=offset?read(offset,i):Pt{};
        if(!valid(origin)||!valid(d)||!valid(w)||dot(d,d)<1.e-16f)return -3;
        d=unit(d);
        w=w-d*dot(w,d);
        if(dot(w,w)>reach*reach)w=unit(w)*reach;
        Pt x=origin+w;
        float top=-reach;
        for(auto&link:p.sources){
            float margin=link.gap+pad;
            Bounds q;q.add(x+d*(top-margin));q.add(x+d*link.search);
            g->panels[link.parent].tree.each(q,[&](const Face&f){
                float den=dot(d,f.n);
                if(den*den<=1.e-10f*dot(f.n,f.n))return;
                Pt r=x-f.p[0];
                float s=-dot(r,f.n)/den;
                if(s>link.search||s+margin<=top)return;
                float u=dot(r,cross(d,f.e[2]))/den;
                if(u<-.00001f||u>1.00001f)return;
                float v=dot(r,cross(d,f.e[0]))/den;
                if(v<-.00001f||v+u>1.00001f)return;
                top=s+margin;
            });
        }
        out[i*4+0]=d.x;out[i*4+1]=d.y;out[i*4+2]=d.z;out[i*4+3]=-top;
    }
    return 0;
}
extern "C" FIT_PAIR int fit_layers_solve(FitLayers*g,FitLayersStats*out){
    if(!g||!out)return -1;
    if(g->phase!=FitLayers::OPEN)return -5;
    if(int rc=g->finish(int(g->panels.size())))return rc;
    for(auto&r:g->reports){
        if(r.after)g->total.unresolved++;
        g->total.remaining=tfpair::max(g->total.remaining,r.remaining);
    }
    g->phase=FitLayers::DONE;*out=g->total;return 0;
}
extern "C" FIT_PAIR int fit_layers_read(const FitLayers*g,int id,float*x,int n){
    if(!g||!g->valid(id)||!x||g->panels[id].no!=n)return -1;
    if(g->phase!=FitLayers::DONE)return -5;
    std::memcpy(x,g->panels[id].out.data(),sizeof(tfpair::Pt)*n);
    return 0;
}
extern "C" FIT_PAIR int fit_layers_report(const FitLayers*g,FitContactStats*report,int n){
    if(!g||!report||n<int(g->reports.size()))return -1;
    if(g->phase!=FitLayers::DONE)return -5;
    std::memcpy(report,g->reports.data(),g->reports.size()*sizeof(FitContactStats));return 0;
}
