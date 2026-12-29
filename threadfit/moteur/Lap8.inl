// One row of up to 7 edge samples. The reaction is the largest positive
// contact requirement over the opposing leaf. Duplicating the last lane
// does not change the maximum. Fine tests retain the scalar operation order.
#if defined(CLOTH_BATCH) && !defined(__wasm__)
struct Lap8 {
    static inline __m256 along(Triple8 d,V a){
        auto x=_mm256_mul_ps(d.x,_mm256_set1_ps(a.x));
        auto y=_mm256_mul_ps(d.y,_mm256_set1_ps(a.y));
        auto z=_mm256_mul_ps(d.z,_mm256_set1_ps(a.z));
        return _mm256_add_ps(_mm256_add_ps(x,y),z);
    }
    static inline __m256 fade(__m256 u,float rr,float scale){
        auto t=_mm256_mul_ps(_mm256_sub_ps(_mm256_set1_ps(rr),_mm256_mul_ps(u,u)),_mm256_set1_ps(scale));
        t=_mm256_min_ps(_mm256_set1_ps(1.f),_mm256_max_ps(_mm256_setzero_ps(),t));
        return _mm256_mul_ps(_mm256_mul_ps(t,t),_mm256_sub_ps(_mm256_set1_ps(3.f),_mm256_mul_ps(_mm256_set1_ps(2.f),t)));
    }
    static inline float reaction(const V*x,const Strip&s,int r,int k,V t,V up,V n,float gap){
        alignas(32) float a[8],b[8],c[8],m[8];
        for(int j=0;j<8;j++){
            V p=x[s.front[r*s.cols+min(j,k-1)]];
            a[j]=p.x;b[j]=p.y;c[j]=p.z;
        }
        Triple8 f{_mm256_load_ps(a),_mm256_load_ps(b),_mm256_load_ps(c)};
        auto excess=_mm256_setzero_ps();
        for(int i=max(0,r-5);i<=min(s.rows-1,r+5);i++)for(int j=0;j<k;j++){
            auto u=x[s.back[i*s.cols+j]];
            Triple8 d=sub8(f,{_mm256_set1_ps(u.x),_mm256_set1_ps(u.y),_mm256_set1_ps(u.z)});
            auto need=_mm256_sub_ps(_mm256_set1_ps(gap),along(d,n));
            if(!_mm256_movemask_ps(_mm256_cmp_ps(need,excess,_CMP_GT_OQ)))continue;
            auto w=_mm256_mul_ps(fade(along(d,t),.013f*.013f,7440.f),fade(along(d,up),.012f*.012f,8100.f));
            auto force=_mm256_mul_ps(_mm256_min_ps(_mm256_set1_ps(.019f),need),w);
            excess=_mm256_max_ps(excess,force);
        }
        _mm256_store_ps(m,excess);
        float result=m[0];for(int j=1;j<k;j++)result=hi(result,m[j]);
        return result;
    }
};
#endif
#if defined(CLOTH_BATCH) && defined(__wasm__)
struct Lap8 {
    static inline v128_t along(Cols d,V a){
        return wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(d.x,wasm_f32x4_splat(a.x)),wasm_f32x4_mul(d.y,wasm_f32x4_splat(a.y))),
                              wasm_f32x4_mul(d.z,wasm_f32x4_splat(a.z)));
    }
    static inline v128_t fade(v128_t v,float rr,float scale){
        auto a=wasm_f32x4_mul(wasm_f32x4_sub(wasm_f32x4_splat(rr),wasm_f32x4_mul(v,v)),wasm_f32x4_splat(scale));
        a=wasm_f32x4_pmin(wasm_f32x4_splat(1),wasm_f32x4_pmax(wasm_f32x4_splat(0),a));
        return wasm_f32x4_mul(wasm_f32x4_mul(a,a),wasm_f32x4_sub(wasm_f32x4_splat(3),wasm_f32x4_mul(wasm_f32x4_splat(2),a)));
    }
    static inline float reaction(const V*x,const Strip&s,int r,int k,V t,V up,V n,float gap){
        float a[8],b[8],c[8],m[4];
        for(int j=0;j<8;j++){
            V p=x[s.front[r*s.cols+min(j,k-1)]];
            a[j]=p.x;b[j]=p.y;c[j]=p.z;
        }
        auto result=wasm_f32x4_splat(0);
        for(int start=0;start<k;start+=4){
            Cols f{wasm_v128_load(a+start),wasm_v128_load(b+start),wasm_v128_load(c+start)};
            auto excess=wasm_f32x4_splat(0);
            for(int i=max(0,r-5);i<=min(s.rows-1,r+5);i++)for(int j=0;j<k;j++){
                auto u=x[s.back[i*s.cols+j]];
                Cols d=f-Cols{wasm_f32x4_splat(u.x),wasm_f32x4_splat(u.y),wasm_f32x4_splat(u.z)};
                auto need=wasm_f32x4_sub(wasm_f32x4_splat(gap),along(d,n));
                if(!wasm_v128_any_true(wasm_f32x4_gt(need,excess)))continue;
                auto w=wasm_f32x4_mul(fade(along(d,t),.013f*.013f,7440.f),fade(along(d,up),.012f*.012f,8100.f));
                auto force=wasm_f32x4_mul(wasm_f32x4_pmin(wasm_f32x4_splat(.019f),need),w);
                excess=wasm_f32x4_pmax(excess,force);
            }
            result=wasm_f32x4_pmax(result,excess);
        }
        wasm_v128_store(m,result);
        return hi(hi(m[0],m[1]),hi(m[2],m[3]));
    }
};
#endif