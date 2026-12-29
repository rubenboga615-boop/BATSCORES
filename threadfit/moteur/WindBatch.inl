#pragma once
// Preserve each stream's local mask and normal drag. Evaluate independent
// vertices together. Inactive lanes never contribute to the summed pressure.
#if defined(CLOTH_BATCH) && !defined(TF_SCALAR_WIND)
namespace cloth_wind {
#if defined(__wasm_simd128__)
using R=v128_t;
static constexpr int lanes=4;
#define TF_FLOAT(fn) wasm_f32x4_##fn
#else
using R=__m256;
static constexpr int lanes=8;
#define TF_FLOAT(fn) _mm256_##fn##_ps
#endif
struct F {
    R q;
    F()=default;
    F(R x):q(x){}
#ifdef __wasm_simd128__
    F(float k):q(wasm_f32x4_splat(k)){}
    static F read(const float*v){return wasm_v128_load(v);}
    void write(float*v)const{wasm_v128_store(v,q);}
    static F gt(F a,F b){return wasm_f32x4_gt(a.q,b.q);}
    static F select(F c,F a,F b){return wasm_v128_bitselect(a.q,b.q,c.q);}
    static F abs(F v){return wasm_f32x4_abs(v.q);}
    static bool any(F x){return wasm_v128_any_true(x.q);}
#else
    F(float k):q(_mm256_set1_ps(k)){}
    static F read(const float*v){return _mm256_loadu_ps(v);}
    void write(float*v)const{_mm256_storeu_ps(v,q);}
    static F gt(F a,F b){return _mm256_cmp_ps(a.q,b.q,_CMP_GT_OQ);}
    static F select(F c,F a,F b){return _mm256_blendv_ps(b.q,a.q,c.q);}
    static F abs(F v){return _mm256_andnot_ps(_mm256_set1_ps(-0.f),v.q);}
    static bool any(F x){return _mm256_movemask_ps(x.q)!=0;}
#endif
    friend F operator+(F a,F b){return TF_FLOAT(add)(a.q,b.q);}
    friend F operator-(F a,F b){return TF_FLOAT(sub)(a.q,b.q);}
    friend F operator*(F a,F b){return TF_FLOAT(mul)(a.q,b.q);}
    friend F operator/(F a,F b){return TF_FLOAT(div)(a.q,b.q);}
    static F high(F a,F b){return TF_FLOAT(max)(a.q,b.q);}
    static F root(F a){return TF_FLOAT(sqrt)(a.q);}
    static F unit(F a){return TF_FLOAT(min)(TF_FLOAT(max)(a.q,F(0.f).q),F(1.f).q);}
};
#undef TF_FLOAT
struct P {
    F x,y,z;
    P()=default;
    P(F a,F b,F c):x(a),y(b),z(c){}
    P(V v):x(v.x),y(v.y),z(v.z){}
    friend P operator+(P a,P b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
    friend P operator-(P a,P b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
    friend P operator*(P a,F f){return {a.x*f,a.y*f,a.z*f};}
};
static inline F dot(P a,P b){return (a.x*b.x+a.y*b.y)+a.z*b.z;}
static inline F norm(P a){return F::root(dot(a,a)+1.e-18f);}
static inline P cross(P a,P b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline P pick(F c,P a,P b){return {F::select(c,a.x,b.x),F::select(c,a.y,b.y),F::select(c,a.z,b.z)};}
static inline P blend(P a,P b,F s){return a+(b-a)*s;}
static inline P sample(P xyz,const WindSource&s){
    F v=F::unit(dot(xyz,P(s.gradient))+s.bias);
    return P(s.velocity)*(v*v*(3.f-2.f*v));
}
struct Attributes {P cloth,normal;F tangent,lee;float incidence;};
static inline P exposure(P air,const Attributes&mat,F divisor){
    P d=air-mat.cloth;
    F sn=dot(d,mat.normal);
    P tang=d-mat.normal*sn;
    F w=F::unit(.5f+.5f*dot(air,mat.normal)/divisor);
    F k=F::abs(sn);if(mat.incidence!=0.f)k=k+(norm(d)-k)*mat.incidence;
    return (mat.normal*(1.06f*sn*k)+tang*(mat.tangent*norm(tang)))*(1.f+w*(mat.lee-1.f));
}
static inline P evaluate(P point,const Attributes&mat,const WindStep&f){
    P vframe=P(f.root)+cross(P(f.spin),point-P(f.pivot));
    F moving=F::gt(dot(vframe,vframe),0.f);
    P streams[4],total=P(V{}),one=P(V{}),zero=P(V{});
    F keep[4],speed[4],hi=100.f,energy=0.f,n=0.f;
    for(int j=0;j<f.count;j++){
        auto&s=f.src[j];P u=sample(point,s.a);
        if(s.fading)u=blend(u,sample(point,s.b),s.t);
        F e=dot(u,u);
        keep[j]=F::gt(e,1.e-10f);u=pick(keep[j],u,zero);e=F::select(keep[j],e,0.f);
        speed[j]=F::root(e);streams[j]=u;
        total=total+u*speed[j];one=one+u;energy=energy+e;hi=F::high(hi,e);n=n+F::select(keep[j],1.f,0.f);
    }
    F multi=F::gt(n,1.f),den=F::high(energy,1.e-10f);
    F scale=F::select(F::gt(energy,hi),hi/den,1.f);
    P bulk=pick(multi,total*F::root(scale/den),one);
    P rel=bulk-vframe;
    F speed0=F::select(multi,norm(bulk),F::root(energy));
    P flow=exposure(rel,mat,.7f+.25f*F::select(moving,norm(rel),speed0));
    if(!F::any(multi))return flow;
    P quiet=exposure(zero-vframe,mat,F::select(moving,.7f+.25f*norm(vframe),.7f));
    P extra=zero;
    for(int j=0;j<f.count;j++){
        P local=streams[j]-vframe;
        F ramp=F::select(moving,norm(local),speed[j]);
        P a=exposure(local,mat,.7f+.25f*ramp);
        extra=extra+pick(keep[j],a-quiet,zero);
    }
    return pick(multi,blend(flow,quiet+extra*scale,WindStep::direct),flow);
}
struct StripBuffer{
    float x[lanes],y[lanes],z[lanes];
    void set(int i,V v){x[i]=v.x;y[i]=v.y;z[i]=v.z;}
    P read()const{return {F::read(x),F::read(y),F::read(z)};}
    void receive(P a){a.x.write(x);a.y.write(y);a.z.write(z);}
    V get(int i)const{return {x[i],y[i],z[i]};}
};
template<class Pos>
static inline void fill(V*load,const Pos*x,const State*state,const Rim*rim,const Params*m,int n,float incidence,const WindStep&w,int first=0){
    for(int a=first;a<n;a+=lanes){
        StripBuffer pt,cl,nor;
        float tangent[lanes],lee[lanes];
        for(int j=0;j<lanes;j++){
            int i=min(a+j,n-1);auto r=rim[i];
            pt.set(j,x[i]);cl.set(j,state[i].v);
            nor.set(j,drape::unit(drape::cross(V(x[r.r])-V(x[r.l]),V(x[r.d])-V(x[r.u])))*m[i].cover);
            tangent[j]=m[i].tangent;lee[j]=m[i].lee;
        }
        auto u=evaluate(pt.read(),{cl.read(),nor.read(),F::read(tangent),F::read(lee),incidence},w);
        pt.receive(u);
        for(int j=0;j<lanes&&a+j<n;j++)load[a+j]=pt.get(j);
    }
}
}
#endif
