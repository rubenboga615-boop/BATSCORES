// An approximately reachable point on a capsule for a constrained particle.
// Keep a sweep from dragging a garment point indefinitely as a collider
// leaves its range. A conflicting guide inside a solid is reported separately.
static inline bool resolveReach(V &x,V base,float reach,Capsule c,float margin){
    V delta=x-base;float d2=dot(delta,delta);
    if(d2<=reach*reach)return false;
    V limited=base+cap(delta,reach);
    float t=axisT(c,limited); V p=mix(c.a,c.b,t);
    float r=lerp1(c.ra,c.rb,t)+margin;
    V sep=limited-p;
    if(dot(sep,sep)>=r*r){x=limited;return true;}
    t=axisT(c,base);p=mix(c.a,c.b,t);r=lerp1(c.ra,c.rb,t)+margin;
    V radial=base-p;
    float d=length(radial);
    V n=d>1.e-8f?radial*(1.f/d):unit(x-p);
    if(dot(n,n)<.5f)n={0,1,0};
    if(d+reach<=r || reach<=0.f){
        x=p+n*r;
        return true;
    }
    if(d>=reach+r){x=limited;return true;}
    float cosA=clamp((d*d+r*r-reach*reach)/(2.f*hi(d,1.e-8f)*r),-1.f,1.f);
    V tangent=delta-n*dot(delta,n);
    V axis=unit(c.b-c.a);
    if((t>0&&t<1)||(t<=0&&dot(tangent,axis)>0)||(t>=1&&dot(tangent,axis)<0)){
        V q=cross(n,axis);
        tangent=q*(dot(tangent,q)<0?-1.f:1.f);
    }
    if(dot(tangent,tangent)<1.e-10f)tangent=cross(n,fabsf(n.z)<.9f?V{0,0,1}:V{1,0,0});
    x=p+(n*cosA+unit(tangent)*sqrtf(hi(0.f,1.f-cosA*cosA)))*r;
    return true;
}

