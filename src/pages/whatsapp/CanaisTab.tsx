import React, { useState } from "react";
import { Instagram, Facebook, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

export default function CanaisTab() {
  const [instagram, setInstagram] = useState({ token: "", pageId: "", active: false });
  const [facebook, setFacebook] = useState({ token: "", pageId: "", active: false });

  return (
    <div className="p-4 space-y-4">
      <h2 className="font-semibold text-lg">Canais de Atendimento</h2>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Instagram size={20} className="text-pink-500" />
              <div>
                <CardTitle className="text-base">Instagram DM</CardTitle>
                <CardDescription>Receba e responda mensagens diretas do Instagram</CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={instagram.active ? "default" : "secondary"}>{instagram.active ? "Ativo" : "Inativo"}</Badge>
              <Switch checked={instagram.active} onCheckedChange={(v) => setInstagram({ ...instagram, active: v })} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Token de Acesso</Label>
            <Input type="password" placeholder="EAA..." value={instagram.token} onChange={(e) => setInstagram({ ...instagram, token: e.target.value })} />
          </div>
          <div>
            <Label>Page ID</Label>
            <Input placeholder="123456789" value={instagram.pageId} onChange={(e) => setInstagram({ ...instagram, pageId: e.target.value })} />
          </div>
          <Button size="sm"><Save size={13} className="mr-1" />Salvar</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Facebook size={20} className="text-blue-500" />
              <div>
                <CardTitle className="text-base">Facebook Messenger</CardTitle>
                <CardDescription>Integração com Messenger da sua página</CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={facebook.active ? "default" : "secondary"}>{facebook.active ? "Ativo" : "Inativo"}</Badge>
              <Switch checked={facebook.active} onCheckedChange={(v) => setFacebook({ ...facebook, active: v })} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Token de Acesso</Label>
            <Input type="password" placeholder="EAA..." value={facebook.token} onChange={(e) => setFacebook({ ...facebook, token: e.target.value })} />
          </div>
          <div>
            <Label>Page ID</Label>
            <Input placeholder="123456789" value={facebook.pageId} onChange={(e) => setFacebook({ ...facebook, pageId: e.target.value })} />
          </div>
          <Button size="sm"><Save size={13} className="mr-1" />Salvar</Button>
        </CardContent>
      </Card>
    </div>
  );
}
