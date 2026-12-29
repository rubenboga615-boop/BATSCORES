API(fit_pool_open) FitPool* fit_pool_open(int slots,const uint64_t*workerMasks){
    if(slots<1||slots>16)return nullptr;
    try{return new FitPool{std::make_shared<FitSquad>(slots,workerMasks)};}catch(...){return nullptr;}
}
API(fit_pool_close) void fit_pool_close(FitPool*t){delete t;}
API(fit_pool_status) int fit_pool_status(const Garment*g){return g?g->tasks.last:-4;}
API(fit_pool_mask_failures) int fit_pool_mask_failures(const FitPool*t){return t?t->value->affinityFailures.load():-1;}
API(fit_pool_link) int fit_pool_link(Garment*g,FitPool*t,const FitLaneRange*spec,int n){
    if(!g||!t||!spec||n!=g->count||g->tasks.pool)return -1;
    bool used[16]={};auto&pool=*t->value;
    for(int i=0;i<n;i++){
       auto&r=spec[i];
       if(g->items[i]->prepared||r.start<0||r.start>=pool.n||r.total<1||r.total>pool.n-r.start||
          r.control<1||r.control>5||r.control>std::max(1,r.total-1)||(r.columns!=0&&r.columns!=1))return -2;
       for(int k=r.start;k<r.start+r.total;k++){
          if(used[k])return -3;
          used[k]=true;
       }
    }
    for(int j=0;j<pool.n;j++)if(!used[j])return -3;
    for(int i=0;i<n;i++){
        auto&r=spec[i];g->tasks.layer[i]=r;
        for(int k=r.start;k<r.start+r.total;k++)g->tasks.index[k]=i;
        g->items[i]->contactSize=g->items[i]->outside.size();
    }
    g->tasks.pool=t->value;return 0;
}
