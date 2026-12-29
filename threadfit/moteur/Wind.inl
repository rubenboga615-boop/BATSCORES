// Per-vertex wind loads. A slot is one incident stream, optionally tapered in
// local space. Keep the four slot IDs stable across changes to the controls.
// Local pressure contributions use signed normal speeds before summation.
// Motion through still air is counted once, even in an overlapping footprint.
struct WindSource{
    V velocity,gradient;float bias;
    V at(V x)const{
        float u=sat(dot(gradient,x)+bias);
        return velocity*(u*u*(3.f-2.f*u));
    }
    bool full()const{return bias>=1.f&&dot(gradient,gradient)==0.f;}
    bool active()const{return dot(velocity,velocity)>1.e-12f;}
};
static_assert(sizeof(WindSource)==28,"7 F32 values per slot");
struct WindState{
    V root={},spin={},pivot={};
    WindSource slot[4]={};
    bool split=false;
    V single={};
    void finish(){
        bool used=false;
        for(const auto& s:slot)if(s.active()){
            if(used||!s.full())split=true;
            used=true;single=s.velocity;
        }
    }
};
struct WindStep{
    V root={},spin={},pivot={};
    struct Stream{
        WindSource a,b;
        float t;
        bool fading;
        V sample(V point)const{
            if(fading)return mix(a.at(point),b.at(point),t);
            return a.at(point);
        }
    };
    int count;
    Stream src[4];
    // Resolve colliding streams locally. The coherent part follows their
    // momentum, while the remaining incident pressure acts on individual
    // facing surfaces. This shared mixing weight is an empirical approximation.
    static constexpr float direct=.21f;
    struct Mix{
        V air[4],bulk;
        float scale,exposure[4],bulkExposure;
        int n;
    };
    Mix common;
    bool uniform,spatial;
    // Velocity of the rigid frame in local axes at the displaced sample.
    inline V frameVelocity(V point)const{
        return root+cross(spin,point-pivot);
    }
    void evaluate(V point,Mix& r)const{
        r.n=0;
        V sum={};
        float energy=0,ceiling=100.f;
        for(int j=0;j<count;j++){
            V a=src[j].sample(point);float e=dot(a,a);
            if(e<=1.e-10f)continue;
            float speed=sqrtf(e);
            r.exposure[r.n]=.7f+.25f*speed;
            r.air[r.n++]=a;
            energy+=e;ceiling=hi(ceiling,e);sum+=a*speed;
        }
        r.scale=energy>ceiling?ceiling/energy:1.f;
        r.bulk=r.n==1?r.air[0]:sum*sqrtf(r.scale/hi(energy,1.e-10f));
        r.bulkExposure=r.n==1?r.exposure[0]:.7f+.25f*length(r.bulk);
    }
    inline const Mix& at(V point,Mix& out)const{
        if(uniform)return common;
        evaluate(point,out);return out;
    }
    // A nominal 90-degree stream can still contain ~1e-16 m/s on the
    // orthogonal axis. Quadratic loading and integration otherwise produce
    // subnormal values under symmetric cancellation. Only clean source input.
    static inline V clean(V v){
        return {fabsf(v.x)<1.e-10f?0.f:v.x,fabsf(v.y)<1.e-10f?0.f:v.y,fabsf(v.z)<1.e-10f?0.f:v.z};
    }
    void init(const WindState&from,const WindState&to,float t){
        root=mix(from.root,to.root,t);
        spin=mix(from.spin,to.spin,t);pivot=mix(from.pivot,to.pivot,t);
        spatial=from.split||to.split;
        count=0;uniform=true;
        for(int i=0;i<4;i++){
            const WindSource x=from.slot[i],y=to.slot[i];
            if(!x.active()&&!y.active())continue;
            Stream& v=src[count++];v.a=x;v.b=y;v.t=t;
            if(!x.active())v.a=y;
            if(!y.active())v.b=x;
            v.fading=dot(v.a.gradient-v.b.gradient,v.a.gradient-v.b.gradient)>0.f||v.a.bias!=v.b.bias;
            if(!v.fading)v.a.velocity=clean(mix(x.velocity,y.velocity,t));
            else {v.a.velocity=clean(v.a.velocity);v.b.velocity=clean(v.b.velocity);}
            if(v.fading||!v.a.full())uniform=false;
        }
        if(uniform)evaluate({},common);
    }
    // Two local drag closures, mixed in force space. Incidence zero
    // preserves the legacy projected-speed-squared law.
    static inline float normalSpeed(float sn,V rel,float incidence){
        const float q=fabsf(sn);
        return incidence==0.f?q:q+(length(rel)-q)*incidence;
    }
    static inline V exposed(V flow,V normal,V cloth,const Params& material,float incidence,float divisor){
        V relative=flow-cloth;
        float sn=dot(relative,normal);
        V tangent=relative-normal*sn;
        float lee=sat(.5f+.5f*dot(flow,normal)/divisor);
        return (normal*(1.06f*sn*normalSpeed(sn,relative,incidence))+tangent*(material.tangent*length(tangent)))*(1.f+lee*(material.lee-1.f));
    }
    inline V load(V point,V normal,V baseSpeed,V cloth,const Params& material,bool unposed,float incidence)const{
        Mix tmp;const Mix& f=at(point,tmp);
        // The root shifts the medium once. Local masks attenuate weather only.
        const V frame=frameVelocity(point);
        baseSpeed+=frame;
        if(dot(frame,frame)>0.f)unposed=false;
        V flow=exposed(f.bulk-baseSpeed,normal,cloth,material,incidence,unposed?f.bulkExposure:.7f+.25f*length(f.bulk-baseSpeed));
        if(f.n<=1)return flow;
        V still=exposed(V{}-baseSpeed,normal,cloth,material,incidence,unposed?.7f:.7f+.25f*length(baseSpeed));
        V extra={};
        for(int k=0;k<f.n;k++)extra+=exposed(f.air[k]-baseSpeed,normal,cloth,material,incidence,
            unposed?f.exposure[k]:.7f+.25f*length(f.air[k]-baseSpeed))-still;
        return mix(flow,still+extra*f.scale,direct);
    }
    static inline float capture(V relative,V inlet,V span,float deflection){
        float head=hi(0.f,dot(inlet,relative));
        float side=dot(relative,span);
        float u=hi(0.f,head+side*deflection);
        u*=head/(head+.19f+.22f*fabsf(side));
        return u*u;
    }
    float inletSpeed(V point,V velocity,V inlet,V span,int m)const{
        float turn=m?-.56f:.56f;
        Mix tmp;const Mix& f=at(point,tmp);
        velocity+=frameVelocity(point);
        float q=capture(f.bulk-velocity,inlet,span,turn);
        if(f.n>1){
            float idle=capture(V{}-velocity,inlet,span,turn),extra=0;
            for(int k=0;k<f.n;k++)extra+=capture(f.air[k]-velocity,inlet,span,turn)-idle;
            q+=(idle+extra*f.scale-q)*direct;
        }
        return sqrtf(clamp(q,0.f,324.f));
    }
};
struct WindHistory{
    WindState prev;WindStep steps[16];
    bool valid=false;
    int nsub=0;
    const WindStep* prepare(const WindState& next){
        const WindStep* result=nullptr;
        if(next.split||dot(next.spin,next.spin)>0.f||
           (valid&&(prev.split||dot(prev.spin,prev.spin)>0.f))){
            for(int j=0;j<nsub;j++)steps[j].init(valid?prev:next,next,(j+1.f)/nsub);
            result=steps;
        }
        prev=next;valid=true;
        return result;
    }
};