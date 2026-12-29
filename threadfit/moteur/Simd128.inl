// Browser SIMD path. Same steps and constraints, no position quantization.
// Only constraints with no shared endpoints can occupy the same batch.
#include <wasm_simd128.h>
struct alignas(16) Site{
    V v;float pad;
    operator V()const{return v;}
    Site& operator=(V a){v=a;return *this;}
    Site& operator+=(V a){v+=a;return *this;}
    Site& operator-=(V a){v-=a;return *this;}
};
struct Cols{v128_t x,y,z;};
#define FIT_SH(a,b,i,j,k,l) wasm_i32x4_shuffle(a,b,i,j,k,l)
inline Cols gather4(Site*x,const int*i){
    auto a=wasm_v128_load(x+i[0]),b=wasm_v128_load(x+i[1]),c=wasm_v128_load(x+i[2]),d=wasm_v128_load(x+i[3]);
    auto ab=FIT_SH(a,b,0,1,4,5),cd=FIT_SH(c,d,0,1,4,5);
    auto za=FIT_SH(a,b,2,6,2,6),zb=FIT_SH(c,d,2,6,2,6);
    return {FIT_SH(ab,cd,0,2,4,6),FIT_SH(ab,cd,1,3,5,7),FIT_SH(za,zb,0,1,4,5)};
}
inline void scatter4(Site*x,const int*i,Cols v){
    auto a=FIT_SH(v.x,v.y,0,4,1,5),b=FIT_SH(v.x,v.y,2,6,3,7);
    wasm_v128_store(x+i[0],FIT_SH(a,v.z,0,1,4,4));wasm_v128_store(x+i[1],FIT_SH(a,v.z,2,3,5,5));
    wasm_v128_store(x+i[2],FIT_SH(b,v.z,0,1,6,6));wasm_v128_store(x+i[3],FIT_SH(b,v.z,2,3,7,7));
}
#undef FIT_SH
static inline Cols operator+(Cols a,Cols b){return {wasm_f32x4_add(a.x,b.x),wasm_f32x4_add(a.y,b.y),wasm_f32x4_add(a.z,b.z)};}
static inline Cols operator-(Cols a,Cols b){return {wasm_f32x4_sub(a.x,b.x),wasm_f32x4_sub(a.y,b.y),wasm_f32x4_sub(a.z,b.z)};}
static inline Cols operator*(Cols a,v128_t w){return {wasm_f32x4_mul(a.x,w),wasm_f32x4_mul(a.y,w),wasm_f32x4_mul(a.z,w)};}
struct Quad{
    int i[4],j[4];
    v128_t alpha,scale,a,b,L,lambda;
    void load(const Spring* p){
        for(int k=0;k<4;k++){i[k]=p[k].i;j[k]=p[k].j;}
#define FIT_PACK4(name) wasm_f32x4_make(p[0].name,p[1].name,p[2].name,p[3].name)
        alpha=FIT_PACK4(alpha);scale=FIT_PACK4(scale);a=FIT_PACK4(w1);b=FIT_PACK4(w2);
#undef FIT_PACK4
    }
    inline void apply(Site*x){
        Cols u=gather4(x,i),v=gather4(x,j),d=v-u;
        auto sq=wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(d.x,d.x),wasm_f32x4_mul(d.y,d.y)),wasm_f32x4_mul(d.z,d.z));
        auto len=wasm_f32x4_sqrt(wasm_f32x4_add(sq,wasm_f32x4_splat(1.e-18f)));
        auto step=wasm_f32x4_mul(wasm_f32x4_sub(wasm_f32x4_sub(L,len),wasm_f32x4_mul(alpha,lambda)),scale);
        lambda=wasm_f32x4_add(lambda,step);
        Cols move=d*wasm_f32x4_div(step,len);
        scatter4(x,i,u-move*a);scatter4(x,j,v+move*b);
    }
};
struct Run128{int start,end,left,right;};
struct Schedule{
    vector<Quad> blocks;vector<Spring> tail;vector<Run128> groups;
    void prepare(int n,const vector<Spring>&in){
        int h=0,m=(int)in.size();
        vector<int>depth(n),layer(m),qty(m+1);
        for(int k=0;k<m;k++){
            auto e=in[k];int d=max(depth[e.i],depth[e.j]);depth[e.i]=depth[e.j]=d+1;
            layer[k]=d;qty[d+1]++;h=max(h,d+1);
        }
        for(int j=0;j<h;j++)qty[j+1]+=qty[j];
        auto ptr=qty;vector<Spring>ord(m);
        for(int k=0;k<m;k++)ord[ptr[layer[k]]++]=in[k];
        blocks.reserve(m/4);tail.reserve(3*h);
        for(int k=0;k<h;k++){
            int j=qty[k],end=qty[k+1];
            int a=int(blocks.size()),b=int(tail.size());
            for(;j+4<=end;j+=4){Quad q={};q.load(ord.data()+j);blocks.push_back(q);}
            for(;j<end;j++)tail.push_back(ord[j]);
            groups.push_back({a,int(blocks.size()),b,int(tail.size())});
        }
    }
    void reset(const V*base,bool changed){
        if(changed){
            for(auto&q:blocks){
                float t[4];for(int j=0;j<4;j++)t[j]=length(base[q.i[j]]-base[q.j[j]]);
                q.L=wasm_v128_load(t);
            }
            for(auto&e:tail)e.L=length(base[e.i]-base[e.j]);
        }
        for(auto&q:blocks)q.lambda=wasm_f32x4_splat(0);
        for(auto&e:tail)e.lambda=0;
    }
    template<class F>void apply(Site*x,bool forward,F scalar){
        int n=int(groups.size());
        for(int i=0;i<n;i++){
            auto g=groups[forward?i:n-1-i];
            for(int j=g.start;j<g.end;j++)blocks[j].apply(x);
            for(int j=g.left;j<g.right;j++)scalar(tail[j]);
        }
    }
};