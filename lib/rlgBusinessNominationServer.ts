import "server-only";
export function nominationConfig(env=process.env) {
  const ref=env.RLG_PREVIEW_SUPABASE_REF, prod=env.RLG_PRODUCTION_SUPABASE_REF, key=env.SUPABASE_SERVICE_ROLE_KEY, origin=env.RLG_NOMINATION_PREVIEW_ORIGIN;
  if(env.RLG_NOMINATIONS!=="ISOLATED_PREVIEW_QA" || env.RLG_ENVIRONMENT!=="preview" || env.VERCEL_ENV!=="preview" ||
    !ref || !prod || !/^[a-z0-9]{20}$/.test(ref) || !/^[a-z0-9]{20}$/.test(prod) || ref===prod || ref==="rodtivwdexjxkdgjgpbl" ||
    env.SUPABASE_URL!=="https://"+ref+".supabase.co" || !key || key.length<32 || !origin) return null;
  try {const url=new URL(origin);if(url.protocol!=="https:" || url.origin!==origin || !url.hostname.endsWith(".vercel.app") || url.username || url.password) return null;}catch{return null;}
  return {base:env.SUPABASE_URL,key,origin};
}
