import qrcode from "qrcode-generator";

export const missionCardCopy = {
  headline: "Great businesses deserve to be discovered.",
  story: "Behind every remarkable local business is someone who dared to dream. Many deliver exceptional services without the marketing budget to be seen.",
  mission: "We champion independent businesses and connect curious riders with the people behind them.",
  pledge: "Quality should matter more than the size of an advertising budget.",
  action: "Discover local. Support independent.",
  access: "Free access · No app needed",
} as const;

export type SeatbackQr = {size:number; path:string};
export const quietZone = 4;

/** Accept only the exact HTTPS origin and opaque /p token issued by the QA placement
 * endpoint. No arbitrary destinations, legacy driver slugs, queries or fragments.
 * The QR is encoded on the operator's device, with no external requests or storage.
 */
export function seatbackQr(issuedUrl:string, expectedOrigin:string):SeatbackQr|null {
  try {
    const url = new URL(issuedUrl);
    if (url.protocol !== "https:" || url.origin !== expectedOrigin || url.href !== issuedUrl ||
        url.username || url.password || url.search || url.hash ||
        !/^\/p\/[A-Za-z0-9_-]{43}$/.test(url.pathname) || issuedUrl.length>260) return null;
    const qr=qrcode(0,"Q");
    qr.addData(issuedUrl,"Byte");
    qr.make();
    const count=qr.getModuleCount();
    const pieces:string[]=[];
    for(let row=0;row<count;row++){
      for(let col=0;col<count;col++){
        if(!qr.isDark(row,col)) continue;
        const start=col;
        while(col+1<count && qr.isDark(row,col+1)) col++;
        const width=col-start+1;
        pieces.push("M"+(start+quietZone)+" "+(row+quietZone)+"h"+width+"v1h-"+width+"z");
      }
    }
    return {size:count+quietZone*2,path:pieces.join("")};
  }catch{return null;}
}
