(globalThis as any).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
import { montarTimbrePadraoScD } from "./lib/timbreScdPadrao";
import { extrairTimbreVisual } from "./lib/timbreDocx";

const blob = await montarTimbrePadraoScD();
const v = await extrairTimbreVisual(await blob.arrayBuffer());
const r = (f: any) => (f.razao ? f.razao.toFixed(6) : null);
console.log("HEADER imagem?", !!v.header.imagemDataUrl, "razao:", r(v.header), "esperado 105/945 =", (105/945).toFixed(6), "extent mm:", v.header.larguraMm?.toFixed(2), v.header.alturaMm?.toFixed(2));
console.log("FOOTER imagem?", !!v.footer.imagemDataUrl, "razao:", r(v.footer), "esperado 61/945 =", (61/945).toFixed(6), "extent mm:", v.footer.larguraMm?.toFixed(2), v.footer.alturaMm?.toFixed(2));
console.log("FOOTER linhas (deve ser vazio pois há imagem):", v.footer.linhas);
const cm = (mm: number) => (mm / 10).toFixed(2) + " cm";
console.log("MARGENS topo/base/esq/dir/header/footer:", cm(v.margens.topo), cm(v.margens.base), cm(v.margens.esquerda), cm(v.margens.direita), cm(v.margens.header), cm(v.margens.footer));
