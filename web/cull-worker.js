// 사진 고르기(cull.js)가 쓰는 작업자. 사진 한 장의 또렷함과 견줄 그림을 재고, 얼굴을 찾을 크기(긴 변 1280)의 픽셀을 돌려준다
importScripts('burst.js');
const draw=(b,n)=>{ const k=Math.min(1,n/Math.max(b.width,b.height)), w=Math.max(1,Math.round(b.width*k)), h=Math.max(1,Math.round(b.height*k)), c=new OffscreenCanvas(w,h), x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(b,0,0,w,h); return {px:x.getImageData(0,0,w,h).data,w,h}; };
self.onmessage=({data:{id,img}})=>{ try{ const B=PhotojamBurst, big=Math.max(img.width,img.height)>1600?draw(img,2560):null, a=draw(img,1280); img.close(); const g=B.gray(a.px,a.w,a.h);
    const r={w:a.w,h:a.h,px:a.px,k:B.sketch(g,a.w,a.h),cells:B.cells(g,a.w,a.h),fine:big&&{k:big.w/a.w,w:big.w,h:big.h,cells:B.cells(B.gray(big.px,big.w,big.h),big.w,big.h)}}; self.postMessage({id,r},[a.px.buffer]); }
  catch(e){ self.postMessage({id,error:String(e?.message||e)}); } };
