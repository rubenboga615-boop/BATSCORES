#pragma once
// A folded ring has several material points in almost the same spatial cell.
// Carry a common displacement through a return, keep a residual for sliding,
// then cross-fade through the open face of each pleat.
struct Carrier {int a,b;float t;};
struct ReturnBand{
    int first,rows,folds,period,start,end,shoulder;
    float couple,blend;
    bool valid(int n) const{
        return first>=0 && rows>0&&rows<=n&&folds>2&&folds<=n&&period>3&&period<=n&&
            start<=end&&start>=-period&&end<period&&shoulder>=0&&2*shoulder<period&&
            first+1LL*rows*folds*period<=n&&couple>=0.f&&couple<=1.f&&blend>=0.f&&blend<.5f;
    }
    template<class C> void carry(V*x,const V*base,V*tmp,const Carrier*map,const C*walls,int count)const{
        const int stride=folds*period,capacity=rows*folds;
        V*mean=tmp;V*mid=tmp+capacity;
        for(int r=0;r<rows;r++){
            int offset=first+r*stride,k0=r*folds;
            for(int j=0;j<folds;j++){
                V d={};
                for(int k=start;k<=end;k++){
                    int n=j*period+k;if(n<0)n+=stride;else if(n>=stride)n-=stride;n+=offset;
                    d+=x[n]-base[n];
                }
                mean[k0+j]=d*(1.f/(end-start+1));
            }
            for(int j=0;j<folds;j++){
                int v=k0+j;
                mid[v]=mean[v]*(1.f-2.f*blend)+(mean[j?v-1:v+folds-1]+mean[(j==folds-1)?v-folds+1:v+1])*blend;
            }
        }
        // Distribute non-penetration to neighbouring folds instead of projecting one
        // vertex across a return. Map follows spatial proximity, not the UV distance.
        for(int j=0;j<count;j++){
            const C&c=walls[j]; int i=c.vertex-first;
            if(c.support!=-1 || i<0 || i>=rows*stride)continue;
            Carrier q=map[i]; V d=mix(mid[q.a],mid[q.b],q.t);
            float g=dot(d,c.n)+c.gap;
            if(g<0.f){
                float w=1.f-q.t;
                V n=c.n*(-g/(w*w+q.t*q.t));
                mid[q.a]+=n*w;mid[q.b]+=n*q.t;
            }
        }
        // Short hem rings have nonuniform spacing. Respect the local rest length
        // along the warp, including the much more closely spaced hem turns.
        for(int j=folds;j<capacity;j++){
            int i=first+j*period;
            float step=length(base[i]-base[i-stride]);
            if(step<.0125f)mid[j]=mid[j-folds]+cap(mid[j]-mid[j-folds],step*.48f);
        }
        for(int i=0;i<rows*stride;i++){
            Carrier q=map[i];V d=mix(mid[q.a],mid[q.b],q.t);
            int v=i+first;
            x[v]=mix(x[v],base[v]+d,couple);
        }
    }
};
static inline void frictionLap(V*x,const V*base,const Strip&s){
    for(int r=1;r<s.rows;r++){
        int top=r*s.cols;
        V d=(x[s.front[top]]-base[s.front[top]])-(x[s.back[top]]-base[s.back[top]]);
        // Limit differential travel near a lapped edge. The panels still slide.
        V delta=(d-cap(d,.009f))*.5f;
        if(dot(delta,delta)<1.e-10f)continue;
        for(int k=0;k<s.cols;k++){
            int u=top+k;
            V move=delta*s.falloff[u];
            x[s.front[u]]-=move;x[s.back[u]]+=move;
        }
    }
}
// Across the narrow hem a contacting return has a shared component of motion.
// Preserve the actual bound overlap and allow relative travel away from the fold.
static inline void shareLap(V*x,const V*ref,const Strip&s,Correction*work){
    int stride=s.cols;
    for(int r=0;r<s.rows;r++){
        int j=r*stride;
        V d={};
        for(int k=0;k<5&&k<stride;k++){
            int a=s.front[j+k],b=s.back[j+k];
            d+=(x[a]-ref[a])+(x[b]-ref[b]);
        }
        work[r].tangent=d*(.5f/min(5,stride));
    }
    for(int r=0;r<s.rows;r++){
        int j=r*stride;
        V refD=work[r].tangent;
        if(r>0&&r+1<s.rows)refD=refD*.54f+(work[r-1].tangent+work[r+1].tangent)*.23f;
        float couple=.495f*ramp(r*.25f);
        for(int k=0;k<stride;k++){
            float share=couple*ramp((min(stride,14)-1.f-k)/9.f);
            int a=s.front[j+k],b=s.back[j+k];
            x[a]=mix(x[a],ref[a]+refD,share);
            x[b]=mix(x[b],ref[b]+refD,share);
        }
    }
}
// Two hanging ribbons of unequal length. Their inner edges share only the knot.
// Use local across/height axes, an actual depth test and neighbouring row support.
struct RibbonPair{
    int a,b,na,nb,wa,wb;
    float clearance,depth;
    bool valid(int n)const{return a>=0&&b>=0&&na>2&&nb>2&&na<=2048&&nb<=2048&&wa>=2&&wb>=2&&
        a+1LL*wa*na<=n&&b+1LL*wb*nb<=n&&clearance>0.f&&depth>0.f;}
    static void spread(float*d,int n,float rate){
        for(int i=1;i<n;i++)d[i]=hi(d[i],d[i-1]-rate);
        for(int i=n-1;i>0;i--)d[i-1]=hi(d[i-1],d[i]-rate);
    }
    void regularize(V*x,const V*base,V*tmp)const{
        // Bend about a smooth centreline. Limit *changes* of edge displacement
        // relative to rest segment length. The two tails may have different lengths.
        for(int k=0;k<2;k++){
            int first=k?b:a,n=k?nb:na,m=k?wb:wa,h=m/2;
            for(int i=0;i<n;i++){
                int f=first+i*m;
                V d={};
                for(int j=0;j<m;j++)d+=x[f+j]-base[f+j];
                tmp[i]=d*(1.f/m);
            }
            for(int it=0;it<3;it++){
                V prev=tmp[0];
                for(int i=1;i<n-1;i++){
                    V d=tmp[i];
                    tmp[i]=d*.50f+(prev+tmp[i+1])*.25f;prev=d;
                }
            }
            for(int i=1;i<n;i++){
                int v=first+i*m+h;
                V delta=tmp[i]-tmp[i-1],t=base[v]-base[v-m];
                if(dot(delta,t)<-.45f*dot(t,t))delta+=unit(t)*(-.45f*length(t)-dot(delta,unit(t)));
                tmp[i]=tmp[i-1]+cap(delta,.91f*length(t));
            }
            for(int i=0;i<n;i++){
                int f=first+i*m,l=max(i-2,0),r=min(i+2,n-1);
                V dir=base[first+r*m+h]-base[first+l*m+h];
                V u=unit(dir),v=unit(dir+tmp[r]-tmp[l]);
                V axis=cross(u,v);
                float a=1.f/hi(.1f,1.f+dot(u,v));
                for(int j=0;j<m;j++){
                    V p=base[f+j]-base[f+h],turn=cross(axis,p);
                    x[f+j]=base[f+j]+tmp[i]+(turn+cross(axis,turn)*a)*ramp(i*.17f);
                }
            }
        }
    }
    void solve(V*x,const V*base,float*tmp,const V*coat,const int*lip,int rows)const{
        for(int k=0;k<2;k++){
            int first=k?b:a,n=k?nb:na,m=k?wb:wa;
            for(int i=0;i<n;i++){
                int p=first+m*i;
                V d={};
                for(int j=0;j<m;j++)d+=x[p+j]-base[p+j];
                d=d*(1.f/m);
                for(int j=0;j<m;j++)x[p+j]=mix(x[p+j],base[p+j]+d,.96f);
            }
        }
        // Actual lapel edges define a moving corridor. No prescribed offsets
        // when the ribbon has moved clear of the fabric in depth.
        if(coat&&lip&&rows)for(int k=0;k<2;k++){
            int first=k?b:a,n=k?nb:na,m=k?wb:wa;
            float*d=tmp,*e=tmp+n;
            for(int i=0;i<n;i++){
                int p=first+i*m;V l=x[p],r=x[p+m-1];
                d[i]=e[i]=0.f;
                for(int j=0;j<rows;j++){
                    V L=coat[lip[2*j]],R=coat[lip[2*j+1]];
                    float t=l.z-L.z,s=r.z-R.z;
                    if(fabsf(t)<.036f){
                        float w=ramp((.036f-fabsf(t))/.015f)*ramp((.080f-fabsf(l.y-L.y))/.035f);
                        d[i]=hi(d[i],(L.x+.013f-l.x)*w);
                    }
                    if(fabsf(s)<.036f){
                        float w=ramp((.036f-fabsf(s))/.015f)*ramp((.080f-fabsf(r.y-R.y))/.035f);
                        e[i]=hi(e[i],(r.x-R.x+.013f)*w);
                    }
                }
            }
            spread(d,n,.004f);spread(e,n,.004f);
            for(int i=1;i<n;i++){
                float corr=(d[i]-e[i])*ramp(i*.25f);
                for(int j=0;j<m;j++)x[first+i*m+j].x+=corr;
            }
        }
        V across=unit((base[a+wa-1]-base[a])+(base[b+wb-1]-base[b]));
        V down=unit(base[a+wa*(na-1)]-base[a]+base[b+wb*(nb-1)]-base[b]);
        V normal=unit(cross(down,across));
        V axis=unit(cross(normal,down));
        float*left=tmp,*right=tmp+na;
        for(int i=0;i<na+nb;i++)tmp[i]=0.f;
        for(int i=1;i<na;i++){
            int f=a+i*wa+wa-1;V u=x[f];
            // The top of the knot remains attached. Fade in the material thickness.
            float pad=clearance*ramp(i*(1.f/6.f));
            for(int j=1;j<nb;j++){
                int s=b+j*wb; V v=x[s]-u;
                float z=dot(v,down);if(fabsf(z)>.026f)continue;
                float gap=dot(v,axis);
                if(gap>=pad)continue;
                float y=fabsf(dot(v,normal));
                float w=ramp((.026f-fabsf(z))*(1.f/.009f))*ramp((depth-y)*(2.f/depth));
                float shift=(pad-gap)*w*.54f;
                left[i]=hi(left[i],shift);right[j]=hi(right[j],shift);
            }
        }
        for(int k=0;k<2;k++){
            int first=k?b:a,n=k?nb:na,m=k?wb:wa;
            float*d=k?right:left;
            spread(d,n,.004f);
            for(int i=1;i<n;i++){
                float t=d[i];
                if(i+1<n)t=hi(t,.74f*hi(d[i-1],d[i+1]));
                if(t>0.f){
                    V v=axis*(k?t:-t);
                    for(int j=0;j<m;j++)x[first+i*m+j]+=v;
                }
            }
        }
    }
};
// Dense binding can turn the last few segments of a wide lap back through
// themselves under lateral pressure. Restore material ordering from the
// panel interior out to each free edge; preserve the normal and warp DOFs.
static inline void orderLap(V*x,const V*ref,const Strip&s,float strength){
    int kmax=min(s.cols-1,11);
    for(int r=3;r<s.rows;r++){
        int j=r*s.cols;
        for(int side=0;side<2;side++){
            const int* row=(side?s.front:s.back)+j;
            V tangent=unit(ref[row[kmax]]-ref[row[0]]);
            for(int k=kmax-1;k>=0;k--){
                int a=row[k],b=row[k+1];
                float mult=dot(ref[b]-ref[a],tangent);
                float extra=dot(x[a]-x[b],tangent)+(.32f*strength)*mult;
                if(extra>0.f&&mult>0.f)x[a]-=tangent*(extra*strength);
            }
        }
    }
}
#include "Lap8.inl"
// One-sided signed contact between the two leaves. Overlap stops constrain slip.
// The normal test uses a small neighbourhood, not just two paired edge vertices.
static inline void liftLap(V*x,const V*ref,const Strip&s,Correction*temp){
    int stride=s.cols,K=min(7,stride);
    const int*front=s.front,*back=s.back;
    for(int r=0;r<s.rows;r++){
        int i=r*stride,j=i+s.axis;
        int a=r?i-stride:i,b=r+1<s.rows?i+stride:i;
        V t=unit(ref[back[j]]-ref[front[j]]);
        V d=unit(ref[front[b]]+ref[back[b]]-ref[front[a]]-ref[back[a]]);
        V n=unit(cross(d,t))*s.outward;
        V up=unit(cross(t,n));
        float excess=0;
        if(r>3){
            float gap= .0035f*ramp((r-2)*.25f);
#ifdef CLOTH_BATCH
            excess=Lap8::reaction(x,s,r,K,t,up,n,gap);
#else
            // Broad phase in the actual material frame. Test front vertices
            // only if the neighbouring strip can enter the signed thickness.
            // Keep the fine test and order exactly as for the full search.
            int low=max(0,r-5),high=min(s.rows-1,r+5);
            float top=-1.e30f, extent=0;
            for(int other=low;other<=high;other++){
                const int* row=back+other*stride;
                for(int q=0;q<K;q++){
                    V v=x[row[q]];
                    top=hi(top,dot(v,n));
                    extent=hi(extent,hi(hi(fabsf(v.x),fabsf(v.y)),fabsf(v.z)));
                }
            }
            for(int f=0;f<K;f++){
                V u=x[front[i+f]];
                float bound=extent+hi(hi(fabsf(u.x),fabsf(u.y)),fabsf(u.z));
                if(dot(u,n)-top>gap+2.e-6f*(1+bound))continue;
                for(int other=low;other<=high;other++)for(int q=0;q<K;q++){
                    V diff=u-x[back[other*stride+q]];
                    float need=gap-dot(diff,n);
                    if(need<=excess)continue;
                    float pu=dot(diff,t),pv=dot(diff,up);
                    float w=ramp((.013f*.013f-pu*pu)*7440.f)*ramp((.012f*.012f-pv*pv)*8100.f);
                    excess=hi(excess,lo(.019f,need)*w);
                }
            }
#endif
        }
        temp[r]={t,n,excess,0};
    }
    for(int r=0;r<s.rows;r++){
        float d=temp[r].width;
        if(r>3&&r+1<s.rows)d=hi(d,.79f*hi(temp[r-1].width,temp[r+1].width));
        if(d<.00001f)continue;
        V change=temp[r].normal*(1.11f*d);
        for(int k=0;k<stride;k++){
            int j=stride*r+k;
            x[front[j]]+=change*s.falloff[j];
        }
    }
}