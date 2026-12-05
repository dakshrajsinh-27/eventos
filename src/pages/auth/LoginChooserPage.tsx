import { Link } from "react-router-dom";
import { ArrowRight, GraduationCap, ShieldCheck, Users } from "lucide-react";
import { Card } from "@/components/ui/card";

const OPTIONS = [
  { to: "/team/login", icon: Users, title: "Team Leader", text: "Track your team, mentor feedback and approvals.", tone: "bg-royal-50 text-royal" },
  { to: "/mentor/login", icon: GraduationCap, title: "Mentor", text: "Review assigned projects and guide teams.", tone: "bg-teal-50 text-teal-600" },
  { to: "/tpo/login", icon: ShieldCheck, title: "TPO Admin", text: "Manage ideas, teams, mentors and approvals.", tone: "bg-navy-50 text-navy" },
];

export default function LoginChooserPage() {
  return (
    <div className="container max-w-4xl py-16">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-navy">Sign in to TechManjari 2k27</h1>
        <p className="mt-2 text-slate-500">Choose your portal. Visitors can explore ideas without signing in.</p>
      </div>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {OPTIONS.map((o) => (
          <Link key={o.to} to={o.to} className="group">
            <Card className="h-full p-6 transition-all group-hover:-translate-y-1 group-hover:shadow-lift">
              <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${o.tone}`}><o.icon className="h-6 w-6" /></span>
              <h2 className="mt-5 text-lg font-bold text-navy">{o.title}</h2>
              <p className="mt-1 text-sm text-slate-500">{o.text}</p>
              <p className="mt-5 flex items-center gap-1 text-sm font-semibold text-royal">Continue <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
