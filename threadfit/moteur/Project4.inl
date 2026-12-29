// Four constraint projections, preserving the scalar order of operations.
static inline v128_t inner4(Cols a,Cols b){
    return wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(a.x,b.x),wasm_f32x4_mul(a.y,b.y)),wasm_f32x4_mul(a.z,b.z));
}
static inline Cols select4(Cols a,Cols b,v128_t mask){
    return {wasm_v128_bitselect(b.x,a.x,mask),wasm_v128_bitselect(b.y,a.y,mask),wasm_v128_bitselect(b.z,a.z,mask)};
}
static inline Cols limit4(Cols d,v128_t radius){
    auto l2=inner4(d,d);
    auto mask=wasm_f32x4_gt(l2,wasm_f32x4_mul(radius,radius));
    if(!wasm_v128_any_true(mask))return d;
    auto safe=wasm_v128_bitselect(l2,wasm_f32x4_splat(1),mask);
    return select4(d,d*wasm_f32x4_div(radius,wasm_f32x4_sqrt(safe)),mask);
}
struct Project4 {
    int i[4];
    Cols base,normal,last;
    v128_t gap,mu,radius,minimumZ;
    void prepare(const V*ref,const State*states,const Plane*planes,const Params*material){
#define FIT_GATHER4(source,field) wasm_f32x4_make(source[i[0]].field,source[i[1]].field,source[i[2]].field,source[i[3]].field)
        base={FIT_GATHER4(ref,x),FIT_GATHER4(ref,y),FIT_GATHER4(ref,z)};
        last={FIT_GATHER4(states,prev.x),FIT_GATHER4(states,prev.y),FIT_GATHER4(states,prev.z)};
        normal={FIT_GATHER4(planes,normal.x),FIT_GATHER4(planes,normal.y),FIT_GATHER4(planes,normal.z)};
        gap=FIT_GATHER4(planes,gap);
        mu=FIT_GATHER4(material,mu);radius=FIT_GATHER4(material,radius);
        minimumZ=wasm_f32x4_sub(wasm_f32x4_splat(.008f),base.z);
#undef FIT_GATHER4
    }
    inline void apply(Site*x)const{
        auto d=gather4(x,i)-base;
        auto h=wasm_f32x4_add(inner4(d,normal),gap);
        auto mask=wasm_f32x4_lt(h,wasm_f32x4_splat(0));
        if(wasm_v128_any_true(mask)){
            auto w=d-normal*h,slip=w-last;
            slip=slip-normal*inner4(slip,normal);
            auto radiusHere=wasm_f32x4_mul(wasm_f32x4_mul(wasm_f32x4_neg(h),mu),wasm_f32x4_splat(.35f));
            d=select4(d,w-limit4(slip,radiusHere),mask);
        }
        d=limit4(d,radius);d.z=wasm_f32x4_pmax(d.z,minimumZ);
        scatter4(x,i,base+d);
    }
};