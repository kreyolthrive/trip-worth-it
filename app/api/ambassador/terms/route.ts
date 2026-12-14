export const runtime = "nodejs";
export async function GET() {
 const version=process.env.RLG_AMBASSADOR_TERMS_VERSION;
 const url=process.env.RLG_AMBASSADOR_TERMS_URL;
 if(!version || !url || !/^https:\/\//.test(url))return Response.json({error:"Approved terms not published"},{status:503,headers:{"Cache-Control":"no-store"}});
 return Response.json({version,url},{headers:{"Cache-Control":"no-store"}});
}
