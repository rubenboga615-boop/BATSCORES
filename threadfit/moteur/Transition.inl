// A transition can overlap a support even when both endpoint poses were clear.
// Supply separate convex cross sections so that a gap survives between supports.
// Each patch begins with the lowest object (e.g. toe and heel), then the shank.
// Corrections diffuse only within connected rows of the material return band.
struct SectionTransition {
 vector<V> field;vector<float> strength;
 Guard hull[4];vector<V> sample;
 int project(Part& a,const V*src,const int*layout,int count,float depth,float clearance,float skin){
  if(!a.secondary||!a.band||!src||!layout||count<1||count>4||
     !(depth>=0.f&&depth<=1.f&&clearance>=0.f&&clearance<5.f&&skin>=0.f&&skin<.1f))return -1;
  if(depth==0.f)return 0;
  int n=a.band->first+a.band->folds*a.band->period*a.band->rows;
  V*x=a.posed.data(),foot[4]={};
  float ceiling[4],height=-1.e6f;
  const V*start=src;
  for(int k=0;k<count;k++){
     int m=layout[2*k],base=layout[2*k+1];if(m<2||m>500000||base<1||base>m)return -2;
     for(int i=0;i<m;i++)if(!good(src[i]))return -3;
     float h=src[0].z;
     for(int i=0;i<base;i++){foot[k]+=src[i];h=hi(h,src[i].z);}
     foot[k]=foot[k]*(1.f/base);ceiling[k]=h+clearance;
     height=hi(height,ceiling[k]);src+=m;
  }
  for(int k=0;k<count;k++){
     int m=layout[2*k],base=layout[2*k+1];sample.clear();
     for(int i=0;i<m;i++)if(i<base||start[i].z<height+.035f)sample.push_back(start[i]);
     if(hull[k].set(sample.data(),int(sample.size())))return -3;
     start+=m;
  }
  a.budgetReady=false;
  field.resize(n);strength.resize(n);
  for(int passId=0;passId<2;passId++){
  memset(field.data(),0,n*sizeof(V));memset(strength.data(),0,n*sizeof(float));
  int first=n,last=0;
  for(int i=a.band->first;i<n;i++){
    V v=x[i];if(v.z>height)continue;
    for(int k=0;k<count;k++){
      if(v.z<hull[k].cage.bottom-.004f-skin)continue;
      const float margin=skin+(passId?.003f:.006f);
      V dir;float d=hull[k].cage.separation(v,dir,margin);
      if(d<margin){
        // When deeply inside a moving shoe, its closest face can be the
        // opposite face. Search along the panel's original exterior instead.
        V ray=a.bind[i];ray.z=0;if(dot(ray,ray)<1.e-12f)ray=dir;
        ray=ray*(1.f/hi(1.e-6f,length(ray)));
        V radial={v.x,v.y,0};
        float out=sat((length(radial)-.20f)*8.f);
        ray=mix(ray,radial*(1.f/hi(1.e-6f,length(radial))),out);ray=ray*(1.f/hi(1.e-6f,length(ray)));
        // A high swing can leave the toe below the panel. Do not pull the
        // cloth back across the sole when an inner contact can simply slide off.
        float under=sat((foot[k].z-v.z-.032f)*25.f)*sat((dot(foot[k]-v,ray)-.015f)*24.f);
        float reach=margin-d,along=dot(ray,dir);
        if(!passId&&along<.995f){
          const auto& c=hull[k].cage;
          float z=clamp((v.z-c.bottom)*c.step,.0f,Envelope::H-1.001f);
          int r=int(z);float t=z-r; float far=1.f;
          for(int h=0;h<Envelope::N;h++){
            V n=Envelope::plane(h);float angle=dot(n,ray);
            if(angle>.1f){
              float dist=c.bound[r].d[h]*(1.f-t)+c.bound[r+1].d[h]*t-dot(n,v);
              far=min(far,(margin+dist)/angle);
            }
          }
          float amount=sat((.995f-along)*10.f)*sat(reach/.002f)*(1.f-under);
          dir=mix(dir,ray,amount);reach+=(far-reach)*amount;
        }
        float a=lo(reach,passId?.018f:.137f)*sat(depth*15.f)*sat((height-v.z)*22.f);
        V move=cap(dir*a,a*1.12f);
        if(a>strength[i]){strength[i]=a;field[i]=move;}
        first=min(i,first);last=max(i,last);
      }
    }
  }
  if(first>=n)return 0;
  auto&b=*a.band;
  int w=b.folds*b.period;
  first=max(b.first,first-11*w);last=min(n-1,last+11*w);
  auto send=[&](int i,int j){
    float d=strength[i]-strength[j];if(d<=.0006f)return;
    float s=strength[i]-.245f*length(x[i]-x[j]);
    if(s>strength[j]){field[j]=field[i]*(s/strength[i]);strength[j]=s;}
  };
  for(int iter=0;iter<2;iter++){
   for(int i=first;i<=last;i++)if(strength[i]>0){
     int l=i+1-(((i-b.first+1)%w)==0?w:0);send(i,l);if(i+w<=last)send(i,i+w);
   }
   for(int i=last;i>=first;i--)if(strength[i]>0){
     int l=i-1+(((i-b.first)%w)==0?w:0);send(i,l);if(i-w>=first)send(i,i-w);
   }
  }
  for(int pass=0;pass<3;pass++)for(int i=first;i<=last;i++)if(strength[i]>0){
    V v=field[i]*4.f;
    v+=field[i-1+(((i-b.first)%w)==0?w:0)];v+=field[i+1-(((i-b.first+1)%w)==0?w:0)];
    v+=field[i+w<=last?i+w:i];v+=field[i-w>=first?i-w:i];
    field[i]=v*.125f;
  }
  for(int i=first;i<=last;i++)x[i]+=field[i];
  }
  return 0;
 }
};
