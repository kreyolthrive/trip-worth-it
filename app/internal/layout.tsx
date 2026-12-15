import { isRlgAdmin } from "@/lib/rlgAdmin";
import { notFound } from "next/navigation";
export const dynamic="force-dynamic";
/** Fail closed for every existing and future internal UI route. API routes must independently authenticate. */
export default async function InternalLayout({children}:{children:React.ReactNode}){
 if(!(await isRlgAdmin()))notFound();
 return <>{children}</>;
}
