import BibliotecaModelos from "@/components/modelos/BibliotecaModelos";

export default function BibliotecaPublica() {
  return (
    <BibliotecaModelos
      titulo="Biblioteca da equipe"
      subtitulo="Modelos compartilhados com toda a equipe. Duplique para adaptar ao seu caso."
      somentePublicos
    />
  );
}
