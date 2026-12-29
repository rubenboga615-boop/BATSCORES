// A thread owns each character handle. SI units, right handed, Z up. No renderer dependency.
#include "Dynamics.h"
#include "Surface.h"
#include "Envelope.h"
#ifdef __wasm__
#define API(n) extern "C" __attribute__((export_name(#n)))
#elif defined(_WIN32)
#define API(n) extern "C" __declspec(dllexport)
#else
#define API(n) extern "C" __attribute__((visibility("default")))
#endif
#include <stdlib.h>
#include <string.h>
#include "Shared.inl"
static inline bool good(float v){return v>-1.e10f&&v<1.e10f;}
static inline bool good(V v){return good(v.x)&&good(v.y)&&good(v.z);}
#include "Breeze.inl"
struct Sample {int i[4];float w[4];};
struct Support {int i;float w;};
struct Wall {int vertex;int support;V n;float gap;};
struct Capsule { V a;float ra;V b;float rb; };
struct Zones {int start, end;float gaussV,gaussU;};
struct Shape {
    int n,ne,m,extras,contacts,vents,slits,smooths,inner,passes,flags,id;
    float maxAcc,clearance,normalScale,edgeScale;
};
struct Reader {
    const char* p;size_t n;
    template<class T>const T*take(int k){
        if(k<0||size_t(k)>n/sizeof(T)){n=0;return nullptr;}
        const T*o=(const T*)p;p+=sizeof(T)*k;n-=sizeof(T)*k;return o;
    }
};
static_assert(sizeof(V)==12&&sizeof(Sample)==32&&sizeof(Wall)==24&&sizeof(Shape)==64);
static bool samplesValid(const Sample*s,int n,int count){
    if(n&&!s)return false;
    for(int i=0;i<n;i++)for(int j=0;j<4;j++){
        if(s[i].i[j]<0||s[i].i[j]>=count||!(s[i].w[j]>=-1.e-4f&&s[i].w[j]<=1.0001f))return false;
    }
    return true;
}
inline V gather(const V*x,const Sample&q){
    return (x[q.i[0]]*q.w[0]+x[q.i[1]]*q.w[1])+(x[q.i[2]]*q.w[2]+x[q.i[3]]*q.w[3]);
}
#include "Transfer.inl"
inline float lerp1(float a,float b,float u){return a+u*(b-a);}
inline Capsule interpolate(Capsule a,Capsule b,float f){return {mix(a.a,b.a,f),lerp1(a.ra,b.ra,f),mix(a.b,b.b,f),lerp1(a.rb,b.rb,f)};}
inline float axisT(Capsule c,V x){
    V d=c.b-c.a;
    return sat(dot(x-c.a,d)/hi(1.e-9f,dot(d,d)));
}
// Conservative for a translating sphere. For a rotating or tapered capsule this is
// a local swept-sphere approximation. Re-evaluate the closest centre after projection.
static inline bool collide(V&x,V last,Capsule a,Capsule b,float pad,float friction){
    float u=axisT(b,x),v=axisT(a,last);
    V p=mix(b.a,b.b,u),q=mix(a.a,a.b,v);
    V end=x-p,start=last-q;float r=lerp1(b.ra,b.rb,u)+pad;
    float d2=dot(end,end);
    V motion=end-start;
    float h2=dot(motion,motion);
    V direction={};
    if(h2>1.e-9f){
        float k=-dot(start,motion);
        if(k>0&&k<h2){
            float t=k/h2;V near=start+motion*t;
            float radius=lerp1(lerp1(a.ra,a.rb,v)+pad,r,t);
            float z=radius*radius-dot(near,near);
            if(z>0&&dot(start,start)>radius*radius*.94f)
                direction=unit(start+motion*hi(0.f,t-sqrtf(z/h2)));
        }
    }
    if(dot(direction,direction)<.1f){
        if(d2>=r*r)return false;
        direction=d2>1.e-12f?unit(end):(dot(start,start)>1.e-12f?unit(start):V{0,1,0});
    }
    float depth=hi(0.f,r-dot(end,direction));
    V slide=motion-direction*dot(motion,direction);
    x+=direction*depth-cap(slide,friction*depth);
    u=axisT(b,x);p=mix(b.a,b.b,u);r=lerp1(b.ra,b.rb,u)+pad;
    V s=x-p;
    if(dot(s,s)<r*r)x=p+(dot(s,s)>1.e-12f?unit(s):direction)*r;
    return true;
}
#include "SweepBounds.inl"
#include "Contact.inl"
#include "Reach.inl"
#include "Self.inl"
#include "Stretch.inl"
struct Stats {
   float a[32];
   void clear(){memset(a,0,sizeof(a));}
};
#include "Guide.inl"
#include "GuideMetric.inl"
#ifdef TF_HAS_POOL
#include "Partitions.inl"
#endif
struct GuideClearance;
#include "LocalSleep.inl"
struct Part {
    LocalSleep restWork;
    Guard guard;GuideMetric metric;
    vector<float> budget;bool budgetReady=false;
    float limitAt(const GuideClearance&,int)const;
    Shape h={};
    const V* rest=nullptr;const V* bind=nullptr;
    const Params* props=nullptr;const Rim* rim=nullptr;const Plane* planes=nullptr;
    const Sample* skin=nullptr;const Sample* extra=nullptr;
    const int* driver=nullptr;const Support* supports=nullptr;const Wall* walls=nullptr;
    const Zones* areas=nullptr;
    Part* parent=nullptr;
    const float* range=nullptr;
    const ReturnBand* band=nullptr;
    Envelope envelope;
    struct Outside {int i;float margin;};
    vector<Outside> outside;
#ifdef TF_HAS_POOL
#include "LayerTasks.inl"
#endif
    vector<V> mean;
    const Carrier*carriers=nullptr;
    const RibbonPair*ribbons=nullptr;
    vector<float> ribbonWork;
    vector<V> centreline;
    struct Fade {int offset,rows,cols,passes;};
    const Fade* transitions=nullptr;
    int ntrans=0;
    struct FoldRange{int rows,cols;float minSpan;const int* ids;};
    vector<FoldRange> spans;
    StretchSet stretch;
    int lips=0; const int*edgesLip=nullptr;Part*coat=nullptr;
    vector<Strip> vents; vector<Correction> scratch;
    bool secondary=false;
    vector<V> ctrl,newCtrl,speed,newSpeed,acc,newAcc,posed,current,disp,smooth,tmp,lastDense;
    vector<Plane> target,prev,anchor;
    ContactSet contacts;
    SelfPairs self;
    bool animated=false,havePose=false,prepared=false,tracking=false;
    System* kernel=nullptr;
    int sub=0,tick=0,iterations=0; float dt=1.f/60;
    float detail=0.f;
    int originalSub=0; ReachLimits reach;
    bool sparse=false,isSupport=false;
    bool lastWasSparse=false;
    struct Selection {vector<int> primary,extras,contacts;};
    Selection lod[2];
    int sparseLevel=0;
    void resolution(int next){
        if(sub==next)return;
        restWork.wake();
        float k=float(next)/float(sub);
        // Powers of two. Re-evaluate compliance for the new physical dt.
        // Positions and velocities are SI values, carried through unchanged.
#if defined(CLOTH_BATCH) && !defined(__wasm__)
        kernel->plan.rescale(k*k);
#else
        for(auto& e:kernel->links){
            e.alpha*=k*k;e.scale=1.f/(e.alpha+e.w1+e.w2);
        }
#endif
        sub=next;kernel->h=dt/sub;
    }
    vector<V> rough;
    vector<V> path;
    Stats stats={};V wind={},push={};float lapGuard=0.f;
    ~Part(){delete kernel;}
    bool read(Reader&r,Part**all,int layer,int steps,int passes,int hz){
        const Shape*obj=r.take<Shape>(1);if(!obj)return false;h=*obj;
        if(h.n<1||h.n>160000||h.m<1||h.m>500000||h.extras<0||h.extras>400000||h.ne<0||h.ne>10*h.n||
           h.vents<0||h.vents>h.n||h.vents==1||h.slits<0||h.slits>128||h.smooths<0||h.smooths>h.n||
           h.contacts<0||h.contacts>h.m*8||h.inner>=layer||h.inner<-1||
           h.passes<1||h.passes>64||!good(h.maxAcc)||h.maxAcc<=0||!good(h.clearance)||h.clearance<0||
           !good(h.normalScale)||!good(h.edgeScale))return false;
        parent=h.inner<0?nullptr:all[h.inner];
        int n=h.n,m=h.m,total=m+h.extras;
        rest=r.take<V>(n);props=r.take<Params>(n);const Edge*edge=r.take<Edge>(h.ne);
        rim=r.take<Rim>(n);planes=r.take<Plane>(n);driver=r.take<int>(n);supports=r.take<Support>(n);
        bind=r.take<V>(total);skin=r.take<Sample>(m);extra=r.take<Sample>(h.extras);
        walls=r.take<Wall>(h.contacts);const Inlet*ports=r.take<Inlet>(h.vents);areas=r.take<Zones>(h.smooths);
        if(!rest||!props||!edge||!rim||!planes||!driver||!supports||!bind||!skin||!walls||!ports||!areas||
           !samplesValid(skin,m,n)||!samplesValid(extra,h.extras,m))return false;
        for(int i=0;i<total;i++)if(!good(bind[i]))return false;
        int parentCount=parent?parent->h.m:0;
        for(int i=0;i<n;i++){
            Rim q=rim[i];
            if(min(min(q.l,q.r),min(q.u,q.d))<0||max(max(q.l,q.r),max(q.u,q.d))>=n||
                driver[i]<0||driver[i]>=m||supports[i].i< -1||supports[i].i>=parentCount||
                !good(supports[i].w)||!good(rest[i])||!good(planes[i].normal)||!good(planes[i].gap))return false;
            if(!(props[i].rho>0)||props[i].invm<0||props[i].radius<0)return false;
            const float*cp=(const float*)&props[i];for(int j=0;j<12;j++)if(!good(cp[j]))return false;
        }
        for(int i=0;i<h.ne;i++)if(edge[i].i<0||edge[i].i>=n||edge[i].j<0||edge[i].j>=n||!good(edge[i].compliance)||edge[i].compliance<0)return false;
        for(int i=0;i<h.contacts;i++){
            const Wall&q=walls[i];if(q.vertex<0||q.vertex>=m||q.support< -1||q.support>=parentCount||!good(q.n)||!good(q.gap))return false;
        }
        for(int i=0;i<h.vents;i++){
            const Inlet&q=ports[i];if(q.columns<1||q.columns>n||!good(q.porosity)||!good(q.discharge)||!good(q.multiplier))return false;
            for(int j=0;j<q.columns;j++){
                int64_t a=q.plus+int64_t(j)*q.stridePlus,b=q.minus+int64_t(j)*q.strideMinus;
                if(a<0||b<0||a>=n||b>=n)return false;
            }
        }
        for(int i=0;i<h.smooths;i++)if(areas[i].start<0||areas[i].end>n||areas[i].start>areas[i].end||
           !(areas[i].gaussV>=0&&areas[i].gaussV<=.5f&&areas[i].gaussU>=0&&areas[i].gaussU<=.5f))return false;
        for(int i=0;i<h.slits;i++){
            const int*a=r.take<int>(3);const float*b=r.take<float>(2);
            if(!a||!b||a[0]<2||a[0]>5000||a[1]<2||a[1]>512)return false;
            int count=a[0]*a[1];
            Strip q{a[0],a[1],a[2],b[0],b[1],r.take<int>(count),r.take<int>(count),r.take<float>(count),r.take<float>(2*a[0])};
            if(!valid(q,m))return false;
            vents.push_back(q);scratch.resize(max(int(scratch.size()),a[0]));
        }
        if(h.flags&1){
            range=r.take<float>(m);if(!range)return false;
            for(int i=0;i<m;i++)if(!good(range[i])||range[i]<0)return false;
        }
        if(h.flags&2){
            band=r.take<ReturnBand>(1);if(!band||!band->valid(m))return false;
            int n=band->rows*band->folds;
            carriers=r.take<Carrier>(n*band->period);
            if(!carriers)return false;
            for(int j=0;j<n*band->period;j++){
                Carrier q=carriers[j];if(q.a<0||q.b<0||q.a>=n||q.b>=n||!(q.t>=0&&q.t<=1))return false;
            }
            mean.resize(2*n);
        }
        if(h.flags&4){
            ribbons=r.take<RibbonPair>(1);if(!ribbons||!ribbons->valid(m))return false;
            int n=max(ribbons->na,ribbons->nb);
            ribbonWork.resize(n*2);centreline.resize(n);
            if(h.flags&8){
                auto config=r.take<int>(2);
                if(!config||config[0]<0||config[0]>=layer||config[1]<2||config[1]>800)return false;
                coat=all[config[0]];lips=config[1];
                edgesLip=r.take<int>(2*lips);if(!edgesLip)return false;
                for(int i=0;i<2*lips;i++)if(edgesLip[i]<0||edgesLip[i]>=coat->h.m)return false;
            }
        }
        if(h.flags&16){
            auto f=r.take<int>(1);if(!f||*f<0||*f>50)return false;
            ntrans=*f;transitions=r.take<Fade>(ntrans);if(!transitions)return false;
            for(int i=0;i<ntrans;i++){
                const Fade&t=transitions[i];
                if(t.rows<3||t.cols<3||t.passes<1||t.passes>12||t.offset<0||t.offset+1LL*t.rows*t.cols>h.m)return false;
            }
        }
        if(h.flags&32){
            auto k=r.take<int>(1);if(!k||*k<1||*k>100)return false;
            for(int z=0;z<*k;z++){
                auto a=r.take<int>(2);auto f=r.take<float>(1);
                if(!a||!f||a[0]<1||a[1]<3||1LL*a[0]*a[1]>h.m||!(*f>=0.f&&*f<=1.f))return false;
                int n=a[0]*a[1];auto idx=r.take<int>(n);if(!idx)return false;
                for(int j=0;j<n;j++)if(idx[j]<0||idx[j]>=h.m)return false;
                spans.push_back({a[0],a[1],*f,idx});
            }
        }
        if(h.flags&64){
            auto q=r.take<SelfConfig>(1);
            if(!q||!q->valid())return false;
            self.init(q,n);self.setupEdges(rest,rim,props);
        }
        if(h.flags&128){
            if(!stretch.load(r,h.m,bind))return false;
        }
        sub=originalSub=steps;iterations=passes?passes:h.passes;dt=1.f/hz;
        kernel=new System(n,h.ne,dt/sub,edge,props,rim);
        kernel->schedule(false);kernel->pressure.link(ports,h.vents);
        kernel->pressure.normalScale=h.normalScale;kernel->pressure.edgeScale=h.edgeScale;
        ctrl.resize(n);newCtrl.resize(n);speed.resize(n);newSpeed.resize(n);acc.resize(n);newAcc.resize(n);
        target.resize(n);prev.resize(n);anchor.resize(n);posed.resize(total+1);current.resize(total+1);
        lastDense.resize(m);disp.resize(total+1);tmp.resize(n);smooth.resize(n+1);contacts.reserve(n);
        if(band)envelope.build(bind,*band);
        if(parent&&parent->band){
            for(int j=0;j<h.contacts;j++){
                if(walls[j].support<0)continue;
                int i=walls[j].vertex;V normal;
                float g=parent->envelope.separation(bind[i],normal);
                outside.push_back({i,lo(g,ribbons?.0055f:.0085f)});
            }
        }
        reset();
        return true;
    }
    void reset(){
        restWork.wake();
        guard.filled=false;budgetReady=false;
#ifdef TF_HAS_POOL
        validForecast=false;solver.dirty=true;
#endif
        int n=h.n,total=h.m+h.extras;
        for(int i=0;i<n;i++){
            kernel->states[i]={};ctrl[i]=newCtrl[i]=rest[i];speed[i]=newSpeed[i]=acc[i]=newAcc[i]={};
            prev[i]=target[i]=anchor[i]=planes[i];
        }
        for(int i=0;i<total;i++){posed[i]=current[i]=bind[i];disp[i]={};}
        for(int i=0;i<h.m;i++){lastDense[i]=current[i];}
        if(animated)stretch.cache(bind);
        kernel->pressure.clear();tick=0;havePose=prepared=animated=tracking=false;
        wind=push={};lapGuard=0.f;stats.clear();sparse=lastWasSparse=false;
    }
    bool pose(const V*base,int n,const Plane*surface){
        if(!base||n!=h.m+h.extras)return false;
        for(int i=0;i<n;i++)if(!good(base[i]))return false;
        if(secondary){
            if(surface)return false;
            budgetReady=false;
            memcpy(posed.data(),base,n*sizeof(V));
            return true;
        }
        if(surface)for(int i=0;i<h.n;i++)if(!good(surface[i].normal)||!good(surface[i].gap))return false;
        // A new pose packet is not necessarily a change. Compare only after
        // validating it. Keep the previous support planes if none were sent.
        if(restWork.delay) {
            bool same=animated && !lastWasSparse &&
                !memcmp(posed.data(),base,n*sizeof(V)) &&
                (!surface || !memcmp(anchor.data(),surface,h.n*sizeof(Plane)));
            if(same){havePose=true;return true;}
            restWork.wake();
        }
        if(lastWasSparse){
            bindTransfer(current.data(),poseRef(),smooth.data(),skin,h.m,nullptr);
            lastWasSparse=false;
        }
        memcpy(posed.data(),base,n*sizeof(V));
        for(int i=0;i<h.n;i++){
            int j=driver[i];newCtrl[i]=rest[i]+(base[j]-bind[j]);
            if(surface)anchor[i]=surface[i];
        }
        if(!kernel->cut)stretch.cache(posed.data());
        havePose=true;animated=true;
        return true;
    }
    void limitCompression();
    const V* poseRef()const{return animated?posed.data():bind;}
    void solve(V air,V ext,float enable,float vent,float drag,const Capsule*from,const Capsule*to,int count,bool check,const WindStep* field);
    void reconstruct(const Capsule*from,const Capsule*to,int count,bool check);
};

