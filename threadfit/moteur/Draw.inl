#if defined(CLOTH_BATCH) && !defined(__wasm__)
static void accumulateNormals(const V*x,V*w,const int*t,int n,int indexCount){
    // Transpose the components of each cross product into one
    // vector, without changing triangle order or normal weighting.
    // Recycle a bounded tile buffer across all outfits on this lane.
    static thread_local vector<Site> accum;
    if(accum.size()<size_t(n))accum.resize(n);
    Site* sums=accum.data();
    memset(sums,0,sizeof(Site)*n);
    for(int j=0;j<indexCount;j+=3){
        int a=t[j],b=t[j+1],c=t[j+2];
        __m128 o=_mm_loadu_ps(&x[a].x);
        __m128 u=_mm_sub_ps(_mm_loadu_ps(&x[b].x),o);
        __m128 v=_mm_sub_ps(_mm_loadu_ps(&x[c].x),o);
        __m128 z=_mm_sub_ps(_mm_mul_ps(_mm_permute_ps(u,0xc9),_mm_permute_ps(v,0xd2)),
                            _mm_mul_ps(_mm_permute_ps(u,0xd2),_mm_permute_ps(v,0xc9)));
        _mm_store_ps(sums[a].xyz,_mm_add_ps(_mm_load_ps(sums[a].xyz),z));
        _mm_store_ps(sums[b].xyz,_mm_add_ps(_mm_load_ps(sums[b].xyz),z));
        _mm_store_ps(sums[c].xyz,_mm_add_ps(_mm_load_ps(sums[c].xyz),z));
    }
    int j=0;
    for(;j+8<=n;j+=8){
        int ids[8]={j,j+1,j+2,j+3,j+4,j+5,j+6,j+7};
        Triple8 a=gatherSites(sums,ids);
        __m256 s=_mm256_add_ps(_mm256_mul_ps(a.x,a.x),_mm256_mul_ps(a.y,a.y));
        s=_mm256_add_ps(_mm256_add_ps(s,_mm256_mul_ps(a.z,a.z)),_mm256_set1_ps(1.e-25f));
        __m256 inv=_mm256_div_ps(_mm256_set1_ps(1.f),_mm256_sqrt_ps(s));
        scatterSites(sums,ids,mul8(a,inv));
        for(int k=0;k<8;k++)w[j+k]=V(sums[j+k]);
    }
    for(;j<n;j++)w[j]=unit(sums[j]);
}
#endif
// Small optional render adapter. All reference data are copied on open.
// The game can ignore it and read fit_xyz directly for a custom renderer.
struct ReducedPatch{
    SharedBlock<int> map,tri;
    vector<V> p,norm;
    int count=0,indices=0;
    bool init(const int* pick,int n,const int* t,int m,int size){
        if(!pick||!t||n<3||n>size||m<3||m%3||m>12000000)return false;
        for(int i=0;i<n;i++)if(pick[i]<0||pick[i]>=size)return false;
        for(int i=0;i<m;i++)if(t[i]<0||t[i]>=n)return false;
        map.copy(pick,n);tri.copy(t,m);p.resize(n+1);norm.resize(n);indices=m;count=n;return true;
    }
    void update(const V* src,bool yup){
        if(!count)return;
        const int* k=map.data();const int*t=tri.data();
        V* x=p.data();V*w=norm.data();
        for(int j=0;j<count;j++){
            V v=src[k[j]];x[j]=yup?V{v.x,v.z,v.y}:v;
        }
#if defined(FAST_TIER) && defined(CLOTH_BATCH) && !defined(__wasm__)
        // One guard vertex for the last 4-float load. The output remains count x 3.
        accumulateNormals(x,w,t,count,indices);
#else
        memset(w,0,sizeof(V)*count);
        for(int j=0;j<indices;j+=3){
            int a=t[j],b=t[j+1],c=t[j+2];
            V z=cross(x[b]-x[a],x[c]-x[a]);w[a]+=z;w[b]+=z;w[c]+=z;
        }
        for(int j=0;j<count;j++)w[j]=unit(w[j]);
#endif
    }
};
struct Patch {
    ReducedPatch lod[2];
    int group=-1,part=-1,n=0,uvSplit=0,indexCount=0;
    const int*split=nullptr,*tri=nullptr;
    const unsigned char*rgba=nullptr;
    const float*uv=nullptr;
    const V*fixed=nullptr;
    SharedBlock<int> smoothTri;
    vector<V> p,norm;
    bool init(Reader&r,Garment*g){
        auto v=r.take<int>(5);if(!v)return false;
        group=v[0];part=v[1];n=v[2];uvSplit=v[3];indexCount=v[4];
        if(group<0||group>31||part< -1||part>=g->count||n<1||n>1400000||uvSplit<0||uvSplit>2*n||
            indexCount<3||indexCount>12000000||indexCount%3)return false;
        if(part<0){fixed=r.take<V>(n);if(!fixed)return false;}
        else if(fit_count(g,part)!=n)return false;
        tri=r.take<int>(indexCount);split=r.take<int>(uvSplit);
        rgba=r.take<unsigned char>(4*(n+uvSplit));uv=r.take<float>(2*(n+uvSplit));
        if(!tri||!split||!rgba||!uv)return false;
        for(int j=0;j<uvSplit;j++)if(split[j]<0||split[j]>=n)return false;
        vector<int> indices(indexCount);
        for(int j=0;j<indexCount;j++){
            int i=tri[j];if(i<0||i>=n+uvSplit)return false;
            indices[j]=i<n?i:split[i-n];
        }
        smoothTri.copy(indices.data(),indexCount);
        p.resize(n+uvSplit+1);norm.resize(n+uvSplit);
        return true;
    }
    void bake(const V*src,bool yup){
        auto*x=p.data(),*w=norm.data();const int*t=smoothTri.data();
        if(yup)for(int j=0;j<n;j++)x[j]={src[j].x,src[j].z,src[j].y};
        else memcpy(x,src,n*sizeof(V));
#if defined(CLOTH_BATCH) && !defined(__wasm__)
        if(part>=0){
            accumulateNormals(x,w,t,n,indexCount);
        }else
#endif
        {
        memset(w,0,n*sizeof(V));
        for(int j=0;j<indexCount;j+=3){
            int a=t[j],b=t[j+1],c=t[j+2];
            V z=cross(x[b]-x[a],x[c]-x[a]);
            w[a]+=z;w[b]+=z;w[c]+=z;
        }
        for(int i=0;i<n;i++)w[i]=unit(w[i]);
        }
        for(int i=0;i<uvSplit;i++){int v=split[i];x[n+i]=x[v];w[n+i]=w[v];}
    }
};
struct Draw{
    int outputs=1;
    uint32_t layers=~uint32_t(0);
    SharedBlock<char>raw;int count=0;Patch patches[32];
    bool yup=false;
    bool init(Garment*g,const char*bytes,int n,bool unity){
        if(!g||!bytes||n<12||n>268435456)return false;
        raw.copy(bytes,n);
        Reader r{raw.data(),size_t(n)};
        auto v=r.take<int>(3);if(!v||v[0]!=0x3148534d||v[1]<1||v[1]>32||v[2]!=n)return false;
        count=v[1];yup=unity;
        for(int i=0;i<count;i++){
            auto&s=patches[i];if(!s.init(r,g))return false;
            s.bake(s.fixed?s.fixed:fit_xyz(g,s.part),yup);
        }
        return r.n==0;
    }
};
API(fit_draw_open) Draw*fit_draw_open(Garment*g,const char*data,int n,int unity){
    Draw*d=nullptr;
#ifndef __wasm__
    try{
#endif
        d=new Draw;
        if(!d->init(g,data,n,unity!=0)){delete d;return nullptr;}return d;
#ifndef __wasm__
    }catch(...){delete d;return nullptr;}
#endif
}
API(fit_reference_topology) int fit_reference_topology(Garment*g,Draw*d){
    if(!g||!d)return -1;
    for(int j=0;j<d->count;j++){
        auto&q=d->patches[j];
        if(q.fixed)continue;
        auto*p=choose(g,q.part);
        if(!p||p->h.m+p->h.extras!=q.n)return -2;
        p->metric.init(q.smoothTri.data(),q.indexCount,p->h.m);
    }
    return 0;
}
API(fit_draw_close)void fit_draw_close(Draw*d){delete d;}
API(fit_draw_count)int fit_draw_count(Draw*d){return d?d->count:0;}
API(fit_draw_layers)int fit_draw_layers(Draw*d,uint32_t mask){
    if(!d)return -1;
    d->layers=mask;return 0;
}
API(fit_lod_mesh)int fit_lod_mesh(Draw*d,int i,int level,const int* pick,int n,const int* t,int m){
    if(!d||i<0||i>=d->count||level<1||level>2)return -1;
    Patch&v=d->patches[i];auto&b=v.lod[level-1];
    if(b.count||v.fixed||!b.init(pick,n,t,m,v.n))return -2;
    return 0;
}
API(fit_lod_read)const V*fit_lod_read(Draw*d,int i,int level,int normal){
    if(!d||i<0||i>=d->count||level<1||level>2)return nullptr;
    auto&b=d->patches[i].lod[level-1];
    return normal?b.norm.data():b.p.data();
}
API(fit_draw_outputs)int fit_draw_outputs(Draw*d,int mask){
    if(!d||mask<0||mask>7)return -1;
    d->outputs=mask;return 0;
}
// Back-propagate the active vertex set through trims, support samples
// and inter-layer walls. Level one also supplies both meshes for fading.
API(fit_lod_prepare)int fit_lod_prepare(Garment*g,Draw*d){
    if(!g||!d)return -1;
    g->mapsReady=false;
    for(int level=0;level<2;level++){
        vector<unsigned char> used[16];
        for(int i=0;i<g->count;i++)used[i].resize(g->items[i]->h.m+g->items[i]->h.extras);
        for(int i=0;i<d->count;i++){
            Patch&p=d->patches[i];if(p.fixed)continue;
            if(p.part<0||p.part>=g->count||fit_count(g,p.part)!=p.n)return -1;
            for(int k=level;k<2;k++){
                auto& b=p.lod[k];if(!b.count)return -2;
                for(int j=0;j<b.count;j++)used[p.part][b.map.data()[j]]=1;
            }
        }
        for(int i=g->count-1;i>=0;i--){
            Part& p=*g->items[i];auto&sel=p.lod[level];auto&m=used[i];
            sel.primary.clear();sel.contacts.clear();sel.extras.clear();
            for(int j=0;j<p.h.extras;j++)if(m[j+p.h.m]){
                sel.extras.push_back(j);for(int k=0;k<4;k++)m[p.extra[j].i[k]]=1;
            }
            for(int j=0;j<p.h.m;j++)if(m[j])sel.primary.push_back(j);
            for(int j=0;j<p.h.contacts;j++){
                const Wall&w=p.walls[j];if(!m[w.vertex])continue;
                sel.contacts.push_back(j);
                if(w.support>=0)used[p.h.inner][w.support]=1;
            }
            for(int j=0;j<p.h.n;j++){
                int k=p.supports[j].i;if(k>=0)used[p.h.inner][k]=1;
            }
        }
    }
    g->mapsReady=true;
    return 0;
}
API(fit_draw_update)int fit_draw_update(Draw*d,Garment*g){
    if(!d||!g)return -1;
    for(int i=0;i<d->count;i++){
        auto&v=d->patches[i];if(v.fixed||!(d->layers&(uint32_t(1)<<v.part)))continue;
        if(fit_count(g,v.part)!=v.n)return -1;
        if(g->items[v.part]->sparse && ((d->outputs&1)||((d->outputs&2)&&g->compact==2)))return -2;
        const V*src=fit_xyz(g,v.part);
        if(d->outputs&1)v.bake(src,d->yup);
        if(d->outputs&2)v.lod[0].update(src,d->yup);
        if(d->outputs&4)v.lod[1].update(src,d->yup);
    }
    return 0;
}
// q 0..3 metadata, 4..8 pointers, 9 source count, 10 UV split map. Valid until fit_draw_close.
API(fit_draw_read)intptr_t fit_draw_read(Draw*d,int i,int q){
    if(!d||i<0||i>=d->count)return 0;
    auto&v=d->patches[i];
    switch(q){
    case 0:return v.group;
    case 1:return v.part;
    case 2:return v.n+v.uvSplit;
    case 3:return v.indexCount;
    case 4:return (intptr_t)v.tri;
    case 5:return (intptr_t)v.rgba;
    case 6:return (intptr_t)v.uv;
    case 7:return (intptr_t)v.p.data();
    case 8:return (intptr_t)v.norm.data();
    case 9:return v.n;
    case 10:return (intptr_t)v.split;
    default:return 0;
    }
}