// An optional repair pass for a free hem grazing a moving capsule. Allow
// motion along the tangent due to the obstacle moving into the fabric. The
// displacement is tapered across three neighbouring rings. No motion is
// injected by this heuristic when the guide and obstacle are relatively still.
// Best effort, not simultaneous feasibility for arbitrary colliders.
struct ReachLimits {
    int passes=0;
    float ratio=1.03f,slide=0;
    // Tags expire after one substep. Pass 0 visits everything. Each
    // projected edge wakes both ends. Each hit wakes that particle.
    // Skip only tests whose inputs did not change since the last sweep.
    vector<unsigned char> touchedAt;
    void solve(System&s,const Capsule*from,const Capsule*to,int count,float u,float du,float skin,float*stats){
      const int n=s.N;
      touchedAt.resize(n);memset(touchedAt.data(),0,n);
      unsigned char*stamp=touchedAt.data();
      for(int i=0;i<n;i++)s.x[i]=s.base[i]+s.states[i].delta;
      const V*ref=s.cut?s.cut:s.base.data();
      Capsule end[64];
      SweepBounds box[64];
      for(int k=0;k<count;k++){
          end[k]=interpolate(from[k],to[k],u);
          box[k]=SweepBounds(end[k],end[k],skin+.002f);
      }
      if(slide>0)for(int i=0;i<n;i++){
        auto rim=s.rim[i];
        if(!s.p[i].invm||!(rim.r==i||rim.l==i||rim.u==i||rim.d==i))continue;
        V x=s.x[i]; V dir={};
        if(rim.r==i||rim.l==i)dir+=ref[rim.l]+ref[rim.r]-ref[i]*2.f;
        if(rim.u==i||rim.d==i)dir+=ref[rim.u]+ref[rim.d]-ref[i]*2.f;
        for(int k=0;k<count;k++){
          if(!box[k].possible(x,x))continue;
          const Capsule&c=end[k];
          float t=axisT(c,x);
          V radial=x-mix(c.a,c.b,t);
          V normal=unit(radial);
          float r=lerp1(c.ra,c.rb,t)+skin;
          V rel=(mix(to[k].a,to[k].b,t)-mix(from[k].a,from[k].b,t))*du-s.baseV[i]*s.h;
          float closing=dot(rel,normal);
          if(dot(radial,radial)>(r+.002f)*(r+.002f)||closing<=0.f)continue;
          V lateral=dir-normal*dot(normal,dir);
          if(dot(lateral,lateral)<1.e-9f)continue;
          float f=sat((length(x-s.base[i])/hi(.001f,s.p[i].radius)-.12f)*3.5f);
          x+=unit(lateral)*lo(lo(.25f*length(dir),s.h*1.1f),closing*slide*f);
          if(f>0.f)stats[17]++;
          V push=x-s.x[i];s.x[i]=x;
          for(int edge:{rim.l, rim.r, rim.u, rim.d}){
            if(edge==i)continue;
            int a=i, b=edge;
            for(int j=1;j<=3;j++){
               if(b==a||!s.p[b].invm)break;
               auto e=s.rim[b];
               s.x[b]+=push*(1.f-j/(4.f));
               int next=e.r==a?e.l:e.l==a?e.r:e.u==a?e.d:e.u;
               a=b;b=next;
            }
          }
        }
      }
      for(int it=0;it<passes;it++){
        unsigned char tag=static_cast<unsigned char>(it+1);
        bool touched=false;
        for(int j=0;j<n;j++){
          int i=it&1?n-1-j:j;
          auto limit=[&](int k){
              if(i==k||(stamp[i]<it&&stamp[k]<it))return;
              float wa=s.p[i].invm,wb=s.p[k].invm;
              if(wa+wb<=0)return;
              V a=s.x[i],b=s.x[k],d=b-a,r=ref[i]-ref[k];
              float span2=dot(r,r)*(ratio*ratio),l2=dot(d,d);
              if(span2<1.e-10f||l2<=span2*1.0001f)return;
              V adjust=d*((1.f-sqrtf(span2/l2))/(wa+wb));
              s.x[i]=a+adjust*wa;s.x[k]=b-adjust*wb;
              stamp[i]=stamp[k]=tag;touched=true;
          };
          limit(s.rim[i].r);limit(s.rim[i].d);
        }
        for(int j=0;j<n;j++){
          if(stamp[j]<it||!s.p[j].invm)continue;
          V x=s.x[j];
          if(dot(x-s.base[j],x-s.base[j])>s.p[j].radius*s.p[j].radius){
              x=s.base[j]+cap(x-s.base[j],s.p[j].radius);stamp[j]=tag;touched=true;
          }
          for(int k=0;k<count;k++){
              if(!box[k].possible(x,x))continue;
              const Capsule&c=end[k];
              float t=axisT(c,x);V centre=mix(c.a,c.b,t),delta=x-centre;
              float r=lerp1(c.ra,c.rb,t)+skin,dd=dot(delta,delta);
              if(dd<r*r){
                 stamp[j]=tag;
                 V normal=dd>1.e-14f?unit(delta):unit(s.base[j]-centre);
                 if(dot(normal,normal)<.5f)normal={0,1,0};
                 x=centre+normal*r;
                 if(dd<(r-.00001f)*(r-.00001f))touched=true;
              }
              if(dd<r*r&&resolveReach(x,s.base[j],s.p[j].radius,c,skin))touched=true;
          }
          s.x[j]=x;
        }
        if(!touched)break;
      }
      float max2=0;
      for(int i=0;i<n;i++)if(s.p[i].invm){
         State&st=s.states[i];st.delta=V(s.x[i])-s.base[i];
         st.v=cap((st.delta-st.prev)*(1.f/s.h),7.f);
         float r=s.p[i].radius;
         if(dot(st.delta,st.delta)>(r+1.e-5f)*(r+1.e-5f))stats[15]++;
         auto measure=[&](int j){
            if(i==j)return;
            V d=V(s.x[i])-V(s.x[j]),e=ref[i]-ref[j];float l2=dot(e,e);
            if(l2>1.e-10f)max2=hi(max2,dot(d,d)/l2);
         };
         measure(s.rim[i].l);measure(s.rim[i].r);
         measure(s.rim[i].u);measure(s.rim[i].d);
      }
      stats[16]=hi(stats[16],sqrtf(max2));
    }
    // Integrate the display point along the control path. A single
    // frame chord can pass through a convex obstacle even if all substeps
    // slide around it. Only reconstruct paths near the swept bounds.
    static inline void sweep(V*cur,const V*last,const V*prevDisp,const V*ref,const V*trace,
                   int stride,int sub,int n,const Sample*skin,Capsule a,Capsule b,float pad,float&hits){
        SweepBounds box(a,b,pad);
        for(int i=0;i<n;i++){
            if(!box.possible(cur[i],last[i]))continue;
            V prev=last[i],base=prev-prevDisp[i];
            Capsule p=a;
            for(int j=1;j<=sub;j++){
                float u=float(j)/sub;
                V x=j==sub?cur[i]:mix(base,ref[i],u)+gather(trace+(j-1)*stride,skin[i]);
                Capsule q=j==sub?b:interpolate(a,b,u);
                if(collide(x,prev,p,q,pad,.24f))hits++;
                prev=x;p=q;
            }
            cur[i]=prev;
        }
    }
    static inline float radius(int i,const Sample*s,const Params*p,const float*range){
        float limit=0;
        for(int j=0;j<4;j++)limit+=fabsf(s[i].w[j])*p[s[i].i[j]].radius;
        return range?lo(limit,range[i]):limit;
    }
    // Apply the same travel region inside an active surface sweep. Otherwise
    // the last clamp can undo every length correction above a tight crease.
    static inline void project(V&x,V base,float limit,const Capsule*to,int count,float skin){
        V d=x-base;
        if(dot(d,d)>limit*limit)x=base+cap(d,limit);
        for(int it=0;it<3;it++){
            bool changed=false;
            for(int k=0;k<count;k++){
                Capsule c=to[k];float t=axisT(c,x);
                V centre=mix(c.a,c.b,t),a=x-centre;
                float r=lerp1(c.ra,c.rb,t)+skin;
                if(dot(a,a)>=r*r)continue;
                V normal=dot(a,a)>1.e-14f?unit(a):unit(base-centre);
                if(dot(normal,normal)<.5f)normal={0,1,0};
                x=centre+normal*r;
                resolveReach(x,base,limit,c,skin);
                changed=true;
            }
            if(!changed||count==1)break;
        }
    }
    // A long frame sweep may run through a capsule which the control
    // path already slid around. Bound the resulting display-only correction.
    void display(V*cur,const V*ref,int n,const Sample*s,const Params*p,const float*range,
                 const Capsule*to,int count,float skin,float*stats)const{
        for(int i=0;i<n;i++){
            float limit=radius(i,s,p,range);
            V d=cur[i]-ref[i];
            if(dot(d,d)<=(limit+.00001f)*(limit+.00001f))continue;
            project(cur[i],ref[i],limit,to,count,skin);stats[18]++;
        }
    }
};
