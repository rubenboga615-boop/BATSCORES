// A unilateral extension guard on selected render edges. Applies only to
// overstretched edges. Compressed parts remain free to drape and fold.
// Recompute limits from the moving pose only when cut locking is disabled.
struct StretchSet{
    struct Config {int count,cycles;float percent,allowance;};
    struct Pair {int i,j;};
    struct Rod {int i,j;float squared;};
    const Config* h=nullptr;
    const Pair* pairs=nullptr;
    vector<Rod> edges;
    // Optional budget for live, arbitrary motion. The active set comes only
    // from the present shape; no offline animation index is consumed.
    int sweeps=0;
    // Optional inverse mobility at primary display vertices. A fixed seam
    // cannot take half the correction only to have it undone at the next pin.
    vector<float> mobility;
    vector<int> active,next,offset,incident,points;
    vector<uint32_t> seen,visited;
    uint32_t epoch=0;
    void allocate(int n){
        if(offset.size())return;
        int m=h->count;
        active.resize(m);next.resize(m);offset.resize(n+1);incident.resize(m*2);
        points.resize(n);seen.resize(m);visited.resize(n);
        for(int i=0;i<m;i++){offset[pairs[i].i+1]++;offset[pairs[i].j+1]++;}
        for(int i=0;i<n;i++)offset[i+1]+=offset[i];
        for(int i=0;i<n;i++)points[i]=offset[i];
        for(int i=0;i<m;i++){incident[points[pairs[i].i]++]=i;incident[points[pairs[i].j]++]=i;}
    }
    bool load(Reader&r,int n,const V*base){
        h=r.take<Config>(1);
        if(!h||h->count<1||h->count>n*8||h->cycles<1||h->cycles>6||
           !(h->percent>=0&&h->percent<=2.f&&h->allowance>=0&&h->allowance<=.05f))return false;
        pairs=r.take<Pair>(h->count);if(!pairs)return false;
        for(int j=0;j<h->count;j++){
            if(pairs[j].i<0||pairs[j].i>=n||pairs[j].j<0||pairs[j].j>=n)return false;
        }
        edges.resize(h->count);cache(base);return true;
    }
    void cache(const V*base){
        if(!h)return;
        for(int k=0;k<h->count;k++){
            Pair e=pairs[k];float l=length(base[e.i]-base[e.j])*(1.f+h->percent)+h->allowance;
            edges[k]={e.i,e.j,l*l};
        }
    }
    static inline void apply(const Rod&g,V*p){
        V a=p[g.i],b=p[g.j],d=b-a;float l2=dot(d,d);
        if(l2<=g.squared)return;
        V correction=d*(.5f-.5f*sqrtf(g.squared/l2));
        p[g.i]=a+correction;p[g.j]=b-correction;
    }
    // Rebuild the active graph from current strain on every step. Edges not
    // visited in a later sweep have BOTH endpoints unchanged since their test.
    void adaptive(V*p,const V*guide,const Sample*skin,const Params*props,const float*range,
                  const Capsule*to,int nc,float clearance){
        int n=h->count;int*src=active.data(),*dst=next.data();
        for(int k=0;k<sweeps&&n;k++){
            if(++epoch==0){
                memset(seen.data(),0,seen.size()*sizeof(uint32_t));
                memset(visited.data(),0,visited.size()*sizeof(uint32_t));
                epoch=1;
            }
            int count=0;
            for(int q=0;q<n;q++){
                int j=k?src[(k&1)?n-1-q:q]:q;
                const Rod&e=edges[j];
                V d=p[e.j]-p[e.i];float l2=dot(d,d);
                if(l2<=e.squared*1.0008f)continue;
                V fix=d*(.672f*(1.f-sqrtf(e.squared/l2)));
                if(mobility.size()){
                    const float a=mobility[e.i],b=mobility[e.j];
                    if(a+b<=1.e-12f)continue;
                    V w=fix*(2.f/(a+b));
                    if(a>0.f)p[e.i]+=w*a;
                    if(b>0.f)p[e.j]-=w*b;
                }else {p[e.i]+=fix;p[e.j]-=fix;}
                if(visited[e.i]!=epoch){visited[e.i]=epoch;points[count++]=e.i;}
                if(visited[e.j]!=epoch){visited[e.j]=epoch;points[count++]=e.j;}
            }
            if(guide&&mobility.size()){
                for(int j=0;j<count;j++){
                    int id=points[j];if(!mobility[id])continue;
                    float r=ReachLimits::radius(id,skin,props,range);
                    ReachLimits::project(p[id],guide[id],r,to,nc,clearance);
                }
            }
            if(k+1==sweeps)break;
            n=0;
            for(int j=0;j<count;j++){
                int v=points[j];
                for(int h0=offset[v];h0<offset[v+1];h0++){
                    int t=incident[h0];
                    if(seen[t]==epoch)continue;
                    seen[t]=epoch;dst[n++]=t;
                }
            }
            int*tmp=src;src=dst;dst=tmp;
        }
    }
    void limit(V*p,const V*guide,const Sample*skin,const Params*props,const float*range,
               const Capsule*to,int nc,float clearance){
        if(!h)return;
        if(sweeps>0){adaptive(p,guide,skin,props,range,to,nc,clearance);return;}
        for(int it=0;it<h->cycles;it++){
            if(it&1)for(int k=h->count-1;k>=0;k--)apply(edges[k],p);
            else for(const auto&q:edges)apply(q,p);
        }
    }
};
