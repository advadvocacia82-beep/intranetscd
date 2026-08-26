import BibliotecaModelos from "@/components/modelos/BibliotecaModelos";

export default function BibliotecaPublica() {
  return (
    <BibliotecaModelos
      titulo="Biblioteca pública"
      subtitulo="Modelos compartilhados com toda a equipe do escritório. Duplique para adaptar ao seu caso."
      somentePublicos
    />
  );
}
