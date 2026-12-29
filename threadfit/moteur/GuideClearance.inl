// Conservative displacement allowance for an already fitted, moving reference.
// Build one continuous proximity field per character in pose coordinates.
// This is an optional contact proxy for a guide, not a signed-volume solver.
struct GuideClearance {
    vector<float> grid;
    static constexpr float pitch=.036f;
    V origin{};
    int nx=0,ny=0,nz=0;
    bool active=false;
    static inline float blend(float a,float b,float u){return a+(b-a)*u;}
    inline void sweep(int step,int rows,float* a){
        for(int j=1;j<rows;j++){
            float* b=a+step*j;
            for(int x=0;x<step;x++)b[x]=lo(b[x],b[x-step]+pitch);
        }
        for(int j=rows-2;j>=0;j--){
            float* b=a+step*j;
            for(int x=0;x<step;x++)b[x]=lo(b[x],b[x+step]+pitch);
        }
    }
    int update(const V*points,int n){
        active=false;
        if(!n)return 0;
        if(!points||n<0||n>500000)return -1;
        V a=points[0],b=a;
        for(int i=0;i<n;i++){
            V p=points[i];
            if(!good(p)||dot(p,p)>1.e6f)return -1;
            a={lo(a.x,p.x),lo(a.y,p.y),lo(a.z,p.z)};
            b={hi(b.x,p.x),hi(b.y,p.y),hi(b.z,p.z)};
        }
        // Snap grid in actor space. Samples beyond the boundary use the
        // distance to the grid plus its border values, not a hard cutoff.
        auto snap=[](float v){return float(int(v/pitch)-3)*pitch;};
        origin={snap(a.x),snap(a.y),snap(a.z)};
        V dims=(b-origin)*(1.f/pitch);
        nx=(int(dims.x)+11)&~7;ny=int(dims.y)+4;nz=int(dims.z)+4;
        if(nx>200||ny>200||nz>200||nx*ny*nz>1200000)return -2;
        int plane=nx*ny;
        grid.resize(plane*nz);
        for(float& x:grid)x=10.f;
        for(int i=0;i<n;i++){
            V q=(points[i]-origin)*(1.f/pitch);
            int x=int(q.x),y=int(q.y),z=int(q.z);
            V r={q.x-x,q.y-y,q.z-z};
            float* t=grid.data()+x+nx*y+plane*z;
            for(int k=0;k<=1;k++)for(int j=0;j<=1;j++){
                float* v=t+j*nx+k*plane;
                float d=(r.y-j)*(r.y-j)+(r.z-k)*(r.z-k);
                v[0]=lo(v[0],r.x*r.x+d);
                v[1]=lo(v[1],(1.f-r.x)*(1.f-r.x)+d);
            }
        }
        for(float& x:grid)x=x>4.f?1.f:sqrtf(x)*pitch;
        for(int j=0;j<ny*nz;j++){
            float* v=grid.data()+nx*j;
            for(int i=1;i<nx;i++)v[i]=lo(v[i],v[i-1]+pitch);
            for(int i=nx-2;i>=0;i--)v[i]=lo(v[i],v[i+1]+pitch);
        }
        for(int z=0;z<nz;z++)sweep(nx,ny,grid.data()+z*plane);
        sweep(plane,nz,grid.data());
        active=true;return 0;
    }
    inline float allowance(V p)const{
        V q=(p-origin)*(1.f/pitch);
        V s={clamp(q.x,0.f,nx-1.001f),clamp(q.y,0.f,ny-1.001f),clamp(q.z,0.f,nz-1.001f)};
        int x=int(s.x),y=int(s.y),z=int(s.z);
        float u=s.x-x,v=s.y-y,w=s.z-z;
        int plane=nx*ny;
        const float* a=grid.data()+x+y*nx+z*plane;
        auto row=[&](const float* t){return blend(blend(t[0],t[1],u),blend(t[nx],t[nx+1],u),v);};
        float dist=blend(row(a),row(a+plane),w)+pitch*length(q-s);
        // Subtract padding for sampled skin, triangle span and interpolation.
        // Reduce the L1 estimate to leave room for non-axial motion.
        float h=hi(0.f,dist-.039f);
        return .45f*h*(h/(h+.017f));
    }
    // Same trilinear distances as allowance(). No gather reads a fourth
    // component of the final XYZ vertex, including at a job partition.
    inline void allowances(const V*ref,float*out,int n)const{
        int i=0;
#if defined(CLOTH_BATCH) && defined(__AVX2__) && !defined(__wasm__) && !defined(TF_SCALAR_CLEARANCE)
        using F=__m256;
        const auto c=[](float s){return _mm256_set1_ps(s);};
        const auto sub=[](F a,F b){return _mm256_sub_ps(a,b);};
        const auto add=[](F a,F b){return _mm256_add_ps(a,b);};
        const auto mul=[](F a,F b){return _mm256_mul_ps(a,b);};
        const auto sq=[&](F a){return mul(a,a);};
        const auto lerp=[&](F a,F b,F t){return add(a,mul(sub(b,a),t));};
        const F zero=c(0.f),inv=c(1.f/pitch);
        const int slab=nx*ny;
        for(;i+8<=n;i+=8){
            const V*p=ref+i;
            const auto axis=[&](F a,float o,int extent,F&rem,F&outside){
                F q=mul(sub(a,c(o)),inv);
                F x=_mm256_min_ps(_mm256_max_ps(zero,q),c(extent-1.001f));
                auto k=_mm256_cvttps_epi32(x);
                rem=sub(x,_mm256_cvtepi32_ps(k));outside=sub(q,x);
                return k;
            };
            const F ax=_mm256_setr_ps(p[0].x,p[1].x,p[2].x,p[3].x,p[4].x,p[5].x,p[6].x,p[7].x);
            const F ay=_mm256_setr_ps(p[0].y,p[1].y,p[2].y,p[3].y,p[4].y,p[5].y,p[6].y,p[7].y);
            const F az=_mm256_setr_ps(p[0].z,p[1].z,p[2].z,p[3].z,p[4].z,p[5].z,p[6].z,p[7].z);
            F rx,ry,rz,u,v,w;
            auto x=axis(ax,origin.x,nx,u,rx),y=axis(ay,origin.y,ny,v,ry),z=axis(az,origin.z,nz,w,rz);
            auto idx=_mm256_add_epi32(x,_mm256_add_epi32(_mm256_mullo_epi32(y,_mm256_set1_epi32(nx)),_mm256_mullo_epi32(z,_mm256_set1_epi32(slab))));
            auto fetch=[&](int a){return _mm256_i32gather_ps(grid.data()+a,idx,4);};
            auto row=[&](int j){return lerp(lerp(fetch(j),fetch(j+1),u),lerp(fetch(j+nx),fetch(j+nx+1),u),v);};
            F outside=_mm256_sqrt_ps(add(add(sq(rx),sq(ry)),sq(rz)));
            F dist=add(lerp(row(0),row(slab),w),mul(c(pitch),outside));
            F d=_mm256_max_ps(zero,sub(dist,c(.039f)));
            _mm256_storeu_ps(out+i,mul(mul(c(.45f),d),_mm256_div_ps(d,add(d,c(.017f)))));
        }
#endif
        for(;i<n;i++)out[i]=allowance(ref[i]);
    }
    void project(const V* ref,V* d,V* x,int n,GuideMetric& metric)const{
        for(int i=0;i<n;i++){
            float r=0.f;
            if(dot(d[i],d[i])>1.e-12f){
                r=allowance(ref[i]);

                d[i]=cap(d[i],r);
            }

            x[i]=ref[i]+d[i];
        }
        if(metric.ready)metric.relax(ref,d,x,n);
    }
};
