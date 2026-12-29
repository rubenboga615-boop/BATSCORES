// Interleave projections against moving capsules and structural constraints.
// Otherwise a collision projected only after the final spring pass can leave a
// thin sheet stretched between particles outside a sphere, slicing its interior.
// This is a proximity cache for the substep. The swept test still covers all
// nodes and dense vertices at the end, irrespective of broad phase membership.
struct LocalPair { int node,shape; };
struct ContactSet {
    Capsule shapes[64];
    vector<LocalPair> active;
    float pad=0;
    int used=0;
    void reserve(int nodes){
        active.resize(max(128,nodes*3));
    }
    template<class Pos>
    void prepare(const Pos*x,int n,const Params*p,const Capsule*from,const Capsule*to,int count,float u,float skin){
        used=0;pad=skin;
        for(int j=0;j<count;j++){
            Capsule c=shapes[j]=interpolate(from[j],to[j],u);
            V axis=c.b-c.a;
            float inv=1.f/hi(dot(axis,axis),1.e-9f);
            float range=hi(c.ra,c.rb)+skin+.057f;
            for(int i=0;i<n;i++){
                if(!p[i].invm)continue;
                V v=V(x[i])-c.a;
                V d=v-axis*sat(dot(v,axis)*inv);
                if(dot(d,d)<=range*range){
                    // Dense joint clusters can legitimately overlap more than three shapes.
                    // Keep all nearby shapes in the iterative contact solve.
                    if(used==int(active.size()))active.resize(active.size()*2);
                    active[used++]={i,j};
                }
            }
        }
    }
    template<class Pos>
    inline void apply(Pos*x,const V*base,const V*speed,const State*st,const Params*param,float dt,const Capsule*from,const Capsule*to,float u){
        for(int k=0;k<used;k++){
            LocalPair pair=active[k];int i=pair.node;
            Capsule c=shapes[pair.shape];
            V a=x[i];float t=axisT(c,a);
            V centre=mix(c.a,c.b,t),v=a-centre;
            float r=lerp1(c.ra,c.rb,t)+pad;
            float d2=dot(v,v);
            if(d2>=r*r)continue;
            float d=sqrtf(d2+1.e-19f);
            V q=base[i]+st[i].prev-speed[i]*dt;
            Capsule prev=interpolate(from[pair.shape],to[pair.shape],u);
            V relative=q-mix(prev.a,prev.b,t);
            V normal=d2>1.e-13f?v*(1.f/d):unit(relative);
            V slip=v-relative;
            slip-=normal*dot(slip,normal);
            x[i]=centre+normal*r-cap(slip,(r-d)*param[i].mu*.38f);
        }
    }
};
