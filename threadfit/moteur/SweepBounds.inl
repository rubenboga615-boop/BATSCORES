// Reject only if an axis separates the entire sweep. Both sampled axis
// centres are convex combinations of endpoints. Every intermediate centre
// stays inside the four-endpoint box. Expand by the maximum radius plus
// clearance and a roundoff guard. Recompute for *each* capsule in order:
// a previous collision may already have moved the vertex.
struct SweepBounds {
    V low,high;
    SweepBounds()=default;
    SweepBounds(const Capsule& a,const Capsule& b,float pad){
        V p[4]={a.a,a.b,b.a,b.b};
        V u=p[0],v=u;
        for(int i=1;i<4;i++){
            u={min(u.x,p[i].x),min(u.y,p[i].y),min(u.z,p[i].z)};
            v={max(v.x,p[i].x),max(v.y,p[i].y),max(v.z,p[i].z)};
        }
        float r=max(max(a.ra,b.ra),max(a.rb,b.rb))+pad;
        float guard=(1.f+r+fabsf(u.x)+fabsf(u.y)+fabsf(u.z)+
                     fabsf(v.x)+fabsf(v.y)+fabsf(v.z))*0.00001f;
        V margin={r+guard,r+guard,r+guard};
        low=u-margin;high=v+margin;
    }
    inline bool possible(V x,V y)const{
        return !((x.z>high.z&&y.z>high.z)||(x.z<low.z&&y.z<low.z)||
                 (x.y>high.y&&y.y>high.y)||(x.y<low.y&&y.y<low.y)||
                 (x.x>high.x&&y.x>high.x)||(x.x<low.x&&y.x<low.x));
    }
};
static inline void denseSweep(V* curr,const V* last,int n,Capsule a,Capsule b,float pad,float& hits){
    SweepBounds box(a,b,pad);
    int i=0;
#if defined(CLOTH_BATCH) && !defined(__wasm__)
    const V l=box.low,h=box.high;
    // Three contiguous 8-float registers cover eight packed XYZ vertices.
    const __m256 lower[3]={_mm256_setr_ps(l.x,l.y,l.z,l.x,l.y,l.z,l.x,l.y),
        _mm256_setr_ps(l.z,l.x,l.y,l.z,l.x,l.y,l.z,l.x),_mm256_setr_ps(l.y,l.z,l.x,l.y,l.z,l.x,l.y,l.z)};
    const __m256 upper[3]={_mm256_setr_ps(h.x,h.y,h.z,h.x,h.y,h.z,h.x,h.y),
        _mm256_setr_ps(h.z,h.x,h.y,h.z,h.x,h.y,h.z,h.x),_mm256_setr_ps(h.y,h.z,h.x,h.y,h.z,h.x,h.y,h.z)};
    for(;i+8<=n;i+=8){
        unsigned outside=0;
        for(int j=0;j<3;j++){
            __m256 x=_mm256_loadu_ps(&curr[i].x+8*j),y=_mm256_loadu_ps(&last[i].x+8*j);
            __m256 over=_mm256_cmp_ps(_mm256_min_ps(x,y),upper[j],_CMP_GT_OQ);
            __m256 under=_mm256_cmp_ps(_mm256_max_ps(x,y),lower[j],_CMP_LT_OQ);
            outside|=unsigned(_mm256_movemask_ps(_mm256_or_ps(over,under)))<<(j*8);
        }
        unsigned live=~(outside|(outside>>1)|(outside>>2))&0x249249u;
        while(live){
            unsigned k=unsigned(i)+_tzcnt_u32(live)/3;
            if(collide(curr[k],last[k],a,b,pad,.24f))hits++;
            live&=live-1;
        }
    }
#endif
    for(;i<n;i++)if(box.possible(curr[i],last[i])&&collide(curr[i],last[i],a,b,pad,.24f))hits++;
}
