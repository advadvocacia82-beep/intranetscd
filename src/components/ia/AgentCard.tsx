import { Link } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowRight } from "lucide-react";

interface AgentCardProps {
  title: string;
  description: string;
  icon: React.ElementType;
  href: string;
}

export default function AgentCard({ title, description, icon: Icon, href }: AgentCardProps) {
  return (
    <Link to={href}>
      <Card className="group hover:shadow-lg hover:border-primary/30 transition-all duration-200 cursor-pointer h-full">
        <CardHeader className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <Icon className="w-6 h-6 text-primary" />
            </div>
            <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
          </div>
          <CardTitle className="text-lg">{title}</CardTitle>
          <CardDescription className="text-sm">{description}</CardDescription>
        </CardHeader>
      </Card>
    </Link>
  );
}
