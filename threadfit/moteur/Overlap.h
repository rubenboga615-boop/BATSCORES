#pragma once
// Sliding lap with unilateral stop. Character pose is arbitrary. All distances must
// use a single unit (metres in the game). Rows run from the shared tip downwards.
// Each row points first to the vent edge, then away from the edge into the panel.
// Evaluate after stretch AND whenever dense vertex displacements are reconstructed.
#include <math.h>
#include <stddef.h>
#include <stdint.h>
namespace drape {
struct Vec { float x,y,z; };
inline Vec operator+(Vec a,Vec b){ return {a.x+b.x,a.y+b.y,a.z+b.z}; }
inline Vec operator-(Vec a,Vec b){ return {a.x-b.x,a.y-b.y,a.z-b.z}; }
inline Vec operator*(Vec a,float b){ return {a.x*b,a.y*b,a.z*b}; }
inline Vec& operator+=(Vec& a,Vec b){return a=a+b;}
inline Vec& operator-=(Vec& a,Vec b){return a=a-b;}
inline float dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline Vec cross(Vec a,Vec b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float len(Vec v){return sqrtf(dot(v,v)+1.e-25f);}
inline Vec unit(Vec v){return v*(1.f/len(v));}
inline float lo(float a,float b){return a<b?a:b;}
inline float hi(float a,float b){return a>b?a:b;}
inline float clamp(float a,float l,float h){return lo(hi(a,l),h);}
inline float ramp(float a){a=clamp(a,0.f,1.f);return a*a*(3.f-2.f*a);}
struct Strip {
    int rows,cols,axis; // sample across both panels at column axis
    float outward,frontShare; // handedness +1 / -1, and tangential inverse mass share
    const int* front; const int* back;
    const float* falloff; // rows x cols, exactly one at each edge, 0 at far side
    const float* limit;  // minimum overlap, minimum normal separation per row
};
struct Correction {Vec tangent,normal;float width,space;};
inline bool valid(const Strip& s,int n){
    if(!s.front||!s.back||!s.falloff||!s.limit||s.rows<2||s.cols<2||s.axis<1||s.axis>=s.cols||s.rows>100000||s.cols>1024)return false;
    if(!(s.frontShare>=0&&s.frontShare<=1)||!(s.outward==1||s.outward==-1))return false;
    for(int i=0;i<s.rows*s.cols;i++)
        if(s.front[i]<0||s.front[i]>=n||s.back[i]<0||s.back[i]>=n||!(s.falloff[i]>=0&&s.falloff[i]<=1))return false;
    for(int i=0;i<s.rows;i++)
        if(!(s.limit[2*i]>=-s.limit[2*i+1]&&s.limit[2*i+1]>=0)||s.falloff[i*s.cols]<.999f)return false;
    return true;
}
inline bool project(Vec*x,const Strip&s,Correction*work,float strength=1.f){
    // Construct a material frame from the deformed strips. No global direction or camera.
    bool active=false;
    for(int r=0;r<s.rows;r++){
        int j=r*s.cols,k=j+s.axis;
        int a=r?j-s.cols:j,b=r+1<s.rows?j+s.cols:j;
        Vec across=x[s.back[k]]-x[s.front[k]];
        Vec down=x[s.front[b]]+x[s.back[b]]-x[s.front[a]]-x[s.back[a]];
        Vec d=x[s.front[j]]-x[s.back[j]];
        Vec t=unit(across);
        Vec n=unit(cross(down,t))*s.outward;
        float slip=hi(0.f,s.limit[2*r]-dot(t,d));
        float gap=hi(0.f,s.limit[2*r+1]-dot(n,d));
        work[r]={t,n,slip,gap};
        active|=slip>0.f||gap>0.f;
    }
    if(!active)return false;
    // Carry reaction through several material columns; keep longitudinal sliding free.
    for(int r=0;r<s.rows;r++){
        const auto&q=work[r];
        float w=q.width,g=q.space;
        if(r>=5&&r+2<s.rows) {
            float smooth=(work[r-2].width+work[r+2].width+4.f*(work[r-1].width+work[r+1].width)+6.f*w)*.0625f;
            w=hi(w,smooth);
        }
        Vec a=(q.tangent*(w*s.frontShare)+q.normal*(g*.86f))*strength;
        Vec b=(q.tangent*(w*(1.f-s.frontShare))+q.normal*(g*.14f))*strength;
        if(w==0.f&&g==0.f)continue;
        for(int u=0;u<s.cols;u++) {
            int i=r*s.cols+u;
            float wt=s.falloff[i];
            if(wt==0.f)continue;
            x[s.front[i]]+=a*wt;
            x[s.back[i]]-=b*wt;
        }
    }
    return true;
}
}
