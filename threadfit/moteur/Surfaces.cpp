// One-way, directional layer projection. Intended for bounded finishing
// and diagnosis, not a substitute for free cloth, two-way impulses or CCD.
#define THREADFIT_PAIR_BUILD
#include "ThreadFitSurfaces.h"
#include <algorithm>
#include <vector>
#include <cmath>
#include <cstring>
#include <numeric>
#include <utility>
namespace tfpair {
using std::min;using std::max;using std::vector;
struct Pt {
    float x,y,z;
    Pt operator+(Pt b)const{return {x+b.x,y+b.y,z+b.z};}
    Pt operator-(Pt b)const{return {x-b.x,y-b.y,z-b.z};}
    Pt operator*(float f)const{return {x*f,y*f,z*f};}
    float at(int k)const{return k==0?x:(k==1?y:z);}
};
inline Pt read(const float*p,int i){return{p[i*3],p[i*3+1],p[i*3+2]};}
inline float dot(Pt a,Pt b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline Pt cross(Pt a,Pt b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float norm(Pt a){return std::sqrt(dot(a,a));}
inline bool valid(Pt p){return dot(p,p)<1.e12f;}
inline Pt unit(Pt p){float u=norm(p);return u>1.e-16f?p*(1.f/u):Pt{};}
struct Bounds {
    Pt l={1.e15f,1.e15f,1.e15f},h={-1.e15f,-1.e15f,-1.e15f};
    void add(Pt v){l={min(l.x,v.x),min(l.y,v.y),min(l.z,v.z)};h={max(h.x,v.x),max(h.y,v.y),max(h.z,v.z)};}
    void extend(const Bounds&b){add(b.l);add(b.h);}
    bool test(const Bounds&b)const{return l.x<=b.h.x&&l.y<=b.h.y&&l.z<=b.h.z&&h.x>=b.l.x&&h.y>=b.l.y&&h.z>=b.l.z;}
};
struct Node {Bounds box;int begin,end,mid;};
struct Tri {int v[3];};
struct Face {
    Pt p[3],e[3],n;
    void set(const Pt*x,const Tri&t){
        for(int j=0;j<3;j++)p[j]=x[t.v[j]];
        for(int j=0;j<3;j++)e[j]=p[(j+1)%3]-p[j];
        n=cross(e[0],e[1]);
    }
    bool ok()const{return dot(n,n)>1.e-24f;}
};
// A refittable bounding hierarchy. Leaf order remains fixed after the first frame.
struct Index {
    vector<Node>nodes;
    vector<int>order;
    vector<Bounds>box;
    vector<Face>faces;
    int build(int start,int end){
        int at=int(nodes.size());nodes.emplace_back();
        Bounds range;
        for(int i=start;i<end;i++)range.extend(box[order[i]]);
        int right=-1;
        if(end-start>5){
           Pt v=range.h-range.l;
           int k=v.x>v.y?0:1;if(v.z>v.at(k))k=2;
           int mid=(start+end)/2;
           auto z=[&](int i){auto&b=box[i];return b.h.at(k)+b.l.at(k);};
           std::nth_element(order.begin()+start,order.begin()+mid,order.begin()+end,
               [&](int a,int b){return z(a)<z(b)||(z(a)==z(b)&&a<b);});
           build(start,mid);right=build(mid,end);
        }
        nodes[at]={range,start,end,right};return at;
    }
    void update(const vector<Pt>&x,const vector<Tri>&tri,FitSurfaceStats&st){
        int n=int(tri.size());box.resize(n);faces.resize(n);
        for(int k=0;k<n;k++){
            Face&f=faces[k];f.set(x.data(),tri[k]);if(!f.ok())st.degenerate++;
            Bounds b;for(Pt p:f.p)b.add(p);box[k]=b;
        }
        if(nodes.empty()){
           order.resize(n);std::iota(order.begin(),order.end(),0);
           try{build(0,n);}catch(...){nodes.clear();throw;}
        }else for(int k=int(nodes.size())-1;k>=0;k--){
           Node&u=nodes[k];Bounds b;
           if(u.mid<0)for(int j=u.begin;j<u.end;j++)b.extend(box[order[j]]);
           else {b.extend(nodes[k+1].box);b.extend(nodes[u.mid].box);}
           u.box=b;
        }
    }
    template<class F>void each(const Bounds&query,F fn)const{
        int list[48],m=1;list[0]=0;
        while(m){
           int k=list[--m];auto&b=nodes[k];if(!b.box.test(query))continue;
           if(b.mid>=0){list[m++]=k+1;list[m++]=b.mid;continue;}
           for(int j=b.begin;j<b.end;j++){
               int id=order[j];if(box[id].test(query)&&faces[id].ok())fn(faces[id]);
           }
        }
    }
};
struct Witness {
    // Difference of two planar heights is affine over the projected overlap.
    // Its extrema occur at a contained corner or at an edge crossing.
    float lo=1.e10f,hi=-1.e10f;
    bool fromEdge=false;
    void offer(float x,bool edge){
       if(x>hi){hi=x;fromEdge=edge;}lo=min(lo,x);
    }
    void corners(const Face&a,const Face&b,Pt dir,float sign){
        float d=dot(dir,b.n);
        if(d*d<1.e-12f*dot(b.n,b.n))return;
        Pt u=cross(dir,b.e[2])*(1.f/d);
        Pt v=cross(dir,b.e[0])*(1.f/d);
        for(Pt p:a.p){
           Pt r=p-b.p[0];
           float x=dot(r,u),y=dot(r,v);
           if(x>=-1.e-5f&&y>=-1.e-5f&&x+y<=1.00001f)offer(-sign*dot(r,b.n)/d,false);
        }
    }
    void test(const Face&a,const Face&b,Pt dir){
        corners(a,b,dir,1.f);corners(b,a,dir,-1.f);
        for(int i=0;i<3;i++)for(int j=0;j<3;j++){
           Pt e=a.e[i],f=b.e[j],n=cross(e,f);
           float d=dot(n,dir);
           if(d*d<=1.e-12f*dot(e,e)*dot(f,f))continue;
           Pt r=b.p[j]-a.p[i];
           float u=dot(dir,cross(r,f))/d;
           if(u<-.00001f||u>1.00001f)continue;
           float v=dot(dir,cross(r,e))/d;
           if(v<-.00001f||v>1.00001f)continue;
           offer(dot(r,n)/d,true);
        }
    }
};
struct Layer {
    int ni=0,no=0;
    vector<Tri>a,b;
    Index tree;
    vector<Pt>in,out,base,dir;
    vector<float>depth,next,budget;
    vector<int>rep;
    void init(int ni_,int no_){
        ni=ni_;no=no_;in.resize(ni);out.resize(no);base.resize(no);dir.resize(no);
        depth.resize(no);next.resize(no);budget.resize(no);rep.resize(no);
    }
    static bool readFaces(const int*ids,int indices,int n,vector<Tri>&v){
        if(!ids||indices<3||indices>12000000||indices%3!=0)return false;
        v.resize(indices/3);
        for(int i=0;i<indices;i++){
           if(ids[i]<0||ids[i]>=n)return false;
           v[i/3].v[i%3]=ids[i];
        }
        return true;
    }
    bool points(const float*X,const float*Y,const float*D,const float*M,const int*W,float maxStep){
        for(int i=0;i<ni;i++){in[i]=read(X,i);if(!valid(in[i]))return false;}
        for(int i=0;i<no;i++){
            out[i]=base[i]=read(Y,i);Pt d=read(D,i);
            float weight=M?M[i]:1.f;
            if(!valid(base[i])||!(weight>=0&&weight<=1)||!valid(d)||dot(d,d)<1.e-16f)return false;
            dir[i]=unit(d);budget[i]=weight*maxStep;depth[i]=0;
            int r=W?W[i]:i;
            if(r<0||r>=no||(W&&W[r]!=r))return false;
            rep[i]=r;
        }
        if(W)for(int i=0;i<no;i++)if(i!=W[i]){
           if(dot(dir[i],dir[W[i]])<.9999f||std::abs(budget[i]-budget[W[i]])>1.e-6f)return false;
           dir[i]=dir[W[i]];
        }
        return true;
    }
    // Read an already refitted parent. All parents contribute to the same
    // maximum in next[] before any of their corrections are applied.
    bool inspect(const Index&parent,float gap,float search,FitSurfaceStats&st,bool changedOnly=false){
        bool changed=false;
        for(auto&t:b){
           int i=t.v[0],j=t.v[1],k=t.v[2];
           // The parent is immutable for all sweeps on this child. Every
           // nontrivial witness on a triangle with a movable corner must
           // have increased at least one of these displacements on pass 0.
           // Keep fully pinned faces so their residual remains visible.
           if(changedOnly&&depth[rep[i]]==0&&depth[rep[j]]==0&&depth[rep[k]]==0&&
              max(budget[rep[i]],max(budget[rep[j]],budget[rep[k]]))>1.e-6f)continue;
           Face f;f.set(out.data(),t);
           if(!f.ok()){st.degenerate++;continue;}
           Pt d=unit(dir[i]+dir[j]+dir[k]);
           if(dot(dir[i],d)<.45f||dot(dir[j],d)<.45f||dot(dir[k],d)<.45f){
               st.degenerate++;continue;
           }
           Bounds box;
           for(auto p:f.p){box.add(p-d*gap);box.add(p+d*search);}
           // Every potential witness lies in the short prism swept by
           // this triangle. Reject a separated parent plane only when all
           // three signed heights are safely outside that prism. Keep nearly
           // tangential pairs for the original corner / edge tests.
           Pt sn=dot(f.n,d)>=0?f.n:f.n*(-1.f);
           float dn=dot(sn,d);
           float norm1=std::abs(sn.x)+std::abs(sn.y)+std::abs(sn.z);
           const auto&extent=parent.nodes[0].box;
           auto span=extent.h-extent.l;
           float guard=(.00025f+.00015f*(span.x+span.y+span.z)+
               .00001f*(std::abs(f.p[0].x)+std::abs(f.p[0].y)+std::abs(f.p[0].z)))*norm1;
           const bool prism=dn>.04f*norm1;
           float back=-gap*dn-guard,front=search*dn+guard;
           float height=-1.e10f;
           parent.each(box,[&](const Face&g){
              st.candidates++;
              if(prism){
                  float x=dot(g.p[0]-f.p[0],sn),y=dot(g.p[1]-f.p[0],sn),z=dot(g.p[2]-f.p[0],sn);
                  if(max(x,max(y,z))<back||min(x,min(y,z))>front)return;
              }
              Witness w;w.test(f,g,d);
              if(w.hi<=-gap+.0000009f||w.lo>search)return;
              float need=w.hi+gap;
              if(w.fromEdge)st.edge++;else st.point++;
              if(need>search+gap)st.limited++;
              st.maxDemand=max(st.maxDemand,need);height=max(height,need);
           });
           if(height<=0)continue;
           // A uniform lift of the triangle clears a constant-direction
           // witness. Further sweeps handle varying escape directions.
           for(int u:t.v){
              int v=rep[u];
              float want=depth[v]+height/dot(dir[u],d);
              if(want>budget[v]+1.e-6f){if(budget[v]==0)st.blocked++;else st.limited++;}
              float value=min(budget[v],want);
              if(value>next[v]+1.e-7f){next[v]=value;changed=true;}
           }
        }
        return changed;
    }
    void advance(float slope,int smooth){
        // Taper corrections along mesh connectivity without averaging
        // away a contact, gluing separate panels, or moving a locked pin.
        for(int it=0;it<smooth;it++){
            bool did=false;
            for(int q=0;q<int(b.size());q++){
              auto&t=b[it&1?int(b.size())-1-q:q];
              int i=t.v[2];
              for(int j:t.v){
                 int u=rep[i],v=rep[j];
                 if(next[u]<next[v])std::swap(u,v);
                 float delta=next[u]-next[v];
                 if(delta>.000001f&&next[v]<budget[v]){
                    Pt e=base[i]-base[j];float l2=dot(e,e)*slope*slope;
                    if(delta*delta>l2){
                       float y=min(budget[v],next[u]-std::sqrt(l2));
                       if(y>next[v]+1.e-6f){next[v]=y;did=true;}
                    }
                 }
                 i=j;
              }
            }
            if(!did)break;
        }
        depth.swap(next);
        for(int i=0;i<no;i++)out[i]=base[i]+dir[i]*depth[rep[i]];
    }
    void run(float gap,float search,float slope,int iterations,int smooth,FitSurfaceStats&st){
        tree.update(in,a,st);
        for(int pass=0;pass<iterations;pass++){
            st.passes++;
            next=depth;
            bool changed=inspect(tree,gap,search,st);
            if(!changed)break;
            advance(slope,smooth);
        }
        for(int i=0;i<no;i++)if(depth[rep[i]]>0){
           st.moved++;st.maxPush=max(st.maxPush,depth[rep[i]]);
        }
    }
};
}
struct FitSurfacePair:tfpair::Layer{};
extern "C" FIT_PAIR FitSurfacePair*fit_surface_open(int ni,const int*fi,int nf,int no,const int*fo,int ng){
    if(ni<1||ni>2000000||no<1||no>2000000)return nullptr;
    FitSurfacePair*t=nullptr;
    try{
        t=new FitSurfacePair;
        if(!t->readFaces(fi,nf,ni,t->a)||!t->readFaces(fo,ng,no,t->b)){delete t;return nullptr;}
        t->init(ni,no);
        return t;
    }catch(...){delete t;return nullptr;}
}
extern "C" FIT_PAIR void fit_surface_close(FitSurfacePair*t){delete t;}
extern "C" FIT_PAIR int fit_surface_project(FitSurfacePair*t,const float*inner,int ni,
    const float*outer,int no,const float*directions,const float*weights,const int*group,
    float gap,float search,float slope,int passes,int smooth,float*result,FitSurfaceStats*stats){
    if(!t||!inner||!outer||!directions||!result||ni!=t->ni||no!=t->no)return -1;
    if(!(gap>=0&&gap<=.25f&&search>0&&search<=1.f&&slope>=0&&slope<=10.f)||
       passes<1||passes>8||smooth<0||smooth>32)return -2;
    try{
        if(!t->points(inner,outer,directions,weights,group,gap+search))return -3;
        FitSurfaceStats st={};t->run(gap,search,slope,passes,smooth,st);
        static_assert(sizeof(tfpair::Pt)==3*sizeof(float),"Packed XYZ");
        std::memcpy(result,t->out.data(),sizeof(tfpair::Pt)*no);
        if(stats)*stats=st;
        return 0;
    }catch(...){return -4;}
}

#include "OrderedLayers.inl"
