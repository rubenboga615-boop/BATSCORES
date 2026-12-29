#pragma once
// Optional worker group. One instance per scheduling owner, never one per crowd item.
// Only a submitted frame spins at barriers. A quiet group parks on a condition
// variable, including after a reset. The owner also runs a lane.
#include <atomic>
#include <thread>
#include <condition_variable>
#include <mutex>
#include <memory>
#include <chrono>
#if defined(__AVX2__) || defined(_M_AVX2)
#include <immintrin.h>
#endif
#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <stdint.h>
extern "C" __declspec(dllimport) void* __stdcall GetCurrentThread(void);
extern "C" __declspec(dllimport) uintptr_t __stdcall SetThreadAffinityMask(void*,uintptr_t);
#endif
struct FitSquad{
    struct alignas(64) Token {std::atomic<unsigned> seq{0};};
    int n;
    Token job,stop,done;
    unsigned long long masks[16]={};
    std::atomic<int> affinityFailures{0};
    std::mutex use;
    std::mutex mx;std::condition_variable cv;
    std::thread workers[15];
    void* task=nullptr;void(*entry)(void*,int)=nullptr;
    static inline void pause(){
#if defined(__AVX2__) || defined(_M_AVX2)
      _mm_pause();
#else
      std::this_thread::yield();
#endif
    }
    void thread(int lane){
#ifdef _WIN32
        // Optionally restrict an engine-owned helper only. Never change the caller.
        if(masks[lane]&&!SetThreadAffinityMask(GetCurrentThread(),uintptr_t(masks[lane])))affinityFailures.fetch_add(1);
#endif
      unsigned last=0;
      for(;;){
        unsigned k=job.seq.load(std::memory_order_acquire);
        for(int j=0;j<512&&k==last;++j){pause();k=job.seq.load(std::memory_order_acquire);}
        if(k==last){
          std::unique_lock<std::mutex> hold(mx);
          cv.wait(hold,[&](){return job.seq.load(std::memory_order_acquire)!=last;});
          k=job.seq.load(std::memory_order_relaxed);
        }
        if(stop.seq.load(std::memory_order_relaxed))break;
        last=k;
        entry(task,lane);
        done.seq.fetch_add(1,std::memory_order_release);
      }
    }
    FitSquad(int size,const uint64_t* hints):n(size){
      if(hints)for(int i=0;i<n-1;i++)masks[i]=hints[i];
      try{for(int i=0;i<n-1;i++)workers[i]=std::thread([this,i](){thread(i);});}
      catch(...){shutdown();throw;}
    }
    FitSquad(const FitSquad&)=delete;
    FitSquad&operator=(const FitSquad&)=delete;
    void shutdown(){
      {std::lock_guard<std::mutex> guard(mx);
       stop.seq.store(1,std::memory_order_relaxed);
       job.seq.fetch_add(1,std::memory_order_release);}
      cv.notify_all();
      for(auto&w:workers)if(w.joinable())w.join();
    }
    ~FitSquad(){shutdown();}
    template<class F>void run(F fn){
       {std::lock_guard<std::mutex> guard(mx);
        task=&fn;entry=[](void*f,int i){(*static_cast<F*>(f))(i);};
        done.seq.store(0,std::memory_order_relaxed);
        job.seq.fetch_add(1,std::memory_order_release);}
       cv.notify_all();
       fn(n-1);
       while(done.seq.load(std::memory_order_acquire)!=unsigned(n-1))pause();
    }
};

struct FitPool {std::shared_ptr<FitSquad> value;};
struct FitLaneRange {int start,total,control,columns;};
struct FitAssignment {
    std::shared_ptr<FitSquad> pool;
    int index[16]={};FitLaneRange layer[16]={};int last=0;
};
