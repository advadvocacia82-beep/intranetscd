import Image from "@tiptap/extension-image";
import { NodeSelection } from "@tiptap/pm/state";

/**
 * Imagem do documento com redimensionamento por alça e alinhamento próprio.
 *
 * A largura fica gravada no HTML (`style="width:NNNpx"`), então a folha, o
 * .docx, o PDF e a impressão mostram o mesmo tamanho que ela ajustou aqui.
 */
export const ImagemNode = Image.extend({
  draggable: true,

  addAttributes() {
    const herdados = this.parent?.() ?? {};
    return {
      ...herdados,
      largura: {
        default: null as number | null,
        parseHTML: (el) => {
          const bruto = (el as HTMLElement).style?.width || el.getAttribute("width") || "";
          const n = Number.parseInt(String(bruto).replace(/[^\d]/g, ""), 10);
          return Number.isFinite(n) && n > 0 ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.largura ? { style: `width:${attrs.largura}px;height:auto` } : {},
      },
      alinhamento: {
        default: "left",
        parseHTML: (el) => (el as HTMLElement).dataset?.alinhamento ?? "left",
        renderHTML: (attrs) => ({ "data-alinhamento": String(attrs.alinhamento ?? "left") }),
      },
    };
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const caixa = document.createElement("div");
      caixa.className = "modelo-img-box";
      caixa.setAttribute("data-alinhamento", String(node.attrs.alinhamento ?? "left"));

      const img = document.createElement("img");
      img.src = String(node.attrs.src ?? "");
      if (node.attrs.alt) img.alt = String(node.attrs.alt);
      if (node.attrs.largura) img.style.width = `${node.attrs.largura}px`;
      img.draggable = false;
      caixa.appendChild(img);

      const alca = document.createElement("span");
      alca.className = "modelo-img-alca";
      alca.setAttribute("aria-hidden", "true");
      caixa.appendChild(alca);

      const selecionar = () => {
        const pos = typeof getPos === "function" ? getPos() : null;
        if (pos == null) return;
        const { state, dispatch } = editor.view;
        dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
        editor.view.focus();
      };

      img.addEventListener("mousedown", (e) => {
        if (e.button === 0) selecionar();
      });

      alca.addEventListener("mousedown", (evento: MouseEvent) => {
        evento.preventDefault();
        evento.stopPropagation();
        const inicioX = evento.clientX;
        const inicial = img.getBoundingClientRect().width;
        const maxima = (caixa.parentElement?.getBoundingClientRect().width ?? 900) - 4;

        const mover = (e: MouseEvent) => {
          const nova = Math.round(
            Math.min(Math.max(inicial + (e.clientX - inicioX), 48), Math.max(maxima, 120))
          );
          img.style.width = `${nova}px`;
        };
        const soltar = () => {
          document.removeEventListener("mousemove", mover);
          document.removeEventListener("mouseup", soltar);
          const pos = typeof getPos === "function" ? getPos() : null;
          const final = Math.round(img.getBoundingClientRect().width);
          if (pos == null) return;
          const { state, dispatch } = editor.view;
          dispatch(state.tr.setNodeAttribute(pos, "largura", final));
        };
        document.addEventListener("mousemove", mover);
        document.addEventListener("mouseup", soltar);
      });

      return {
        dom: caixa,
        update: (novo) => {
          if (novo.type.name !== node.type.name) return false;
          img.src = String(novo.attrs.src ?? "");
          img.style.width = novo.attrs.largura ? `${novo.attrs.largura}px` : "";
          caixa.setAttribute("data-alinhamento", String(novo.attrs.alinhamento ?? "left"));
          return true;
        },
        selectNode: () => caixa.classList.add("modelo-img-sel"),
        deselectNode: () => caixa.classList.remove("modelo-img-sel"),
        ignoreMutation: () => true,
      };
    };
  },
});
