import { requireRole } from "@/lib/auth-helpers";

export default async function CustomerDashboardLayout({children}:{children:React.ReactNode}){
 await requireRole("CUSTOMER");
 return children;
}