void Part::solve(V air,V ext,float enable,float vent,float drag,const Capsule*from,const Capsule*to,int count,bool check,const WindStep* field){
    stats.clear();
    System&s=*kernel;int n=h.n;
    if(!check)count=0;
    if(!prepared){
        wind=air;push=ext;
        if(havePose){memcpy(ctrl.data(),newCtrl.data(),n*sizeof(V));memcpy(lastDense.data(),posed.data(),h.m*sizeof(V));}
    }
    if(count&&!tracking&&prepared){
        // New colliders need the previous control surface even for skipped vertices.
        if(lastWasSparse)bindTransfer(current.data(),poseRef(),smooth.data(),skin,h.m,nullptr);
        memcpy(lastDense.data(),current.data(),h.m*sizeof(V));
    }
    tracking=count>0;
    bool moved=havePose&&memcmp(ctrl.data(),newCtrl.data(),sizeof(V)*n);
    if(animated)for(int i=0;i<n;i++){
        V vel=(newCtrl[i]-ctrl[i])*(1.f/dt);
        newSpeed[i]=cap(vel,14.f);
        newAcc[i]=cap((newSpeed[i]-speed[i])*(1.f/dt),95.f);
    }
#ifdef CLOTH_BATCH
    s.standing=!moved;
#else
    (void)moved;
#endif
    s.unposed=!animated;
    s.pressure.enable=enable;s.pressure.ventScale=vent;s.drag=drag;
    int passes=iterations;
    // Preserve the main garment's control solution throughout the mid band.
    // Distant clothing still advances in real time, with a smaller solve.
    if(detail>1.10f)passes=max(min(iterations,4),int(iterations*(1.f-.47f*(detail-1.1f))+.5f));
    for(int i=0;i<n;i++){
        Plane q=anchor[i];
        Support a=supports[i];
        if(a.i>=0){
#ifdef TF_HAS_POOL
            V support=parallel?(a.w!=0.f?parent->forecast[a.i]:V{}):parent->disp[a.i];
#else
            V support=parent->disp[a.i];
#endif
            q.gap=clamp(q.gap-dot(q.normal,support)*a.w,-.92f*props[i].radius,.30f);
        }
        if(!check)q.gap=10;
        target[i]=q;
        if(!prepared)prev[i]=q;
    }
    if(count&&reach.passes)path.resize(n*(sub-1));
    for(int j=0;j<sub;j++){
        float u=(j+1.f)/sub;
        float t0=j/(float)sub;
        int sweep=0;
        auto projectObstacles=[&](bool first){
            if(self.cfg){
                if(first)self.build(s.x.data(),s.base.data(),s.states.data(),rim,props,stats.a);
                if(!animated&&(sweep==0||sweep==passes||sweep==passes-1||sweep==passes/2))self.strain(s.x.data(),sweep&1);
                sweep++;
                self.solve(s.x.data(),props,stats.a);
            }
            if(!count)return;
            if(first)contacts.prepare(s.x.data(),n,props,from,to,count,u,h.clearance);
            contacts.apply(s.x.data(),s.base.data(),s.baseV.data(),s.states.data(),props,s.h,from,to,t0);
        };
        s.advance(ctrl.data(),newCtrl.data(),speed.data(),newSpeed.data(),acc.data(),newAcc.data(),
            prev.data(),target.data(),mix(wind,air,u),mix(push,ext,u),u,passes,tick,h.maxAcc,count>0||self.cfg,projectObstacles,field?field+j:nullptr);
        tick=(tick&1)?2:1;
        if(count){
            for(int k=0;k<count;k++){
                Capsule a=interpolate(from[k],to[k],j/(float)sub),b=interpolate(from[k],to[k],u);
                SweepBounds box(a,b,h.clearance);
                for(int i=0;i<n;i++){
                    State&st=s.states[i];if(!props[i].invm)continue;
                    V x=s.base[i]+st.delta;
                    V last=s.base[i]+st.prev-s.baseV[i]*s.h;
                    if(box.possible(x,last)&&collide(x,last,a,b,h.clearance,props[i].mu)){
                        st.delta=x-s.base[i];st.v=cap((st.delta-st.prev)*(1.f/s.h),7.f);
                        stats.a[4]++;
                    }
                }
            }
        }
        if(count){stats.a[19]=hi(stats.a[19],float(contacts.used));stats.a[20]=float(sub);}
        if(count&&reach.passes&&(contacts.used||stats.a[4]>0))reach.solve(s,from,to,count,u,1.f/sub,h.clearance,stats.a);
        if(count&&reach.passes&&j+1<sub)for(int i=0;i<n;i++)path[n*j+i]=s.states[i].delta;
    }
    if(animated){
        memcpy(ctrl.data(),newCtrl.data(),n*sizeof(V));memcpy(speed.data(),newSpeed.data(),n*sizeof(V));memcpy(acc.data(),newAcc.data(),n*sizeof(V));
    }
    memcpy(prev.data(),target.data(),n*sizeof(Plane));wind=air;push=ext;
    havePose=false;prepared=true;
    stats.a[0]=s.pressure.avg[0];stats.a[1]=s.pressure.avg[1];stats.a[2]=s.pressure.maxPressure;
    stats.a[3]=s.pressure.flux;stats.a[5]=s.pressure.aperture;
    float fastest=0;
    for(const auto &v:s.states)fastest=hi(fastest,dot(v.v,v.v));
    stats.a[11]=sqrtf(fastest);
    // The original single-field path is unchanged. After spatial shear
    // ends, release the extra edge constraint over a short recovery period.
    lapGuard=(field&&field->spatial)?1.f:hi(0.f,lapGuard-5.f*dt);
#ifdef TF_HAS_POOL
    if(!parallel)
#endif
        reconstruct(from,to,count,check);
    lastWasSparse=sparse;
}
void Part::limitCompression(){
    const V* posed=poseRef();
    // Front binding and back panel: enforce a positive signed span along a short smoothed
    // material tangent. Only compressive excursions can activate this stop.
    for(const auto&sp:spans){
        for(int row=0;row<sp.rows;row++){
            const int* ids=sp.ids+row*sp.cols;
            for(int j=sp.cols-2;j>=0;j--){
                int i=ids[j],b=ids[j+1];
                V t=posed[ids[min(sp.cols-1,j+4)]]-posed[ids[max(0,j-3)]];
                t.z=0.f;
                float q=dot(current[b]-current[i]-(posed[b]-posed[i])*sp.minSpan,t);
                if(q<0.f)current[i]+=t*(q/hi(1.e-10f,dot(t,t)));
            }
        }
    }
}
void Part::reconstruct(const Capsule*from,const Capsule*to,int count,bool check){
    const V* posed=poseRef();
    auto&st=kernel->states;
    const int n=h.n,N=h.m;
    for(int i=0;i<n;i++)smooth[i]=st[i].delta;

    for(int j=0;j<h.smooths;j++){
        Zones z=areas[j];float u=z.gaussU,v=z.gaussV;
        for(int i=z.start;i<z.end;i++){
            auto b=rim[i];
            tmp[i]=smooth[i]*(1.f-2.f*u)+(smooth[b.l]+smooth[b.r])*u;
        }
        for(int i=z.start;i<z.end;i++){
            auto b=rim[i];
            smooth[i]=props[i].invm>0?tmp[i]*(1.f-2.f*v)+(tmp[b.u]+tmp[b.d])*v:V{};
        }
    }
    const V*delta=smooth.data();
    if(sparse){
        auto &sel=lod[sparseLevel];
        for(int i:sel.primary){
            V d=gather(delta,skin[i]);
            if(range&&check)d=cap(d,range[i]);
            current[i]=posed[i]+d;
        }
        if(check)for(int j:sel.contacts){
            const Wall&c=walls[j];int i=c.vertex;
            if(range&&c.support>=0&&parent->band)continue;
            V rel=current[i]-posed[i];if(c.support>=0)rel-=parent->disp[c.support];
            float gap=dot(rel,c.n)+c.gap;
            if(gap<0){current[i]-=c.n*gap;stats.a[6]++;stats.a[7]=hi(stats.a[7],-gap);}
        }
        for(int i:sel.primary)disp[i]=current[i]-posed[i];
        for(int i:sel.extras){
            V d=gather(disp.data(),extra[i]);disp[N+i]=d;current[N+i]=posed[N+i]+d;
        }
        return;
    }
    bindTransfer(current.data(),posed,delta,skin,N,nullptr);
    if(range&&check)for(int i=0;i<N;i++){
        V d=current[i]-posed[i];
        float r=range[i];
        if(dot(d,d)>r*r)current[i]=posed[i]+cap(d,r);
    }
    // Local contact normals and signed free travel authored against the body, belt,
    // sleeve, shoes and inner layers. The supporting vertex follows its own solve.
    if(check){
        for(int j=0;j<h.contacts;j++){
            const Wall&c=walls[j];int i=c.vertex;
            // A folded parent has a continuous support envelope. Snapping a
            // sleeve to a single nearest pleat as well creates a discontinuity
            // whenever the closest fold changes.
            if(range&&c.support>=0&&parent->band)continue;
            V rel=current[i]-posed[i];if(c.support>=0)rel-=parent->disp[c.support];
            float g=dot(rel,c.n)+c.gap;
            if(g<0.f){
                current[i]-=c.n*g;stats.a[6]++;stats.a[7]=hi(stats.a[7],-g);
            }
        }
        if(count){
            for(int k=0;k<count;k++)
                if(reach.passes)reach.sweep(current.data(),lastDense.data(),disp.data(),posed,path.data(),n,sub,N,skin,from[k],to[k],h.clearance,stats.a[8]);
                else denseSweep(current.data(),lastDense.data(),N,from[k],to[k],h.clearance,stats.a[8]);
        }
    }
    // If another garment layer reads a vertex as a physical support, do
    // not simplify that source until well beyond the mid-distance band.
    float surfaceBlend=isSupport?clamp((detail-1.15f)*2.f,0.f,1.f):detail;
    if(surfaceBlend<1.f){
    if(surfaceBlend>0.f){
        rough.resize(N);
        memcpy(rough.data(),current.data(),N*sizeof(V));
    }
    for(int iter=0;iter<ntrans;iter++){
        auto t=transitions[iter];
        V*p=current.data()+t.offset;
        const V*base=posed+t.offset;
        V*work=disp.data()+t.offset;
        int n=t.cols*t.rows;
        for(int j=0;j<n;j++)work[j]=p[j]-base[j];
        for(int k=0;k<t.passes;k++){
            for(int j=0;j<n;j+=t.cols)for(int r=0;r<t.cols;r++){
                int idx=j+r;
                V a=work[r?idx-1:j+t.cols-1],b=work[r+1<t.cols?idx+1:j];
                p[idx]=work[idx]*.6f+(a+b)*.2f;
            }
            for(int j=0;j<n;j++){
                int l=j<t.cols?j:j-t.cols,h=j+t.cols<n?j+t.cols:j;
                work[j]=p[j]*.46f+(p[l]+p[h])*.27f;
            }
        }
        for(int j=0;j<n;j++)p[j]=base[j]+(range&&check?cap(work[j],range[t.offset+j]):work[j]);
    }
    if(band)band->carry(current.data(),posed,mean.data(),carriers,walls,check?h.contacts:0);
    if(check)limitCompression();
    if(check&&ribbons){
        ribbons->solve(current.data(),posed,ribbonWork.data(),coat?coat->current.data():nullptr,edgesLip,lips);
        ribbons->regularize(current.data(),posed,centreline.data());
    }
    // Dense corrections are ramped back before full-resolution display.
    if(band)envelope.build(current.data(),*band);
    if(check)for(const auto&v:vents){
        shareLap(current.data(),posed,v,scratch.data());
        frictionLap(current.data(),posed,v);
    }
    if(check&&outside.size()){
        for(const auto&q:outside){
            int i=q.i;V n;
            float g=parent->envelope.separation(current[i],n,q.margin);
            float depth=q.margin-g;
            if(depth>0.f){
                current[i]+=n*(depth+.00001f);
                stats.a[9]++;stats.a[10]=hi(stats.a[10],depth);
            }
        }
    }
    // The moving inner envelope may leave the binding compressed in
    // its tangential direction. Re-test after transferring the normal force.
    if(check && stats.a[9]>0)limitCompression();
    auto guardLength=[&](){
        stretch.limit(current.data(),count&&reach.passes?posed:nullptr,skin,props,range,to,count,h.clearance);
    };
    if(check&&(!stretch.sweeps||!vents.size()))guardLength();
    for(const auto&v:vents){
        if(check&&lapGuard>0.f)orderLap(current.data(),posed,v,lapGuard);
        for(int k=0;k<3;k++)if(!drape::project(current.data(),v,scratch.data()))break;
        if(check)liftLap(current.data(),posed,v,scratch.data());
    }
    // Vent projection changes edge lengths. Account for it in the live metric solve.
    if(check&&stretch.sweeps&&vents.size())guardLength();
    if(surfaceBlend>0.f)for(int i=0;i<N;i++)current[i]=mix(current[i],rough[i],surfaceBlend);
    }
    if(count&&check&&reach.passes)reach.display(current.data(),posed,N,skin,props,range,to,count,h.clearance,stats.a);
    if(count){
        // lastDense is a second history input to swept capsule contacts.
        // A stationary control net does not certify this surface by itself.
        if(restWork.delay && memcmp(lastDense.data(),current.data(),N*sizeof(V)))restWork.wake();
        memcpy(lastDense.data(),current.data(),N*sizeof(V));
    }
    for(int i=0;i<N;i++)disp[i]=current[i]-posed[i];
    bindTransfer(current.data()+N,posed+N,disp.data(),extra,h.extras,disp.data()+N);
}
#include "GuideClearance.inl"
#include "Transition.inl"
inline float Part::limitAt(const GuideClearance&body,int k)const{
    return body.active?body.allowance(posed[k]):budget[k];
}
static void composeReference(Part&p,bool contact,const GuideClearance& body){
    int n=p.h.m;
    const V*ref=p.posed.data();
    V*x=p.current.data();V*d=p.disp.data();
    if(contact&&body.active)body.project(ref,d,x,n,p.metric);
    else if(contact&&p.budgetReady){
        for(int i=0;i<n;i++){
            if(dot(d[i],d[i])>1.e-12f)d[i]=cap(d[i],p.budget[i]);
            x[i]=ref[i]+d[i];
        }
        if(p.metric.ready)p.metric.relax(ref,d,x,n);
    }else for(int i=0;i<n;i++)x[i]=ref[i]+d[i];
    const Guard* g=&p.guard;
    if(contact && g && g->filled){
        for(int i=0;i<n;i++){
            if(x[i].z<g->cage.bottom-.006f || x[i].z>g->top+.009f)continue;
            // Preserve the solved guide exactly in regions that never move.
            if(dot(d[i],d[i])<1.e-7f)continue;
            V dummy;
            const float rest=g->cage.separation(ref[i],dummy,.006f);
            Guard::separate(g->cage,ref[i],x[i],d[i],lo(rest,.006f));
        }
    }
    if(contact && p.outside.size()!=0){
        // The underlying layer's envelope now encloses its animated shape,
        // including the secondary offset. UV duplicates follow this result.
        for(const auto&q:p.outside){
            int i=q.i;
            
            Guard::separate(p.parent->envelope,ref[i],x[i],d[i],lo(q.margin,.005f));
        }
    }
    if(p.band)p.envelope.build(x,*p.band);
    bindTransfer(x+n,ref+n,d,p.extra,p.h.extras,d+n);
}

