// A sweep over an unchanged interval cannot move a node. Mark each
// incident interval dirty immediately after *any* correction, even on the
// final sweep. This preserves per-edge order and never excludes compression.
// Consecutive intervals in different lanes use disjoint vertices. Boundary
// edges run serially between barriers and wake both sides.
struct MetricQueue {
    static constexpr int size=32;
    struct Span {int begin=0,end=0,offset=0;};
    vector<unsigned char>dirty;
    vector<int>start,which;
    template<class Edge>void init(const vector<Edge>&edges,int n,Span*stripes,int lanes){
        vector<int> last(n,-1);
        start.clear();which.clear();start.resize(n+1);
        int count=0;
        for(int i=0;i<lanes;i++){
            Span&r=stripes[i];r.offset=count;
            count+=(r.end-r.begin+size-1)/size;
        }
        dirty.resize(count);
        auto visit=[&](auto fn){
            for(int id=0;id<lanes;id++){
                const auto&g=stripes[id];
                for(int k=g.begin;k<g.end;k++){
                    int b=(k-g.begin)/size+g.offset;
                    auto&e=edges[k];
                    if(last[e.i]!=b){fn(e.i,b);last[e.i]=b;}
                    if(last[e.j]!=b){fn(e.j,b);last[e.j]=b;}
                }
            }
        };
        visit([&](int v,int){start[v+1]++;});
        for(int i=0;i<n;i++)start[i+1]+=start[i];
        which.resize(start[n]);vector<int> write=start;
        for(int i=0;i<n;i++)last[i]=-1;
        visit([&](int v,int b){which[write[v]++]=b;});
    }
    template<class Link>inline bool solve(const Link&e,V*d){
       V a=d[e.i],b=d[e.j],q=a-b;float l=dot(q,q);
       if(l<=e.limit*1.001f)return false;
       q=q*sqrtf(e.limit/l);
       int v;
       if(dot(a,a)>dot(b,b)){v=e.i;d[v]=b+q;}
       else{v=e.j;d[v]=a-q;}
       for(int i=start[v];i<start[v+1];i++)dirty[which[i]]=1;
       return true;
    }
    template<bool first,bool reverse,class Link>
    inline int run(Link*edges,const Span&lane,V*d,const V*ref=nullptr){
        int changed=0;
        const int count=(lane.end-lane.begin+size-1)/size;
        for(int u=0;u<count;u++){
            int block=reverse?count-1-u:u,id=lane.offset+block;
            if(!first&&!dirty[id])continue;
            dirty[id]=0;
            int b=lane.begin+block*size,e=min(lane.end,b+size);
            for(int j=0;j<e-b;j++){
                auto&x=edges[reverse?e-1-j:b+j];
                if(first&&ref){V diff=ref[x.i]-ref[x.j];x.limit=dot(diff,diff)*.011025f+1.e-9f;}
                changed+=int(solve(x,d));
            }
        }
        return changed;
    }
};
// Optional post-projection for an already animated, locally fitted surface.
// Store connectivity once. Lengths are evaluated against THIS sample's shape.
// Do not feed guide offsets back into the dynamic state as skin velocities.
struct GuideMetric {
    struct Link{int i,j;float limit;};
    vector<Link> edges;

    MetricQueue queue;MetricQueue::Span all;
    bool ready=false;
    void init(const int* tri,int count,int n){
        if(ready)return;
        ready=true;

        edges.reserve(count/2);
        // One directed half per manifold edge, plus open boundaries.
        vector<int> head(n,-1),next;
        next.reserve(count/2);
        for(int k=0;k<count;k+=3)for(int u=0;u<3;u++){
            int a=tri[k+u],b=tri[k+(u+1)%3];
            if(a>=n||b>=n||a==b)continue;
            int i=min(a,b),j=max(a,b);
            int l=head[i];
            while(l>=0 && edges[l].j!=j)l=next[l];
            if(l>=0)continue;
            next.push_back(head[i]);head[i]=int(edges.size());edges.push_back({i,j,0.f});
        }
        all={0,int(edges.size()),0};queue.init(edges,n,&all,1);
    }
    void relax(const V*ref,V*d,V*x,int n){
        // Enforce a Lipschitz bound on the secondary motion, anchored toward
        // the less displaced side. Convex combinations stay within the
        // larger endpoint budget, even across a sharp fold or change of sign.
        if(queue.run<true,false>(edges.data(),all,d,ref)&&
           queue.run<false,true>(edges.data(),all,d)&&
           queue.run<false,false>(edges.data(),all,d))
           queue.run<false,true>(edges.data(),all,d);
        for(int i=0;i<n;i++)x[i]=ref[i]+d[i];
    }
};
