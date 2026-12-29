// The fourth lane of a 12-byte vertex load lies in the next vertex.
// The writer owns the extra lane, and the allocated buffers have one sentinel
// vertex. Each complete result overwrites that lane before it can be consumed.
// The small control and surface buffers do not alias.
#if defined(CLOTH_BATCH) && !defined(__wasm__)
static __forceinline __m128 gatherSIMD(const V*x,const Sample&q){
    __m128 w=_mm_loadu_ps(q.w);
    __m128 a=_mm_mul_ps(_mm_loadu_ps(&x[q.i[0]].x),_mm_shuffle_ps(w,w,0));
    __m128 b=_mm_mul_ps(_mm_loadu_ps(&x[q.i[1]].x),_mm_shuffle_ps(w,w,85));
    __m128 c=_mm_mul_ps(_mm_loadu_ps(&x[q.i[2]].x),_mm_shuffle_ps(w,w,170));
    __m128 d=_mm_mul_ps(_mm_loadu_ps(&x[q.i[3]].x),_mm_shuffle_ps(w,w,255));
    return _mm_add_ps(_mm_add_ps(a,b),_mm_add_ps(c,d));
}
#elif defined(__wasm_simd128__) && !defined(FIT_SCALAR)
static inline v128_t gatherSIMD(const V*x,const Sample&q){
    auto a=wasm_f32x4_mul(wasm_v128_load(x+q.i[0]),wasm_v128_load32_splat(q.w));
    auto b=wasm_f32x4_mul(wasm_v128_load(x+q.i[1]),wasm_v128_load32_splat(q.w+1));
    auto c=wasm_f32x4_mul(wasm_v128_load(x+q.i[2]),wasm_v128_load32_splat(q.w+2));
    auto d=wasm_f32x4_mul(wasm_v128_load(x+q.i[3]),wasm_v128_load32_splat(q.w+3));
    return wasm_f32x4_add(wasm_f32x4_add(a,b),wasm_f32x4_add(c,d));
}
#endif
static inline void bindTransfer(V*dest,const V*ref,const V*d,const Sample*lift,int n,V*out){
    for(int i=0;i<n;i++){
#if defined(CLOTH_BATCH) && !defined(__wasm__)
        __m128 disp=gatherSIMD(d,lift[i]);
        _mm_storeu_ps(&dest[i].x,_mm_add_ps(_mm_loadu_ps(&ref[i].x),disp));
        if(out)_mm_storeu_ps(&out[i].x,disp);
#elif defined(__wasm_simd128__) && !defined(FIT_SCALAR)
        auto disp=gatherSIMD(d,lift[i]);
        wasm_v128_store(dest+i,wasm_f32x4_add(wasm_v128_load(ref+i),disp));
        if(out)wasm_v128_store(out+i,disp);
#else
        V diff=gather(d,lift[i]);
        dest[i]=ref[i]+diff;
        if(out)out[i]=diff;
#endif
    }
}
