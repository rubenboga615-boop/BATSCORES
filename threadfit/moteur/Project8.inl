// Project eight independent moving points after each constraint pass. Prepare
// once per substep. Keep the scalar order for dot products and the friction cap.
struct Project8{
    int i[8];
    Triple8 base,normal,last;
    __m256 gap,mu,radius,minimumZ;
    inline static Triple8 pack(V*p){
        return {_mm256_setr_ps(p[0].x,p[1].x,p[2].x,p[3].x,p[4].x,p[5].x,p[6].x,p[7].x),
            _mm256_setr_ps(p[0].y,p[1].y,p[2].y,p[3].y,p[4].y,p[5].y,p[6].y,p[7].y),
            _mm256_setr_ps(p[0].z,p[1].z,p[2].z,p[3].z,p[4].z,p[5].z,p[6].z,p[7].z)};
    }
    void prepare(const V*ref,const State*states,const Plane*plane,const Params*material){
        V a[8],b[8],c[8];alignas(32) float g[8],m[8],r[8];
        for(int j=0;j<8;j++){
            int k=i[j];a[j]=ref[k];b[j]=plane[k].normal;c[j]=states[k].prev;
            g[j]=plane[k].gap;m[j]=material[k].mu;r[j]=material[k].radius;
        }
        base=pack(a);normal=pack(b);last=pack(c);
        gap=_mm256_load_ps(g);mu=_mm256_load_ps(m);radius=_mm256_load_ps(r);
        minimumZ=_mm256_sub_ps(_mm256_set1_ps(.008f),base.z);
    }
    static inline __m256 inner(Triple8 a,Triple8 b){
        auto xy=_mm256_add_ps(_mm256_mul_ps(a.x,b.x),_mm256_mul_ps(a.y,b.y));
        return _mm256_add_ps(xy,_mm256_mul_ps(a.z,b.z));
    }
    static inline Triple8 choose(Triple8 a,Triple8 b,__m256 mask){
        return {_mm256_blendv_ps(a.x,b.x,mask),_mm256_blendv_ps(a.y,b.y,mask),_mm256_blendv_ps(a.z,b.z,mask)};
    }
    static inline Triple8 limit(Triple8 v,__m256 r){
        __m256 s=inner(v,v);
        __m256 mask=_mm256_cmp_ps(s,_mm256_mul_ps(r,r),_CMP_GT_OQ);
        if(_mm256_movemask_ps(mask)==0)return v;
        auto safe=_mm256_blendv_ps(_mm256_set1_ps(1.f),s,mask);
        return choose(v,mul8(v,_mm256_div_ps(r,_mm256_sqrt_ps(safe))),mask);
    }
    inline void apply(Site*x)const{
        Triple8 d=sub8(gatherSites(x,i),base);
        auto h=_mm256_add_ps(inner(d,normal),gap),zero=_mm256_setzero_ps();
        auto contact=_mm256_cmp_ps(h,zero,_CMP_LT_OQ);
        if(_mm256_movemask_ps(contact)){
            auto w=sub8(d,mul8(normal,h)),slip=sub8(w,last);
            slip=sub8(slip,mul8(normal,inner(slip,normal)));
            auto r=_mm256_mul_ps(_mm256_mul_ps(_mm256_sub_ps(zero,h),mu),_mm256_set1_ps(.35f));
            d=choose(d,sub8(w,limit(slip,r)),contact);
        }
        d=limit(d,radius);
        d.z=_mm256_max_ps(d.z,minimumZ);
        scatterSites(x,i,add8(base,d));
    }
};