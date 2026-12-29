#pragma once
#include "Overlap.h"
#ifdef __wasm__
#include "tiny.h"
#else
#include <cmath>
#include <algorithm>
#include <vector>
#include <cstdint>
#include <cstring>
#if defined(__AVX2__) || defined(_M_AVX2)
#ifndef FIT_SCALAR
#define CLOTH_BATCH 1
#include <immintrin.h>
#endif
#endif
#endif
using std::min; using std::max; using std::vector;
using namespace drape;
typedef drape::Vec V;
inline float length(V a){return sqrtf(dot(a,a)+1.e-18f);}

inline V cap(V a,float r){float s=dot(a,a);return s>r*r?a*(r/sqrtf(s)):a;}
inline V mix(V a,V b,float m){return a+(b-a)*m;}
inline float sat(float f){return min(1.f,max(0.f,f));}
struct Params{float rho,air,tangent,lee,k,damping,radius,mobility,invm,cover,mu,preload;};
struct Rim{int l,r,u,d;};
struct Plane{V normal;float gap;};
struct Edge{int i,j;float compliance;};
struct Spring{int i,j;float alpha,w1,w2,scale,lambda,L;};
struct State{V delta,v,prev;};
#if defined(__wasm_simd128__) && !defined(FIT_SCALAR)
#define CLOTH_BATCH 1
#include "Simd128.inl"
#ifndef FIT_BASIC_PROJECT
#define FIT_BLOCK_PROJECT 4
#include "Project4.inl"
using PackedProject=Project4;
#endif
#elif defined(CLOTH_BATCH)
#include "batches.inl"
#ifndef FIT_BASIC_PROJECT
#define FIT_BLOCK_PROJECT 8
#include "Project8.inl"
using PackedProject=Project8;
#endif
#endif
#include "Inertia.inl"
#include "Wind.inl"
#include "WindBatch.inl"
#include "Pressure.inl"
#if defined(FIT_BLOCK_PROJECT) && FIT_BLOCK_PROJECT==8 && !defined(__wasm__) && !defined(TF_NO_POOL)
#define TF_HAS_POOL 1
#include "Workers.h"
#include "TeamMotion.inl"
#endif
struct System{
#ifdef TF_HAS_POOL
    ParallelMotion* assistant=nullptr;
#endif
    const FrameLoad* motion=nullptr;
    const V* cut=nullptr;
    Pressure pressure;
    float drag=1,incidence=0;
    int N;
    float h;
    vector<Spring> links;vector<State> states;
    vector<V> base;
#ifdef CLOTH_BATCH
    vector<Site> x;
    Schedule plan;
#ifdef FIT_BLOCK_PROJECT
    vector<PackedProject> sets;
    vector<int> rem;
#endif
    bool standing=false;
#else
    vector<V> x;
#endif
    vector<V> acc,baseV,preloaded;
    bool unposed=false;
#if defined(CLOTH_BATCH) && !defined(TF_SCALAR_WIND)
    vector<V> windBatch;
#endif
    vector<Plane> contacts;
    const Params* p;
    const Rim* rim;
    System(int n,int nlinks,float step,const Edge* e,const Params* params,const Rim* adjacency)
    :N(n),h(step),states(n),base(n),x(n),acc(n),baseV(n),preloaded(n),contacts(n),p(params),rim(adjacency){
       for(int k=0;k<nlinks;++k){
          Edge a=e[k];float wi=p[a.i].invm,wj=p[a.j].invm;
          if(wi+wj<=0.f)continue;
          float alpha=a.compliance/(h*h);
          links.push_back({a.i,a.j,alpha,wi,wj,1.f/(alpha+wi+wj),0,0});
       }
    }
    void schedule(bool fixed){
#ifdef CLOTH_BATCH
       standing=fixed;
       plan.prepare(N,links);
#ifdef FIT_BLOCK_PROJECT
       PackedProject block={};int n=0;
       for(int i=0;i<N;i++)if(p[i].invm){
          block.i[n++]=i;if(n==FIT_BLOCK_PROJECT){sets.push_back(block);n=0;}
       }
       for(int i=0;i<n;i++)rem.push_back(block.i[i]);
#endif
#endif
    }
    inline void project(int i,float f){
       V d=x[i]-base[i];const auto& plane=contacts[i];const auto&r=p[i];
       float dn=dot(d,plane.normal)+plane.gap;
       if(dn<0){
           d-=plane.normal*dn;
           V slip=d-states[i].prev;
           slip-=plane.normal*dot(slip,plane.normal);
           d-=cap(slip,-dn*r.mu*f);
       }
       d=cap(d,r.radius);
       d.z=max(d.z,.008f-base[i].z);
       x[i]=base[i]+d;
    }
    inline void solve(Spring& e){
       V d=x[e.j]-x[e.i];
       float l=length(d);
       float dl=(e.L-l-e.alpha*e.lambda)*e.scale;
       e.lambda+=dl;
       V b=d*(dl/l);
       x[e.i]-=b*e.w1;x[e.j]+=b*e.w2;
    }
    template<class Collider>
    void advance(const V*A,const V*B,const V*VA,const V*VB,const V*AA,const V*AB,const Plane*ca,const Plane*cb,V air,V imp,float q,int passes,int tick,float maxAcc,bool obstacles,Collider& contact,const WindStep* field){
       auto prepare=[&](int lo,int hi){
       if(unposed&&tick==0){
           for(int i=lo;i<hi;i++){
              base[i]=A[i];baseV[i]={};contacts[i].normal=unit(ca[i].normal);
              preloaded[i]=unit(A[rim[i].u]-A[i]);
           }
       }
       if(unposed)for(int i=lo;i<hi;i++){
           State&s=states[i];s.prev=s.delta;
           x[i]=base[i]+s.delta;
           contacts[i].gap=ca[i].gap+(cb[i].gap-ca[i].gap)*q;
           acc[i]=p[i].invm?imp:V{};
       }
       else for(int i=lo;i<hi;i++){
          base[i]=mix(A[i],B[i],q);
          State&s=states[i];s.prev=s.delta;
          x[i]=base[i]+s.delta;
          contacts[i]={unit(mix(ca[i].normal,cb[i].normal,q)),ca[i].gap+(cb[i].gap-ca[i].gap)*q};
          if(!p[i].invm){acc[i]={};continue;}
          baseV[i]=mix(VA[i],VB[i],q);
          acc[i]=imp-cap(mix(AA[i],AB[i],q),95.f)*p[i].mobility;
       }
       };
#if defined(CLOTH_BATCH) && !defined(TF_SCALAR_WIND)
       bool batched=unposed&&field&&!field->uniform;
       if(batched)windBatch.resize(N);
#endif
       auto forces=[&](int lo,int hi){
#if defined(CLOTH_BATCH) && !defined(TF_SCALAR_WIND)
       if(batched)cloth_wind::fill(windBatch.data(),x.data(),states.data(),rim,p,hi,incidence,*field,lo);
#endif
       const float staticScale=.7f+.25f*length(air);
       for(int i=lo;i<hi;i++){
          auto &r=p[i];if(!r.invm)continue;
          auto a=rim[i];auto&s=states[i];
          if(motion){
              // baseV + delta velocity excludes translation/rotation of the root.
              acc[i]+=motion->acceleration(x[i],baseV[i]+s.v)*r.mobility;
          }
#if defined(CLOTH_BATCH) && !defined(TF_SCALAR_WIND)
          if(batched){
             acc[i]+=cap(windBatch[i]*(.5f*1.20f*drag*r.air/r.rho),maxAcc);
          }else
#endif
          {
          V normal=unit(cross(x[a.r]-x[a.l],x[a.d]-x[a.u]))*r.cover;
          if(field){
              V pressureLoad=field->load(x[i],normal,baseV[i],s.v,r,unposed,incidence);
              acc[i]+=cap(pressureLoad*(.5f*1.20f*drag*r.air/r.rho),maxAcc);
          }else{
          V wind=air-baseV[i]-s.v;
          float sn=dot(wind,normal);
          V tang=wind-normal*sn;
          // The leeward pressure is attenuated; the normal itself is recomputed each sub-step.
          float c=sat(.5f+.5f*dot(air-baseV[i],normal)/(unposed?staticScale:.7f+.25f*length(air-baseV[i])));
          float expose=drag*r.air*(1.f+c*(r.lee-1.f));
          V force=normal*(1.06f*sn*WindStep::normalSpeed(sn,wind,incidence))+tang*(r.tangent*length(tang));
          acc[i]+=cap(force*(.5f*1.20f*expose/r.rho),maxAcc);
          }
          }
          // Only the change in the tension of the hanging garment is applied. The reference includes its static weight.
          if(r.preload>0.f&&a.u!=i){
              V tension=(unit(x[a.u]-x[i])-(unposed?preloaded[i]:unit(base[a.u]-base[i])))*(9.81f*r.preload);
              acc[i]+=tension;
              acc[a.u]-=tension*(p[a.u].invm/max(.001f,r.invm));
          }
       }
       };
       auto press=[&](){
       if(pressure.count)pressure.evaluate(x.data(),base.data(),baseV.data(),states.data(),contacts.data(),p,rim,air,h,acc.data(),field);
       };
       auto integrate=[&](int lo,int hi){
       for(int i=lo;i<hi;i++){
          auto&r=p[i];if(!r.invm)continue;
          auto&s=states[i];auto a=rim[i];
          V dd=(states[a.l].delta+states[a.r].delta+states[a.u].delta+states[a.d].delta)*.25f-s.delta;
          V vs=(states[a.l].v+states[a.r].v+states[a.u].v+states[a.d].v)*.25f-s.v;
          V t=acc[i]-s.delta*r.k+dd*520.f+vs*24.f;
          x[i]+=cap((s.v+t*h)*(h/(1.f+r.damping*h)),h*6.f);
          project(i,1);
       }
       };
#ifdef TF_HAS_POOL
       if(assistant&&assistant->local){
           auto& group=*assistant;
           auto prefix=[&](int id){
               const auto&work=group.ranges[id];
               for(auto r:work)prepare(r.start,r.end);
               if(!group.separate)group.thread.sync();
               for(auto r:work)forces(r.start,r.end);
               if(pressure.count){
                  group.thread.sync();
                  if(id==0)press();
                  group.thread.sync();
               }else if(!group.separate)group.thread.sync();
               for(auto r:work)integrate(r.start,r.end);
           };
           group.context=&prefix;
           group.prefix=[](void*p,int j){(*static_cast<decltype(prefix)*>(p))(j);};
           group.apply(*this,passes,tick);
           group.prefix=nullptr;group.context=nullptr;
       }else{
#endif
       prepare(0,N);forces(0,N);press();integrate(0,N);
#ifdef TF_HAS_POOL
       if(assistant){
          assistant->apply(*this,passes,tick);
       }else{
#endif
#ifdef CLOTH_BATCH
       plan.reset(cut?cut:base.data(),tick==0||(!cut&&!standing));
#else
       const V* ref=cut?cut:base.data();
       for(auto &e:links){e.lambda=0;e.L=length(ref[e.j]-ref[e.i]);}
#endif
#ifdef FIT_BLOCK_PROJECT
       for(auto&g:sets)g.prepare(base.data(),states.data(),contacts.data(),p);
#endif
       if(obstacles)contact(true);
       for(int j=0;j<passes;j++){
#ifdef CLOTH_BATCH
         plan.apply(x.data(),(tick+j)&1,[&](Spring& e){solve(e);});
#else
         if((tick+j)&1){for(auto&e:links)solve(e);}
         else{for(int j=(int)links.size()-1;j>=0;--j)solve(links[j]);}
#endif
#ifdef FIT_BLOCK_PROJECT
         for(const auto&g:sets)g.apply(x.data());
         for(int i:rem)project(i,.35f);
#else
         for(int i=0;i<N;i++)if(p[i].invm)project(i,.35f);
#endif
         if(obstacles)contact(false);
       }
#ifdef TF_HAS_POOL
       }
       }
       if(assistant&&assistant->local&&passes>0&&(assistant->separate||assistant->bridge.size==assistant->parties))return;
#endif
       for(int i=0;i<N;i++){
         auto &s=states[i];if(!p[i].invm)continue;
         s.delta=x[i]-base[i];s.v=cap((s.delta-s.prev)*(1.f/h),6.f);
       }
    }
};
