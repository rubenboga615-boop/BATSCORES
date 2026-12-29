struct alignas(64) SubTeam{
    std::atomic<unsigned> next{0},arrive{0};
    int size=1;
    inline void sync(){
      if(size<=1)return;
      unsigned stage=next.load(std::memory_order_relaxed);
      if(arrive.fetch_add(1,std::memory_order_acq_rel)+1==unsigned(size)){
        arrive.store(0,std::memory_order_relaxed);
        next.store(stage+1,std::memory_order_release);
      }else while(next.load(std::memory_order_acquire)==stage)FitSquad::pause();
    }
};
#pragma once
struct ParallelMotion{
    static constexpr int limit=5;
    struct alignas(64) Slice {
        Schedule plan;
        vector<Spring> data;
        vector<int> tail;
        vector<Project8> packed;
        void point(int k){
           tail.push_back(k);
           if(tail.size()==8){
             Project8 a{};for(int j=0;j<8;j++)a.i[j]=tail[j];
             packed.push_back(a);tail.clear();
           }
        }
    };
    Slice main[limit],border;
    struct Run{int start,end;};
    vector<Run> ranges[limit];
    bool local=false,separate=false;
    void* context=nullptr;
    void (*prefix)(void*,int)=nullptr;
    int parties=0;
    SubTeam thread,bridge;
    int owner=-1;
    bool incident[limit]={};
    struct alignas(64) Signal {std::atomic<int> flag{0};};
    Signal pulse,done;
    int passes,tick;bool reset,dirty=true;
    template<class Controller>
    void init(Controller&p,int requested,bool columns){
       if(parties)return;
       int n=p.N;
       vector<int> area(n,-1),members;
       vector<vector<int>>grids;
       vector<int> block;
       for(int k=0;k<n;k++)if(area[k]<0){
          block.clear();int m=int(grids.size());
          area[k]=m;block.push_back(k);
          for(int i=0;i<int(block.size());i++){
             auto&a=p.rim[block[i]];
             for(int j:{a.l,a.r,a.u,a.d})if(area[j]<0){area[j]=m;block.push_back(j);}
          }
          std::sort(block.begin(),block.end());
          grids.push_back(block);
       }
       std::sort(grids.begin(),grids.end(),[](const auto&a,const auto&b){return a.size()>b.size();});
       parties=std::clamp(requested,1,limit);
       vector<int> totals(parties,0);
       for(auto &g:grids){
          int take=1;
          if(grids.size()==1)take=parties;
          else if(&g==&grids.front()&&int(g.size())*parties>n+n/3&&parties>3){
              // Split the largest panel only if it is too large for one lane.
              // Vertical strips retain the warp neighbour on the same lane.
              take=std::min(parties,(int(g.size())*parties+n/2)/n);
          }
          if(take==1){
             auto k=int(std::min_element(totals.begin(),totals.end())-totals.begin());
             for(auto i:g){area[i]=k;totals[k]+=p.p[i].invm!=0;}
          }else{
             int width=p.rim[g.front()].d-g.front();
             bool column=columns&&width>1;
             for(int i=0;i<int(g.size());i++){
                int k=column?(i%width)*take/width:i*take/int(g.size());
                area[g[i]]=k;totals[k]++;
             }
          }
       }
       thread.size=parties;
       local=separate=true;
       for(int i=0;i<n;i++){
           auto face=p.rim[i];int k=area[i];
           if(k!=area[face.u])local=false;
           if(k!=area[face.d]||k!=area[face.u]||k!=area[face.l]||k!=area[face.r])separate=false;
           if(i==0||k!=area[i-1])ranges[k].push_back({i,i+1});else ranges[k].back().end++;
       }
       for(int i=0;i<n;i++)if(p.p[i].invm)main[area[i]].point(i);
       for(auto&e:p.links){
          int a=area[e.i],b=area[e.j];
          (a==b?main[a]:border).data.push_back(e);
          if(a!=b)incident[a]=incident[b]=true;
       }
       bridge.size=0;
       for(int i=0;i<parties;i++)if(incident[i]){
         if(owner<0)owner=i;
         bridge.size++;
       }
       for(int i=0;i<parties;i++)main[i].plan.prepare(n,main[i].data);
       border.plan.prepare(n,border.data);
    }
    template<class System>
    inline void task(System&p,int id){
       if(prefix)prefix(context,id);
       auto&part=main[id];auto x=p.x.data();
       const V*ref=p.cut?p.cut:p.base.data();
       part.plan.reset(ref,reset);
       if(id==owner)border.plan.reset(ref,reset);
       for(auto&q:part.packed)q.prepare(p.base.data(),p.states.data(),p.contacts.data(),p.p);
       auto apply=[&](Spring&e){p.solve(e);};
       for(int i=0;i<passes;i++){
          bool order=(i+tick)&1;
          if(order)part.plan.apply(x,true,apply);
          if(incident[id]){
              bridge.sync();
              if(id==owner)border.plan.apply(x,order,apply);
              bridge.sync();
          }
          if(!order)part.plan.apply(x,false,apply);
          for(auto&g:part.packed)g.apply(x);
          for(int j:part.tail)p.project(j,.35f);
       }
       // All springs crossing partitions finished at the last bridge barrier.
       // No concurrent reads of state after the first border exchange.
       if(local&&passes>0&&(separate||bridge.size==parties))for(auto&r:ranges[id])
           for(int i=r.start;i<r.end;++i){
               auto&s=p.states[i];if(!p.p[i].invm)continue;
               s.delta=x[i]-p.base[i];
               s.v=cap((s.delta-s.prev)*(1.f/p.h),6.f);
           }
    }
    template<class System>
    void work(System&p,int id,int substeps){
       for(int k=0;k<substeps;k++){
          while(pulse.flag.load(std::memory_order_acquire)<k+1)FitSquad::pause();
          task(p,id);
          done.flag.fetch_add(1,std::memory_order_release);
       }
    }
    template<class System>
    void apply(System&p,int count,int step){
        tick=step;passes=count;reset=!step||dirty;dirty=false;
        done.flag.store(0,std::memory_order_relaxed);
        pulse.flag.fetch_add(1,std::memory_order_release);
        task(p,0);
        while(done.flag.load(std::memory_order_acquire)!=parties-1)FitSquad::pause();
    }
};
