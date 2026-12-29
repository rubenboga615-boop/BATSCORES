#pragma once
// Moving cross sections of an underlying folded tube. The inner cloth drives its
// own support surface. A projection uses the current height and the most exposed
// separating plane, so a ribbon can slide across from one fold to the next.
#if defined(__wasm_simd128__)
#include <wasm_simd128.h>
#endif
struct Envelope{
    static constexpr int N=16,H=80;
    struct Row { float d[N]; };
    Row bound[H];
    float bottom=0,step=.01f;
    static inline V plane(int i){
        constexpr float c=.92387953251f,s=.38268343237f,d=.70710678119f;
        static constexpr V axes[N]={{1,0,0},{c,s,0},{d,d,0},{s,c,0},{0,1,0},{-s,c,0},{-d,d,0},{-c,s,0},
          {-1,0,0},{-c,-s,0},{-d,-d,0},{-s,-c,0},{0,-1,0},{s,-c,0},{d,-d,0},{c,-s,0}};
        return axes[i];
    }
    // Pack separating axes by angular order. Exact arithmetic is retained on
    // SSE/AVX and wasm SIMD, including the interpolation at the same height.
    static constexpr float c0=.92387953251f,s0=.38268343237f,d0=.70710678119f;
    alignas(32) static constexpr float u[N]={1,c0,d0,s0,0,-s0,-d0,-c0,-1,-c0,-d0,-s0,0,s0,d0,c0};
    alignas(32) static constexpr float v[N]={0,s0,d0,c0,1,c0,d0,s0,0,-s0,-d0,-c0,-1,-c0,-d0,-s0};
    static inline void include(Row&row,V p){
#if defined(CLOTH_BATCH) && !defined(__wasm__)
        __m256 x=_mm256_set1_ps(p.x),y=_mm256_set1_ps(p.y);
        for(int j=0;j<N;j+=8){
            __m256 z=_mm256_add_ps(_mm256_mul_ps(_mm256_load_ps(u+j),x),_mm256_mul_ps(_mm256_load_ps(v+j),y));
            _mm256_storeu_ps(row.d+j,_mm256_max_ps(_mm256_loadu_ps(row.d+j),z));
        }
#elif defined(__wasm_simd128__)
        v128_t x=wasm_f32x4_splat(p.x),y=wasm_f32x4_splat(p.y);
        for(int j=0;j<N;j+=4){
            auto z=wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(u+j),x),wasm_f32x4_mul(wasm_v128_load(v+j),y));
            wasm_v128_store(row.d+j,wasm_f32x4_pmax(wasm_v128_load(row.d+j),z));
        }
#else
        for(int k=0;k<N;k++)row.d[k]=hi(row.d[k],dot(plane(k),p));
#endif
    }
    void build(const V*pts,const ReturnBand&g){
        int n=g.period*g.folds;
        pts+=g.first;
        float top=pts[0].z;
        bottom=pts[n*(g.rows-1)].z;
        for(int i=0;i<n;i++){
            top=hi(top,pts[i].z);
            bottom=lo(bottom,pts[i+(g.rows-1)*n].z);
        }
        step=(H-1.f)/hi(.01f,top-bottom);
        for(auto&r:bound)for(float&v:r.d)v=-1.e6f;
        for(int i=0;i<n;i++){
            int a=0;
            V q=pts[i+(g.rows-1)*n];
            for(int j=g.rows-2;j>=-1;j--){
                V u=j<0?q:pts[i+n*j];
                int last=j<0?H:min(H,int((u.z-bottom)*step)+1);
                if(a>=last)continue;
                V v=(u-q)*(1.f/hi(.000001f,u.z-q.z));
                if(j<0)v={};
                for(;a<last;a++){
                    V x=q+v*hi(0.f,bottom+a/step-q.z);
                    include(bound[a],x);
                }
                q=u;
            }
        }
    }
    float separation(V p,V&out,float skip=1.e9f)const{
        float z=clamp((p.z-bottom)*step,.0f,H-1.001f);
        int i=int(z);float f=z-i;
        int axis=0; float d=-1.e6f;
        const Row&lo=bound[i];const Row&hi=bound[i+1];
#if defined(CLOTH_BATCH) && !defined(__wasm__)
        alignas(32) float distances[N];
        __m256 x=_mm256_set1_ps(p.x),y=_mm256_set1_ps(p.y),z0=_mm256_set1_ps(f),cut=_mm256_set1_ps(skip);
        __m256 q=_mm256_setzero_ps();
        for(int j=0;j<N;j+=8){
            __m256 val=_mm256_add_ps(_mm256_mul_ps(_mm256_load_ps(u+j),x),_mm256_mul_ps(_mm256_load_ps(v+j),y));
            __m256 a=_mm256_loadu_ps(lo.d+j),b=_mm256_loadu_ps(hi.d+j);
            __m256 t=_mm256_sub_ps(val,_mm256_add_ps(a,_mm256_mul_ps(_mm256_sub_ps(b,a),z0)));
            _mm256_store_ps(distances+j,t);
            q=_mm256_or_ps(q,_mm256_cmp_ps(t,cut,_CMP_GE_OQ));
        }
        if(_mm256_movemask_ps(q))return skip;
#elif defined(__wasm_simd128__)
        alignas(16) float distances[N];
        v128_t x=wasm_f32x4_splat(p.x),y=wasm_f32x4_splat(p.y),weight=wasm_f32x4_splat(f),cut=wasm_f32x4_splat(skip);
        v128_t q=wasm_i32x4_splat(0);
        for(int j=0;j<N;j+=4){
            auto val=wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(u+j),x),wasm_f32x4_mul(wasm_v128_load(v+j),y));
            auto a=wasm_v128_load(lo.d+j),b=wasm_v128_load(hi.d+j);
            auto w=wasm_f32x4_sub(val,wasm_f32x4_add(a,wasm_f32x4_mul(wasm_f32x4_sub(b,a),weight)));
            wasm_v128_store(distances+j,w);
            q=wasm_v128_or(q,wasm_f32x4_ge(w,cut));
        }
        if(wasm_v128_any_true(q))return skip;
#endif
#if !defined(CLOTH_BATCH) && !defined(__wasm_simd128__)
        float distances[N];
#endif
        for(int k=0;k<N;k++){
#if defined(CLOTH_BATCH)||defined(__wasm_simd128__)
            float w=distances[k];
#else
            float w=distances[k]=dot(plane(k),p)-(lo.d[k]+(hi.d[k]-lo.d[k])*f);
#endif
            if(w>d){d=w;axis=k;}
        }
        out=plane(axis);
        // An exact maximum has a discontinuous normal at a polygon corner.
        // Blend the neighbouring supports inside the active contact band.
        // Preserve the required component along the actual separating plane.
        if(skip<1.f&&d<skip){
            float window=min(0.018f,.005f+0.42f*(skip-d));
            V sum={};
            const float inv=1.f/window;
            for(int j=0;j<N;j++){
                float q=1.f-(d-distances[j])*inv;
                if(q>0.f)sum+=plane(j)*(q*q);
            }
            float c=dot(out,sum);
            if(c>.5f)out=sum*(1.f/c);
        }
        return d;
    }
};