import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-7xl font-extrabold text-slate-200">404</p>
      <h1 className="text-2xl font-bold text-navy">Page not found</h1>
      <p className="text-slate-500">The page you're looking for doesn't exist or was moved.</p>
      <Button asChild className="mt-2"><Link to="/"><Compass /> Back to home</Link></Button>
    </div>
  );
}
