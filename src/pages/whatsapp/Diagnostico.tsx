import DiagnosticoTab from "./DiagnosticoTab";

/** Rota /whatsapp/diagnostico — restrita a administradores. */
export default function DiagnosticoZapiPage() {
  return <DiagnosticoTab sector="atendimento" />;
}
