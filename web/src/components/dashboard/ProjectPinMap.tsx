import Link from "next/link";

type PropertyPin={id:string;displayId:string;lat:number|null;lng:number|null};
export function ProjectPinMap({orders}:{orders:PropertyPin[]}) {
  const pins=orders.filter((o):o is PropertyPin&{lat:number;lng:number} =>
    o.lat!==null&&o.lng!==null&&Number.isFinite(o.lat)&&Number.isFinite(o.lng)&&Math.abs(o.lat)<=90&&Math.abs(o.lng)<=180);
  if(!pins.length)return <section className="rd-client-panel">No saved property pins on this page.</section>;
  const minLat=Math.min(...pins.map(p=>p.lat)),maxLat=Math.max(...pins.map(p=>p.lat));
  const minLng=Math.min(...pins.map(p=>p.lng)),maxLng=Math.max(...pins.map(p=>p.lng));
  const spanLat=Math.max(maxLat-minLat,.002),spanLng=Math.max(maxLng-minLng,.002);
  const midLat=(maxLat+minLat)/2,midLng=(maxLng+minLng)/2;
  return <section className="rd-client-panel rd-pin-map">
    <h2>Saved property locations</h2>
    <p>Coordinate overview of the current results. Select a report pin. {orders.length-pins.length} without a saved pin.</p>
    <div className="rd-pin-map-plane" aria-label="Saved property coordinate overview">
      {pins.map((pin)=><Link key={pin.id} href={`/dashboard/orders/${pin.id}`}
        style={{left:`${50+80*(pin.lng-midLng)/spanLng}%`,top:`${50-70*(pin.lat-midLat)/spanLat}%`}}
        className="rd-map-pin" title={`${pin.displayId} · ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`}>{pin.displayId}</Link>)}
    </div>
  </section>;
}
