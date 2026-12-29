// Reorders only disjoint constraints. A shared endpoint always has the same
// predecessor as the reference solver in both traversal directions.
#include <immintrin.h>
#include <cstring>
struct alignas(16) Site{
    float xyz[4] = {};
    operator V() const {return {xyz[0],xyz[1],xyz[2]};}
    Site& operator=(V a){xyz[0]=a.x;xyz[1]=a.y;xyz[2]=a.z;return *this;}
    Site& operator+=(V a){return *this=V(*this)+a;}
    Site& operator-=(V a){return *this=V(*this)-a;}
};
static_assert(sizeof(Site)==16);
struct Triple8{__m256 x,y,z;};
#if defined(_MSC_VER)
#define FI __forceinline
#else
#define FI inline __attribute__((always_inline))
#endif
FI Triple8 gatherSites(const Site* x,const int* p){
    __m128 a=_mm_load_ps(x[p[0]].xyz), b=_mm_load_ps(x[p[1]].xyz), c=_mm_load_ps(x[p[2]].xyz), d=_mm_load_ps(x[p[3]].xyz);
    __m128 e=_mm_load_ps(x[p[4]].xyz), f=_mm_load_ps(x[p[5]].xyz), g=_mm_load_ps(x[p[6]].xyz), h=_mm_load_ps(x[p[7]].xyz);
    _MM_TRANSPOSE4_PS(a,b,c,d);_MM_TRANSPOSE4_PS(e,f,g,h);
    return {_mm256_set_m128(e,a),_mm256_set_m128(f,b),_mm256_set_m128(g,c)};
}
FI void scatterSites(Site* x,const int* p,const Triple8& v){
    __m128 a=_mm256_castps256_ps128(v.x),b=_mm256_castps256_ps128(v.y),c=_mm256_castps256_ps128(v.z),d=_mm_setzero_ps();
    __m128 e=_mm256_extractf128_ps(v.x,1),f=_mm256_extractf128_ps(v.y,1),g=_mm256_extractf128_ps(v.z,1),h=_mm_setzero_ps();
    _MM_TRANSPOSE4_PS(a,b,c,d);_MM_TRANSPOSE4_PS(e,f,g,h);
    _mm_store_ps(x[p[0]].xyz,a);_mm_store_ps(x[p[1]].xyz,b);_mm_store_ps(x[p[2]].xyz,c);_mm_store_ps(x[p[3]].xyz,d);
    _mm_store_ps(x[p[4]].xyz,e);_mm_store_ps(x[p[5]].xyz,f);_mm_store_ps(x[p[6]].xyz,g);_mm_store_ps(x[p[7]].xyz,h);
}
FI Triple8 sub8(Triple8 a,Triple8 b){return{_mm256_sub_ps(a.x,b.x),_mm256_sub_ps(a.y,b.y),_mm256_sub_ps(a.z,b.z)};}
FI Triple8 add8(Triple8 a,Triple8 b){return{_mm256_add_ps(a.x,b.x),_mm256_add_ps(a.y,b.y),_mm256_add_ps(a.z,b.z)};}
FI Triple8 mul8(Triple8 a,__m256 f){return{_mm256_mul_ps(a.x,f),_mm256_mul_ps(a.y,f),_mm256_mul_ps(a.z,f)};}
struct alignas(32) Eight{
    int i[8],j[8];
    __m256 alpha,scale,w1,w2,L,lambda;
    explicit Eight(const Spring* p):L(_mm256_setzero_ps()),lambda(_mm256_setzero_ps()){
        for(int k=0;k<8;k++){i[k]=p[k].i;j[k]=p[k].j;}
#define PACK(name) name=_mm256_setr_ps(p[0].name,p[1].name,p[2].name,p[3].name,p[4].name,p[5].name,p[6].name,p[7].name)
        PACK(alpha);PACK(scale);PACK(w1);PACK(w2);
#undef PACK
    }
    void lengths(const V* base){
        alignas(32) float a[8];for(int k=0;k<8;k++)a[k]=length(base[j[k]]-base[i[k]]);
        L=_mm256_load_ps(a);
    }
    FI void solve8(Site* x){
        Triple8 a=gatherSites(x,i),b=gatherSites(x,j),d=sub8(b,a);
        __m256 r2=_mm256_add_ps(_mm256_add_ps(_mm256_mul_ps(d.x,d.x),_mm256_mul_ps(d.y,d.y)),_mm256_mul_ps(d.z,d.z));
        __m256 len=_mm256_sqrt_ps(_mm256_add_ps(r2,_mm256_set1_ps(1.e-18f)));
        __m256 step=_mm256_mul_ps(_mm256_sub_ps(_mm256_sub_ps(L,len),_mm256_mul_ps(alpha,lambda)),scale);
        lambda=_mm256_add_ps(lambda,step);
        Triple8 v=mul8(d,_mm256_div_ps(step,len));
        scatterSites(x,i,sub8(a,mul8(v,w1)));
        scatterSites(x,j,add8(b,mul8(v,w2)));
    }
};
struct Run{int b,e,r,s;};
struct Schedule{
    void rescale(float factor){
        for(auto& e:tail){
            e.alpha*=factor;e.scale=1.f/(e.alpha+e.w1+e.w2);
        }
        for(auto& b:blocks){
            b.alpha=_mm256_mul_ps(b.alpha,_mm256_set1_ps(factor));
            b.scale=_mm256_div_ps(_mm256_set1_ps(1.f),_mm256_add_ps(_mm256_add_ps(b.alpha,b.w1),b.w2));
        }
    }
    vector<Eight> blocks;
    vector<Spring> tail;
    vector<Run> groups;
    void prepare(int n,const vector<Spring>& input){
        // Build once. Keep the order along each simulated edge chain.
        // Pick the longest pending dependency chain first. When possible defer
        // a pack that reads the immediately preceding writes for one cycle.
        struct Node{int to[2]={-1,-1},incoming=0,kids=0,depth=1;};
        const int m=int(input.size());
        vector<int> last(n,-1),open,newly;
        vector<Node> graph(m);
        for(int k=0;k<m;k++){
           for(int v:{input[k].i,input[k].j}){
             if(last[v]>=0&&last[v]!=k){
                auto&from=graph[last[v]];
                from.to[from.kids++]=k;
                graph[k].incoming++;
             }
             last[v]=k;
           }
        }
        auto less=[&](int a,int b){
           if(graph[a].depth!=graph[b].depth)return graph[a].depth<graph[b].depth;
           return a>b;
        };
        for(int k=m-1;k>=0;k--){
           auto&u=graph[k];for(int j=0;j<u.kids;j++)u.depth=max(u.depth,graph[u.to[j]].depth+1);
           if(!u.incoming)open.push_back(k);
        }
        std::make_heap(open.begin(),open.end(),less);
        blocks.reserve(input.size()/8);
        vector<vector<Spring>> packed;
        while(!open.empty()||!newly.empty()){
           int slice[8];int cnt=0;
           auto pick=[&](){
              while(cnt<8&&!open.empty()){
                std::pop_heap(open.begin(),open.end(),less);
                slice[cnt++]=open.back();open.pop_back();
              }
           };
           pick();
           for(int k:newly){open.push_back(k);std::push_heap(open.begin(),open.end(),less);}
           newly.clear();
           pick();
           packed.emplace_back();auto&row=packed.back();row.reserve(cnt);
           for(int i=0;i<cnt;i++){
              int k=slice[i];auto&u=graph[k];row.push_back(input[k]);
              for(int j=0;j<u.kids;j++)if(--graph[u.to[j]].incoming==0)newly.push_back(u.to[j]);
           }
        }
        for(auto& round:packed){
            if(round.size()==8){
                int b=int(blocks.size());
                blocks.emplace_back(round.data());
                if(!groups.empty()&&groups.back().e>groups.back().b)groups.back().e=b+1;
                else groups.push_back({b,b+1,0,0});
            }else{
                int k=int(tail.size());
                tail.insert(tail.end(),round.begin(),round.end());
                groups.push_back({0,0,k,int(tail.size())});
            }
        }
    }
    void reset(const V* base,bool shapeChange){
        if(shapeChange){
            for(auto& p:blocks)p.lengths(base);
            for(auto& e:tail)e.L=length(base[e.j]-base[e.i]);
        }
        for(auto& p:blocks)p.lambda=_mm256_setzero_ps();
        for(auto& e:tail)e.lambda=0;
    }
    template<class F> void apply(Site* x,bool forward,F scalar){
        int count=int(groups.size());
        for(int i=0;i<count;i++){
            auto g=groups[forward?i:count-1-i];
            if(forward)for(int j=g.b;j<g.e;j++)blocks[j].solve8(x);
            else for(int j=g.e;j>g.b;)blocks[--j].solve8(x);
            for(int j=g.r;j<g.s;j++)scalar(tail[j]);
        }
    }
};
#undef FI
