// 사진을 찍은 곳을 여는 지도 주소. 숫자가 아닌 것은 주소에 넣지 않는다
(root=>{
const MAPS={kakao:(a,o)=>`https://map.kakao.com/link/map/${encodeURIComponent('사진 찍은 곳')},${a},${o}`,google:(a,o)=>`https://www.google.com/maps/search/?api=1&query=${a},${o}`};
const mapUrl=(site,lat,lon)=>Object.hasOwn(MAPS,site)&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180?MAPS[site](lat,lon):'';
if(typeof module==='object'&&module.exports) module.exports={mapUrl}; else root.PhotojamMapUrl=mapUrl;
})(globalThis);
