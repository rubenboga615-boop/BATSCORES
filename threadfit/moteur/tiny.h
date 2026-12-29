#pragma once
// Only trivially copyable values are used by the two solvers.
#include <stdint.h>
#include <stddef.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
void*operator new(size_t n){void*p=malloc(n);if(!p)__builtin_trap();return p;}
void operator delete(void*p)noexcept{free(p);}
void operator delete(void*p,size_t)noexcept{free(p);}
namespace std{
 template<class T>class initializer_list{
  const T*p;size_t n;
 public:
  constexpr const T*begin()const noexcept{return p;}
  constexpr const T*end()const noexcept{return p+n;}
  constexpr size_t size()const noexcept{return n;}
 };
 template<class T>inline T min(T a,T b){return a<b?a:b;}
 template<class T>inline T max(T a,T b){return a>b?a:b;}
 template<class T>inline T clamp(T x,T lo,T hi){return x<lo?lo:x>hi?hi:x;}
 template<class T>void fill(T*a,T*b,T z){while(a!=b)*a++=z;}
 template<class T>struct vector{
  static_assert(__is_trivially_copyable(T));
  T*p=nullptr;size_t n=0,cap=0;
  vector(){}
  explicit vector(size_t k){resize(k);}
  vector(size_t k,T init){resize(k);fill(begin(),end(),init);}
  vector(const T*a,const T*b){resize(b-a);if(n)memcpy(p,a,sizeof(T)*n);}
  vector(const vector&v){*this=v;}
  vector&operator=(const vector&v){if(this!=&v){resize(v.n);if(n)memcpy(p,v.p,n*sizeof(T));}return *this;}
  void resize(size_t k){reserve(k);if(k>n)memset(p+n,0,(k-n)*sizeof(T));n=k;}
  void reserve(size_t k){if(k>cap){p=(T*)realloc(p,k*sizeof(T));if(!p)__builtin_trap();cap=k;}}
  void push_back(T x){if(n>=cap)reserve(cap?2*cap:8);p[n++]=x;}
  void clear(){n=0;}
  const T*data()const{return p;}T*data(){return p;}
  T*begin(){return p;}T*end(){return p+n;}const T*begin()const{return p;}const T*end()const{return p+n;}
  size_t size()const{return n;}
  T&operator[](size_t i){return p[i];}const T&operator[](size_t i)const{return p[i];}
  ~vector(){free(p);}
 };
}
