// Optional particle contact for a uniformly spaced independent panel.
// The distance is a numerical protection radius calibrated against the
// node spacing, not the textile thickness. Do not enable this on interleaved
// pleat returns or on meshes with coincident nodes (use material layers).
struct SelfConfig {
    float spacing,margin,mu,relax;
    bool valid()const{
        return spacing>=.0005f&&spacing<=.25f&&margin>=.001f&&margin<=.2f&&
               mu>=0.f&&mu<=2.f&&relax>0.f&&relax<=1.f;
    }
};
struct SelfPairs {
    struct Pair{ int i,j;V before; };
    // Limit only large departures on the primary and shear edges. Enforce
    // these on the moving controls, never by clamping the final display mesh.
    struct Guard{int i,j;float length2,share;};
    vector<Guard> springs;
    void setupEdges(const V*base,const Rim*r,const Params*m){
        springs.clear();springs.reserve(nodes*4);
        for(int i=0;i<nodes;i++){
            const Rim a=r[i];
            auto edge=[&](int j){
                const float wi=m[i].invm,wj=m[j].invm;
                if(j==i||wi+wj<=0.f)return;
                V d=base[i]-base[j];
                springs.push_back({i,j,dot(d,d),wi/(wi+wj)});
            };
            edge(a.r);edge(a.d);
            if(a.d!=i){
                if(a.r!=i)edge(r[a.d].r);
                if(a.l!=i)edge(r[a.d].l);
            }
        }
    }
    template<class Pos> inline void strain(Pos*x,bool back){
        const int count=(int)springs.size();
        for(int j=0;j<count;j++){
            const auto&e=springs[back?count-1-j:j];
            V a=x[e.i],b=x[e.j],d=b-a;
            float d2=dot(d,d);
            const float low=.79f,high=1.069f;
            if(d2>high*high*e.length2||d2<low*low*e.length2){
                float f=(d2>e.length2?high:low)*sqrtf(e.length2/hi(d2,1.e-14f))-1.f;
                const V change=d*f;
                x[e.i]=a-change*e.share;
                x[e.j]=b+change*(1.f-e.share);
            }
        }
    }
    const SelfConfig* cfg=nullptr;
    int nodes=0,used=0;
    vector<int> heads,next;
    vector<Pair> set;
    unsigned mask=0,offset[27]={};
    static constexpr unsigned hx=73856093u,hy=19349663u,hz=83492791u;
    void init(const SelfConfig*c,int n){
        cfg=c;nodes=n;
        unsigned k=64;while(k<8u*(unsigned)n)k*=2;
        heads.resize(k);mask=k-1;
        next.resize(n);set.resize(n*8);
        k=0;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int z=-1;z<=1;z++){
            unsigned code=(i*hx+j*hy+z*hz)&mask;
            for(unsigned l=0;l<k;l++)if(offset[l]==code){code=~0u;break;}
            if(code!=~0u)offset[k++]=code;
        }
        while(k<27)offset[k++]=~0u;
    }
    static inline bool near(const Rim*a,int i,int j){
        auto b=a[i];
        return b.l==j||b.r==j||b.u==j||b.d==j||
            a[b.u].l==j||a[b.u].r==j||a[b.d].l==j||a[b.d].r==j;
    }
    template<class Pos>
    inline void build(const Pos*x,const V*base,const State*st,const Rim*r,const Params*m,float*stats){
        memset(heads.data(),255,sizeof(int)*heads.size());used=0;
        float reach=cfg->spacing+cfg->margin;
        float step=1.f/reach;
        for(int i=0;i<nodes;i++){
            V v=x[i];
            unsigned cell=(unsigned(int(floorf(v.x*step)))*hx+unsigned(int(floorf(v.y*step)))*hy+
                           unsigned(int(floorf(v.z*step)))*hz)&mask;
            for(int k=0;k<27;k++){
                if(offset[k]==~0u)break;
                for(int j=heads[(cell+offset[k])&mask];j>=0;j=next[j]){
                    V d=v-V(x[j]);
                    if(dot(d,d)>reach*reach||near(r,i,j)||m[i].invm+m[j].invm<=0)continue;
                    if(used>=int(set.size())){stats[14]++;return;}
                    set[used++]={i,j,(base[i]+st[i].prev)-(base[j]+st[j].prev)};
                }
            }
            next[i]=heads[cell];heads[cell]=i;
        }
    }
    template<class Pos> inline void solve(Pos*x,const Params*m,float*stats){
        float spacing=cfg->spacing;
        for(int k=0;k<used;k++){
            const Pair&a=set[k];
            V p=x[a.i],q=x[a.j];
            V d=p-q;
            float l2=dot(d,d);
            float product=dot(d,a.before);
            if(l2>=spacing*spacing&&product>=0)continue;
            V n=product>0?unit(d):unit(a.before);
            float depth=hi(0.f,spacing-dot(d,n));
            if(depth<=0.f)continue;
            V slip=d-a.before;
            slip-=n*dot(slip,n);
            V reaction=n*depth-cap(slip,depth*cfg->mu);
            float w0=m[a.i].invm,w1=m[a.j].invm;
            V v=reaction*(cfg->relax/(w0+w1));
            x[a.i]=p+v*w0;x[a.j]=q-v*w1;
            stats[12]++;stats[13]=hi(stats[13],depth);
        }
    }
};