struct Garment {
#ifdef TF_HAS_POOL
#include "ScheduleLayers.inl"
#endif
    bool mapsReady=false;
    int compact=0;
    SharedBlock<char> bytes;
    WindHistory flows;GuideClearance body;SectionTransition transition;
    V rootVelocity={};
    FrameMotion frame;FrameLoad load;bool secondary=false;int motionAir=3;float referenceSpeed=0;
    Part*items[16]={};
    int count=0,hz=60,nCaps=0;Capsule shape[64]={};
    ~Garment(){for(int i=0;i<count;i++)delete items[i];}
    bool init(const void*data,int len,int sub,int passes,int rate){
        if(!data||len<16||len>268435456||sub<1||sub>16||passes<0||passes>64||rate<24||rate>480)return false;
        flows.nsub=sub;
        bytes.copy(data,len);
        Reader r{bytes.data(),size_t(len)};const int*q=r.take<int>(4);
        if(!q||q[0]!=0x33465244||q[1]!=3||q[2]<1||q[2]>16||q[3]!=len)return false;
        count=q[2];hz=rate;
        for(int i=0;i<count;i++){
            items[i]=new Part;
            if(!items[i]->read(r,items,i,sub,passes,hz))return false;
            for(int j=0;j<items[i]->h.n;j++){
                const auto&s=items[i]->supports[j];
                if(s.i>=0&&s.w!=0.f)items[i]->parent->isSupport=true;
            }
        }
        return r.n==0;
    }
    int run(const float*input,const Capsule*cap,int nc,const WindSource* sources=nullptr,int amount=0){
        if(nc<0||nc>64||(!cap&&nc)||!input)return -1;
        for(int i=0;i<10;i++)if(!good(input[i]))return -2;
        for(int i=0;i<nc;i++)if(!good(cap[i].a)||!good(cap[i].b)||!good(cap[i].ra)||!good(cap[i].rb)||cap[i].ra<0||cap[i].rb<0)return -3;
        V air={input[0],input[1],input[2]},ext={input[3],input[4],input[5]};
        if(amount<0||amount>4||(amount&&!sources))return -4;
        WindState next;
        if(amount){
            for(int j=0;j<amount;j++){
                WindSource s=sources[j];
                if(!good(s.velocity)||!good(s.gradient)||!good(s.bias)||dot(s.velocity,s.velocity)>324.01f)return -5;
                next.slot[j]=s;
            }
        }else next.slot[0]={air,V{},1.f};
        // A local pose cache need not include motion air. Count each term once.
        if(motionAir&1){next.root=rootVelocity;next.root.y+=referenceSpeed;}
        if(motionAir&2){next.spin=frame.spin;next.pivot=frame.pivot;}
        next.finish();
        if(amount)air=next.single;
        air=air-next.root;
        Part* first=items[0];
        int steps=first->originalSub;
        if(steps==4 && hz>=60 && first->detail>=1.45f)steps=2;
        if(nc&&nc==nCaps&&input[9]>.5f){
            bool guard=false;
            for(int i=0;i<count;i++)guard|=items[i]->reach.passes>0;
            if(guard)for(int i=0;i<nc;i++){
                V a=cap[i].a-shape[i].a,b=cap[i].b-shape[i].b;
                float dist2=hi(dot(a,a),dot(b,b));
                float unit=hi(.003f,.105f*lo(cap[i].ra,cap[i].rb));
                while(steps<=8&&dist2>steps*steps*unit*unit)steps*=2;
            }
        }
        load=frame.sample(rootVelocity,hz);
        flows.nsub=steps;
        for(int i=0;i<count;i++){
            Part& p=*items[i];
            p.resolution(steps);
            if(!flows.valid)p.wind=air;
            p.kernel->motion=load.active?&load:nullptr;
            p.sparse=!secondary&&compact&&mapsReady&&p.detail>=(p.isSupport?1.65f:1.f)&&!nc;
            p.sparseLevel=compact==2?1:0;
        }
        const WindStep* field=flows.prepare(next);
        bool sameCaps=(nc==nCaps && (!nc || !items[0]->restWork.delay ||
                                     !memcmp(shape,cap,nc*sizeof(Capsule))));
        if(nc!=nCaps){nCaps=nc;if(nc)memcpy(shape,cap,nc*sizeof(Capsule));}
#ifdef TF_HAS_POOL
        if(tasks.pool){
            for(int i=0;i<count;i++)items[i]->restWork.wake();
            tasks.last=-1;
            if(!nc&&runPool(air,ext,input,field))return 0;
            for(int i=0;i<count;i++){items[i]->validForecast=false;items[i]->solver.dirty=true;}
        }
#endif
        for(int i=0;i<count;i++){
            auto& p=*items[i];
            bool eligible=p.restWork.delay && p.prepared &&
                !p.secondary && !p.sparse && !p.lastWasSparse &&
                (!p.parent || p.parent->restWork.skipped) &&
                (!p.coat || p.coat->restWork.skipped) &&
                !p.self.cfg && !p.kernel->pressure.count && !field && !load.active && sameCaps &&
                 p.lapGuard==0.f && p.detail==0.f && !(p.sub&1) &&
                p.stats.a[11]==0.f;
            if(p.restWork.begin(*p.kernel,air,ext,input,eligible)){
                p.havePose=false;
                continue;
            }
            p.solve(air,ext,clamp(input[6],0,2),clamp(input[7],.05f,5.f),clamp(input[8],0,3),shape,cap,nc,input[9]>.5f,field);
            p.restWork.end(*p.kernel,eligible);
        }
#ifdef TF_HAS_POOL
        if(tasks.pool&&secondary)for(int i=0;i<count;i++)items[i]->seedForecast();
#endif
        if(secondary)for(int i=0;i<count;i++){
            Part& p=*items[i];
            // Only the render surface is composed. Never feed the already
            // simulated pose to the constraint integrator as a new bind pose.
            composeReference(p,input[9]>.5f,body);
        }
        if(nc)memcpy(shape,cap,nc*sizeof(Capsule));
        return 0;
    }
};
#ifdef TF_HAS_POOL
#include "PoolApi.inl"
#endif
API(fit_detail) int fit_detail(Garment*g,float level){
    if(!g||!(level>=0&&level<=2))return -1;
    for(int i=0;i<g->count;i++)g->items[i]->detail=level;
    return 0;
}
API(fit_compact) int fit_compact(Garment*g,int mode){
    if(!g||mode<0||mode>2||(mode&&!g->mapsReady))return -1;
    g->compact=mode;return 0;
}
API(fit_set_incidence) int fit_set_incidence(Garment*g,float mix){
    if(!g||!(mix>=0.f&&mix<=1.f))return -1;
    for(int i=0;i<g->count;i++)g->items[i]->kernel->incidence=mix;
    return 0;
}
API(fit_alloc) void*fit_alloc(int n){return n>0?malloc(n):nullptr;}
API(fit_free) void fit_free(void*p){free(p);}
API(fit_open) Garment*fit_open(const void*bytes,int n,int sub,int it,int hz){
    Garment*g=nullptr;
#ifndef __wasm__
    try{
#endif
       g=new Garment;if(!g->init(bytes,n,sub,it,hz)){delete g;return nullptr;}return g;
#ifndef __wasm__
    }catch(...){delete g;return nullptr;}
#endif
}
API(fit_parts) int fit_parts(Garment*g){return g?g->count:0;}
static inline Part*choose(Garment*g,int i){return g&&i>=0&&i<g->count?g->items[i]:nullptr;}
API(fit_local_sleep) int fit_local_sleep(Garment*g,int steps){
    if(!g||steps<0||steps==1||steps>36000)return -1;
    if(steps)for(int i=0;i<g->count;i++){
        Part& p=*g->items[i];
        if(!p.restWork.reserve(p.kernel->states.size()))return -2;
    }
    for(int i=0;i<g->count;i++)g->items[i]->restWork.configure(steps);
    return 0;
}
API(fit_sleeping) int fit_sleeping(Garment*g,int layer){
    auto*p=choose(g,layer);return p?int(p->restWork.skipped):-1;
}
API(fit_capsule_limits) int fit_capsule_limits(Garment*g,int i,int passes,float ratio,float slide){
    Part*p=choose(g,i);
    if(!p||passes<0||passes>48||!(ratio>=1.f&&ratio<=2.f)||!(slide>=0.f&&slide<=6.f))return -1;
    p->restWork.wake();
    p->reach={passes,ratio,slide};
    return 0;
}
API(fit_count) int fit_count(Garment*g,int i){auto a=choose(g,i);return a?a->h.m+a->h.extras:0;}
API(fit_nodes) int fit_nodes(Garment*g,int i){auto a=choose(g,i);return a?a->h.n:0;}
API(fit_control_map)int fit_control_map(Garment*g,int layer,int n,int*driver,V*rest,V*bind){
    Part*a=choose(g,layer);
    if(!a||n!=a->h.n||!driver||!rest||!bind)return -1;
    for(int i=0;i<n;i++){
        int j=a->driver[i];
        driver[i]=j;rest[i]=a->rest[i];bind[i]=a->bind[j];
    }
    return 0;
}
API(fit_step) int fit_step(Garment*g,const float*input,const Capsule*cs,int nc){return g?g->run(input,cs,nc):-10;}
API(fit_step_winds) int fit_step_winds(Garment*g,const float*input,const Capsule*cs,int nc,const WindSource*w,int n){return g?g->run(input,cs,nc,w,n):-10;}
API(fit_pose) int fit_pose(Garment*g,int i,const V*x,int n,const Plane*p){auto a=choose(g,i);return a&&a->pose(x,n,p)?0:-1;}
API(fit_xyz) const V*fit_xyz(Garment*g,int i){auto a=choose(g,i);return a?a->current.data():nullptr;}
API(fit_motion) const V*fit_motion(Garment*g,int i){auto a=choose(g,i);return a?a->disp.data():nullptr;}
// Optional diagnostics. No allocation or transfer during regular playback.
API(fit_control_xyz) int fit_control_xyz(Garment*g,int i,V*out,int count){
    Part*a=choose(g,i);
    if(!a||!out||a->h.n!=count)return -1;
    for(int j=0;j<count;j++)out[j]=a->ctrl[j]+a->kernel->states[j].delta;
    return 0;
}
API(fit_stats) const float*fit_stats(Garment*g,int i){auto a=choose(g,i);return a?a->stats.a:nullptr;}
// Uniform and local winds are ambient velocities in the actor's axes.
API(fit_reference_body) int fit_reference_body(Garment*g,const V*points,int n){
    return g&&g->secondary?g->body.update(points,n):-1;
}
API(fit_reference_transition) int fit_reference_transition(Garment*g,int j,const V*points,const int*pairs,int count,float blend,float top,float extra){
    Part*a=choose(g,j);
    return a?g->transition.project(*a,points,pairs,count,blend,top,extra):-1;
}
API(fit_reference_size) int fit_reference_size(Garment*g,int i){
    Part*p=choose(g,i);return p?p->h.m:0;
}
API(fit_reference_measure) int fit_reference_measure(Garment*g,int i,float*out,int n){
    Part*p=choose(g,i);
    if(!p||!p->secondary||!g->body.active||!out||n!=p->h.m)return -1;
    g->body.allowances(p->posed.data(),out,n);
    return 0;
}
API(fit_reference_budget) int fit_reference_budget(Garment*g,int i,const float*in,int n){
    Part*p=choose(g,i);
    if(!p||!p->secondary)return -1;
    if(!n){p->budgetReady=false;return 0;}
    if(!in||n!=p->h.m)return -1;
    for(int j=0;j<n;j++)if(!(in[j]>=0.f&&in[j]<=10.f))return -2;
    p->budget.resize(n);memcpy(p->budget.data(),in,n*sizeof(float));p->budgetReady=true;return 0;
}
API(fit_motion_air) int fit_motion_air(Garment*g,int mask){
    if(!g||mask<0||mask>3)return -1;
    g->motionAir=mask;return 0;
}
API(fit_reference_guard) int fit_reference_guard(Garment*g,int layer,const V*points,int n){
    Part* p=choose(g,layer);
    return p&&p->secondary?p->guard.set(points,n):-1;
}
API(fit_reference_mode) int fit_reference_mode(Garment*g,int on){
    if(!g||(on!=0&&on!=1))return -1;
    for(int i=0;i<g->count;i++)if(g->items[i]->prepared||g->items[i]->animated)return -2;
    g->secondary=on!=0;
    for(int i=0;i<g->count;i++){
        g->items[i]->secondary=g->secondary;
        g->items[i]->budgetReady=false;
    }
    g->body.active=false;
    return 0;
}
API(fit_set_frame_spin) int fit_set_frame_spin(Garment*g,float x,float y,float z,float px,float py,float pz){
    V w{x,y,z},p{px,py,pz};
    if(!g||!good(w)||!good(p)||dot(w,w)>1024.f||dot(p,p)>1000000.f)return -1;
    g->frame.spin=w;g->frame.pivot=p;return 0;
}
API(fit_inertia) int fit_inertia(Garment*g,float translation,float rotation){
    if(!g||!(translation>=0&&translation<=1&&rotation>=0&&rotation<=1))return -1;
    g->frame.linearGain=translation;g->frame.angularGain=rotation;return 0;
}
API(fit_discontinuity) void fit_discontinuity(Garment*g){
    if(!g)return;
    g->frame.clear();g->rootVelocity={};g->flows.valid=false;
    for(int i=0;i<g->count;i++)g->items[i]->restWork.wake();
#ifdef TF_HAS_POOL
    for(int j=0;j<g->count;j++){
        auto&p=*g->items[j];
        if(p.validForecast)p.forecast=p.previous;
    }
#endif
}
API(fit_set_root_velocity) int fit_set_root_velocity(Garment*g,float x,float y,float z){
    if(!g||!good(x)||!good(y)||!good(z)||dot(V{x,y,z},V{x,y,z})>324.01f)return -1;
    g->rootVelocity={x,y,z};
    return 0;
}
// Select once per material layer before advancing, or just after a reset.
// The contact and kinematic references still move. Only material lengths stay at the cut.
API(fit_lock_cut) int fit_lock_cut(Garment*g,int i,int enabled){
    Part*a=choose(g,i);
    if(!a||(enabled!=0&&enabled!=1)||a->prepared)return -1;
    a->kernel->cut=enabled?a->rest:nullptr;
#ifdef TF_HAS_POOL
    a->plan.n=0;
    a->solver.dirty=true;
#endif
    a->stretch.cache(enabled?a->bind:a->posed.data());
    return 0;
}
API(fit_surface_passes)int fit_surface_passes(Garment*g,int i,int n){
    Part*a=choose(g,i);
    if(!a||n<0||n>96||n==1)return -1;
    if(n&&!a->stretch.h)return -2;
    a->restWork.wake();
    a->stretch.mobility.resize(0);
    a->stretch.sweeps=n;
    if(n)a->stretch.allocate(a->h.m);
    return 0;
}
API(fit_surface_policy)int fit_surface_policy(Garment*g,int i,int passes,const float*mobility,int n){
    Part*p=choose(g,i);
    if(!p||p->secondary)return -1;
    if(!mobility&&!n)return fit_surface_passes(g,i,passes);
    if(!mobility||n!=p->h.m||passes<2||passes>96)return -1;
    if(!p->stretch.h)return -2;
    for(int k=0;k<n;k++)if(!(mobility[k]>=0.f&&mobility[k]<=1.f))return -3;
    p->restWork.wake();
    p->stretch.allocate(p->h.m);
    p->stretch.mobility.resize(n);
    memcpy(p->stretch.mobility.data(),mobility,sizeof(float)*n);
    p->stretch.sweeps=passes;
    return 0;
}
API(fit_reset) void fit_reset(Garment*g){if(g){g->rootVelocity={};g->frame.clear();g->flows.valid=false;g->body.active=false;g->nCaps=0;for(int j=0;j<g->count;j++)g->items[j]->reset();}}
API(fit_close) void fit_close(Garment*g){delete g;}
#include "Draw.inl"

#ifdef FAST_TIER
// Batch the existing three per-actor calls for a group with cooked LODs.
// No ownership transfer. Pairs are interleaved Garment* and Draw* handles.
API(fit_detail_many) int fit_detail_many(const uintptr_t* handles, int count,
                                          const double* detail, const int* mask){
    if(!handles || !detail || !mask || count<1 || count>8192)return -1;
    for(int i=0;i<count;++i){
        auto* g=reinterpret_cast<Garment*>(handles[2*i]);
        auto* d=reinterpret_cast<Draw*>(handles[2*i+1]);
        int m=mask[i];
        if(!g||!d||!g->mapsReady||!(detail[i]>=0&&detail[i]<=2)||m<1||m>7)return -2;
        if(fit_detail(g,float(detail[i]))||fit_draw_outputs(d,m)||
           fit_compact(g,(m&1)?0:(m==4?2:1)))return -3;
    }
    return 0;
}
#endif
