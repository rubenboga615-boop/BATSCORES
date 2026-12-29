// Extra contacts for a solved guide. This is a conservative convex
// cross-section per height, not a general all-pairs collision solver.
struct Guard{
    Envelope cage;
    bool filled=false;
    float top=0;
    int set(const V*x,int n){
        filled=false;
        if(n==0)return 0;
        if(!x||n<0||n>500000)return -1;
        top=cage.bottom=x[0].z;
        for(int i=0;i<n;++i){
            if(!good(x[i]))return -2;
            top=hi(x[i].z,top);cage.bottom=lo(x[i].z,cage.bottom);
        }
        if(top-cage.bottom<1.e-5f)return -3;
        constexpr int H=Envelope::H;
        cage.step=(H-1)/(top-cage.bottom);
        for(auto& r:cage.bound)for(auto&d:r.d)d=-1.e6f;
        int padding=min(12,int(.013f*cage.step)+1);
        for(int i=0;i<n;i++){
            int h=int((x[i].z-cage.bottom)*cage.step);
            Envelope::include(cage.bound[min(H-1,max(h,0))],x[i]);
        }
        auto copy=cage;
        for(int h=0;h<H;h++)for(int k=max(0,h-padding);k<=min(H-1,h+padding);k++)
            for(int a=0;a<Envelope::N;a++)
                cage.bound[h].d[a]=hi(copy.bound[k].d[a],cage.bound[h].d[a]);
        filled=true;
        return 0;
    }
    static inline void separate(const Envelope&shell,V base,V&x,V&d,float margin){
        V normal;
        float dist=shell.separation(x,normal,margin);
        if(dist>=margin)return;
        x+=normal*(margin-dist+.00025f);
        d=x-base;
    }
};
